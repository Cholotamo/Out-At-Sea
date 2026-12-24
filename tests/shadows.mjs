/**
 * Merged shadows and the ?perf=1 readout.
 *  - what casts a shadow never moves away from its merged shadow
 *  - few shadow draws, and lantern sides out of view are skipped
 *  - a side coming into view is drawn that same frame (nothing pops in)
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
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Frames are run by hand, so every check sees the same thing each time.
  await page.addInitScript(() => {
    if (location.search.includes('test=1')) window.requestAnimationFrame = () => 0;
  });
  await page.goto(pageUrl + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());

  const r = await page.evaluate(() => {
    const t = window.__littleTugTest, S = t.sceneState, R = S.renderer, l = t.player, out = {};
    const NO_SHADOW = 2, SHADOW_ONLY = 4;   // layer masks
    const top = (o) => { while (o.parent && o.parent !== S.scene) o = o.parent; return o; };
    const all = [];
    S.scene.traverse((o) => { if (o.isMesh) all.push(o); });

    // Every shadow block rides on the boat or on one interactable.
    const blocks = all.filter((o) => o.name === 'shadow block');
    out.boatBlocks = blocks.filter((o) => o.parent === S.boatRoot).length;
    out.ownBlocks = blocks.filter((o) => o.parent !== S.boatRoot).map((o) => o.parent.children[0].userData.prop.name).sort();
    out.unseen = blocks.every((o) => o.layers.mask === SHADOW_ONLY);
    // What still casts for itself on the boat: only the flag, or hidden parts.
    out.loose = all.filter((o) => top(o) === S.boatRoot && (o.layers.mask & 5) && o.name !== 'shadow block' &&
      o.parent !== S.flagGroup && o.visible).length;
    out.flag = S.flagGroup.children.filter((o) => o.layers.mask & 1).length;
    const pillow = all.filter((o) => o.userData.prop && o.userData.prop.name === 'pillow');
    out.pillow = pillow.length === 1 && (pillow[0].layers.mask & 1) === 1;

    // Merged parts never move against what carries their shadow, however they are used.
    const merged = all.filter((o) => o.layers.mask === NO_SHADOW && o.name !== 'shadow block' &&
      (top(o) === S.boatRoot || o.userData.prop));
    out.merged = merged.length;
    const place = (o) => {
      const base = top(o); base.updateMatrixWorld(true);
      return base.matrixWorld.clone().invert().multiply(o.matrixWorld).elements.slice();
    };
    const before = merged.map(place);
    t.startPlay(false); t.setSeaCalm(false);
    const shove = (i) => {
      t.props.concat(t.constrained).forEach((p) => {
        p.body.wakeUp();
        p.body.applyImpulse({ x: Math.sin(i) * p.mass * 2, y: p.mass, z: Math.cos(i) * p.mass * 2 }, true);
      });
    };
    for (let i = 0; i < 300; i++) {
      if (i % 60 === 0) shove(i);
      t.stepPhysics(1 / 60, l.x, l.z); t.syncBoatVisual(); t.syncPropMeshes();
    }
    out.moved = 0;
    merged.forEach((o, i) => {
      if (place(o).some((v, k) => Math.abs(v - before[i][k]) > 1e-4)) out.moved++;
    });
    t.setSeaCalm(true);
    t.respawnProp(t.lantern.prop);

    // Draw counts, by pass.
    const orig = R.render.bind(R);
    let calls = 0, sides = [];
    R.render = (s, c) => { orig(s, c); calls += R.info.render.calls; const k = S.lampCams.indexOf(c); if (k >= 0) sides.push(k); };
    const look = (x, z, yaw, pitch) => {
      Object.assign(l, { x, z, yaw, pitch });
      t.updatePlayer(0); t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updateLampLight();
      calls = 0; sides = [];
      t.renderShadowMap();
      return { calls, sides: sides.slice().sort() };
    };
    look(-0.6, -1.7, -2.45, -0.35);
    out.cabin = look(-0.6, -1.7, -2.45, -0.35);
    out.out = [0, 1, 2].map(() => look(1.3, 8, 3.1, 0));     // on deck, lantern behind
    out.turn = look(1.3, 8, 0.1, -0.1);                      // turned round in one frame
    out.after = look(1.3, 8, 0.1, -0.1);
    S.lampRT.setSize(3, 2);                                  // as when quality steps: all wiped
    out.wiped = look(-0.6, -1.7, -2.45, -0.35);
    R.render = orig;
    return out;
  });
  console.log(JSON.stringify(r));
  assert.deepEqual(errors, []);

  const figure = r.ownBlocks.filter((n) => n.startsWith('figure '));
  assert.equal(figure.length, 13, 'each of the figure\'s limbs casts its own shadow');
  assert.deepEqual(r.ownBlocks.filter((n) => !n.startsWith('figure ')), ['bucket', 'cabin door', 'can', 'chair', 'crate', 'fore hatch', 'lantern', 'mug', 'wrench']);
  assert.ok(r.unseen && r.boatBlocks > 3 && r.boatBlocks < 40, `boat blocks ${r.boatBlocks}`);
  assert.equal(r.loose, 0, 'every fixed part shares the merged shadow');
  assert.ok(r.flag > 0 && r.pillow, 'the waving flag and bending pillow keep their own shadow');
  console.log(`[PASS] ${r.merged} parts share ${r.boatBlocks + r.ownBlocks.length} shadow shapes; flag and pillow keep their own`);
  assert.equal(r.moved, 0, 'a part moved away from its merged shadow: see render/shadowCasters.js');
  console.log('[PASS] Rough sea, shoved doors and thrown things: no part leaves its shadow behind');

  assert.ok(r.cabin.calls < 200, `cabin shadow draws ${r.cabin.calls}`);
  assert.deepEqual(r.out.map((o) => o.sides.length), [0, 0, 0], 'nothing lit by the lantern is in view');
  assert.ok(r.turn.sides.length > 1, 'all sides in view are drawn at once');
  assert.equal(r.after.sides.length, 1, 'far away they then take turns');
  assert.deepEqual(r.wiped.sides, r.cabin.sides, 'a wiped map is redrawn whole');
  console.log(`[PASS] ${r.cabin.calls} shadow draws in the cabin; sides out of view skipped, and back the frame you turn`);

  await page.goto(pageUrl);
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#perfReadout').count(), 0, 'no readout in normal play');
  await page.goto(pageUrl + '?perf=1');
  await page.waitForFunction(() => /fps/.test((document.getElementById('perfReadout') || {}).textContent || ''));
  assert.match(await page.locator('#perfReadout').textContent(), /^\d+ fps +longest \d+ ms\nwork [\d.]+ ms +draws \d+\nshadows \d of 5$/);
  assert.deepEqual(errors, []);
  console.log('[PASS] ?perf=1 shows the readout; normal play does not');
  console.log('\nALL SHADOW CHECKS PASSED!');
} finally {
  await browser.close();
}
