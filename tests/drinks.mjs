/**
 * Coffee and tea (docs/galley-design.md): powder in hot water colours it, in either order, in cold not until it is hot; two scoops
 * are stronger than one; it mixes by amount in any vessel and in a puddle, and none of the colour is lost on the way. The tins: one
 * scoop each time either is held to the mug, on the counter or in the other hand, dry or with water in it, and it is not knocked over.
 * Drinking: the mug pulled right in and the look turned up, faster the further up; nothing level, held out, or walking; none spilled.
 * The sound: one for each scoop, once it is falling, the same dry or wet; none while the tin only waits there.
 * Edge cases (docs/stress-cases.md, S26 on): a tin pulled across the mug or set down beside it; kettle and tin leave the mug at the mouth alone; the lid shuts
 * softly; powder stays out of the pocket, falls from mug to bucket, and runs over with the water; a hard landing throws powder out,
 * a short drop does not; with the head well back no last mouthful stays; quick looks and turns
 * spill nothing at the mouth; a mug warms on the stove's ring; what is drunk counts by the amount.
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
      const hold = t.holdForProp(t.tins[0].prop); for (let i = 0; i < 300; i++) { if (!t.tins[0].tipping && !t.tins[0].given) hold.offsetLat = Math.max(-0.5, Math.min(0.5, hold.offsetLat - side * 0.005)); step(1); }
      o.one = M.powder.coffee; o.up = up(M.prop); o.held = !!t.holdForProp(M.prop) && !!t.holdForProp(t.tins[0].prop); return o;
    });
    drop(); return { out, both };
  });
  assert.ok(s.out.every((o) => o.before === 0 && near(o.one, 1, 0.01) && near(o.two, 2, 0.01) && o.lid < 0.05 && o.moved < 0.05 && o.up > 0.98), `a scoop each time ${JSON.stringify(s.out)}`);
  console.log('[PASS] One scoop each time a tin comes to the mug, in either hand');
  assert.ok(s.both.every((o) => o.one > 0.99 && o.one < 1.01 && o.up > 0.9 && o.held), `the mug in the other hand ${JSON.stringify(s.both)}`);
  console.log('[PASS] And with the mug in the other hand');

  // 5. Drinking, in either hand.
  const d = await page.evaluate(() => {
    const { t, step, stand, take, drop, place, press, V } = window.game, M = t.vessels.find((v) => v.prop.name === 'mug'), P = t.player, root = t.sceneState.boatRoot;
    const wet = () => t.puddles.reduce((a, p) => a + p.wet, 0), look = (to) => { while (Math.abs(to - P.pitch) > 1e-3) { P.pitch += Math.max(-0.03, Math.min(0.03, to - P.pitch)); step(1); } };
    const tilt = () => { const u = new V(0, 1, 0).applyQuaternion(M.prop.group.quaternion); return Math.acos(Math.min(1, u.y)); };
    return [1, -1].map((side) => {
      const o = { side }; drop(); t.puddles.forEach((p) => { p.wet = 0; }); stand(0.2, 3.2, 0, 0);
      place(M.prop, ...root.localToWorld(new V(0.2, 2.9, 2.65)).toArray()); take(M.prop, M.prop.body.translation(), side); t.setLitres(M, 0.4); M.strength = 1; M.color = [0.1, 0.05, 0.02]; t.setHeldDepthTarget(0.55); step(60);
      const at0 = { ...t.drinks }, drunk = () => t.drinks.litres - at0.litres;
      look(1.2); step(120); o.heldOut = [M.litres, drunk()]; look(0);
      t.setHeldDepthTarget(0.2); step(90); o.level = [M.litres, tilt()];
      press('w', 60); press('s', 60); look(-0.8); step(60); look(0.1); step(60); o.walked = M.litres; look(0);
      look(0.45); step(300); const a = M.litres; step(120); o.little = [a, a - M.litres];
      look(0.75); const b = M.litres; step(60); o.more = b - M.litres; look(0); const c = M.litres; step(60); o.stops = c - M.litres;
      look(1.3); let i = 0; while (M.litres && i++ < 1500) step(1); o.emptied = i; look(0); step(30);
      return { ...o, left: M.litres, drunk: drunk(), finished: t.drinks.finished - at0.finished, wet: wet(), held: !!t.holdForProp(M.prop) };
    });
  });
  for (const o of d) {
    assert.ok(o.heldOut[0] === 0.4 && o.heldOut[1] === 0 && o.level[0] === 0.4 && o.level[1] < 0.06 && o.walked === 0.4, `nothing by itself ${JSON.stringify(o)}`);
    assert.ok(o.little[0] > 0.2 && o.little[0] < 0.39 && o.little[1] < 0.01 && o.more > 0.015 && o.stops === 0, `a little up is a sip, further up more ${JSON.stringify(o)}`);
    assert.ok(o.left === 0 && o.emptied < 900 && near(o.drunk, 0.4, 1e-6) && o.finished === 1 && o.wet === 0 && o.held, `all of it drunk ${JSON.stringify(o)}`);
  }
  console.log('[PASS] Pulled right in, looking up drinks it, in either hand; none is spilled');

  // 5b. Edge cases of the tins.
  const e = await page.evaluate(() => {
    const { t, step, stand, take, lookAt, drop, place, hand, V } = window.game, P = t.player, vessel = (n) => t.vessels.find((v) => v.prop.name === n), M = vessel('mug'), B = vessel('bucket'), K = t.kettle, out = {};
    const reset = () => { drop(); t.vessels.forEach((v) => { t.setLitres(v, 0); v.powder.coffee = v.powder.tea = 0; t.respawnProp(v.prop); }); t.tins.forEach((x) => t.respawnProp(x.prop)); P.pitch = 0; step(40); };
    const aim = (h, x, y, z) => { const m = M.prop.body.translation(), at = { x: m.x + x, y: m.y + y, z: m.z + z }; lookAt(at); const eye = t.eyePos(); t.setHeldDepthTarget(Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), h); step(1); return at; };
    const got = () => M.powder.coffee + M.powder.tea;
    out.pulled = t.tins.flatMap((tin) => [-1.42, -1, -1.9].map((z) => {
      reset(); stand(-1.1, z); const h = take(tin.prop, tin.prop.body.translation(), 1); let fell = false;
      for (let i = 0; i < 200; i++) { t.setHeldDepthTarget(Math.max(0.5, h.depthTarget - 0.01), h); step(1); fell = fell || tin.falling > 0; } return fell;
    }));
    reset(); stand(-1.1, -1.42); { const tin = t.tins[0], h = take(tin.prop, tin.prop.body.translation(), 1); t.setHeldDepthTarget(0.5, h); step(40); let at; for (let i = 0; i < 150; i++) at = aim(h, 0, 0.02, -0.18); out.beside = [got(), tin.prop.body.translation().z - at.z]; }
    // At the mouth.
    out.mouth = [[K.prop, 0.2], [t.tins[0].prop, 0.2]].map(([p, lat]) => {
      reset(); stand(0.2, 3.2); const m = hand(M.prop, 0.5, 1); t.setHeldDepthTarget(0.2, m); step(90); if (p === K.prop) t.setLitres(K, 1.6);
      P.yaw = 0.5; step(20); const h = hand(p, 0.6, -1); P.yaw = 0; t.setHeldDepthTarget(0.5, h); let beside = false;
      for (let i = 0; i < 200; i++) { h.offsetLat = Math.min(lat, h.offsetLat + 0.004); step(1); beside = beside || (p === K.prop ? K.pour.beside : t.tins[0].beside); } return beside;
    });
    // Let go of in the middle of it.
    reset(); stand(-1.1, -1.42); { const tin = t.tins[0], h = take(tin.prop, tin.prop.body.translation(), 1); t.setHeldDepthTarget(0.5, h); step(30); for (let i = 0; !tin.falling && i < 200; i++) aim(h, 0, 0.1, 0); step(15);
      let was = tin.lidPart.rotation.z, most = 0; drop(); step(60, () => { most = Math.max(most, Math.abs(tin.lidPart.rotation.z - was)); was = tin.lidPart.rotation.z; }); out.lid = [most, was]; }
    // The powder.
    reset(); out.pockets = [M.prop.pocketable]; M.powder.coffee = 1; step(1); out.pockets.push(M.prop.pocketable);
    { const c = B.prop.body.translation(); place(M.prop, c.x, c.y + 0.5, c.z); M.prop.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true); step(2); out.moved = [M.powder.coffee, B.powder.coffee]; }
    // Dropped so far, m, onto the open floor and landing upright: a throw's fall clears it, a short one does not.
    out.fell = [0.12, 1.2].map((m) => {
      reset(); place(M.prop, ...t.sceneState.boatRoot.localToWorld(new V(0.2, 1.33 + 0.05 + m, 1.7)).toArray()); M.powder.coffee = 1; step(120);
      return { left: M.powder.coffee, up: new V(0, 1, 0).applyQuaternion(M.prop.group.quaternion).y, pocketable: M.prop.pocketable };
    });
    reset(); t.setLitres(M, 0.4); M.powder.tea = 1; M.brim = 0.1; step(1); out.over = M.powder.tea; reset();
    return out;
  });
  assert.ok(e.pulled.every((f) => !f) && e.beside[0] === 0 && Math.abs(e.beside[1]) < 0.05, `a tin passing by the mug ${JSON.stringify(e)}`);
  assert.ok(e.mouth.every((f) => !f), `the mug at the mouth is left alone ${JSON.stringify(e.mouth)}`);
  assert.ok(e.lid[0] < 0.5 && e.lid[1] < 0.05, `the lid shuts softly ${JSON.stringify(e.lid)}`);
  assert.deepEqual(e.pockets, [true, false], 'no powder in the pocket');
  assert.ok(e.moved[0] === 0 && e.moved[1] === 1 && near(e.over, 0.8, 0.01), `powder goes where it falls ${JSON.stringify([e.moved, e.over])}`);
  assert.ok(e.fell.every((f) => f.up > 0.9) && e.fell[0].left === 1 && !e.fell[0].pocketable && e.fell[1].left === 0 && e.fell[1].pocketable, `a hard landing empties a mug of powder ${JSON.stringify(e.fell)}`);
  console.log('[PASS] A tin passes by the mug, leaves it alone at the mouth, and no powder is lost on the way');

  // 5c. Edge cases of drinking, and warming it up.
  const c = await page.evaluate(() => {
    const { t, step, stand, drop, place, hand, V } = window.game, P = t.player, M = t.vessels.find((v) => v.prop.name === 'mug'), D = t.drinks, out = {}, wet = () => t.puddles.reduce((a, p) => a + p.wet, 0);
    const look = (to, by) => { while (Math.abs(to - P.pitch) > 1e-3) { P.pitch += Math.max(-by, Math.min(by, to - P.pitch)); step(1); } };
    const up = (litres) => { drop(); t.puddles.forEach((p) => { p.wet = 0; }); Object.assign(D, { litres: 0, brewed: 0, finished: 0 }); stand(0.2, 3.2, 0, 0); const h = hand(M.prop, 0.5, 1); t.setLitres(M, litres); M.strength = 1; M.color = [0.1, 0.05, 0.02]; t.setHeldDepthTarget(0.2, h); step(90); return h; };
    out.quick = [0.08, 0.25, 1.3].map((by) => { up(0.4); let most = 0; for (let i = 0; i < 3; i++) { look(1.3, by); step(20); most = Math.max(most, wet()); look(-0.3, by); step(20); most = Math.max(most, wet()); } return [most, M.litres + D.litres]; });
    up(0.4); look(0.75, 0.03); step(60, () => { P.yaw += 0.12; }); out.turning = [wet(), M.litres + D.litres];
    // The head well back, but not all the way: nothing stays behind, and it goes in the pocket.
    out.wellBack = [0.8, 0.9, 1].map((to) => { up(0.4); look(to, 0.03); step(900); return [M.litres, M.prop.pocketable]; }); look(0, 0.03);
    // Half of one, the rest poured away, and half of the next.
    up(0.4); look(1, 0.03); for (let i = 0; M.litres > 0.2 && i < 900; i++) step(1); look(0, 0.03); const half = D.finished; t.setLitres(M, 0); t.setLitres(M, 0.4 - D.brewed); M.strength = 1; look(1.3, 0.03); for (let i = 0; M.litres && i < 900; i++) step(1);
    out.halves = [half, D.finished, D.brewed]; look(0, 0.03); drop();
    // Cold, with powder afloat, on the ring.
    const s = t.stove, ring = s.group.localToWorld(new V(0.04, 0.19 + 0.014 + 0.05, -0.11)); s.lit = true;
    place(t.kettle.prop, ...t.sceneState.boatRoot.localToWorld(new V(0.3, 1.5, 2)).toArray()); place(M.prop, ring.x, ring.y, ring.z); t.setLitres(M, 0.4); M.heat = 0; M.strength = 0; M.powder.coffee = 1; step(40);
    out.stove = { on: M.onRing, up: new V(0, 1, 0).applyQuaternion(M.prop.group.quaternion).y }; const was = s.glow; let n = 0;
    while (M.heat < 0.99 && n < 1800) { s.glow = 1; step(1); n++; } out.warm = { s: n / 60, heat: M.heat, powder: M.powder.coffee, strength: M.strength }; s.glow = was; s.lit = false; t.respawnProp(M.prop); t.respawnProp(t.kettle.prop); return out;
  });
  assert.ok([...c.quick, c.turning].every(([w, all]) => w === 0 && near(all, 0.4, 1e-6)), `quick looks and turns spill nothing ${JSON.stringify(c)}`);
  assert.ok(c.wellBack[0][0] > 0.1 && c.wellBack.slice(1).every(([l, p]) => l === 0 && p), `no last mouthful stays ${JSON.stringify(c.wellBack)}`);
  assert.ok(c.halves[0] === 0 && c.halves[1] === 1, `counted by the amount ${JSON.stringify(c.halves)}`);
  assert.ok(c.stove.on && c.stove.up > 0.99 && c.warm.s < 28 && c.warm.powder < 0.1 && c.warm.strength > 1, `a mug warms on the ring ${JSON.stringify([c.stove, c.warm])}`);
  console.log('[PASS] Quick looks spill nothing, halves count, and cold coffee warms on the ring');

  // 6. The powder is heard, on a page with sound.
  const loud = await openGame(browser, { audio: true, errors });
  const heard = await loud.page.evaluate(() => {
    const { t, step, stand, take, lookAt, drop } = window.game, M = t.vessels.find((v) => v.prop.name === 'mug'), n = () => t.getAudioState().impacts.counts.powder;
    return t.tins.flatMap((tin) => [0, 0.35].map((litres) => {
      drop(); [M.prop, ...t.tins.map((q) => q.prop)].forEach((p) => t.respawnProp(p)); step(40); t.setLitres(M, litres); stand(-1.1, -1.42);
      take(tin.prop, tin.prop.body.translation(), 1); t.setHeldDepthTarget(0.55); step(40);
      const o = { tin: tin.spec.name, litres, before: n(), began: -1, at: -1 };
      for (let i = 0; i < 200; i++) {
        const p = M.prop.body.translation(), at = { x: p.x, y: p.y + 0.1, z: p.z }; lookAt(at); const e = t.eyePos(); t.setHeldDepthTarget(Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z)); step(1);
        if (o.began < 0 && tin.falling) o.began = i; if (o.at < 0 && n() > o.before) o.at = i;
      }
      return { ...o, times: n() - o.before };
    }));
  });
  assert.ok(heard.every((o) => o.times === 1 && o.began >= 0 && o.at > o.began && o.at - o.began < 15), `each scoop heard once ${JSON.stringify(heard)}`);
  console.log('[PASS] Each scoop is heard once as it lands, in a dry mug and a wet one');
  assert.deepEqual(errors, []);
  console.log('ALL DRINK CHECKS PASSED!');
} finally { await browser.close(); }
