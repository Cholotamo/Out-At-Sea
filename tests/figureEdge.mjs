/**
 * Edge cases of the player's figure and the hip pocket: odd places, moments and frame rates. In each, nothing
 * jumps or goes missing, hands are on what they hold, legs do not stretch and free arms stay out of walls.
 * Clocks are stepped by hand, so every run is the same. Four pages at once keep it short.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(process.env.EDGE_PAGE || path.join(root, 'index.html')).href;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

/** Runs in the page: `edge(name)` plays one case and returns what went on. `rough`: with `?roughwaves=1`. */
function setup(rough) {
  const t = window.__littleTugTest, l = t.player, S = t.sceneState, F = l.figure, L = F.pose.limbs, T = S.camera.position.constructor;
  const V = (x, y, z) => new T(x, y, z), D = 1 / 60;
  let dt = D, m, was;
  const live = () => {
    window.__tick(dt * 1000);
    const x = l.x, z = l.z;
    t.updatePlayer(dt); t.updateHandDepth(dt); t.updatePocketAnims(performance.now()); t.stepPhysics(dt, x, z);
    t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updatePlayerFigure(dt);
  };
  const inWall = (p) => {
    const at = S.boat.worldToLocal(p.clone().add(S.playerFigure.position)).multiply(S.boat.scale);
    return Math.max(0, ...t.colliders.filter((c) => !c.low).map((c) => Math.min(at.x - c.minX, c.maxX - at.x, at.z - c.minZ, c.maxZ - at.z)));
  };
  const run = (n, each) => {
    for (let i = 0; i < n; i++) {
      if (each) each(i);
      live();
      F.hands.all.forEach((h, k) => {
        const side = k ? 'left ' : 'right ';
        if (!(h.at.length() < 9)) m.lost++;
        if (h.hold && h.since > 0.65) m.off = Math.max(m.off, h.at.distanceTo(h.grip));
        if (was[k]) m.hand = Math.max(m.hand, h.at.distanceTo(was[k]) / dt);
        was[k] = h.at.clone();
        m.leg = Math.max(m.leg, L[side + 'shin'].long);
        if (!h.hold) m.wall = Math.max(m.wall, inWall(h.at), inWall(L[side + 'forearm'].at));
        const a = t.getPocketAnims()[h.side];
        if (a && a.shownP > 0.9) m.hip = Math.max(m.hip, h.at.distanceTo(L[side + 'thigh'].at));
      });
      m.eye = Math.max(m.eye, L.head.at.y);
    }
  };
  const prop = (name) => t.props.find((p) => p.name === name), joint = (name) => t.constrained.find((p) => p.name === name);
  const joy = (x, z) => { Object.assign(t.input.joyVec, { x, z, mag: Math.hypot(x, z) }); };
  const go = (x, z, yaw, pitch) => { Object.assign(l, { x, z, yaw, pitch, vx: 0, vz: 0, bobAmp: 0 }); for (let i = 0; i < 40; i++) live(); };
  const take = (name, d, side = 1) => {
    const q = prop(name), at = t.eyePos().addScaledVector(t.lookDir(), d), still = { x: 0, y: 0, z: 0 };
    const from = q.body.translation(), by = V(at.x - from.x, at.y - from.y, at.z - from.z);
    (q.pieces || [q]).forEach((p) => {   // the pillow is several pieces
      const b = p.body, was = b.translation();
      b.setTranslation(by.clone().add(was), true); b.setLinvel(still, true); b.setAngvel(still, true);
      if (!q.pieces) b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    });
    t.syncPropMeshes();
    const h = t.grabProp({ prop: q, point: name === 'bucket' ? at.clone().add(V(0, 0.4, 0)) : at, dist: d }, 'touch', side);
    h.depth = h.depthTarget = d;
    for (let i = 0; i < 45; i++) live();
    return h;
  };
  const jointGrab = (q, local) => {
    const point = q.group.localToWorld(V(...local));
    return t.grabProp({ prop: q, point, dist: point.distanceTo(t.eyePos()) }, 'touch', 1);
  };
  const cases = {
    'pocketing while crouched for the bucket': () => { go(1.4, 8.4, 0, -0.95); take('bucket', 1.15, -1); const h = take('wrench', 0.45); run(10); t.pocketHeld(h); run(40); },
    'pocketing while walking': () => { go(1.4, 9, 0, -0.3); const h = take('wrench', 0.45); joy(0, 1); run(20); t.pocketHeld(h); run(40); },
    'pocketing while spinning': () => { go(1.4, 8.4, 0, -0.3); const h = take('wrench', 0.45), spin = () => { l.yaw += 0.15; }; run(10, spin); t.pocketHeld(h); run(40, spin); },
    'pocketing while looking up': () => { go(1.4, 8.4, 0, 1.3); const h = take('wrench', 0.45); run(5); t.pocketHeld(h); run(40); },
    'both pockets at once, and out again': () => {
      go(1.4, 8.4, 0, -0.3); const a = take('wrench', 0.45, 1), b = take('mug', 0.45, -1);
      t.pocketHeld(a); t.pocketHeld(b); run(40); m.pockets = Object.values(t.getPockets()).filter(Boolean).length;
      t.retrievePocket(1); t.retrievePocket(-1); run(60); m.held = t.holdList().length;
    },
    'switching hands on the way into the pocket': () => { go(1.4, 8.4, 0, -0.3); t.pocketHeld(take('wrench', 0.45)); run(3); t.setActiveHand(-1); run(50); m.pockets = Object.values(t.getPockets()).filter(Boolean).length; },
    'turning back almost in the pocket': () => {
      m.back = [];
      [['wall', 1.74, 2.2, 0], ['bunk', 1, -1.5, 0], ['table', 0.2, 0.4, 3.14], ['rail', 2.9, 6, 0], ['doorway', -0.93, 3.4, 3.14]].forEach(([where, x, z, yaw]) => [1, -1].forEach((side) => {
        t.holdList().forEach((h) => t.releaseGrab(false, h)); t.props.forEach((p) => t.respawnProp(p)); t.setActiveHand(side);
        go(x, z, yaw, -0.3); was = [];
        const h = take('wrench', 0.4, side), least = t.reachLimits.depthMin;
        t.setHeldDepthTarget(least, 'wheel', performance.now(), h); run(20);
        t.setHeldDepthTarget(least - 0.5, 'wheel', performance.now(), h); run(11);
        const a = t.getPocketAnims()[side], deep = a ? a.shownP : 0;
        t.setHeldDepthTarget(least + 0.62, 'wheel', performance.now(), h); run(60);
        const at = h.prop.body.translation();
        m.back.push({ where, side, deep, kept: t.holdList().includes(h), far: V(at.x, at.y, at.z).distanceTo(t.eyePos()), size: h.prop.group.scale.x });
      }));
    },
    // The pocket goes by the figure's hips, and those by the player's feet, which the boat carries about: the thing keeps to
    // the player, not to the sea, but for the little the hips sway. Played by the game's own frame loop, for it has to be placed again after the boat has moved (`lag`).
    'held halfway into the pocket in the normal swell': () => {
      t.setSeaCalm(false); go(2.6, 9, 0, -0.3);
      const h = take('wrench', 0.45), least = t.reachLimits.depthMin;
      t.setHeldDepthTarget(least, 'wheel', performance.now(), h); run(20);
      t.setHeldDepthTarget(least - 0.3, 'pinch', performance.now(), h); run(40);
      const span = () => { const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9); return { add: (p) => { lo.min(p); hi.max(p); }, size: () => hi.distanceTo(lo) }; };
      const feet = span(), thing = span();
      m.halfway = 0; m.follow = 0; m.lag = 0;
      S.renderer.render = () => {};   // nothing to look at
      for (let i = 0; i < 480; i++) {
        window.__tick(1000 / 60); window.__frame();
        const a = t.getPocketAnims()[1], at = t.playerFeetWorld();
        if (a && a.shownP > 0.4 && a.shownP < 0.7) m.halfway++;
        feet.add(at); thing.add(h.prop.group.localToWorld(h.local.clone()).sub(at));
        const shown = h.prop.group.position.clone();
        t.poseActivePocketAnims(); m.lag = Math.max(m.lag, shown.distanceTo(h.prop.group.position));
        m.follow = Math.max(m.follow, F.hands.all[0].at.distanceTo(F.hands.all[0].grip));
      }
      m.feet = feet.size(); m.drift = thing.size();
    },
    'beside every wall': () => {
      [[1.74, 2.2], [-0.93, 3.4], [2.63, -0.8], [-2.67, 1.6], [-1.1, 3.4], [1.22, 3.39], [1.22, 4.42], [0.16, 3.43]].forEach(([x, z]) => {
        go(x, z, 0, -0.2); was = []; run(60, () => { l.yaw += 0.1; });
      });
    },
    'walking along walls': () => { [[1.74, 2.4, 0], [2.63, 2.4, 0], [-2.63, 2.4, 0], [0.6, 3.42, 1.57]].forEach(([x, z, yaw]) => { joy(0, 0); go(x, z, yaw, 0); was = []; joy(0, 1); run(70); }); },
    'turning right about at full speed': () => { go(1.4, 9, 0, 0); run(240, (i) => { if (i % 40 === 0) { const a = i / 40; joy(a % 3 === 1 ? 1 : 0, a % 2 ? -1 : 1); } }); },
    'the bucket up and down the steps': () => { go(-0.93, 3.6, 0, -0.5); take('bucket', 0.8); joy(0, 1); run(70); joy(0, -1); run(110); m.held = t.holdList().length; },
    'the normal swell': () => { t.setSeaCalm(false); go(1.4, 8.4, 0, -0.4); take('bucket', 0.8); run(360, (i) => { if (i % 120 === 0) joy(i % 240 ? 0.5 : 0, 0.5); if (i % 120 === 60) joy(0, 0); }); m.held = t.holdList().length; },
    'few and uneven frames': () => { go(1.4, 9, 0, -0.4); const h = take('bucket', 0.8); joy(0, 1); run(50, (i) => { dt = i % 7 === 0 ? 0.05 : 1 / 120; }); dt = 0.05; run(20); joy(0, 0); t.throwHeld({ strength: 1 }, h); run(20); },
    'taking something else right after a throw': () => {
      go(1.4, 8.4, 0, -0.3); t.throwHeld({ strength: 0.9 }, take('mug', 0.6)); run(6);
      const q = prop('wrench'), at = t.eyePos().addScaledVector(t.lookDir(), 0.9); q.body.setTranslation(at, true); q.body.setLinvel({ x: 0, y: 0, z: 0 }, true); t.syncPropMeshes();
      t.grabProp({ prop: q, point: at, dist: 0.9 }, 'touch', 1); run(60);
    },
    'a throw while turning': () => { go(1.4, 8.4, 0, -0.2); t.throwHeld({ strength: 0.9 }, take('mug', 0.6)); run(60, () => { l.yaw += 0.12; }); },
    'a held thing put back where it belongs': () => { go(1.4, 8.4, 0, -0.3); take('bucket', 0.8); run(5); t.respawnProp(prop('bucket')); run(60); m.held = t.holdList().length; },
    'the crate in both hands, thrown': () => { go(1.4, 8.4, 0, -0.3); const h = take('crate', 0.8); run(40); m.hands = F.hands.all.filter((a) => a.hold).length; t.throwHeld({ strength: 0.9 }, h); run(60); },
    'the chair and the pillow': () => {
      m.held = 0; m.up = [];
      ['chair', 'pillow'].forEach((name) => {
        go(1.4, 8.4, 0, -0.4); was = []; const h = take(name, 0.9); run(30); m.held += t.holdList().length;
        t.releaseGrab(false, h); run(60); m.up.push(L.head.at.y);   // the chair stands on the deck, so it is only let go
      });
    },
    'the lantern, in and out of a crouch': () => { go(1.4, 8.4, 0, -0.3); take('lantern', 0.7); run(120, (i) => { l.pitch = -0.3 - 0.8 * Math.sin(i / 19) ** 2; }); },
    'the door held, and flung': () => {
      go(-0.7, 4.9, 0, -0.2); const q = joint('cabin door'); let h = jointGrab(q, [0.7, -0.05, 0.08]); m.near = !!h; run(80);
      t.throwHeld({ strength: 0.9 }, h); run(60);
    },
    // Backing off, the player may keep it from further than an arm is long: the arm strains towards it.
    'the door held from too far': () => { go(-0.7, 4.9, 0, -0.2); jointGrab(joint('cabin door'), [0.7, -0.05, 0.08]); joy(0, -1); run(50); joy(0, 0); run(30); m.strained = Math.max(L['right forearm'].long); m.off = 0; },
  };
  window.edge = (name) => {
    m = { lost: 0, off: 0, hand: 0, leg: 0, wall: 0, hip: 0, eye: 0 }; was = []; dt = D;
    t.setSeaCalm(!rough); joy(0, 0);
    if (rough) for (let i = 0; i < 12000 && Math.abs(S.boatRoot.rotation.z) < 0.065; i++) { t.stepPhysics(D, l.x, l.z); t.syncBoatVisual(); }   // well over
    m.roll = Math.abs(S.boatRoot.rotation.z);
    try { cases[name](); } catch (e) { m.failed = String(e.stack).slice(0, 300); }
    return m;
  };
  return Object.keys(cases);
}

