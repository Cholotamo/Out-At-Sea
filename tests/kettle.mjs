/**
 * The kettle turned by hand, and brewed in (docs/galley-design.md): in the rotate mode it follows the finger, full or empty, in either hand, and stays as it is
 * left; tilted it runs out of the spout into what is under it, more the further it leans, none below 15 degrees and none lost; tilted the other way
 * nothing comes until it is turned over, when the lid falls off and it empties; the lid stays off until it is picked up again; without it, it runs over
 * the rim; the mug lets a kettle be that is tilted by hand. The tins give the kettle a scoop each time, on the stove, the counter and in the other hand,
 * with the lid up for it, also with the mug beside it or right after one into that; that brews once the water is hot and comes out of the spout; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { viewport: { width: 900, height: 415 }, mode: 'touch' });
  const r = await page.evaluate(() => {
    const { t, step, stand, hand, drop, place, press, lookAt, V } = window.game, out = {}, K = t.kettle, k = K.prop;
    const by = (n) => t.vessels.find((v) => v.prop.name === n), M = by('mug'), B = by('bucket'), root = t.sceneState.boatRoot;
    const world = (x, y, z) => root.localToWorld(new V(x, y, z)).toArray(), wet = () => t.puddles.reduce((a, p) => a + p.wet, 0), all = () => t.vessels.reduce((a, v) => a + v.litres + v.brim, wet());
    const lean = () => Math.acos(Math.min(1, new V(0, 1, 0).applyQuaternion(k.group.quaternion).y)) * 57.3;
    /** So many degrees by the finger, negative towards the spout. */
    const turn = (deg, frames = 60) => { const h = t.holdForProp(k); while (h.clutchMode !== 'rotate') t.cycleClutchMode(h); t.beginClutch(h);
      for (let i = 0; i < frames; i++) { t.applyClutchDrag(0, deg / 57.3 / 0.005 / frames, 'touch', h); step(); } t.endClutch(h); };
    const begin = (litres, side = 1) => { drop(); t.puddles.forEach((p) => { p.wet = 0; }); t.setLitres(B, 0); t.setLitres(M, 0); step(2); stand(0.4, 10, 0, -0.3); hand(k, 0.6, side); step(60); t.setLitres(K, litres); step(30); };

    out.follows = [1, -1].flatMap((side) => [0, 1.6].map((litres) => { begin(litres, side); turn(50); step(5); const a = lean(); step(200); const b = lean(); turn(-50); step(60); return [a, b, lean()]; }));
    out.rates = [-10, -20, -40].map((deg) => { begin(1.6); turn(deg, 20); step(20); const was = K.litres; step(30); return [K.litres, (was - K.litres) * 2, K.pour.r]; });
    // All of it, into the bucket put under the spout once it runs; what fell before that dries a little.
    begin(1.6); { const was = all(); place(B.prop, ...world(0.4, 1.33 + 0.35 + 0.226, 9)); step(30); let into = false;
      turn(-60, 60); step(700, () => { const s = K.pour.at(); if (K.pour.on) { B.prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); B.prop.body.setTranslation(new V(s.x, s.y - 0.75, s.z), true); B.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); B.prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true); } into = into || K.pour.to === B; });
      out.spout = { kettle: K.litres, bucket: B.litres, into, lost: was - all(), lid: K.lidOff, held: !!t.holdForProp(k) }; }
    // The other way: shut until it is upside down.
    begin(1.2); turn(80); step(30); out.away = { litres: K.litres, lid: K.lidOff }; { const was = all(); turn(25, 30); step(150); out.over = { litres: K.litres, lid: K.lidOff, lost: was - all(), held: !!t.holdForProp(k) }; }
    turn(-105); step(90); out.stays = { lid: K.lidOff, up: lean() };
    t.setLitres(K, 1.2); press('w', 120); step(60); out.walked = K.litres; turn(40); step(90); out.rim = { litres: K.litres, spout: K.pour.on };
    drop(); step(60); hand(k, 0.6, 1); step(60); out.again = K.lidOff;
    // Swung about, it neither spills nor loses its lid.
    begin(1.6); for (let i = 0; i < 180; i++) { t.player.yaw += 0.12 * Math.sin(i / 8); step(); } out.swung = [K.litres, K.lidOff];

    // Near the mug.
    drop(); t.setLitres(K, 0); t.respawnProp(k); place(M.prop, ...world(0.62, 2.17, 0.25)); place(B.prop, ...world(-0.6, 1.56, 1.8)); stand(0.05, 0.5, -1.4, -0.5); step(20); hand(k, 0.6, 1); step(60); t.setLitres(K, 1.6);
    turn(20, 10); { const h = t.holdForProp(k), q = new V().copy(M.prop.body.translation()); q.y += 0.2; h.depth = h.depthTarget = lookAt(q) - 0.1; h.offsetLat = h.offsetVert = 0; }
    step(120); out.letBe = [K.pour.beside, M.litres]; turn(-20, 10); step(300); out.drawn = [K.pour.beside, M.litres];
    drop(); t.setLitres(K, 0); t.setLitres(M, 0); return out;
  });
  console.log(JSON.stringify(r));
  const near = (a, b, by) => Math.abs(a - b) <= by;
  assert.ok(r.follows.every(([a, b, c]) => near(a, 50, 6) && near(b, 50, 8) && c < 5), `follows the finger and stays ${JSON.stringify(r.follows)}`);
  console.log('[PASS] Turned by hand the kettle follows, full or empty, in either hand, and stays as it is left');
  assert.ok(r.rates[0][0] === 1.6 && r.rates[1][1] > 0.02 && r.rates[2][1] > r.rates[1][1] * 1.3 && r.rates[2][2] > r.rates[1][2], `more the further it leans ${JSON.stringify(r.rates)}`);
  assert.ok(!r.spout.kettle && r.spout.into && r.spout.bucket > 1 && near(r.spout.lost, 0, 0.1) && !r.spout.lid && r.spout.held, `out of the spout ${JSON.stringify(r.spout)}`);
  console.log('[PASS] Tilted it pours from the spout, more the further it leans, and none is lost');
  assert.ok(r.away.litres === 1.2 && !r.away.lid && !r.over.litres && r.over.lid && near(r.over.lost, 0, 0.01) && r.over.held, `turned over ${JSON.stringify([r.away, r.over])}`);
  assert.ok(r.stays.lid && r.stays.up < 5 && r.walked === 1.2 && r.rim.litres < 1.1 && !r.rim.spout && !r.again && r.swung[0] === 1.6 && !r.swung[1], `without its lid ${JSON.stringify(r)}`);
  console.log('[PASS] Only turned over does it lose its lid, until it is picked up again; without it, it runs over the rim');
  assert.ok(!r.letBe[0] && !r.letBe[1] && r.drawn[0] && near(r.drawn[1], 0.4, 0.01), `the mug lets it be ${JSON.stringify([r.letBe, r.drawn])}`);
  console.log('[PASS] Tilted by hand the mug does not draw it, upright again it does');

  const s = await page.evaluate(() => {
    const { t, step, stand, take, hand, drop, place, lookAt, V } = window.game, K = t.kettle, k = K.prop, M = t.vessels.find((v) => v.prop.name === 'mug'), root = t.sceneState.boatRoot, out = {};
    const world = (x, y, z) => root.localToWorld(new V(x, y, z)).toArray(), up = () => new V(0, 1, 0).applyQuaternion(k.group.quaternion).y, TOP = 1.33 + 0.85;
    const aim = (h) => { const p = k.body.translation(), at = { x: p.x, y: p.y + 0.12, z: p.z }; const d = lookAt(at); t.setHeldDepthTarget(d, h); };
    const ring = t.stove.group.localToWorld(new V(0.04, 0.19 + 0.014 + 0.065, -0.11));
    const clear = () => { drop(); t.vessels.forEach((v) => { t.setLitres(v, 0); v.powder.coffee = v.powder.tea = 0; t.respawnProp(v.prop); }); t.tins.forEach((q) => t.respawnProp(q.prop)); step(40); };
    out.scoops = t.tins.flatMap((tin) => [1, -1].flatMap((side) => ['start', 'ring', 'counter'].flatMap((where) => [0, 1].map((litres) => {
      clear(); if (where === 'ring') place(k, ring.x, ring.y, ring.z); if (where === 'counter') { place(k, ...world(-1.7, TOP + 0.07, -0.45), { yaw: 0.8 }); }
      step(30); t.setLitres(K, litres); stand(-0.85, root.worldToLocal(new V().copy(k.body.translation())).z + 0.1); const was = { ...k.body.translation() }, h = hand(tin.prop, 0.6, side), kind = tin.spec.powder;
      t.player.yaw += 1; step(30); let lid = 0; const go = (n) => { for (let i = 0; i < n; i++) { aim(h); step(); lid = Math.max(lid, K.lid); } };
      go(220); const one = K.powder[kind], shut = K.lid; t.player.yaw += 1.2; step(60); go(220); const now = k.body.translation();
      return { where, side, litres, one, two: K.powder[kind], lid, shut, up: up(), moved: Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z), mug: M.powder[kind] };
    }))));
    // The mug in front of the kettle, or beside it and given a scoop first: it goes where the hand aims.
    out.aimed = [1, -1].flatMap((side) => [false, true].map((mugFirst) => { clear(); const tin = t.tins[1]; place(k, ...world(-1.7, TOP + 0.07, -0.45), { yaw: 0.8 }); place(M.prop, ...world(mugFirst ? -1.7 : -1.5, TOP + 0.06, mugFirst ? -0.67 : -0.45)); step(30);
      stand(-0.95, -0.3); const h = hand(tin.prop, 0.55, side); t.player.yaw += 1; step(30);
      const at = (p, n) => { for (let i = 0; i < n; i++) { const q = p.body.translation(); t.setHeldDepthTarget(lookAt({ x: q.x, y: q.y + 0.08, z: q.z }), h); step(); } };
      if (mugFirst) at(M.prop, 150); at(k, 220); return { mugFirst, kettle: K.powder.tea, mug: M.powder.tea }; }));
    // In the other hand.
    out.both = [1, -1].map((side) => { clear(); stand(0.2, 3.2, 0, -0.2); hand(k, 0.6, -side); step(60); t.setLitres(K, 1); const tin = t.tins[1]; t.player.yaw += 0.8 * side; step(20); const h = hand(tin.prop, 0.6, side); t.player.yaw -= 0.8 * side; step(40);
      for (let i = 0; i < 300; i++) { if (!tin.beside && !tin.given) h.offsetLat = Math.max(-0.5, h.offsetLat * side - 0.005) * side; step(); } return { one: K.powder.tea, up: up(), held: !!t.holdForProp(k) && !!t.holdForProp(tin.prop) }; });
    // Brewed on the fire, and out of the spout into the mug.
    clear(); K.powder.coffee = 4; place(k, ring.x, ring.y, ring.z); t.setLitres(K, 1.6); step(60); out.cold = K.strength; K.heat = 1; step(1200); out.brewed = K.strength;
    stand(0.05, 0.5, -1.4, -0.5); place(M.prop, ...world(0.62, 2.17, 0.25)); step(20); const h = hand(k, 0.6, 1); step(60); const q = new V().copy(M.prop.body.translation()); q.y += 0.2; h.depth = h.depthTarget = lookAt(q) - 0.1; h.offsetLat = h.offsetVert = 0; step(400);
    out.mug = [M.litres, M.strength]; clear(); return out;
  });
  console.log(JSON.stringify(s));
  assert.ok(s.scoops.every((o) => near(o.one, 1, 0.01) && near(o.two, 2, 0.01) && o.lid > 0.9 && o.shut < 0.05 && o.up > 0.98 && o.moved < 0.05 && !o.mug), `a scoop into the kettle each time ${JSON.stringify(s.scoops)}`);
  assert.ok(s.aimed.every((o) => near(o.kettle, 1, 0.01) && near(o.mug, o.mugFirst ? 1 : 0, 0.01)), `where the hand aims ${JSON.stringify(s.aimed)}`);
  assert.ok(s.both.every((o) => near(o.one, 1, 0.01) && o.up > 0.9 && o.held), `the kettle in the other hand ${JSON.stringify(s.both)}`);
  console.log('[PASS] A tin gives the kettle a scoop each time, wherever it stands and in the other hand, its lid up for it');
  assert.ok(!s.cold && near(s.brewed, 1.1, 0.03) && near(s.mug[0], 0.4, 0.01) && near(s.mug[1], 1.1, 0.03), `brewed in the kettle ${JSON.stringify([s.cold, s.brewed, s.mug])}`);
  console.log('[PASS] It brews once it is hot, and comes out of the spout as coffee');
  assert.deepEqual(errors, []);
  console.log('ALL KETTLE CHECKS PASSED!');
} finally { await browser.close(); }
