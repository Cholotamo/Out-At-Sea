/**
 * The tap, the sink and the kettle (docs/galley-design.md): the lever turned by a hand and staying where it is put, on or off; the
 * stream landing on what is under it; the kettle picked up by its handle, upright, not pocketable, heavier full; filled in about
 * 8 s under the tap with its lid up; drawn to the middle of the ring; boiling in 60 s full and 20 s with a mug, whistling, quiet
 * off the fire; its lid coming off when tilted or knocked, the water spilling over the rim into a puddle and never out of the spout;
 * the lid back as it is picked up; and all staying put in a swell; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { viewport: { width: 900, height: 415 }, audio: true, mode: 'touch' });

  const r = await page.evaluate(() => {
    const { t, step, stand, take, hand, drop, pickAt, place, prop, lookAt, V } = window.game, out = {};
    const tap = t.tap, lever = tap.lever, k = t.kettle, kp = k.prop, s = t.stove, S = t.sceneState;
    const world = (x, y, z) => S.boatRoot.localToWorld(new V(x, y, z)), aboard = () => S.boatRoot.worldToLocal(new V().copy(kp.body.translation()));
    const voices = () => t.getAudioState().continuous.activeSummary, up = () => new V(0, 1, 0).applyQuaternion(kp.group.quaternion).y;
    const full = () => k.litres / 1.6, fill = (share) => t.setLitres(k, share * 1.6);
    const TOP = 1.33 + 0.85, SINK = { x: -1.7425, y: TOP - 0.15 + 0.065, z: -1 }, knob = () => lever.group.localToWorld(new V(0, 0.1, 0));
    const ring = s.group.localToWorld(new V(0.04, 0.19 + 0.014 + 0.065, -0.11));
    const at = () => t.jointAngle(lever);

    // 1. At rest: the kettle empty beside the ring, the tap off.
    step(120);
    const home = aboard();
    out.rest = { y: home.y, up: up(), water: full(), onRing: k.onRing, on: tap.on, at: at() };
    t.setSeaCalm(false); let moved = 0; step(1200, () => { moved = Math.max(moved, aboard().distanceTo(home)); });
    out.swell = { moved, on: tap.on }; t.setSeaCalm(true); step(120);

    // 2. The lever, wiped down and up by a hand.
    stand(-1.05, -0.95);
    const pull = (dy) => { const p = pickAt(knob()); const name = p && p.prop.name; take(lever, knob(), 1); step(5); for (let i = 0; i < 30; i++) { t.applyClutchDrag(0, dy, 'touch'); step(); } drop(); step(60); return { name, at: at(), on: tap.on }; };
    out.pull = pull(2.2); step(30); out.stream = { fall: tap.fall, into: tap.into === k, heard: voices() };
    step(600); out.stays = tap.on;
    out.push = pull(-2.2);

    // A nudge that does not reach the middle falls back.
    lever.body.setAngvel({ x: 0, y: 0, z: -2.2 }, true); step(60); out.nudge = { at: at(), on: tap.on };
    const turn = (on) => { for (let i = 0; i < 200 && tap.on !== on; i++) { lever.body.setAngvel({ x: 0, y: 0, z: on ? -5 : 5 }, true); step(); } step(40); };

    // 3. The kettle in the hand: by its handle, upright, and into the sink with it.
    stand(-0.95, 0.2); const p = pickAt(kp.group.localToWorld(new V(0.05, 0, 0))); out.picked = p && p.prop.name;
    take(kp, p.point, 1); step(60);
    out.held = { up: up(), held: !!t.holdForProp(kp), grip: t.holdForProp(kp).local.y };
    const sag = () => { stand(0, 1.5, 3, -0.2); hand(kp, 0.6, 1); step(150); const h = t.holdForProp(kp), g = new V().copy(h.local).applyQuaternion(kp.group.quaternion).add(kp.group.position); const d = t.handPlace(h).y - g.y; return { d, walk: t.heldWalkFactor(), up: up() }; };
    out.light = sag(); drop();

    // 4. Under the tap.
    stand(-1.05, -0.95); place(kp, ...world(SINK.x + 0.04, SINK.y + 0.01, SINK.z + 0.03).toArray(), { yaw: 0.6 }); step(60);
    turn(true); let n = 0, lid = 0; const w0 = full();
    while (full() < 1 && n < 900) { step(); n++; lid = Math.max(lid, k.lid); }
    out.fill = { s: n / 60, w0, lid, into: tap.into === k, heard: voices() };
    turn(false); step(60); out.shut = { lid: k.lid, water: full(), mass: kp.body.mass() };
    out.full = sag(); drop();

    // 5. Over the ring: drawn to its middle in the hand, then left there.
    stand(-0.85, 0.1); place(kp, ring.x, ring.y + 0.1, ring.z); step(); take(kp, kp.group.localToWorld(new V(0, 0.185, 0)), 1);
    const h = t.holdForProp(kp), aimOff = () => { const q = ring.clone(); q.x += 0.05; q.z += 0.06; q.y += 0.185 + 0.06; const d = lookAt(q); h.depth = h.depthTarget = d; h.offsetLat = h.offsetVert = 0; };
    aimOff(); step(90, aimOff); const mid = aboard(), want = S.boatRoot.worldToLocal(ring.clone());
    out.drawn = Math.hypot(mid.x - want.x, mid.z - want.z);
    for (let i = 0; i < 60; i++) { t.applyClutchDrag(0, 0.5, 'touch'); step(); } drop(); step(90);
    const sat = aboard(); out.sat = { off: Math.hypot(sat.x - want.x, sat.z - want.z), onRing: k.onRing };

    // 6. On the fire. Frames without sound are many: the clock is the game's.
    const fuel = (a) => { for (let i = 0; Math.abs(t.jointAngle(s.wheel) - a) > 0.05 && i < 400; i++) { s.wheel.body.setAngvel({ x: Math.sign(a - t.jointAngle(s.wheel)) * 3, y: 0, z: 0 }, true); step(); } step(3); };
    const put = (water) => { drop(); place(kp, ring.x, ring.y, ring.z); step(30); k.heat = 0; fill(water); };
    const light = () => { s.lit = true; s.litFor = 2; };
    const boil = (water) => { put(water); light(); let i = 0; while (!k.boiling && i < 8000) { step(10); i += 10; } return i / 60; };
    fuel(5.5); put(1); step(120); out.cold = k.heat;
    out.whole = boil(1); out.first = k.whistle; step(480); out.boiled = { whistle: k.whistle, steam: k.steam, heard: voices(), wide: s.flames.userData.flames.scale.x, onRing: k.onRing };
    step(1800); out.keeps = full();
    place(kp, ...world(-1.77, TOP + 0.07, -0.5).toArray()); step(300);
    out.off = { whistle: k.whistle, heat: k.heat, noise: k.noise, steam: k.steam };
    out.mug = boil(0.25); put(0); light(); step(600); out.dry = { heat: k.heat, boiling: k.boiling };
    fuel(1.5); out.low = boil(0.25); fuel(0);

    // 7. The lid: on under 60 degrees, off when lying, and the water with it, into a puddle.
    const FLOOR = 1.33 + 0.12, wet = () => t.puddles.reduce((a, p) => a + p.wet / 1.6, 0), listed = () => !!prop('kettle lid');
    const lay = (deg) => { kp.body.setTranslation(world(0, FLOOR, 1.2), true); kp.body.setLinvel({ x: 0, y: 0, z: 0 }, true); kp.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      const a = deg * Math.PI / 360; kp.body.setRotation({ x: 0, y: 0, z: Math.sin(a), w: Math.cos(a) }, true); };
    out.before = { wet: wet(), listed: listed(), off: k.lidOff };
    fill(0.5); stand(0.3, 2.2); lay(40); step(2); out.leant = { off: k.lidOff, water: full() };
    lay(90); step(10); out.tipped = { spilling: k.spilling, off: k.lidOff, up: up(), listed: listed() }; step(300);
    const lp = k.lidProp, lidAt = S.boatRoot.worldToLocal(lp.group.position.clone());
    out.empty = { water: full(), wet: wet(), n: t.puddles.filter((p) => p.wet > 0).length, seen: t.puddles.some((p) => p.mesh.visible), lidY: lidAt.y, apart: lp.group.position.distanceTo(kp.group.position), spilling: k.spilling };
    // It can be picked up by itself; the kettle taken in the other hand has it back.
    stand(lidAt.x, lidAt.z + 0.6, 0, -1.1); const lpick = pickAt(lp.group.position.clone()); out.lidPicked = lpick && lpick.prop.name;
    if (lpick) { take(lp, lpick.point, -1); step(60); } out.lidHeld = !!t.holdForProp(lp);
    hand(kp, 0.6, 1); step(2); out.flying = k.lidBack; step(60);
    out.back = { off: k.lidOff, listed: listed(), held: !!t.holdForProp(lp), shown: k.lidPart.visible, loose: lp.group.visible, up: up(), fly: k.lidBack }; drop();
    // Dropped from half a metre, upright: off, and some of the water out. Set down from a few centimetres: on.
    const fall = (h) => { place(kp, ...world(0.6, 1.33 + 0.065 + h, 2).toArray()); fill(0.8); step(1); let off = false; step(90, () => { off = off || k.lidOff; }); return { off, water: full(), up: up() }; };
    stand(0.3, 4); out.set = fall(0.06); out.fell = fall(0.5);
    t.respawnProp(kp); step(60); out.home = { off: k.lidOff, listed: listed(), d: aboard().distanceTo(home) };
    // A puddle on the counter keeps to it; and they dry.
    fill(1); place(kp, ...world(-1.77, TOP + 0.1, -0.45).toArray()); k.lidOff || lay(0); kp.body.setTranslation(world(-1.77, TOP + 0.1, -0.45), true); kp.body.setRotation({ x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 }, true); step(150);
    out.edges = t.puddles.filter((p) => p.wet > 0 && p.y > TOP - 0.02).map((p) => ({ reach: Math.max(...p.reach), least: Math.min(...p.reach), wet: p.wet }));
    t.respawnProp(kp); const w1 = wet(); step(600); out.dries = w1 - wet();
    out.pocketable = kp.pocketable;
    // Something else under the tap only gets wet.
    const mug = prop('mug'); stand(-1.05, -0.95); place(mug, ...world(SINK.x, TOP - 0.1, SINK.z).toArray()); step(60); turn(true); step(60);
    out.onMug = { fall: tap.fall, into: tap.into === k }; turn(false);
    return out;
  });
  console.log(JSON.stringify(r));
  assert.ok(r.rest.up > 0.99 && !r.rest.water && !r.rest.onRing && !r.rest.on && r.swell.moved < 0.03 && !r.swell.on, `starts beside the ring, and stays in a swell ${JSON.stringify([r.rest, r.swell])}`);
  console.log('[PASS] The kettle starts empty beside the ring and stays there in a swell');
  assert.ok(r.pull.name === 'tap lever' && r.pull.on && r.pull.at > 1.1 && r.stays && !r.push.on && r.push.at < 0.1 && !r.nudge.on && r.nudge.at < 0.1, `the lever ${JSON.stringify([r.pull, r.stays, r.push, r.nudge])}`);
  assert.ok(r.stream.fall > 0.35 && r.stream.fall < 0.42 && !r.stream.into && /tap/.test(r.stream.heard), `runs into the sink ${JSON.stringify(r.stream)}`);
  console.log('[PASS] The lever goes by hand, tips over to on or off and stays; the water falls into the sink');
  assert.ok(r.picked === 'kettle' && r.held.held && r.held.up > 0.97 && Math.abs(r.held.grip - 0.185) < 1e-3 && !r.pocketable, `held by its handle, upright ${JSON.stringify([r.picked, r.held])}`);
  assert.ok(r.full.d > r.light.d + 0.03 && r.full.d < 0.12 && r.full.up > 0.97 && r.full.walk < r.light.walk - 0.01, `heavier full ${JSON.stringify([r.light, r.full])}`);
  assert.ok(Math.abs(r.fill.s - 8 * (1 - r.fill.w0)) < 0.4 && r.fill.lid > 0.95 && r.fill.into && /fill/.test(r.fill.heard) && r.shut.lid < 0.05 && Math.abs(r.shut.mass - 2.9) < 0.05, `fills in 8 s, lid up ${JSON.stringify([r.fill, r.shut])}`);
  assert.ok(r.onMug.fall < 0.35 && !r.onMug.into, `lands on a mug ${JSON.stringify(r.onMug)}`);
  console.log('[PASS] Held upright by its handle, filled under the tap in 8 s, and heavier for it');
  assert.ok(r.drawn < 0.04 && r.sat.off < 0.05 && r.sat.onRing, `drawn to the middle of the ring ${JSON.stringify([r.drawn, r.sat])}`);
  assert.ok(r.cold === 0 && Math.abs(r.whole - 60) < 3 && Math.abs(r.mug - 20) < 2 && r.low > r.mug * 1.6 && !r.dry.heat && !r.dry.boiling, `boils in time ${JSON.stringify([r.whole, r.mug, r.low, r.dry])}`);
  assert.ok(r.first < 0.1 && r.boiled.whistle === 1 && r.boiled.steam > 0.9 && /boil/.test(r.boiled.heard) && /whistle/.test(r.boiled.heard) && r.boiled.wide > 1.5 && r.keeps === 1, `whistles, and never boils dry ${JSON.stringify(r.boiled)}`);
  assert.ok(r.off.whistle === 0 && r.off.noise < 0.05 && r.off.heat > 0.9 && r.off.steam > 0.1 && r.off.steam < 0.5, `quiet off the fire, still hot ${JSON.stringify(r.off)}`);
  console.log('[PASS] Centred on the ring; boils by how much is in it, steams, whistles, and quietens off the fire');
  assert.ok(!r.before.wet && !r.before.listed && r.before.off === false && !r.leant.off && r.leant.water === 0.5, `the lid stays on ${JSON.stringify([r.before, r.leant])}`);
  assert.ok(r.tipped.spilling && r.tipped.off && r.tipped.listed && r.empty.water < 0.02 && !r.empty.spilling && r.empty.wet > 0.4 && r.empty.wet <= 0.5001 && r.empty.n < 4 && r.empty.seen && r.empty.lidY < 1.45 && r.empty.apart > 0.06, `tipped over, the lid falls off and it spills ${JSON.stringify([r.tipped, r.empty])}`);
  assert.ok(r.lidPicked === 'kettle lid' && r.lidHeld && r.flying > 0 && !r.back.off && !r.back.listed && !r.back.held && r.back.shown && !r.back.loose && !r.back.fly && r.back.up > 0.97, `the lid comes back ${JSON.stringify([r.lidPicked, r.lidHeld, r.flying, r.back])}`);
  assert.ok(!r.set.off && Math.abs(r.set.water - 0.8) < 1e-6 && r.fell.off && r.fell.water < 0.65, `knocked off by a fall ${JSON.stringify([r.set, r.fell])}`);
  assert.ok(!r.home.off && !r.home.listed && r.home.d < 0.05 && r.edges.length && r.edges.every((e) => e.least < 0.3) && r.dries > 0.02, `puddles ${JSON.stringify([r.home, r.edges, r.dries])}`);
  console.log('[PASS] Tilted or knocked, the lid comes off and the water spills into a puddle; picked up, it has its lid again');
  assert.deepEqual(errors, []);
  console.log('\nALL WATER CHECKS PASSED!');
} finally {
  await browser.close();
}
