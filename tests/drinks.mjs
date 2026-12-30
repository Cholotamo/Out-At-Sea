/**
 * Coffee and tea (docs/galley-design.md): powder in hot water colours it, in either order, in cold not until it is hot; two scoops
 * are stronger than one; it mixes by amount in any vessel and in a puddle, and none of the colour is lost on the way. The tins: one
 * scoop each time either is held to the mug, on the counter or in the other hand, dry or with water in it, and it is not knocked over.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser);
  const r = await page.evaluate(() => {
    const { t, step, place, stand, V } = window.game, out = {}, root = t.sceneState.boatRoot;
    const vessel = (n) => t.vessels.find((v) => v.prop.name === n), M = vessel('mug'), K = t.kettle, B = vessel('bucket');
    const world = (x, y, z) => root.localToWorld(new V(x, y, z)).toArray();
    const clear = () => { t.vessels.forEach((v) => { t.setLitres(v, 0); v.brim = v.slop = 0; v.powder.coffee = v.powder.tea = 0; }); t.puddles.forEach((p) => { p.wet = 0; }); step(2); };
    const dye = () => t.vessels.reduce((a, v) => a + v.litres * v.strength, 0) + t.puddles.reduce((a, p) => a + p.wet * (p.strength || 0), 0);
    const fill = (v, litres, heat) => { t.setLitres(v, litres); v.heat = heat; };
    stand(0.2, 3.1); place(M.prop, ...world(0.2, 1.5, 1.7)); step(60);

    // 1. Either order, cold, and warmed up after all.
    clear(); M.powder.coffee = 1; fill(M, 0.4, 1); step(30); const early = M.strength; step(600);
    out.brew = { early, full: M.strength, left: M.powder.coffee, color: M.color.slice() };
    clear(); fill(M, 0.4, 1); M.powder.coffee = 1; step(630); out.after = M.strength;
    clear(); fill(M, 0.4, 0.3); M.powder.coffee = 1; step(600); out.cold = [M.strength, M.powder.coffee]; M.heat = 1; step(600); out.warmed = M.strength;
    clear(); M.powder.coffee = 2; fill(M, 0.4, 1); step(900); out.two = M.strength;
    clear(); M.powder.tea = 1; fill(M, 0.4, 1); step(630); out.tea = { strength: M.strength, color: M.color.slice() };

    // 2. Coffee in the mug, tipped out over the bucket with water in it: weak, and all of it there.
    clear(); place(B.prop, ...world(0.2, 1.56, 1.2)); step(60); fill(B, 2, 0); M.powder.coffee = 1; fill(M, 0.4, 1); step(1200);
    const whole = dye(), strong = M.strength;
    M.prop.body.setTranslation(new V(...world(0.2, 2.3, 1.2)), true); M.prop.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
    for (let i = 0; i < 90; i++) { M.prop.body.setTranslation(new V(...world(0.2, 2.3, 1.2)), true); M.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); M.prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true); step(1); }
    out.bucket = { mug: M.litres, litres: B.litres, strength: B.strength, should: strong * 0.4 / 2.4, kept: dye() / whole };

    // 3. On the floor it is a puddle of coffee; dry powder tipped out is gone.
    clear(); place(B.prop, ...world(-1.4, 1.56, 3)); M.powder.coffee = 1; fill(M, 0.4, 1);
    place(M.prop, ...world(0.2, 1.5, 1.7)); step(630); place(M.prop, ...world(0.2, 1.9, 1.7)); M.prop.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true); step(90);
    out.puddle = t.puddles.filter((p) => p.wet > 0).map((p) => ({ strength: p.strength, color: p.color }));
    clear(); M.powder.tea = 1; place(M.prop, ...world(0.2, 1.9, 1.7)); M.prop.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true); step(60); out.dry = M.powder.tea;
    return out;
  });
  const near = (a, b, by) => Math.abs(a - b) <= by;
  assert.ok(r.brew.early > 0 && r.brew.early < r.brew.full * 0.4 && near(r.brew.full, 1.1, 0.02) && r.brew.left === 0 && near(r.after, r.brew.full, 0.02), `hot water and powder, either order ${JSON.stringify([r.brew, r.after])}`);
  assert.ok(r.cold[0] === 0 && r.cold[1] === 1 && near(r.warmed, 1.1, 0.02), `cold makes nothing until it is hot ${JSON.stringify([r.cold, r.warmed])}`);
  assert.ok(near(r.two, 2.2, 0.04) && near(r.tea.strength, 1.2, 0.02) && r.tea.color[0] > 3 * r.brew.color[0], `two scoops, and tea ${JSON.stringify([r.two, r.tea])}`);
  console.log('[PASS] Powder and hot water make coffee or tea in either order, cold water none, two scoops a stronger one');
  assert.ok(r.bucket.mug === 0 && near(r.bucket.litres, 2.4, 0.01) && near(r.bucket.strength, r.bucket.should, 0.01) && near(r.bucket.kept, 1, 0.01), `into the bucket ${JSON.stringify(r.bucket)}`);
  assert.ok(r.puddle.length && r.puddle.every((p) => near(p.strength, 1.1, 0.03) && near(p.color[0], 0.12, 0.001)) && r.dry === 0, `on the floor ${JSON.stringify([r.puddle, r.dry])}`);
  console.log('[PASS] It mixes by amount in the bucket, and spills as coffee');

  // 4. The tins, in either hand, over the mug where it starts and in the other hand.
  const s = await page.evaluate(() => {
    const { t, step, stand, take, lookAt, drop, V } = window.game, M = t.vessels.find((v) => v.prop.name === 'mug'), out = [];
    const up = (p) => new V(0, 1, 0).applyQuaternion(p.group.quaternion).y;
    const aim = (h) => { const p = M.prop.body.translation(), at = { x: p.x, y: p.y + 0.1, z: p.z }; lookAt(at); const e = t.eyePos(); t.setHeldDepthTarget(Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z), h); };
    for (const tin of t.tins) for (const side of [1, -1]) for (const litres of [0, 0.35]) {
      drop(); t.vessels.forEach((v) => { t.setLitres(v, 0); v.powder.coffee = v.powder.tea = 0; }); [M.prop, ...t.tins.map((q) => q.prop)].forEach((p) => t.respawnProp(p)); step(40);
      t.setLitres(M, litres); stand(-1.1, -1.42); const was = { ...M.prop.body.translation() };
      const h = take(tin.prop, tin.prop.body.translation(), side), k = tin.spec.powder, o = { tin: tin.spec.name, side, litres }; t.setHeldDepthTarget(0.55); step(40);
      o.before = M.powder[k]; for (let i = 0; i < 200; i++) { aim(); step(1); } o.one = M.powder[k]; o.lid = tin.lean;
      t.player.yaw += 1.2; step(60); for (let i = 0; i < 200; i++) { aim(); step(1); } o.two = M.powder[k];
      const now = M.prop.body.translation(); o.moved = Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z); o.up = up(M.prop); out.push(o);
    }
    // The mug in the other hand.
    const both = [1, -1].map((side) => {
      drop(); t.vessels.forEach((v) => { t.setLitres(v, 0); v.powder.coffee = v.powder.tea = 0; }); [M.prop, t.tins[0].prop].forEach((p) => t.respawnProp(p)); step(40); stand(-1.1, -1.42);
      take(M.prop, M.prop.body.translation(), -side); t.setHeldDepthTarget(0.5); step(30); take(t.tins[0].prop, t.tins[0].prop.body.translation(), side); t.setHeldDepthTarget(0.5); step(30);
      t.player.yaw += 1.5; t.player.pitch = -0.2; step(60); const o = { apart: M.powder.coffee };
      const hold = t.holdForProp(t.tins[0].prop); for (let i = 0; i < 300; i++) { hold.offsetLat = Math.max(-0.5, Math.min(0.5, hold.offsetLat - side * 0.005)); step(1); }
      o.one = M.powder.coffee; o.up = up(M.prop); o.held = !!t.holdForProp(M.prop) && !!t.holdForProp(t.tins[0].prop); return o;
    });
    drop(); return { out, both };
  });
  assert.ok(s.out.every((o) => o.before === 0 && near(o.one, 1, 0.01) && near(o.two, 2, 0.01) && o.lid < 0.05 && o.moved < 0.05 && o.up > 0.98), `a scoop each time ${JSON.stringify(s.out)}`);
  console.log('[PASS] One scoop each time a tin comes to the mug, in either hand');
  assert.ok(s.both.every((o) => o.one > 0.99 && o.one < 1.01 && o.up > 0.9 && o.held), `the mug in the other hand ${JSON.stringify(s.both)}`);
  console.log('[PASS] And with the mug in the other hand');
  assert.deepEqual(errors, []);
  console.log('ALL DRINK CHECKS PASSED!');
} finally { await browser.close(); }
