/**
 * The oil bottle: starting on its side and rolling in its drawer, held upright,
 * drawn to the lantern, tipping and filling it (low, dark and empty ones), pouring
 * nowhere else, the lighter needing oil, and the glass sounds, panes included;
 * against the built ./index.html?test=1.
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
  await page.waitForFunction(() => { const a = window.__littleTugTest.getAudioState(); return a.impactBuffersReady && a.continuousBuffersReady; }, null, { polling: 100, timeout: 25000 });

  const r = await page.evaluate(async () => {
    const t = window.__littleTugTest, S = t.sceneState, l = t.player, lamp = t.lantern, lt = t.lighter, ob = t.oilBottle, out = {};
    const bottle = ob.prop, dt = 1 / 60;
    t.setSeaCalm(true);
    const step = (n, each) => {
      for (let i = 0; i < n; i++) { const x = l.x, z = l.z; t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, x, z); if (each) each(i); }
      t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updateLampLight(); t.updateLighterFlame(); t.updateOilStream();
    };
    const stand = (x, z) => { Object.assign(l, { x, z, vx: 0, vz: 0, knockVx: 0, knockVz: 0 }); t.updatePlayer(0); };
    const lookAt = (q) => { const e = t.eyePos(), dx = q.x - e.x, dz = q.z - e.z; l.yaw = Math.atan2(-dx, -dz); l.pitch = Math.atan2(q.y - e.y, Math.hypot(dx, dz)); t.syncCameraAndShadow(); };
    const at = (p) => ({ ...p.body.translation() });
    const axis = (p) => { const q = p.body.rotation(); return { x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) }; };
    const len = (v) => Math.hypot(v.x, v.y, v.z);
    const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
    let from = [0.1, 0.4];   // port of the table
    // Round the lantern's own y, in degrees.
    t.lanternAngle = (q) => { const b = at(lamp.prop), k = lamp.prop.body.rotation(), v = t.eyePos().clone().set(q.x - b.x, q.y - b.y, q.z - b.z).applyQuaternion(lamp.prop.group.quaternion.clone().set(-k.x, -k.y, -k.z, k.w)); return (Math.atan2(v.z, v.x) * 180 / Math.PI + 360) % 360; };
    const inHand = (p, side = 1) => {
      drop(); t.respawnProp(lamp.prop); stand(0.1, 0.4); l.yaw = 1.5; l.pitch = -0.1; step(5);
      const c = t.eyePos().clone().addScaledVector(t.lookDir(), 0.6);
      p.body.setTranslation(c, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      t.grabProp({ prop: p, point: c.clone(), dist: 0.6 }, 'touch', side); step(80);
      if (from[0] > 0.5) for (let i = 1; i <= 80; i++) { stand(0.1 + (from[0] - 0.1) * i / 80, 0.4 + (from[1] - 0.4) * i / 80); step(1); }
    };
    const near = (p, gap) => { const e = t.eyePos(), q = at(lamp.prop); lookAt({ x: q.x, y: q.y - 0.04, z: q.z }); const h = t.holdForProp(p); h.depth = h.depthTarget = Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) - gap; };

    // 1. On its side in the bottom drawer; pulled open, it rolls, and stays in.
    step(60);
    const d = t.constrained.find((c) => c.name === 'bottom drawer'), q0 = at(bottle);
    out.start = { dx: q0.x - d.joint.anchor.x, dy: q0.y - d.joint.anchor.y, lying: Math.abs(axis(bottle).y), still: len(bottle.body.linvel()) };
    d.latchEngaged = false; d.body.setLinvel({ x: -1.4, y: 0, z: 0 }, true);
    let spin = 0; step(90, () => { spin = Math.max(spin, Math.abs(bottle.body.angvel().z)); });
    { const a = at(bottle), b = at(d); out.rolled = { spin, open: d.joint.anchor.x - b.x, in: a.x - b.x, dy: a.y - b.y, moved: a.x - q0.x }; }
    d.body.setTranslation({ x: d.joint.anchor.x, y: d.joint.anchor.y, z: d.joint.anchor.z }, true); d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); t.respawnProp(bottle); step(60);

    // 2. Upright and quiet in the hand, and nothing comes out.
    lamp.lit = false; lamp.oil = 0; inHand(bottle);
    let w = 0; step(60, () => { w = Math.max(w, len(bottle.body.angvel())); });
    out.hand = { up: axis(bottle).y, w, pouring: ob.pouring, tip: bottle.tip.amount, oil: lamp.oil };

    // 3. Near an empty dark lantern: drawn in, tips, fills, and leaves it dark.
    const run = (side, gap = 0.2) => {
      const o = { shoved: 0 }; inHand(bottle, side); near(bottle, gap); let n = 0;
      step(700, () => { n++; if (ob.pouring && !o.pour) o.pour = n; if (lamp.oil >= 1 && !o.full) o.full = n; { const v = len(lamp.prop.body.linvel()), k = o.full ? "left" : "shoved"; if (n > 60 && v > (o[k] || 0)) { o[k] = v; o[k + "At"] = n; } } if (n === o.pour + 200) o.mid = pose(); });
      Object.assign(o, o.mid); delete o.mid; o.after = { up: axis(bottle).y, pouring: ob.pouring }; return o;
    };
    const pose = () => { t.syncBoatVisual(); t.syncPropMeshes(); t.updateOilStream(); const o = {}, m = axis(bottle), a = at(bottle), b = at(lamp.prop), k = 0.09;
      o.mouth = { r: Math.hypot(a.x + m.x * k - b.x, a.z + m.z * k - b.z), up: a.y + m.y * k - b.y + 0.065 }; o.neck = m.y; o.w = len(bottle.body.angvel());
      o.at = t.lanternAngle(a);
      o.stream = [ob.stream.visible, ob.stream.scale.y]; o.on = lamp.prop.magnet.connected; o.lit = lamp.lit; return o;
    };
    out.right = run(1); lamp.oil = 0; out.left = run(-1);
    // Full, held there and burning: nothing until a tenth has gone, then one pour, not many.
    { lamp.oil = 0.905; lamp.lit = true; lamp.litFor = 9; let on = 0, was = false, first = 0, lowest = 1; step(720, (i) => { if (ob.pouring && !was) { on++; first = first || lamp.oil; } was = ob.pouring; lowest = Math.min(lowest, lamp.oil); }); out.full = { on, first, lowest }; }
    // Looking away parts them soon, and gently.
    { lamp.lit = false; lamp.oil = 0; inHand(bottle); near(bottle, 0.2); step(150, () => { lamp.oil = Math.min(lamp.oil, 0.2); }); const p0 = l.pitch, was = ob.pouring; let loose = 0, fast = 0;
      for (let i = 1; i <= 160; i++) { l.pitch = p0 - i * 0.25 / 57.3; step(1); lamp.oil = 0.2; if (!ob.pouring && !loose) loose = i * 0.25; fast = Math.max(fast, len(bottle.body.linvel())); } out.part = { was, loose, fast }; }
    inHand(bottle); near(bottle, 0.2); step(150);
    l.yaw += 1.6; step(90); out.away = { up: axis(bottle).y, pouring: ob.pouring, stream: ob.stream.visible };

    // 4. A lit one burning low comes back to full light.
    lamp.oil = 0.1; lamp.lit = true; lamp.litFor = 9; step(2); const low = lamp.glow; near(bottle, 0.2); let lit = true; step(650, () => { lit = lit && lamp.lit; });
    out.low = { low, after: lamp.glow, oil: lamp.oil, lit };
    lamp.lit = false; lamp.oil = 0; from = [0.6, 1.75]; out.aft = run(1); from = [0.1, 0.4];
    // Upside down anywhere else gives nothing.
    drop(); lamp.lit = false; lamp.oil = 0.5; stand(0.75, 3.2); step(5);
    bottle.body.setTranslation({ x: 0, y: 2.6, z: 2.2 }, true); bottle.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
    let spilt = false; step(120, () => { spilt = spilt || ob.pouring; }); out.elsewhere = { spilt, oil: lamp.oil };

    // 5. The lighter cannot light an empty lantern, and lighting adds no oil.
    const light = (oil) => { lamp.oil = oil; lamp.lit = false; inHand(lt.prop); near(lt.prop, 0.2); step(240); return { lit: lamp.lit, oil: lamp.oil, burning: lt.burning }; };
    out.dry = light(0); out.some = light(0.5); drop();

    // 6. With the lantern in the other hand.
    lamp.oil = 0; lamp.lit = false; inHand(bottle);
    { const q = at(lamp.prop), e = t.eyePos(); lookAt(q); t.grabProp({ prop: lamp.prop, point: e.clone().set(q.x, q.y, q.z), dist: 0.9 }, 'touch', -1); }
    step(5); l.yaw += 1.4; l.pitch = -0.25; step(100);
    { const L = t.holdForProp(lamp.prop), K = t.holdForProp(bottle), s = K.handSide; K.depth = K.depthTarget = L.depth = L.depthTarget = 0.7; K.offsetLat = s * 0.12; L.offsetLat = -s * 0.06; K.offsetVert = -0.2; step(650); const a = at(bottle), b = at(lamp.prop); out.both = { gap: [a.x - b.x, a.y - b.y, a.z - b.z],  oil: lamp.oil, held: t.holdList().length }; }
    drop(); t.respawnProp(bottle); t.respawnProp(lamp.prop); step(60);
    { const a = at(bottle); out.home = Math.hypot(a.x - q0.x, a.y - q0.y); }

    // 7. Sounds. Each throw on its own, with real time between for the cooldowns.
    const wait = (ms) => new Promise((f) => setTimeout(f, ms)), counts = () => ({ ...t.getAudioState().impacts.counts });
    const fling = async (name, p, v) => {
      const o = t.props.find((q) => q.name === name); o.body.setTranslation(p, true); o.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); o.body.setAngvel({ x: 0, y: 0, z: 0 }, true); o.body.setLinvel(v, true);
      await wait(400); t.resetImpactState && t.resetImpactState(0); const c = counts(); step(9); const e = counts(); t.respawnProp(o); await wait(400);
      return Object.fromEntries(Object.keys(e).filter((k) => e[k] !== c[k]).map((k) => [k, e[k] - c[k]]));
    };
    const Y = 2.88, Z = 0.975, go = { x: 6, y: 0.8, z: 0 };
    stand(-0.4, 1.4); await wait(700);
    out.sounds = { bottlePane: await fling('oil bottle', { x: 1.6, y: Y, z: Z }, go), mugPane: await fling('mug', { x: 1.6, y: Y, z: Z }, go),
      cratePane: await fling('crate', { x: 1.3, y: Y, z: Z }, go), bookPane: await fling('notebook', { x: 1.6, y: Y, z: Z }, go),
      mugWall: await fling('mug', { x: 1.6, y: Y, z: 0.2 }, go), bottleFloor: await fling('oil bottle', { x: -0.2, y: 1.7, z: 1.4 }, { x: 0, y: -4, z: 0 }) };
    { const door = t.constrained.find((c) => c.name === 'cabin door'), a = at(door); out.sounds.mugDoor = await fling('mug', { x: a.x + 0.44, y: a.y + 0.43, z: a.z - 0.4 }, { x: 0, y: 0.8, z: 6 }); }
    const cont = () => t.getAudioState().continuous.activeSummary;
    drop(); lamp.oil = 0; inHand(bottle); near(bottle, 0.2); step(150); t.updateAudio(dt); await wait(50); out.sounds.pour = cont();
    return out;
  });
  const s = JSON.stringify; console.log(s(r));
  assert.ok(r.start.dx > 0 && r.start.dx < 0.46 && Math.abs(r.start.dy) < 0.11 && r.start.lying < 0.1 && r.start.still < 0.02, `lies in the bottom drawer ${s(r.start)}`);
  assert.ok(r.rolled.spin > 5 && r.rolled.in > 0 && r.rolled.in < 0.47 && Math.abs(r.rolled.dy) < 0.11, `rolls when the drawer opens and stays in ${s(r.rolled)}`);
  console.log('[PASS] Lies in the bottom drawer and rolls when it opens');
  assert.ok(r.hand.up > 0.98 && r.hand.w < 0.4 && !r.hand.pouring && r.hand.oil === 0, `upright and quiet in the hand ${s(r.hand)}`);
  for (const k of ['right', 'left', 'aft']) {
    const o = r[k];
    assert.ok(o.pour && o.full - o.pour > 440 && o.full - o.pour < 530 && !o.lit && o.on, `${k}: fills in about 8 s, stays dark ${s(o)}`);
    assert.ok(o.mouth.r > 0.06 && o.mouth.r < 0.1 && o.mouth.up > 0.015 && o.mouth.up < 0.08 && o.neck < -0.15 && o.w < 0.6 && o.shoved < 0.05 && !(o.left > 0.12), `${k}: mouth over the tank, steady ${s(o)}`);
    assert.ok(Math.abs(o.at - 138) < 5 && o.stream[0] && o.stream[1] > 0.015 && o.stream[1] < 0.08, `${k}: at the filler, with a thread of oil ${s(o)}`);
  }
  for (const k of ['right', 'left', 'aft']) assert.ok(r[k].after.up > 0.95 && !r[k].after.pouring, `${k}: full, it stops and rights itself ${s(r[k].after)}`);
  assert.ok(r.full.on === 1 && r.full.first < 0.901 && r.full.lowest > 0.85, `tops up once, below nine tenths ${s(r.full)}`);
  assert.ok(r.part.was && r.part.loose < 22 && r.part.fast < 1.1, `looking away parts them soon and gently ${s(r.part)}`);
  assert.ok(r.away.up > 0.95 && !r.away.pouring && !r.away.stream, `rights itself when taken away ${s(r.away)}`);
  assert.ok(r.low.low < 0.5 && r.low.after === 1 && r.low.oil > 0.95 && r.low.lit, `a low one comes back to full light ${s(r.low)}`);
  assert.ok(!r.elsewhere.spilt && r.elsewhere.oil === 0.5, `pours nowhere else ${s(r.elsewhere)}`);
  assert.ok(!r.dry.lit && r.dry.burning && r.some.lit && r.some.oil < 0.5, `lighting needs oil and adds none ${s([r.dry, r.some])}`);
  assert.ok(r.both.held === 2 && r.both.oil > 0.9, `works with the lantern in the other hand ${s(r.both)}`);
  assert.ok(r.home < 0.06, `comes back to its drawer ${r.home}`);
  console.log('[PASS] Tips itself over the lantern, fills it in about 8 s, lights nothing, pours nowhere else');
  const c = r.sounds;
  assert.ok(c.bottlePane.glass && !c.bottlePane.window && c.bottleFloor.glass, `the bottle tinks ${s(c)}`);
  assert.ok(c.mugPane.window && c.mugPane.metalSmall && c.cratePane.window && c.cratePane.crate && c.mugDoor.window, `hard things tink on a pane ${s(c)}`);
  assert.ok(!c.bookPane.window && c.bookPane.thump && !c.mugWall.window && c.mugWall.metalSmall, `soft things and plain wall do not ${s(c)}`);
  assert.match(c.pour, /pour/);
  console.log('[PASS] Glass tinks, panes included, and the pouring is heard');
  assert.deepEqual(errors, []);
  console.log('\nALL OIL BOTTLE CHECKS PASSED!');
} finally {
  await browser.close();
}
