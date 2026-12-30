/**
 * Water between vessels (docs/galley-design.md): the kettle thrown into the bucket empties into it; the bucket tipped over the mug;
 * a mug brim-full runs over; the tap into mug and bucket; no litre lost on the way; none spilled by walking or the swell, but by a
 * fall; a full bucket still carried; the kettle in either hand drawn to the mug, on the table or in the other hand, tipping, filling it
 * and waiting beside it, and not tipping over the bucket; a mug with water in it kept out of the pocket; a mug dipped in the bucket comes out full;
 * against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { audio: true, draw: true, viewport: { width: 900, height: 415 }, mode: 'touch' });
  const r = await page.evaluate(() => {
    const { t, step, stand, hand, drop, place, press, lookAt, V } = window.game, out = {}, S = t.sceneState;
    const K = t.kettle, by = (n) => t.vessels.find((v) => v.prop.name === n), M = by('mug'), B = by('bucket');
    const world = (x, y, z) => S.boatRoot.localToWorld(new V(x, y, z)).toArray(), FLOOR = 1.33, at = (v) => S.boatRoot.worldToLocal(new V().copy(v.prop.body.translation()));
    const up = (v) => new V(0, 1, 0).applyQuaternion(v.prop.group.quaternion).y;
    const wet = () => t.puddles.reduce((a, p) => a + p.wet, 0), all = () => t.vessels.reduce((a, v) => a + v.litres + v.brim, wet());
    const still = (v) => { v.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); v.prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true); };
    const dry = () => { t.vessels.forEach((v) => { t.setLitres(v, 0); v.brim = v.slop = 0; }); t.puddles.forEach((p) => { p.wet = 0; }); };
    const B_AT = [0, FLOOR + 0.226, 1.6];
    step(60); stand(0.2, 3.4, 0, -0.5);

    // 1. The kettle dropped in, from several ways round.
    out.thrown = [0, 1, 2, 3].map((n) => {
      dry(); t.respawnProp(K.prop); place(B.prop, ...world(...B_AT), { yaw: n }); step(30); t.setLitres(K, 1.6);
      K.prop.body.setTranslation(new V(...world(0, FLOOR + 1, 1.6)), true); still(K);
      const a = 0.5 + n * 0.35; K.prop.body.setRotation({ x: 0, y: 0, z: Math.sin(a), w: Math.cos(a) }, true);
      const was = all(); step(240);
      const k = at(K), b = at(B), v = K.prop.body.linvel();
      return { bucket: B.litres, kettle: K.litres, wet: wet(), off: K.lidOff, lost: was - all(), up: up(B), inside: Math.hypot(k.x - b.x, k.z - b.z), speed: Math.hypot(v.x, v.y, v.z), mass: B.prop.body.mass() };
    });
    // Taken out again it has its lid, and is empty.
    hand(K.prop, 0.6, 1); step(60); out.out = { off: K.lidOff, litres: K.litres }; drop();

    // 2. The bucket tipped in the air over the mug, and then beside it. It stands aside first, or it would shove the mug away.
    const tip = (dx) => { dry(); t.respawnProp(K.prop); place(B.prop, ...world(-0.6, FLOOR + 0.226, 1.8)); place(M.prop, ...world(0.2, FLOOR + 0.05, 1.6)); step(20); t.setLitres(B, 3); const was = all();
      const p = new V(...world(0.2 + dx, FLOOR + 1, 1.6)); let mug = 0, spills = false;
      for (let i = 0; i < 90; i++) { B.prop.body.setTranslation(p, true); still(B); B.prop.body.setRotation({ x: 0, y: 0, z: Math.sin(-0.85), w: Math.cos(-0.85) }, true); step(); mug = Math.max(mug, M.litres); spills = spills || M.spilling; }
      return { mug, spills, wet: wet(), bucket: B.litres, lost: was - all() }; };
    // Its stream leaves the lowest part of the rim.
    out.over = tip(-0.18); out.beside = tip(0.7);

    // 3. The tap: into the mug until it runs over, and into the bucket held up under it.
    const TOP = 1.33 + 0.85, SINK = { x: -1.7425, z: -1 }, turn = (on) => { const l = t.tap.lever; for (let i = 0; i < 200 && t.tap.on !== on; i++) { l.body.setAngvel({ x: 0, y: 0, z: on ? -5 : 5 }, true); step(); } step(20); };
    dry(); stand(-0.95, -0.95, 1.5, -0.4); place(B.prop, ...world(1, FLOOR + 0.226, 3)); place(M.prop, ...world(SINK.x, TOP - 0.1, SINK.z), { yaw: 1 }); step(60); turn(true); let n = 0;
    while (!M.spilling && n < 400) { step(); n++; }
    step(60); out.tap = { s: n / 60, litres: M.litres, into: t.tap.into === M, runs: M.spilling, wet: wet() }; turn(false);
    out.pocketable = [M.prop.pocketable]; t.setLitres(M, 0); out.pocketable.push(M.prop.pocketable);

    // 4. Carried about and rocked, full: nothing out. The full bucket hangs lower, and can be lifted.
    dry(); drop(); const carry = (v, litres, name) => { drop(); dry(); stand(0.4, 10, 0, -0.2); t.setLitres(v, litres); hand(v.prop, 0.7, 1); step(90);
      const h = t.holdForProp(v.prop), g = new V().copy(h.local).applyQuaternion(v.prop.group.quaternion).add(v.prop.group.position), sag = t.handPlace(h).y - g.y;
      let least = 1; const see = () => { least = Math.min(least, up(v)); };
      for (const k of ['w', 's', 'w', 's']) { press(k, 45, () => { t.player.yaw += 0.012; see(); }); step(60, see); }
      return { name, sag, held: !!t.holdForProp(v.prop), left: v.litres, wet: wet(), least }; };
    out.empty = carry(B, 0, 'empty'); out.carried = [carry(B, 8, 'bucket'), carry(M, 0.4, 'mug')]; drop();
    dry(); place(B.prop, ...world(0.3, FLOOR + 0.226, 2.2)); place(M.prop, ...world(0.7, 2.1, 0.4)); step(60); t.setLitres(B, 8); t.setLitres(M, 0.4); t.setSeaCalm(false); step(1200); t.setSeaCalm(true); step(60);
    out.swell = { bucket: B.litres, mug: M.litres, wet: wet() };
    // Dropped from half a metre, some goes.
    place(M.prop, ...world(0.3, FLOOR + 0.6, 1)); t.setLitres(M, 0.4); step(120); out.fell = { mug: M.litres, wet: wet() };
    t.respawnProp(B.prop); out.back = B.litres;

    // Spilled for a moment only: it still comes down all the way, and the puddle waits for it.
    { drop(); dry(); t.setLitres(M, 0); const hold = () => { M.prop.body.setTranslation(new V(...world(0.2, FLOOR + 1.1, 1.7)), true); M.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); M.prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true); M.prop.body.setRotation({ x: 0, y: 0, z: 0.79, w: 0.61 }, true); };
      const o = out.short = { ran: 0, seen: 0, low: 9, puddleAt: 0, landed: 0 }, floor = world(0.2, FLOOR, 1.7)[1]; step(80, hold); dry(); t.setLitres(M, 0.12);
      step(90, (i) => { hold(); const s = t.streamOf(M), p = s.thread.geometry.attributes.position; if (M.spilling) o.ran = i + 1;
        if (s.thread.visible) { o.seen = i + 1; for (let k = 0; k < p.count; k++) o.low = Math.min(o.low, p.getY(k) - floor); } if (s.drops.visible && !o.landed) o.landed = i + 1;
        if (!o.puddleAt && t.puddles.some((q) => q.mesh.visible)) o.puddleAt = i + 1; }); }
    // 5. The kettle held near the mug.
    const near = (v, side, mugIn) => { drop(); dry(); t.respawnProp(K.prop); place(B.prop, ...world(-0.6, FLOOR + 0.226, 1.8)); stand(0.05, 0.5, -1.4, -0.5); t.setLitres(K, 1.6);
      if (v === M) place(M.prop, ...world(0.62, 2.17, 0.25)); step(20); if (mugIn) { t.setActiveHand(-side); hand(M.prop, 0.6, -side); step(60); }
      if (v === B) stand(0.1, 2.4, 0.7, -0.6);
      hand(K.prop, 0.6, side); step(60); aim(v); };
    const aim = (v) => { const h = t.holdForProp(K.prop), q = new V().copy(v.prop.body.translation()); q.y += 0.2; const e = t.eyePos(); if (!t.holdForProp(v.prop)) lookAt(q); h.depth = h.depthTarget = e.distanceTo(q) - 0.1; if (!t.holdForProp(v.prop)) h.offsetLat = h.offsetVert = 0; };
    const pour = (side, mugIn) => { near(M, side, mugIn); if (mugIn) { const h = t.holdForProp(K.prop), m = t.holdForProp(M.prop); h.offsetLat = -0.12 * side; m.offsetLat = 0.12 * side; h.offsetVert = 0.08; }
      const from = new V().copy(M.prop.body.translation()), was = all(); let full = 0, dip = 0;
      step(400, (i) => { if (!full && M.litres >= 0.3999) full = i / 60; dip = Math.max(dip, K.prop.tip.amount * K.pour.lean); });
      const o = { full, dip, mug: M.litres, kettle: K.litres, wet: wet(), lost: was - all(), moved: from.distanceTo(new V().copy(M.prop.body.translation())), up: up(K), beside: K.pour.beside, on: K.pour.on, lid: K.lidOff, mugUp: up(M) };
      t.player.yaw += 1.2; step(60); o.parted = !K.pour.beside; return o; };
    out.pour = [pour(1), pour(-1)]; out.inHand = [pour(1, true), pour(-1, true)];
    // Snatched away while it runs: it stops soon, and what fell is on the table.
    near(M, 1); step(60); { const was = all(); M.prop.body.setTranslation(new V(...world(1, 1.5, 3)), true); step(90); out.snatched = { on: K.pour.on, wet: wet(), lost: was - all() }; }
    near(B, 1); step(120); out.bucket = { tip: K.prop.tip.amount, on: K.pour.on, litres: B.litres }; drop();
    return out;
  });
  console.log(JSON.stringify(r));
  // The lid hops off to either side, so a little may miss; and lying there half under water, the kettle keeps some.
  assert.ok(r.thrown.every((n) => n.off && Math.abs(n.lost) < 0.02 && n.bucket + n.kettle > 1.3 && n.wet < 0.3 && n.up > 0.98 && n.inside < 0.2 && n.speed < 0.05) && r.thrown.filter((n) => n.bucket > 1.1).length > 2, `the kettle in the bucket ${JSON.stringify(r.thrown)}`);
  assert.ok(!r.out.off && r.out.litres < 1.6, `out again ${JSON.stringify(r.out)}`);
  console.log('[PASS] A kettle thrown into the bucket empties into it');
  assert.ok(r.over.mug > 0.39 && r.over.spills && r.over.wet > 1 && Math.abs(r.over.lost) < 0.05 && !r.beside.mug && r.beside.wet > 2.5 && Math.abs(r.beside.lost) < 0.05, `the bucket over the mug ${JSON.stringify([r.over, r.beside])}`);
  console.log('[PASS] The bucket tipped over the mug fills it, the rest runs over; beside it, a puddle; none lost');
  assert.ok(r.tap.into && r.tap.runs && Math.abs(r.tap.s - 1.7) < 0.6 && r.tap.litres > 0.39 && !r.tap.wet && !r.pocketable[0] && r.pocketable[1], `the tap ${JSON.stringify([r.tap, r.pocketable])}`);
  console.log('[PASS] The tap fills the mug, the rest drains; with water in it, not for the pocket');
  assert.ok(r.carried.every((c) => c.held && !c.wet) && r.carried[0].left === 8 && r.carried[1].left === 0.4 && r.carried[0].sag > r.empty.sag + 0.04 && r.carried[0].sag < 0.3, `carried ${JSON.stringify([r.empty, r.carried])}`);
  assert.ok(r.swell.bucket === 8 && r.swell.mug === 0.4 && !r.swell.wet && r.fell.mug < 0.35 && r.fell.wet > 0.04 && r.back === 0, `the swell, and a fall ${JSON.stringify([r.swell, r.fell, r.back])}`);
  console.log('[PASS] Carrying and the swell spill nothing, a fall does; a full bucket hangs heavy');
  assert.ok(r.pour.concat(r.inHand).every((p) => p.full > 2 && p.full < 5 && p.mug > 0.399 && Math.abs(p.kettle - 1.2) < 0.02 && !p.wet && Math.abs(p.lost) < 0.01 && p.up > 0.97 && p.beside && !p.on && !p.lid && p.mugUp > 0.97 && p.parted) && r.pour.every((p) => p.moved < 0.04), `the kettle over the mug ${JSON.stringify([r.pour, r.inHand])}`);
  assert.ok(!r.snatched.on && r.snatched.wet < 0.12 && Math.abs(r.snatched.lost) < 0.01 && !r.bucket.tip && !r.bucket.on && !r.bucket.litres, `only over the mug ${JSON.stringify([r.snatched, r.bucket])}`);
  console.log('[PASS] Near the mug the kettle tips and fills it, in either hand, and waits beside it; not over the bucket');
  // 5b. The mug in the bucket: left lying there and taken out, dipped by hand, in too little water, and upside down.
  const d = await page.evaluate(() => {
    const { t, step, stand, hand, take, drop, place, lookAt, V } = window.game, out = {}, by = (n) => t.vessels.find((v) => v.prop.name === n), M = by('mug'), B = by('bucket');
    const world = (x, y, z) => t.sceneState.boatRoot.localToWorld(new V(x, y, z)).toArray(), c = () => B.prop.body.translation();
    const got = () => ({ mug: M.litres, bucket: B.litres, heat: M.heat, strength: M.strength, held: !!t.holdForProp(M.prop) });
    const put = (litres, high = 0.36) => { drop(); t.setLitres(M, 0); t.setLitres(B, litres); place(M.prop, c().x, c().y + high, c().z); };
    drop(); stand(0, 2.85); place(B.prop, ...world(0, 1.6, 2.2)); step(60); t.setLitres(B, 8); B.strength = 0.5; B.color = [0.6, 0.25, 0.04]; B.heat = 0.5;
    put(8, 0.6); step(90); const h = take(M.prop, M.prop.body.translation(), 1);
    step(120, () => { t.setHeldDepthTarget(Math.max(0.55, h.depthTarget - 0.01), h); t.player.pitch = Math.min(-0.3, t.player.pitch + 0.012); }); out.taken = got();
    put(1); step(90); out.shallow = got();
    put(8, 0.05); M.prop.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true); step(1); out.over = got();
    // On the table, by hand: over it, down into it and up again.
    drop(); t.setLitres(M, 0); place(B.prop, ...world(0.75, 2.35, 0)); step(60); t.setLitres(B, 8); step(30); stand(0, 0.1); lookAt(c()); const g = hand(M.prop, 0.5, 1);
    for (let i = 0; i < 360; i++) {
      const q = { x: c().x, y: c().y + (i < 120 ? 0.4 : i < 240 ? 0.4 - 0.004 * (i - 120) : -0.05 + (i - 240) * 0.005), z: c().z }, e = t.eyePos();
      lookAt(q); t.setHeldDepthTarget(Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z), g); step(1);
    }
    out.dipped = got(); drop(); t.setLitres(M, 0); t.setLitres(B, 0); t.respawnProp(M.prop); t.respawnProp(B.prop); step(30); return out;
  });
  assert.ok([d.taken, d.dipped].every((x) => x.held && Math.abs(x.mug - 0.4) < 0.01 && Math.abs(x.mug + x.bucket - 8) < 0.01) && d.taken.heat > 0.4 && Math.abs(d.taken.strength - 0.5) < 0.01, `dipped, it comes out full, of what was in there ${JSON.stringify(d)}`);
  assert.ok(!d.shallow.mug && d.shallow.bucket === 1 && !d.over.mug, `not in too little, nor upside down ${JSON.stringify(d)}`);
  console.log('[PASS] A mug dipped in the bucket comes out full, and the bucket is that much lower');

  // 6. Heard: the bucket slops as it is carried and not as it stands, and a spill splashes as it comes down.
  // Each is a call of its own, for the sounds before it to end: only so many play at once.
  const heard = (what) => page.evaluate((what) => {
    const { t, step, stand, place, hand, press, drop, V, FLOOR } = window.game;
    const v = t.vessels.find((q) => q.prop.name === (what === 'mug' ? 'mug' : 'bucket')), c = () => t.getAudioState().impacts.counts, c0 = { ...c() };
    const world = (x, y, z) => t.sceneState.boatRoot.localToWorld(new V(x, y, z)).toArray();
    const all = () => ({ slosh: c().slosh - c0.slosh, spill: c().spill - c0.spill });
    if (what === 'still' || what === 'dry') { drop(); place(v.prop, ...world(0.2, FLOOR + 0.226, 1.7)); step(60); t.setLitres(v, what === 'dry' ? 0 : 4); step(60); Object.assign(c0, c()); }
    if (what === 'still') step(600);
    if (what === 'walk' || what === 'dry') { stand(0.4, 10, 0, -0.2); hand(v.prop, 0.6, 1); step(40); Object.assign(c0, c()); press('w', 150); step(60); }
    if (what === 'spill' || what === 'mug') { drop(); stand(0.2, 5, 0, -0.5); t.setLitres(v, what === 'mug' ? 0.4 : 8); place(v.prop, ...world(0.2, FLOOR + 1.2, 1.9)); v.prop.body.setRotation({ x: 0, y: 0, z: 0.71, w: 0.7 }, true);
      let first = 0, ran = 0, seen = 0, rate = 9, most = 0; step(90, (i) => { if (v.spilling && !ran) ran = i + 1; const n = all().spill, im = t.getAudioState().impacts; if (n && !first) first = i + 1; if (n > seen && im.lastLabel === 'spill') { seen = n; rate = Math.min(rate, im.lastRate); most = Math.max(most, im.lastGain); } }); return { ...all(), rate, most, after: (first - ran) / 60 }; }
    return all();
  }, what);
  const sounds = {};
  for (const what of ['still', 'walk', 'dry', 'spill', 'mug']) { sounds[what] = await heard(what); await new Promise((f) => setTimeout(f, 1300)); }
  console.log(JSON.stringify(sounds));
  assert.ok(!sounds.still.slosh && !sounds.dry.slosh && sounds.walk.slosh >= 3, `sloshing ${JSON.stringify(sounds)}`);
  assert.ok(sounds.spill.spill && sounds.spill.after > 0.2 && sounds.spill.after < 0.7 && sounds.mug.spill && sounds.spill.rate < 0.95 && sounds.mug.rate > 1.15 && sounds.spill.most > sounds.mug.most * 1.4, `splashing ${JSON.stringify(sounds)}`);
  console.log('[PASS] The bucket slops as it is carried, not standing or empty; a spill splashes as it lands, a mug\'s higher and softer');
  assert.ok(r.short.seen > r.short.ran + 12 && r.short.low < 0.05 && r.short.landed > 15 && Math.abs(r.short.puddleAt - r.short.landed) < 8, `a short spill falls all the way ${JSON.stringify(r.short)}`);
  console.log('[PASS] A short spill falls all the way down, and only then is there a puddle');
  // Out of the kettle's hole the water runs down its side: nowhere is the stream away from it.
  const side = await page.evaluate(() => {
    const { t, step, drop, V } = window.game, K = t.kettle, B = K.prop.body, root = t.sceneState.boatRoot, Q = root.quaternion.constructor; drop();
    return [0.25, 0.45, 0.8, 1.3].map((lean) => {
      const set = () => { B.setTranslation(root.localToWorld(new V(0.2, 2.35, 1.9)), true); B.setLinvel({ x: 0, y: 0, z: 0 }, true); B.setAngvel({ x: 0, y: 0, z: 0 }, true);
        B.setRotation(root.quaternion.clone().multiply(new Q().setFromAxisAngle(new V(0, 0, 1), lean)), true); };
      K.lidOff = true; for (let i = 0; i < 20; i++) { t.setLitres(K, 1.6); set(); step(1); }
      const at = K.rim.clone().applyQuaternion(K.prop.group.quaternion.clone().invert()), end = K.runs[K.runs.length - 1] || [9, 9];
      return { on: K.spilling, from: K.runs[0], gap: Math.hypot(Math.hypot(at.x, at.z) - end[0], at.y - end[1]) };
    });
  });
  assert.ok(side.every((s) => s.on && Math.abs(s.from[0] - 0.064) < 0.001 && s.gap < 0.01), `down the kettle's side ${JSON.stringify(side)}`);
  console.log('[PASS] Spilled from its hole, the water runs down the kettle');
  // Overfilled standing straight: the same, and not down through its shoulder or its spout.
  const over = await page.evaluate(() => {
    const { t, step, drop, V } = window.game, K = t.kettle, B = K.prop.body, root = t.sceneState.boatRoot, Q = root.quaternion.constructor; drop();
    return [0, 1.6, 3.1, 4.4].map((yaw) => {
      const set = () => { B.setTranslation(root.localToWorld(new V(0.2, 2.35, 1.9)), true); B.setLinvel({ x: 0, y: 0, z: 0 }, true); B.setAngvel({ x: 0, y: 0, z: 0 }, true);
        B.setRotation(new Q().setFromAxisAngle(new V(0, 1, 0), yaw), true); };
      K.lidOff = true; for (let i = 0; i < 20; i++) { t.setLitres(K, 1.6); K.brim = 0.003; set(); step(1); }
      const at = K.rim.clone().applyQuaternion(new Q().copy(B.rotation()).invert());
      return { on: K.spilling, out: Math.hypot(at.x, at.z), beside: at.x < 0 || Math.abs(at.z) > 0.034, runs: K.runs.length };
    });
  });
  assert.ok(over.every((s) => s.on && s.out > 0.095 && s.beside && s.runs === 5), `overfilled ${JSON.stringify(over)}`);
  // 7. Puddles that meet: no darker middle, and colour spreads to both without being lost.
  const met = await page.evaluate(() => {
    const { t, step, stand, drop, V } = window.game, S = t.sceneState, R = S.renderer, at = (x, z) => S.boatRoot.localToWorld(new V(x, 1.9, z));
    window.game.place(t.kettle.prop, ...S.boatRoot.localToWorld(new V(-1.2, 1.6, 3)).toArray());   // out of the picture
    drop(); t.vessels.forEach((v) => t.setLitres(v, 0)); t.puddles.forEach((p) => { p.wet = 0; }); stand(0.2, 3.1, 0, -0.75); step(2);
    const pour = (x, liquid) => t.spillOnto(at(x, 1.9), 0.8, liquid);
    pour(0); pour(0.45); step(150);
    const two = t.puddles.filter((p) => p.wet > 0), y = two[0].y;
    window.game.drawing = true; step(1);
    const read = (seen) => {
      two.forEach((p, i) => { p.mesh.visible = seen[i]; });
      R.setRenderTarget(S.rt); R.render(S.scene, S.camera);
      const out = [0.05, 0.225, 0.4].map((x) => { const q = S.boatRoot.localToWorld(new V(x, y, 1.86)).project(S.camera), px = new Uint8Array(4);
        R.readRenderTargetPixels(S.rt, Math.floor((q.x + 1) / 2 * S.rt.width), Math.floor((q.y + 1) / 2 * S.rt.height), 1, 1, px); return px[0]; });
      R.setRenderTarget(null); return out; };
    const o = { n: two.length, bare: read([false, false]), one: read([true, false]), other: read([false, true]), both: read([true, true]) };
    window.game.drawing = false;
    t.puddles.forEach((p) => { p.wet = 0; }); step(2);
    pour(0, { color: [0.1, 0.04, 0], strength: 1 }); pour(0.45); step(60);
    const pair = t.puddles.filter((p) => p.wet > 0), dye = () => pair.reduce((a, p) => a + p.wet * p.strength, 0) / pair.reduce((a, p) => a + p.wet, 0);
    const d0 = dye(); o.early = pair.map((p) => p.strength); step(1500); o.late = pair.map((p) => p.strength); o.kept = dye() / d0; o.color = pair.map((p) => p.color);
    pour(0, undefined); o.thinned = pair[0].strength; return o;
  });
  const close = (a, b) => Math.abs(a - b) <= 3;
  assert.ok(met.n === 2 && met.bare[1] - met.one[1] > 8 && close(met.both[1], met.one[1]) && close(met.both[1], met.other[1]) && close(met.both[0], met.one[0]) && close(met.both[2], met.other[2]), `one darkness where puddles meet ${JSON.stringify(met)}`);
  assert.ok(met.early[0] - met.early[1] > 0.5 && Math.abs(met.late[0] - met.late[1]) < 0.12 && Math.abs(met.kept - 1) < 0.05 && met.color.every((c) => Math.abs(c[0] - 0.1) < 0.001) && met.thinned < met.late[0] * 0.75, `colours even out ${JSON.stringify(met)}`);
  console.log('[PASS] Puddles that meet are no darker, and their colours even out');
  // 8. As a player has it, in its own time: the graphics card is asked to prepare nothing at the first spill, or the game would stop for it.
  const own = await browser.newPage();
  own.on('pageerror', (e) => errors.push(e.message));
  await own.addInitScript(() => { const C = WebGL2RenderingContext.prototype, link = C.linkProgram; window.links = 0; C.linkProgram = function (p) { window.links++; return link.call(this, p); }; });
  await own.goto(page.url());
  await own.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  await own.waitForTimeout(1500);
  const first = await own.evaluate(async () => {
    const t = window.__littleTugTest, wait = (ms) => new Promise((f) => setTimeout(f, ms)), before = window.links;
    Object.assign(t.player, { x: 0.2, z: 3.1, yaw: 0, pitch: -0.75 }); await wait(500);
    t.spillOnto(t.sceneState.boatRoot.localToWorld(new (t.eyePos().constructor)(0.2, 2, 1.9)), 0.5);
    for (let i = 0; i < 40 && !t.puddles.some((p) => p.mesh.visible); i++) await wait(100);
    await wait(500);
    return { before, after: window.links, seen: t.puddles.some((p) => p.mesh.visible) };
  });
  assert.ok(first.seen && first.before > 5 && first.after === first.before, `ready for the first spill ${JSON.stringify(first)}`);
  console.log('[PASS] Nothing is left to prepare at the first spill');
  assert.deepEqual(errors, []);
  console.log('\nALL VESSEL CHECKS PASSED!');
} finally {
  await browser.close();
}
