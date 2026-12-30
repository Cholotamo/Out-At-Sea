/**
 * Merged shadows and the ?perf=1 readout.
 *  - what casts a shadow never moves away from its merged shadow
 *  - few shadow draws, and lantern sides out of view are skipped
 *  - a side coming into view is drawn that same frame (nothing pops in)
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { viewport: { width: 900, height: 415 } });

  const r = await page.evaluate(() => {
    const { t, step, stand } = window.game, S = t.sceneState, R = S.renderer, out = {};
    const NO_SHADOW = 2, SHADOW_ONLY = 4;   // layer masks
    const top = (o) => { while (o.parent && o.parent !== S.scene) o = o.parent; return o; };
    const all = [];
    S.scene.traverse((o) => { if (o.isMesh) all.push(o); });

    // Every shadow block rides on the boat, on the swinging stove or on one interactable.
    const blocks = all.filter((o) => o.name === 'shadow block');
    out.boatBlocks = blocks.filter((o) => o.parent === S.boatRoot).length;
    out.ownBlocks = blocks.filter((o) => o.parent !== S.boatRoot && o.parent !== t.stove.group).map((o) => o.parent.children[0].userData.prop.name).sort();
    out.stove = blocks.filter((o) => o.parent === t.stove.group).length;
    out.unseen = blocks.every((o) => o.layers.mask === SHADOW_ONLY);
    // What still casts for itself on the boat: only the flag, or hidden parts.
    out.loose = all.filter((o) => top(o) === S.boatRoot && (o.layers.mask & 5) && o.name !== 'shadow block' &&
      o.parent !== S.flagGroup && o.visible).length;
    out.flag = S.flagGroup.children.filter((o) => o.layers.mask & 1).length;
    const pillow = all.filter((o) => o.userData.prop && o.userData.prop.name === 'pillow');
    out.pillow = pillow.length === 1 && (pillow[0].layers.mask & 1) === 1;

    // Merged parts never move against what carries their shadow, however they are used.
    const merged = all.filter((o) => o.layers.mask === NO_SHADOW && o.name !== 'shadow block' &&
      (top(o) === S.boatRoot || top(o) === t.stove.group || o.userData.prop));
    out.merged = merged.length;
    const place = (o) => {
      const base = top(o); base.updateMatrixWorld(true);
      return base.matrixWorld.clone().invert().multiply(o.matrixWorld).elements.slice();
    };
    const before = merged.map(place);
    t.setSeaCalm(false);
    const shove = (i) => {
      t.props.concat(t.constrained).forEach((p) => {
        p.body.wakeUp();
        p.body.applyImpulse({ x: Math.sin(i) * p.mass * 2, y: p.mass, z: Math.cos(i) * p.mass * 2 }, true);
      });
    };
    for (let i = 0; i < 300; i++) {
      if (i % 60 === 0) shove(i);
      step();
    }
    out.moved = 0;
    merged.forEach((o, i) => {
      if (place(o).some((v, k) => Math.abs(v - before[i][k]) > 1e-4)) out.moved++;
    });
    t.setSeaCalm(true);
    t.respawnProp(t.lantern.prop);

    // Draw counts, by pass.
    const orig = R.render;
    let calls = 0, sides = [], shadows = false;
    R.render = (s, c) => {
      orig.call(R, s, c); if (c === S.camera) shadows = false;   // they come first in a frame
      if (shadows) { calls += R.info.render.calls; const k = S.lampCams.indexOf(c); if (k >= 0) sides.push(k); }
    };
    window.game.drawing = true;
    const look = (x, z, yaw, pitch) => {
      calls = 0; sides = []; shadows = true;
      stand(x, z, yaw, pitch);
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

  assert.deepEqual(r.ownBlocks, ['bottom drawer', 'bucket', 'cabin door', 'can', 'chair', 'compass', 'crate', 'fore hatch', 'lantern', 'lighter',
    'middle drawer', 'mug', 'notebook', 'oil bottle', 'pen', 'stove wheel', 'top drawer', 'wrench']);
  assert.equal(r.stove, 1);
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

  // In real time from here: how it is played.
  const plain = await (await browser.newContext({ viewport: { width: 900, height: 415 } })).newPage(), pageUrl = page.url().split('?')[0];
  plain.on('pageerror', (e) => errors.push(e.message));
  await plain.goto(pageUrl);
  await plain.waitForTimeout(800);
  assert.equal(await plain.locator('#perfReadout').count(), 0, 'no readout in normal play');
  await plain.goto(pageUrl + '?perf=1');
  await plain.waitForFunction(() => /fps/.test((document.getElementById('perfReadout') || {}).textContent || ''));
  assert.match(await plain.locator('#perfReadout').textContent(), /^\d+ fps +longest \d+ ms\nwork [\d.]+ ms +draws \d+\nshadows \d of 5$/);
  assert.deepEqual(errors, []);
  console.log('[PASS] ?perf=1 shows the readout; normal play does not');
  console.log('\nALL SHADOW CHECKS PASSED!');
} finally {
  await browser.close();
}
