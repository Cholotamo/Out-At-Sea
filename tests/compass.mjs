/**
 * The compass: shut in its drawer and when carried, held up before the eyes and
 * open when pulled right in, pointing north from anywhere, steady while walking and
 * turning, shutting when turned away, lowered, let go or pocketed; against the built
 * ./index.html?test=1.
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

  const r = await page.evaluate(async () => {
    const t = window.__littleTugTest, S = t.sceneState, l = t.player, c = t.compass, p = c.prop, dt = 1 / 60, out = {};
    const deg = 180 / Math.PI, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    t.setSeaCalm(true);
    let now = performance.now();
    const step = (n, each) => {
      for (let i = 0; i < n; i++) {
        const x = l.x, z = l.z; now += 1000 / 60;
        t.updatePlayer(dt); t.updateHandDepth(dt); t.updatePocketAnims(now); t.updateHeldTargetVelocity(dt); t.stepPhysics(dt, x, z);
        t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.poseCompass(); if (each) each(i);
      }
    };
    const V = t.eyePos().constructor, Q = p.group.quaternion.constructor;
    const quat = () => { const q = p.body.rotation(); return new Q(q.x, q.y, q.z, q.w); };
    const at = () => new V().copy(p.body.translation());
    const seen = () => {   // from the eye: how far, how squarely it faces, where in the view (degrees), how the N leans
      const to = t.eyePos().sub(at()), face = new V(0, 1, 0).applyQuaternion(quat()), cam = S.camera.quaternion.clone().invert();
      const v = to.clone().negate().applyQuaternion(cam), n = new V(1, 0, 0).applyQuaternion(quat()).applyQuaternion(cam);
      return { dist: to.length(), off: face.angleTo(to) * deg, right: Math.atan2(v.x, -v.z) * deg, up: Math.atan2(v.y, -v.z) * deg, lean: Math.atan2(n.x, n.y) * deg };
    };
    const clicks = () => t.getAudioState().impacts.counts.lighter;
    const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
    const stand = (x, z, yaw = 0, pitch = 0) => { Object.assign(l, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 }); t.updatePlayer(0); t.syncCameraAndShadow(); };
    const take = (side = 1) => {
      drop(); const q = t.eyePos().addScaledVector(t.lookDir(), 0.6);
      p.body.setTranslation(q, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      t.grabProp({ prop: p, point: q.clone(), dist: 0.6 }, 'touch', side); step(60);
      return t.holdForProp(p);
    };
    const depth = (h, d, n = 90) => { const from = h.depthTarget; step(n, (i) => { h.depthTarget = from + (d - from) * Math.min(1, (i + 1) / 40); }); };

    // 1. In the top drawer, shut and flat.
    step(60);
    const top = t.constrained.find((d) => d.name === 'top drawer'), q0 = at();
    out.start = { dx: q0.x - top.joint.anchor.x, dy: q0.y - top.joint.anchor.y, flat: new V(0, 1, 0).applyQuaternion(quat()).y, still: Math.hypot(...Object.values(p.body.linvel())), open: c.open };

    // 2. Carried: level and shut. Pulled right in, from either hand: up before the eyes, open.
    stand(0.1, 0.4); const k0 = clicks(); let h = take();
    out.carried = { ...seen(), flat: new V(0, 1, 0).applyQuaternion(quat()).y, lid: c.lid, mode: h.clutchMode };
    depth(h, 0.2); out.up = { ...seen(), lid: c.lid, clicks: clicks() - k0 };
    depth(h, 0.6); out.down = { ...seen(), flat: new V(0, 1, 0).applyQuaternion(quat()).y, lid: c.lid, clicks: clicks() - k0, held: !!t.holdForProp(p) };
    h = take(-1); depth(h, 0.2); out.left = { ...seen(), lid: c.lid };

    // 3. North, 30 degrees to port of the bow, from every side: the needle on screen is north less where you look.
    out.north = [0, 1, 2.2, 3.5, 5].map((yaw) => {
      l.yaw = yaw; l.pitch = yaw === 1 ? -0.7 : yaw === 2.2 ? 0.6 : 0; let over = 0, last = 0, turns = 0;
      step(480, () => { const a = c.points; if (a * last < 0) turns++; last = a; over = Math.max(over, Math.abs(a)); });
      const needle = new V(1, 0, 0).applyQuaternion(c.needle.getWorldQuaternion(new Q())).applyQuaternion(S.camera.quaternion.clone().invert());
      const want = wrap(l.yaw - Math.PI / 6);   // yaw turns to port, so clockwise on the dial by this
      return { off: wrap(Math.atan2(needle.x, needle.y) - want) * deg, over: over * deg, turns, lid: c.lid };
    });
    // The sun is where it should be for late morning: south-east to south.
    { const s = S.LIGHT_DIR; out.sun = (Math.atan2(s.x, -s.z) * deg + 30 + 360) % 360; }

    // 4. Walking, turning and looking about, in the swell, it stays put in the view and open.
    t.setSeaCalm(false); stand(0.1, 2.4, 0, 0); depth(take(), 0.2); step(60); const rest = seen(), far = { dist: 0, off: 0, right: 0, up: 0, shut: 0, near: 9 };
    const watch = () => { const s = seen(); for (const k of ['dist', 'right', 'up']) far[k] = Math.max(far[k], Math.abs(s[k] - rest[k])); far.off = Math.max(far.off, s.off); far.near = Math.min(far.near, s.dist); if (c.lid < 1) far.shut++; };
    t.input.joyVec.z = -1; t.input.joyVec.mag = 1; const z0 = l.z; step(80, watch); out.walked = Math.abs(l.z - z0); t.input.joyVec.z = t.input.joyVec.mag = 0; step(30, watch);
    step(120, (i) => { l.yaw += 0.035 * Math.sin(i / 12); l.pitch += 0.015 * Math.cos(i / 12); watch(); });
    out.steady = far; t.setSeaCalm(true); step(120);

    // Swiped about by an uneven finger, it moves across the view as it does out in front.
    out.swipe = [0.6, 0.2].flatMap((d) => [[1, 0], [0, 1]].map(([dx, dy]) => {
      stand(0.1, 0.4); h = take(); depth(h, d); step(30); const px = [9, 0, 14, 7, 0, 0, 22, 6, 11, 0, 8, 13];
      let was = seen(), v0 = 0, fast = 0, jerk = 0, spin = 0, shut = 0; t.beginClutch(h);
      step(140, (i) => {
        const k = i < 96 ? px[i % 12] * ([0, 3].includes(Math.floor(i / 12) % 4) ? 1 : -1) : 0; if (k) t.applyClutchDrag(k * dx, k * dy, 'touch', h);
        const e = seen(), v = Math.hypot(e.right - was.right, e.up - was.up) * 60, w = p.body.angvel(); was = e;
        fast = Math.max(fast, v); jerk = Math.max(jerk, Math.abs(v - v0)); v0 = v; spin = Math.max(spin, Math.hypot(w.x, w.y, w.z) * deg); if (d < 0.3 && c.lid < 1) shut++;
      });
      t.endClutch(h); return { fast, jerk, spin, shut };
    }));

    // 5. Turned away it shuts and stays so; turned back it opens. Lowered and pulled in, it faces you again.
    stand(0.1, 0.4); h = take(); depth(h, 0.2);
    while (h.clutchMode !== 'rotate') t.cycleClutchMode(h);
    const turn = (dx, n) => { t.beginClutch(h); step(n, () => t.applyClutchDrag(dx, 0, 'touch', h)); t.endClutch(h); h.rotateSettleUntil = 0; step(90); };
    turn(6, 40); out.away = { ...seen(), lid: c.lid }; step(120); out.stays = { ...seen(), lid: c.lid };
    turn(-6, 40); out.back = { ...seen(), lid: c.lid };
    turn(6, 40); depth(h, 0.6); depth(h, 0.2); out.again = { ...seen(), lid: c.lid };
    turn(6, 6); out.little = { ...seen(), lid: c.lid };

    // 6. Let go it shuts. Pulled on past, it goes in the pocket shut, and comes out held up.
    drop(); step(20); out.dropped = c.lid;
    h = take(); depth(h, 0.2); out.pocketed = t.pocketHeld(h); now = performance.now(); step(120); out.inPocket = { side: p.pocketedSide, lid: c.lid };
    now = performance.now(); t.retrievePocket(1, 'hold'); step(120); h = t.holdForProp(p); out.out = h && { ...seen(), lid: c.lid, depth: h.depth };
    drop(); t.respawnProp(p); step(60); out.home = at().distanceTo(q0);
    return out;
  });
  const s = JSON.stringify; console.log(s(r));
  assert.ok(r.start.dx > 0 && r.start.dx < 0.46 && Math.abs(r.start.dy) < 0.11 && r.start.flat > 0.99 && r.start.still < 0.02 && !r.start.open, `lies shut in the top drawer ${s(r.start)}`);
  for (const k of ['carried', 'down']) assert.ok(r[k].flat > 0.98 && r[k].lid === 0 && r[k].dist > 0.5, `${k}: carried level and shut ${s(r[k])}`);
  for (const k of ['up', 'left', 'again', 'out']) assert.ok(r[k] && r[k].lid === 1 && r[k].dist > 0.18 && r[k].dist < 0.23 && r[k].off < 5 && Math.abs(r[k].right) < 3 && r[k].up < -7 && r[k].up > -16 && Math.abs(r[k].lean) < 4, `${k}: held up, open, facing you ${s(r[k])}`);
  assert.ok(r.up.clicks === 1 && r.down.clicks === 2 && r.down.held, `a click each way ${s([r.up, r.down])}`);
  console.log('[PASS] Shut in the drawer and in the hand; pulled in, it is held up and opens, from either hand');
  assert.ok(r.north.every((n) => Math.abs(n.off) < 3 && n.lid === 1) && r.north.slice(1).every((n) => n.over > 10 && n.turns >= 2), `swings, then points north ${s(r.north)}`);
  assert.ok(r.sun > 135 && r.sun < 180, `the sun is in the south-east to south ${r.sun}`);
  console.log('[PASS] The needle swings and settles on north, whichever way you look, and the sun agrees');
  assert.ok(r.walked > 1 && r.steady.dist < 0.05 && r.steady.near > 0.15 && r.steady.right < 12 && r.steady.up < 12 && r.steady.off < 25 && r.steady.shut === 0, `steady while moving ${s([r.walked, r.steady])}`);
  console.log('[PASS] Walking and looking about, it stays before the eyes');
  assert.ok([2, 3].every((i) => r.swipe[i].fast < r.swipe[i - 2].fast * 1.3 && r.swipe[i].jerk < r.swipe[i - 2].jerk * 1.5 && r.swipe[i].spin < 110 && !r.swipe[i].shut), `swiped, no wilder than out in front ${s(r.swipe)}`);
  console.log('[PASS] Swiped about held up, it moves as calmly as out in front');
  assert.ok(r.away.lid === 0 && r.away.off > 50 && r.stays.lid === 0 && Math.abs(r.stays.off - r.away.off) < 5, `turned away it shuts and stays ${s([r.away, r.stays])}`);
  assert.ok(r.back.lid === 1 && r.back.off < 12 && r.little.lid === 1 && r.little.off > 5, `turned back it opens ${s([r.back, r.little])}`);
  assert.ok(r.dropped === 0 && r.pocketed && r.inPocket.side === 1 && r.inPocket.lid === 0 && r.home < 0.05, `shuts when let go or pocketed ${s([r.dropped, r.inPocket, r.home])}`);
  console.log('[PASS] Turned away, let go or pocketed it shuts; turned back or pulled in again it opens');
  assert.deepEqual(errors, []);
  console.log('\nALL COMPASS CHECKS PASSED!');
} finally {
  await browser.close();
}