try {
  const errors = [], results = {}, left = [];
  let names = null;
  const fresh = async (rough) => {
    const page = await browser.newPage({ viewport: { width: 300, height: 150 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = (frame) => { window.__frame = frame; return 0; };
      let now = 1000; window.__tick = (ms) => { now += ms; }; performance.now = () => now;
    });
    await page.goto(pageUrl + '?test=1' + (rough ? '&roughwaves=1' : ''));
    await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
    await page.evaluate(() => window.__littleTugTest.startPlay(false));
    return { page, all: await page.evaluate(setup, !!rough) };
  };
  const first = await fresh();
  const ROUGH = ['pocketing while walking', 'both pockets at once, and out again', 'turning back almost in the pocket',
    'turning right about at full speed', 'the bucket up and down the steps', 'taking something else right after a throw',
    'the crate in both hands, thrown', 'the chair and the pillow', 'the door held, and flung'];
  ROUGH.forEach((n) => assert.ok(first.all.includes(n), n));
  names = [...first.all, ...ROUGH.map((n) => n + ' (rough waves)')]; left.push(...names); await first.page.close();
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (left.length) {
      const name = left.shift(), rough = name.endsWith(' (rough waves)'), { page } = await fresh(rough);   // each case on a boat of its own
      results[name] = await page.evaluate((n) => window.edge(n), name.replace(' (rough waves)', ''));
      await page.close();
    }
  }));
  if (process.env.EDGE_SHOW) names.forEach((n) => console.log(n.padEnd(44), JSON.stringify(results[n], (k, v) => typeof v === 'number' ? +v.toFixed(2) : v)));
  assert.deepEqual(errors, []);
  for (const name of names) {
    const r = results[name], said = `${name}: ${JSON.stringify(r)}`;
    assert.ok(!r.failed, said);
    assert.equal(r.lost, 0, `hands are somewhere, ${said}`);
    assert.ok(r.off < 0.02, `hands are on what they hold, ${said}`);
    assert.ok(r.hand < 20, `hands do not jump, ${said}`);
    assert.ok(r.leg < 1.21, `legs do not stretch, ${said}`);
    assert.ok(r.wall < 0.02, `free arms and elbows stay out of walls, ${said}`);
    assert.ok(r.hip < 0.27, `the pocket is on the hip, ${said}`);
    assert.ok(r.eye < 1.75, `no taller than it is, ${said}`);
  }
  const r = (n) => { assert.ok(results[n], n); return results[n]; };
  assert.equal(r('both pockets at once, and out again').pockets, 2);
  assert.equal(r('both pockets at once, and out again').held, 2);
  assert.equal(r('switching hands on the way into the pocket').pockets, 1);
  assert.equal(r('the bucket up and down the steps').held, 1);
  assert.equal(r('the normal swell').held, 1);
  const sway = r('held halfway into the pocket in the normal swell');
  assert.equal(sway.halfway, 480, 'it waits halfway');
  assert.ok(sway.feet > 0.1, `the boat carries the player about (${sway.feet})`);
  assert.ok(sway.drift < 0.03 && sway.follow < 0.001 && sway.lag < 0.002, `it keeps to the player, not a frame late, and the hand to it (${JSON.stringify(sway)})`);
  assert.equal(r('a held thing put back where it belongs').held, 0);
  assert.equal(r('the crate in both hands, thrown').hands, 2);
  assert.equal(r('the chair and the pillow').held, 2);
  assert.ok(r('the chair and the pillow').up.every((y) => y > 1.4), 'upright again');
  assert.ok(r('the door held, and flung').near);
  assert.ok(r('the door held from too far').strained <= 1.76);
  ROUGH.forEach((n) => assert.ok(r(n + ' (rough waves)').roll > 0.06, `${n}: the boat is well over`));
  assert.equal(r('both pockets at once, and out again (rough waves)').held, 2);
  assert.equal(r('the bucket up and down the steps (rough waves)').held, 1);
  assert.equal(r('the crate in both hands, thrown (rough waves)').hands, 2);
  assert.equal(r('the chair and the pillow (rough waves)').held, 2);
  [...r('turning back almost in the pocket').back, ...r('turning back almost in the pocket (rough waves)').back].forEach((b) => {
    assert.ok(b.deep > 0.7 && b.kept && b.far < 0.9 && b.size > 0.99, `back in the hand, whole: ${JSON.stringify(b)}`);
  });
  console.log(`[PASS] ${names.length} edge cases of the player's figure and the pocket`);
} finally {
  await browser.close();
}
