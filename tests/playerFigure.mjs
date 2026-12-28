/**
 * The player's figure: only a shadow, never seen or felt. Its feet land on the footfalls and stay put
 * in between, on every tread of the companionway; standing, they step round after a turn without a sound;
 * its eyes stay at the camera; its hands hold, take, pocket and throw what the player does; and nothing let go of straight below the player jumps or sinks.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'index.html')).href;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(pageUrl + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  const r = await page.evaluate(() => {
    const t = window.__littleTugTest, l = t.player, S = t.sceneState, F = l.figure, out = {};
    t.startPlay(false); t.setSeaCalm(true);
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(3).toLowerCase(), bubbles: true }));
    const put = (x, z, yaw) => {
      Object.assign(l, { x: 0, z: -5, yaw, pitch: 0, vx: 0, vz: 0, knockVx: 0, knockVz: 0, bobAmp: 0 });
      frame();   // from far off, so it starts afresh
      l.x = x; l.z = z; frame();
    };
    const frame = () => { t.updatePlayer(1 / 60); t.syncCameraAndShadow(); t.updatePlayerFigure(1 / 60); };
    const feet = () => F.steps.feet.map((f) => ({ x: f.at.x, y: f.at.y, z: f.at.z, up: !!f.swing }));
    // Walk so many frames; note what the feet do, and where each lands.
    const walk = (code, n) => {
      const o = { slip: 0, landed: [], falls: 0, late: 0, reach: 0, fastest: 0, eye: 0 };
      key('keydown', code);
      let was = feet(), step = Math.floor(l.bobPhase / Math.PI), since = 9, z = l.z;
      for (let i = 0; i < n; i++) {
        frame();
        const now = feet(), s = Math.floor(l.bobPhase / Math.PI);
        if (s > step) { o.falls++; since = 0; } else since++;
        step = s;
        now.forEach((f, k) => {
          if (!f.up && !was[k].up) o.slip = Math.max(o.slip, Math.hypot(f.x - was[k].x, f.z - was[k].z));
          if (!f.up && was[k].up) { o.landed.push([k, +f.z.toFixed(2), +f.y.toFixed(3)]); o.late = Math.max(o.late, since); }
          o.reach = Math.max(o.reach, Math.hypot(f.x - l.x, f.z - l.z));
        });
        o.fastest = Math.max(o.fastest, Math.abs(l.z - z) * 60); z = l.z;
        was = now;
      }
      key('keyup', code);
      for (let i = 0; i < 90; i++) frame();
      o.rest = feet();
      return o;
    };

    put(1.6, 8.5, 0); out.ahead = walk('KeyW', 100);
    put(1.6, 5, 0); out.back = walk('KeyS', 75);
    put(-1.5, 8, 0); out.side = walk('KeyD', 80);
    t.constrained.length = 0;   // no door in the way
    put(-0.93, 5.2, 0); out.down = walk('KeyW', 120);
    put(-0.93, 2, Math.PI); out.up = walk('KeyW', 95);

    // Slower, sideways or backwards, shorter steps: how far it went per footfall.
    const stride = (x, z, side, ahead) => {
      put(x, z, 0); let n = 0, step = 0, from = null;
      t.input.joyVec.x = side; t.input.joyVec.z = ahead;
      for (let i = 0; i < 400 && n < 4; i++) {
        frame(); const s = Math.floor(l.bobPhase / Math.PI);
        if (i > 30 && s > step) { n++; from = from || { x: l.x, z: l.z }; }
        step = s;
      }
      t.input.joyVec.x = t.input.joyVec.z = 0;
      return Math.hypot(l.x - from.x, l.z - from.z) / 3;
    };
    t.props.forEach((p) => { p.body.setTranslation({ x: 0, y: 1.6, z: 0 }, true); });
    out.strides = { slow: stride(1.6, 9, 0, 0.4), back: stride(1.6, 5, 0, -1), side: stride(-1.6, 8.3, 1, 0) };

    // Holding: each hand stays on what it holds, wherever that is, and first person is none the wiser.
    const live = () => {
      const x = l.x, z = l.z;
      t.updatePlayer(1 / 60); t.updateHandDepth(1 / 60); t.stepPhysics(1 / 60, x, z);
      t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updatePlayerFigure(1 / 60);
    };
    const neckUp = () => 0.14 * Math.cos(l.pitch) + 0.09 * Math.sin(l.pitch) - 0.14;   // looking down
    const hold = (name, pitch, depth, at, walk) => {
      const q = t.props.find((p) => p.name === name);
      put(1.4, 8.4, 0); l.pitch = pitch; live();
      const e = t.eyePos().addScaledVector(t.lookDir(), depth);
      q.body.setTranslation(e, true); q.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      q.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      const h = t.grabProp({ prop: q, point: e.clone().add(new THREE.Vector3(...at)), dist: depth }, 'touch', 1);
      h.depth = h.depthTarget = depth;
      const o = { off: 0, eye: 0, hands: t.holdsForProp(q).length };
      for (let i = 0; i < 90; i++) {
        if (walk && i > 40) { t.input.joyVec.z = 1; t.input.joyVec.mag = 1; }
        live();
        o.eye = Math.max(o.eye, Math.abs(S.camera.position.y - S.playerFigure.position.y - 1.65 - neckUp() - l.bobY));
        if (i > 20) t.holdsForProp(q).forEach((k) => {
          const hand = F.hands.all.find((a) => a.side === k.handSide), spot = hand.spot.clone();
          o.apart = spot.distanceTo(k.local);
          const fore = F.pose.limbs[(k.handSide > 0 ? 'right' : 'left') + ' forearm'];
          const palm = new THREE.Vector3(0, -0.34 * fore.long, 0).applyQuaternion(fore.turn).add(fore.at).add(S.playerFigure.position);
          o.off = Math.max(o.off, palm.distanceTo(t.heldPoint(q, spot, new THREE.Vector3())));   // where the body holds it
        });
      }
      t.input.joyVec.z = t.input.joyVec.mag = 0;
      Object.assign(o, { crouch: F.hands.crouch, tip: F.hands.tip, thigh: F.hands.all[1].onThigh });
      t.releaseGrab(false, h, true);
      const was = new THREE.Vector3(), now = new THREE.Vector3(); o.leap = 0;
      for (let i = 0; i < 60; i++) { was.copy(F.hands.all[0].at); live(); o.leap = Math.max(o.leap, now.copy(F.hands.all[0].at).distanceTo(was)); }
      o.swings = !F.hands.all[0].grip && F.hands.crouch < 0.01;
      return o;
    };
    // The camera is where its painted eyes are, and swings round its neck with the gaze alone.
    out.gaze = [0, -0.35, -0.7, -1.2, -1.45, 0.7, 1.45].map((p) => {
      put(1.4, 8.4, 0); l.pitch = p; for (let i = 0; i < 40; i++) live();
      const feet = S.playerFigure.position, L = F.pose.limbs.head, eyes = new THREE.Vector3(0, 0.14, -0.09).applyQuaternion(L.turn).add(L.at).add(feet);
      return { p, off: eyes.distanceTo(S.camera.position), up: S.camera.position.y - feet.y - 1.65 - l.bobY, ahead: Math.hypot(S.camera.position.x - feet.x, S.camera.position.z - feet.z) };
    });
    out.hold = {
      near: hold('bucket', -0.3, 0.6, [0, 0.4, 0]), low: hold('bucket', -0.95, 1.1, [0, 0.4, 0]),
      pair: hold('crate', -0.4, 0.8, [0.275, 0.1, 0]), walk: hold('bucket', -0.3, 0.7, [0.25, 0, 0], true)
    };

    // Actions. The body goes down for something on the floor and is up again soon after; the hand goes into
    // the pocket with the thing and comes back empty; and a throw is followed through.
    const wrench = t.props.find((p) => p.name === 'wrench'), right = F.hands.all[0], shoulder = () => F.pose.limbs['right upper arm'].at;
    const act = (n, each) => { let was = right.at.clone(), fast = 0; for (let i = 0; i < n; i++) { live(); t.updatePocketAnims(performance.now()); fast = Math.max(fast, right.at.distanceTo(was)); was = right.at.clone(); each(i); } return fast; };
    // The crate dropped just before is moved off, or it can lie on the wrench.
    t.props.find((p) => p.name === 'crate').body.setTranslation({ x: 0, y: 1.6, z: 0 }, true);
    const take = (y, pitch) => {
      put(1.4, 8.4, 0); l.pitch = pitch; for (let i = 0; i < 30; i++) live();
      const e = t.eyePos(), d = t.lookDir(), k = y ? 0.6 : (e.y - S.playerFigure.position.y - 0.05) / -d.y, at = e.clone().addScaledVector(d, k);
      wrench.body.setTranslation(at, true); wrench.body.setLinvel({ x: 0, y: 0, z: 0 }, true); wrench.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      wrench.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      return t.grabProp({ prop: wrench, point: at, dist: k }, 'touch', 1);
    };
    const head = () => F.pose.limbs.head.at.y, A = out.act = {};
    let h = take(0, -0.65), low = 9, lowAt = 0; const stood = head(); let eye = 0;
    A.dipFast = act(70, (i) => { if (head() < low) { low = head(); lowAt = i; } eye = Math.max(eye, Math.abs(S.camera.position.y - S.playerFigure.position.y - 1.65 - neckUp() - l.bobY)); });
    A.dip = stood - low; A.lowAt = lowAt; A.left = head() - low; A.eye = eye; A.caught = right.at.distanceTo(right.grip);
    h.depth = h.depthTarget = 0.45; l.pitch = -0.3; act(40, () => {});
    const clock = performance.now(); let now = clock; performance.now = () => now;
    t.pocketHeld(h); A.gone = 0; A.follow = 0;
    A.pocketFast = act(80, () => { now += 1000 / 60; if (right.hold) { A.follow = Math.max(A.follow, right.at.distanceTo(right.grip)); if (!wrench.group.visible) A.gone++; else { const k = F.pose.limbs['right thigh'].at; A.hip = right.at.distanceTo(k); A.small = wrench.group.scale.x; } } });
    A.empty = !right.hold && !right.grip && shoulder().y - right.at.y > 0.4;
    now += 2000; A.took = !!t.retrievePocket(1);
    act(60, () => { now += 1000 / 60; }); A.back = right.hold && right.at.distanceTo(right.grip) < 0.01;
    h = t.getHands()[1]; h.depth = h.depthTarget = 0.8; act(20, () => {}); 
    t.throwHeld({ strength: 0.8 }, h); let ahead = 0, straight = 0;
    A.throwFast = act(60, (i) => { if (i < 14) { ahead = Math.max(ahead, -right.at.z); straight = Math.max(straight, right.at.distanceTo(shoulder())); } });
    A.ahead = ahead; A.straight = straight; A.after = !right.thrown && shoulder().y - right.at.y > 0.4;

    // Turning on the spot: a small look moves no foot, a big one brings both round, and no footfall.
    put(0, 7.5, 0);
    const from = feet(), phase = l.bobPhase;
    l.yaw = 0.3; for (let i = 0; i < 60; i++) frame();
    out.glance = Math.max(...feet().map((f, k) => Math.hypot(f.x - from[k].x, f.z - from[k].z)));
    l.yaw = 2.2; for (let i = 0; i < 90; i++) frame();
    out.turned = F.steps.feet.map((f) => Math.abs(f.yaw - 2.2));
    out.quiet = l.bobPhase === phase;

    // The head is where the camera is, looking anywhere.
    out.head = [-1.45, -0.9, 0, 1.45].map((pitch) => {
      l.pitch = pitch; for (let i = 0; i < 90; i++) frame();
      const h = F.pose.limbs.head.at, g = S.playerFigure.position;
      return S.camera.position.distanceTo(h.clone().add(g));
    });

    // Seen only by the shadow cameras, and in one draw.
    const meshes = []; S.playerFigure.traverse((o) => { if (o.isMesh) meshes.push(o); });
    out.meshes = meshes.length;
    out.unseen = meshes.every((m) => !m.layers.test(S.camera.layers)) && !S.playerFigure.visible;
    out.finite = Array.from(F.character.geometry.attributes.position.array).every(Number.isFinite);

    // Let go of a mug straight below the eyes.
    l.pitch = -1.45; l.yaw = 0; frame();
    const mug = t.props.find((p) => p.name === 'mug');
    const e = t.eyePos();
    mug.body.setTranslation({ x: e.x, y: e.y - 0.5, z: e.z - 0.1 }, true); mug.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    t.syncPropMeshes();
    t.grabProp({ prop: mug, point: mug.group.position.clone(), dist: 0.5 }, 'pointer', 1);
    const px = l.x, pz = l.z; let top = 0;
    for (let i = 0; i < 40; i++) { frame(); t.updateHandDepth(1 / 60); t.stepPhysics(1 / 60, l.x, l.z); }
    t.releaseGrab(false);
    for (let i = 0; i < 150; i++) {
      frame(); t.stepPhysics(1 / 60, l.x, l.z);
      const v = mug.body.linvel(); top = Math.max(top, Math.hypot(v.x, v.z), v.y);
    }
    out.mug = { y: mug.body.translation().y - t.playerFeetWorld().y, top, moved: Math.hypot(l.x - px, l.z - pz) };
    return out;
  });

  for (const way of ['ahead', 'back', 'side', 'down', 'up']) {
    const w = r[way];
    assert.ok(w.falls >= 2 && w.landed.length >= w.falls - 1, `${way}: steps (${JSON.stringify(w)})`);
    assert.ok(w.slip < 1e-6, `${way}: planted feet stay put (${w.slip})`);
    assert.ok(w.late <= 1, `${way}: feet land on the footfall (${w.late} frames off)`);
    assert.ok(w.reach < 0.95, `${way}: feet stay under it (${w.reach})`);
    w.landed.slice(1).forEach((f, i) => assert.notEqual(f[0], w.landed[i][0], `${way}: left and right take turns`));
    assert.ok(w.rest.every((f) => !f.up), `${way}: both feet down once stopped`);
  }
  // Two treads: 11.7 and 23.3 cm below the deck, each met by a foot, mid-tread, at a careful pace.
  for (const way of ['down', 'up']) for (const y of [1.68 - 0.35 / 3, 1.68 - 0.7 / 3]) {
    assert.ok(r[way].landed.some((f) => Math.abs(f[2] - y) < 0.002), `${way}: a foot on the tread at ${y.toFixed(2)}`);
  }
  for (const [name, h] of Object.entries(r.hold)) {
    assert.ok(h.off < 0.02, `${name}: the hand stays on it (${h.off})`);
    assert.ok(h.eye < 1e-6, `${name}: the camera does not follow the body (${h.eye})`);
    assert.ok(h.leap < 0.12 && h.swings, `${name}: let go, the arm swings back without a jump (${h.leap})`);
  }
  assert.equal(r.hold.pair.hands, 2);
  assert.ok(r.hold.near.apart > 0.01 && r.hold.near.apart < 0.24, 'the bucket is held by its handle');
  assert.ok(r.hold.walk.apart > 0.1, `the side of the bucket is held at its rim (${r.hold.walk.apart})`);
  assert.ok(r.hold.near.crouch < 0.05 && r.hold.near.tip < 0.2, 'no stooping for what is close');
  assert.ok(r.hold.low.crouch > 0.15 && r.hold.low.thigh, 'it crouches for what is low, the other hand on its thigh');
  const A = r.act, said = JSON.stringify(A);
  assert.ok(A.dip > 0.3 && A.lowAt < 33 && A.left > 0.7 * A.dip && A.caught < 0.01, `down for it and up again ${said}`);
  assert.ok(A.eye < 1e-6, `first person does not dip ${said}`);
  const gaze = JSON.stringify(r.gaze), at = (p) => r.gaze.find((g) => g.p === p);
  assert.ok(Math.abs(at(0).up) < 1e-6 && at(0).ahead < 1e-6 && at(0).off < 0.001, `level, the camera is over the feet and at its eyes ${gaze}`);
  assert.ok(at(-0.7).off < 0.02 && at(-1.2).off < 0.08 && r.gaze.every((g) => g.off < 0.11), `and near them, however it looks ${gaze}`);
  assert.ok(at(-1.2).up < -0.15 && at(-1.2).up > -0.2 && at(-1.2).ahead > 0.06 && r.gaze.every((g) => g.ahead < 0.13), `down, it swings ahead and lower ${gaze}`);
  assert.ok(A.follow < 0.02 && A.gone <= 1 && A.empty, `into the pocket with it, and back empty ${said}`);
  assert.ok(A.hip < 0.2 && A.small < 0.4, `the pocket is on its hip ${said}`);
  assert.ok(A.took && A.back, `out of the pocket again ${said}`);
  assert.ok(A.ahead > 0.6 && A.straight > 0.55 && A.after, `throws are followed through ${said}`);
  assert.ok(A.dipFast < 0.3 && A.pocketFast < 0.12 && A.throwFast < 0.16, `no jumps ${said}`);
  const st = r.strides;
  assert.ok(st.slow > 0.45 && st.slow < 0.7 && st.back > 0.6 && st.back < 0.85 && st.side > 0.6 && st.side < 0.85, `shorter steps: ${JSON.stringify(st)}`);
  assert.ok(r.glance < 0.01, `a glance moves no foot (${r.glance})`);
  assert.ok(r.turned.every((a) => a < 0.4), `both feet come round (${r.turned})`);
  assert.ok(r.quiet, 'turning makes no footfall');
  assert.ok(r.head.every((d) => d < 0.4), `head at the camera (${r.head})`);
  assert.equal(r.meshes, 1); assert.ok(r.unseen, 'never seen by the player'); assert.ok(r.finite);
  assert.ok(r.mug.y > -0.02 && r.mug.y < 0.3 && r.mug.top < 2 && r.mug.moved < 0.01, `mug let go underfoot: ${JSON.stringify(r.mug)}`);
  assert.deepEqual(errors, []);
  console.log('[PASS] player figure', JSON.stringify({ down: r.down.landed, up: r.up.landed, head: r.head, mug: r.mug }));
} finally {
  await browser.close();
}
