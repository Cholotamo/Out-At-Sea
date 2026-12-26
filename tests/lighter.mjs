/**
 * The lantern's oil, the use gesture that puts it out, and the lighter that
 * lights it: burning down in two levels, tap against double tap and F, opening
 * near an unlit lantern only, drawn to its fuse, catching only there, pocketing, the picture
 * and the clicks; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'index.html')).href;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });   // stepped by hand
  await page.goto(pageUrl + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { polling: 50 });
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__littleTugTest.getAudioState().impactBuffersReady, null, { polling: 100, timeout: 25000 });

  // The very first mode shapes of the game, with the lighter burning, the bottle pouring and the compass open.
  const fit = await page.evaluate(() => {
    const t = window.__littleTugTest, S = t.sceneState, out = {};
    for (const [w, show] of [[t.lighter, t.lighter.flame], [t.oilBottle, t.oilBottle.stream], [t.compass, t.compass.lidPart]]) {
      const p = w.prop, was = show.visible, turn = show.rotation.z; show.visible = true; if (w === t.compass) show.rotation.z = -1.8;
      const at = t.eyePos().addScaledVector(t.lookDir(), 0.6);
      const h = t.grabProp({ prop: p, point: at, dist: 0.6 }, 'touch', 1);
      while (h.clutchMode !== 'rotate') t.cycleClutchMode(h);
      t.updateGrabCue();
      const ring = S.modeCueParts.rotate.children[0].geometry; ring.computeBoundingSphere(); out[p.name] = ring.boundingSphere.radius;
      t.releaseGrab(false, h); show.visible = was; show.rotation.z = turn; t.respawnProp(p);
    }
    return out;
  });
  console.log(JSON.stringify(fit));
  assert.ok(fit.lighter < 0.09 && fit['oil bottle'] < 0.16 && fit.compass < 0.09, `the mode shape leaves out flame, stream and open lid ${JSON.stringify(fit)}`);
  console.log('[PASS] The mode shape fits the object, even lit, pouring or open');

  const r = await page.evaluate(async () => {
    const t = window.__littleTugTest, S = t.sceneState, l = t.player, lamp = t.lantern, lt = t.lighter, out = {};
    const HOOK = lamp.prop.magnet.cfg.hook, dt = 1 / 60;
    t.setSeaCalm(true);
    const step = (n, each) => {
      for (let i = 0; i < n; i++) { const x = l.x, z = l.z; t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, x, z); if (each) each(i); }
      t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updateLampLight(); t.updateLighterFlame();
    };
    const stand = (x, z) => { Object.assign(l, { x, z, vx: 0, vz: 0, knockVx: 0, knockVz: 0 }); t.updatePlayer(0); };
    const lookAt = (q) => {
      const e = t.eyePos(), dx = q.x - e.x, dz = q.z - e.z;
      l.yaw = Math.atan2(-dx, -dz); l.pitch = Math.atan2(q.y - e.y, Math.hypot(dx, dz));
      t.syncCameraAndShadow(); t.camera.updateMatrixWorld(); S.scene.updateMatrixWorld(true);
    };
    const at = (p) => ({ ...p.body.translation() });
    const up = (p) => { const q = p.body.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };
    const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
    const take = (p, side, mode = 'touch') => { lookAt(at(p)); const q = at(p), e = t.eyePos(); t.grabProp({ prop: p, point: e.clone().set(q.x, q.y, q.z), dist: Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) }, mode, side); return t.holdForProp(p); };
    const clicks = () => t.getAudioState().impacts.counts.lighter;
    const wait = (ms) => new Promise((f) => setTimeout(f, ms));

    // 1. Starts shut in the top drawer, and the lantern full. Burns for 7 minutes, the last
    // quarter low, then goes out: watched in three short pieces.
    out.start = { oil: lamp.oil, lit: lamp.lit, open: lt.open };
    step(60);
    const top = t.constrained.find((c) => c.name === 'top drawer'), q0 = at(lt.prop);
    out.inDrawer = { dx: q0.x - top.joint.anchor.x, dy: q0.y - top.joint.anchor.y, dz: q0.z - top.joint.anchor.z, still: Math.hypot(...Object.values(lt.prop.body.linvel())) };
    stand(0.75, 3.2); lookAt({ x: at(top).x - 0.011, y: at(top).y, z: at(top).z }); out.hidden = t.pickProp(0, 0).prop.name;
    const levels = [], burn = (oil, n) => { lamp.oil = oil; step(n); levels.push(+lamp.glow.toFixed(3)); };
    burn(1, 600); const minutes = 10 / (1 - lamp.oil) / 60; burn(0.255, 60); burn(0.252, 180); burn(0.004, 150);
    out.burn = { levels, minutes, oil: lamp.oil };
    out.dark = S.lampUniforms.uLampColor.value.x;

    // 2. Use: a lone tap on the held lantern, not a double tap, not on a dark one; F the same.
    const relight = () => { lamp.oil = 1; lamp.lit = true; lamp.litFor = 9; };
    relight(); stand(0.1, 0.4); take(lamp.prop, 1); step(10); l.yaw += 1.4; l.pitch = -0.2; step(120);
    S.scene.updateMatrixWorld(true);
    const c = at(lamp.prop), v = t.eyePos().clone().set(c.x, c.y, c.z); t.camera.updateMatrixWorld(); v.project(t.camera);
    const px = (v.x + 1) / 2 * innerWidth, py = (1 - v.y) / 2 * innerHeight, stage = document.getElementById('stage');
    const tap = (id) => { const o = { pointerId: id, pointerType: 'touch', clientX: px, clientY: py, bubbles: true }; stage.dispatchEvent(new PointerEvent('pointerdown', o)); stage.dispatchEvent(new PointerEvent('pointerup', o)); };
    out.use = {};
    tap(11); await wait(200); out.use.early = lamp.lit; await wait(180); out.use.tapped = lamp.lit; out.use.held = !!t.holdForProp(lamp.prop);
    out.use.oil = lamp.oil; step(60); out.use.glow = lamp.glow;
    tap(12); await wait(550); out.use.again = lamp.lit;
    relight(); tap(13); await wait(120); tap(14); await wait(550); out.use.doubled = { lit: lamp.lit, held: !!t.holdForProp(lamp.prop) };
    t.respawnProp(lamp.prop); step(10); stand(0.1, 0.4); take(lamp.prop, 1, 'desktop'); step(5);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' })); out.use.key = lamp.lit; drop();

    // 3. The lighter in the hand: upright, still, shut; near a lit lantern it stays shut.
    const inHand = () => {
      drop(); lamp.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); t.respawnProp(lamp.prop); stand(0.1, 0.4); l.yaw = 1.5; l.pitch = -0.2; step(5);
      const e = t.eyePos(), d = t.lookDir(); lt.prop.body.setTranslation(e.clone().addScaledVector(d, 0.6), true); lt.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      take(lt.prop, 1); t.setHeldDepthTarget(0.6);
      step(60);
    };
    const near = (gap = 0.2) => { const e = t.eyePos(), p = at(lamp.prop); lookAt({ x: p.x, y: p.y - 0.02, z: p.z }); const d = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z); const h = t.holdForProp(lt.prop); h.depth = h.depthTarget = d - gap; };
    relight(); inHand();
    let spin = 0; step(60, () => { const w = lt.prop.body.angvel(); spin = Math.max(spin, Math.hypot(w.x, w.y, w.z)); });
    { const h = t.holdForProp(lt.prop); out.cue = []; for (const p of [lt.prop, t.props.find((q) => q.name === 'crate')]) {   // the mode shape fits the object
      h.modeCueWakeUntil = performance.now() + 9e3; h.clutchMode = 'rotate'; const own = h.prop; h.prop = p; t.updateGrabCue(); h.prop = own;
      const ring = S.modeCueParts.rotate.children[0].geometry; ring.computeBoundingSphere(); out.cue.push(ring.boundingSphere.radius); }
      h.modeCueWakeUntil = 0; }
    out.hand = { up: up(lt.prop), spin, open: lt.open };
    near(0.2); step(90); out.nearLit = { open: lt.open, dist: Math.hypot(at(lt.prop).x - HOOK.x, at(lt.prop).z - HOOK.z) };

    // 4. Near a dark one it opens, strikes, and lights it: low, then full. Then away and shut.
    inHand(); lamp.lit = false; lamp.oil = 0.9; step(30);
    const k0 = clicks(); near(); const seen = {}, glows = new Set(); let n = 0;
    step(240, () => { n++; if (lt.open && !seen.open) seen.open = n; if (lt.burning && !seen.burn) seen.burn = n; if (lamp.lit && !seen.lit) seen.lit = n; if (lt.touching && !seen.touch) seen.touch = n; if (lt.heat > 0.8) { const q = lt.prop.group.quaternion.clone().copy(lt.prop.body.rotation()), v = t.eyePos().clone(), a = at(lt.prop), b = at(lamp.prop), k = v.clone().set(0, 0.022, 0).applyQuaternion(q), lid = v.clone().set(0, 0, -1).applyQuaternion(q); seen.wick = { r: Math.hypot(a.x + k.x - b.x, a.z + k.z - b.z), up: a.y + k.y - b.y + 0.065, lean: v.set(0, 1, 0).applyQuaternion(q).y, lidAway: -lid.x * Math.sin(l.yaw) - lid.z * Math.cos(l.yaw), side: (a.x - b.x) * Math.cos(l.yaw) - (a.z - b.z) * Math.sin(l.yaw) }; } glows.add(lamp.glow); if (seen.lit && n === seen.lit + 40) seen.low = lamp.glow; });
    out.glows = [...glows];
    out.light = { ...seen, glow: lamp.glow, oil: lamp.oil, on: lamp.prop.magnet.connected, up: up(lt.prop), still: lt.burning, clicks: clicks() - k0 };
    l.yaw += 1.6; step(90); out.away = { open: lt.open, burning: lt.burning, lid: lt.lid, tint: S.lampUniforms.uFlameTint.value.x, clicks: clicks() - k0 };

    // The same from the left hand, and in the swell.
    out.ways = [[-1, true], [1, false], [-1, false], [1, true, 0.6, 1.75]].map(([side, calm, x = 0.1, z = 0.4]) => {
      t.setSeaCalm(true); inHand(); drop(); const c = t.eyePos().clone().addScaledVector(t.lookDir(), 0.6); lt.prop.body.setTranslation(c, true); lt.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      t.grabProp({ prop: lt.prop, point: c, dist: 0.6 }, 'touch', side); step(60); if (x > 0.5) for (let i = 1; i <= 80; i++) { stand(0.1 + (x - 0.1) * i / 80, 0.4 + (z - 0.4) * i / 80); step(1); } lamp.lit = false; lamp.oil = 1; t.setSeaCalm(calm); near(); let n = 0, lit = 0, s = 0;
      step(300, () => { n++; if (lt.heat > 0.8) { const a = at(lt.prop), b = at(lamp.prop), k = lamp.prop.body.rotation(), v = t.eyePos().clone().set(a.x - b.x, a.y - b.y, a.z - b.z).applyQuaternion(lamp.prop.group.quaternion.clone().set(-k.x, -k.y, -k.z, k.w)); s = (Math.atan2(v.z, v.x) * 180 / Math.PI + 360) % 360; } if (lamp.lit && !lit) lit = n; }); return { side, lit, s };
    });
    t.setSeaCalm(true); step(60);

    // Taken away too soon it does not catch; dropped beside it, it shuts.
    inHand(); lamp.lit = false; step(20); near(); let burnt = 0; for (let i = 0; i < 200 && burnt < 30; i++) { step(1); if (lt.burning && lt.touching) burnt++; }
    l.yaw += 1.6; step(120); out.soon = { burnt, lit: lamp.lit };
    near(); step(50); const was = lt.open; drop(); step(3); out.dropped = { was, open: lt.open, lit: lamp.lit };

    // 5. The pull. A hand that stops some way off: drawn to the fuse from close by,
    // and from further off nothing is lit.
    const gapNow = () => { const a = at(lt.prop), b = at(lamp.prop); return Math.hypot(a.x - b.x, a.z - b.z); };
    const stop = (gap, lit) => { inHand(); lamp.lit = lit; lamp.oil = 1; near(gap); let low = 9, touched = false, far = 0; step(300, (i) => { if (i > 60 && !lamp.lit) low = Math.min(low, gapNow()); if (lt.touching) { touched = true; far = Math.max(far, Math.hypot(...Object.values(lamp.prop.body.linvel()))); } }); return { low, touched, lit: lamp.lit, burning: lt.burning, end: gapNow(), shoved: far }; };
    out.pull = { lit: stop(0.2, true), close: stop(0.2, false), far: stop(0.31, false) };

    // 6. Lantern in the other hand.
    inHand(); lamp.lit = false; take(lamp.prop, -1); step(5); l.yaw += 1.4; l.pitch = -0.25; step(100);
    out.both = { held: t.holdList().length }; const L = t.holdForProp(lamp.prop), K = t.holdForProp(lt.prop);
    if (L && K) { K.depth = K.depthTarget = L.depth = L.depthTarget = 0.6; const s = K.handSide; K.offsetLat = -s * 0.1; L.offsetLat = s * 0.1; K.offsetVert = -0.25; step(300); }
    { const a = at(lt.prop), b = at(lamp.prop); Object.assign(out.both, { lit: lamp.lit, gap: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) }); }
    drop();

    // 7. The sea puts it out and gives it back dark, with its oil.
    relight(); t.respawnProp(lamp.prop); take(lamp.prop, 1); l.yaw += 1.4; step(60); drop(); lamp.oil = 0.6;
    lamp.prop.body.setTranslation({ x: 6, y: 1, z: 0 }, true); step(400);
    out.sea = { on: lamp.prop.magnet.connected, lit: lamp.lit, oil: lamp.oil };

    // 8. Back in its drawer if lost.
    lt.prop.body.setTranslation({ x: 0, y: 4, z: 8 }, true); t.respawnProp(lt.prop); step(60);
    { const a = at(lt.prop); out.home = [a.x - q0.x, a.y - q0.y, a.z - q0.z]; }
    return out;
  });
  const s = JSON.stringify(r); console.log(s);
  assert.ok(r.start.oil === 1 && r.start.lit && !r.start.open, 'starts lit, full, and the lighter shut');
  assert.ok(r.inDrawer.dx > 0 && r.inDrawer.dx < 0.46 && Math.abs(r.inDrawer.dy) < 0.11 && r.inDrawer.still < 0.02 && r.hidden === 'top drawer', `lies in the top drawer ${JSON.stringify(r.inDrawer)}`);
  assert.ok(r.burn.levels.join() === '1,1,0.42,0' && Math.abs(r.burn.minutes - 7) < 0.05 && r.burn.oil === 0 && r.dark === 0, `full, low, out after 7 minutes ${JSON.stringify(r.burn)}`);
  console.log('[PASS] Lies in the top drawer; the lantern burns full, low, then out, 7 minutes in all');
  assert.ok(r.use.early && !r.use.tapped && r.use.held && r.use.oil > 0.9 && r.use.glow === 0, `one tap puts it out, keeps hold and oil ${JSON.stringify(r.use)}`);
  assert.ok(!r.use.again && r.use.doubled.lit && !r.use.doubled.held && !r.use.key, `double tap lets go lit; F puts out ${JSON.stringify(r.use)}`);
  console.log('[PASS] Use: one tap or F puts it out; a double tap still lets go');
  assert.ok(r.hand.up > 0.98 && r.hand.spin < 0.3 && !r.hand.open && !r.nearLit.open, `upright, quiet and shut ${JSON.stringify([r.hand, r.nearLit])}`);
  const g = r.light;
  assert.ok(g.open < g.burn && g.lit - g.burn > 50 && g.lit - g.burn < 130 && g.low < 0.5 && g.glow === 1 && g.oil < 0.9 && g.on && g.up > 0.95 && g.still && g.clicks === 2, `lights it ${JSON.stringify(g)}`);
  assert.ok(r.cue[0] < 0.09 && r.cue[1] > 0.45, `the mode shape fits what is held ${r.cue}`);
  assert.ok(g.wick.r > 0.06 && g.wick.r < 0.095 && g.wick.up > 0.015 && g.wick.up < 0.05 && g.wick.lean < 0.85 && g.wick.lidAway > -0.5, `leans in at the fuse ${JSON.stringify(g.wick)}`);
  assert.ok(g.touch && g.lit - g.touch >= 59 && r.glows.every((v) => [0, 0.42, 1].includes(v)), `only by touching, in steps ${JSON.stringify([g, r.glows])}`);
  assert.ok(r.ways.every((w) => w.lit > 60 && w.lit < 150 && Math.abs(w.s - 228) < 6), `at the fuse from either hand and from aft, swell or calm ${JSON.stringify(r.ways)}`);
  assert.ok(!r.away.open && !r.away.burning && r.away.lid < 0.05 && r.away.tint === 0 && r.away.clicks === 3, `shuts when taken away ${JSON.stringify(r.away)}`);
  assert.ok(r.soon.burnt === 30 && !r.soon.lit && r.dropped.was && !r.dropped.open && !r.dropped.lit, `needs holding there ${JSON.stringify([r.soon, r.dropped])}`);
  console.log('[PASS] Opens near a dark lantern only, strikes, lights it low then full, shuts when taken away');
  assert.ok(!r.pull.lit.burning && r.pull.close.touched && r.pull.close.lit && r.pull.close.low < r.pull.lit.end - 0.05 && r.pull.close.shoved < 0.05, `drawn to the fuse ${JSON.stringify(r.pull)}`);
  assert.ok(!r.pull.far.touched && !r.pull.far.lit, `near is not enough ${JSON.stringify(r.pull.far)}`);
  assert.ok(r.both.held === 2 && r.both.lit, `works with the lantern in the other hand ${JSON.stringify(r.both)}`);
  assert.ok(r.sea.on && !r.sea.lit && Math.abs(r.sea.oil - 0.6) < 0.03, `back from the sea dark ${JSON.stringify(r.sea)}`);
  assert.ok(Math.hypot(...r.home) < 0.06, `comes back to its drawer ${r.home}`);
  console.log('[PASS] Drawn to the fuse, lit only there; two hands; back from the sea dark; the lighter returns to its drawer');
  assert.deepEqual(errors, []);
  console.log('\nALL LIGHTER CHECKS PASSED!');
} finally {
  await browser.close();
}
