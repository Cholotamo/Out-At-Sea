/**
 * The galley's stove (docs/galley-design.md): bolted down, not to be taken hold of, and what stands on it stays there in a swell; its wheel turned by a hand going round, with real fingers too, stopping at both
 * ends, kept where it is left; fire only by lighter at the ring and only with fuel, low and high in steps, out with the
 * wheel; the lantern still lit as before; its sounds, smoke and glow; the fire dulled by the cabin's wall; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { viewport: { width: 900, height: 415 }, audio: true, mode: 'touch' });

  const r = await page.evaluate(async () => {
    const { t, step, stand, press, take, hand, drop, pickAt, place, prop, lookAt, V } = window.game, out = {};
    const s = t.stove, w = s.wheel, lt = t.lighter, S = t.sceneState;
    const onStove = (x, y, z) => s.group.localToWorld(new V(x, y, z));
    const ring = () => onStove(0.04, 0.2, -0.11), at = () => t.jointAngle(w), counts = () => t.getAudioState().impacts.counts;

    // 1. At rest: wheel shut, no fire. The kettle has its own test (water.mjs): out of the way here.
    place(prop('kettle'), 1.2, 1.5, 1.6);
    step(60);
    out.rest = { wheel: at(), fuel: s.fuel, lit: s.lit };

    // 2. In the swell it stays put aboard, and a mug on its iron with it.
    const mug = prop('mug'); stand(1.2, -1);
    place(mug, ...onStove(0.12, 0.26, 0.1).toArray()); step(60);
    const rides = () => s.group.worldToLocal(new V().copy(mug.body.translation())), aboard = () => S.boatRoot.worldToLocal(onStove(0, 0, 0));
    const set = rides(), home = aboard();
    t.setSeaCalm(false);
    let boat = 0, moved = 0, wheelMoved = 0;
    step(1500, () => { boat = Math.max(boat, new V(0, 1, 0).applyQuaternion(t.boatState.quat).angleTo(new V(0, 1, 0))); moved = Math.max(moved, aboard().distanceTo(home)); wheelMoved = Math.max(wheelMoved, Math.abs(at())); });
    out.swell = { boat, moved, wheelMoved, mug: rides().distanceTo(set) };
    // Calm from one frame to the next, the boat leaps, and the deck may pass what lies on it: a rope that hangs through it knocks on and on, and takes the room of the sounds counted below.
    t.setSeaCalm(true); t.respawnProp(mug); t.ropes.forEach((rope) => t.respawnProp(rope.segments[0])); step(200);

    // 3. Nothing to hold but the wheel.
    stand(-0.75, 0.1);
    const pick = (p) => { const k = pickAt(p); return k && k.prop.name; };
    out.pick = { side: pick(onStove(0.22, 0.05, -0.12)), top: pick(onStove(0.1, 0.19, 0.1)), hub: pick(onStove(0.295, -0.03, 0.08)), between: pick(onStove(0.295, 0.01, 0.105)), rim: pick(onStove(0.295, 0.06, 0.08)) };

    // 4. The wheel by a hand going round, `turns` of a circle, `frames` to one.
    const PX = 0.0032, R = 0.09;
    const round = (from, turns, frames, side = 1, scale = 1) => {
      const c = onStove(0.295, -0.03, 0.08), p = c.clone().add(new V(0, R * Math.cos(from), R * Math.sin(from)));
      const k = pickAt(p); take(w, k.point, side); step(20);
      const before = at(); let a = from;
      for (let i = 0; i < Math.round(Math.abs(turns) * frames); i++) {
        const b = a + Math.sign(turns) * 2 * Math.PI / frames;
        t.applyClutchDrag(-(Math.sin(b) - Math.sin(a)) * R * scale / PX, (Math.cos(a) - Math.cos(b)) * -R * scale / PX * -1, 'touch'); a = b;
        step();
      }
      step(20); const o = { before, after: at(), held: !!t.holdForProp(w) }; drop(); step(90); o.left = at(); step(120); o.kept = at() - o.left; return o;
    };
    out.open = round(0, 1, 90);
    out.back = round(0.5, -0.5, 60, -1);
    out.wide = round(0, 1, 60, 1, 1.4);
    out.end = { angle: at(), fuel: s.fuel, lit: s.lit };

    // 5. Lighting. The lighter aimed `gap` short of the ring.
    const turnTo = (a) => { for (let n = 0; Math.abs(at() - a) > 0.05 && n < 400; n++) { w.body.setAngvel({ x: Math.sign(a - at()) * 3, y: 0, z: 0 }, true); step(); } w.body.setAngvel({ x: 0, y: 0, z: 0 }, true); step(5); };
    const light = (side, gap, x = -0.75, z = 0.1) => {
      drop(); t.respawnProp(lt.prop); stand(x, z, 0.2, 0); hand(lt.prop, 0.6, side); step(40);
      const o = { far: lt.open, held: !!t.holdForProp(lt.prop) }, d = lookAt(ring()), h = t.holdForProp(lt.prop); h.depth = h.depthTarget = d - gap; let n = 0;
      step(240, () => { n++; if (lt.touching && !o.touch) o.touch = n; if (s.lit && !o.lit) o.lit = n; if (o.lit && n === o.lit + 5) o.glow = s.glow; });
      o.glows = s.glow; o.open = lt.open; return o;
    };
    turnTo(0); out.dry = light(1, 0.1);                        // no fuel
    drop(); turnTo(5); step(60); out.unlit = { fuel: s.fuel, lit: s.lit };   // fuel alone
    await window.testClock.real(2500);   // sounds end in real time, and only so many play at once
    const c0 = counts().burner;
    out.right = light(1, 0.1); out.caught = counts().burner - c0;
    const tint = S.lampUniforms.uStoveTint.value;
    out.high = { glow: s.glow, tint: tint.x, flames: s.flames.visible };
    drop(); turnTo(1.5); out.low = { glow: s.glow, fuel: s.fuel };
    turnTo(5); out.again = s.glow;
    step(300); out.smoke = s.smoke.visible;
    turnTo(0); step(5); out.shut = { lit: s.lit, glow: s.glow, tint: tint.x, flames: s.flames.visible };
    turnTo(5); out.stays = s.lit; step(1200); out.smokeGone = s.smoke.visible;
    out.left = light(-1, 0.1, -0.7, -0.1); drop(); turnTo(0);
    turnTo(5); out.off = light(1, 0.6); drop(); turnTo(0);
    // The other hand on the wheel, the lighter already burning there.
    out.waiting = light(1, 0.1); turnTo(3); step(80); out.both = s.lit; drop(); turnTo(0);

    // A thing standing on the ring keeps the lighter out by being solid; lifted off, it lights.
    const crate = prop('bucket'); turnTo(5); place(crate, ...onStove(0, 0.44, -0.06).toArray()); step(90);
    out.blocked = { ...light(1, 0.1), on: crate.body.translation().y - onStove(0, 0, 0).y };
    t.respawnProp(crate); step(30); out.freed = light(1, 0.1).lit; turnTo(0); drop();

    // Through the cabin's wall: dull and faint beside it, gone further off, and no jump on the way out.
    const door = t.constrained.find((c) => c.doorway), angle = (a) => {
      door.body.setRotation({ x: 0, y: -Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); still(door.body);
      door.latchEngaged = a < door.latch.autoAngle; door.openDetent = a > door.joint.limits[1] - 0.16;
    };
    const still = (b) => { b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); };
    const fire = (x, z) => { stand(x, z); const v = t.getAudioState().continuous.voices.burner; return { gain: v.currentGain, hz: v.cutoffHz }; };
    turnTo(5); s.lit = true; step(30);
    const heard = (a) => { angle(a); step(5); return { by: fire(-0.7, 0.2), beside: fire(2.6, 0.2), aft: fire(0, 6), far: fire(0, 8), open: t.getAudioState().metrics.doorOpen }; };
    out.wall = { shut: heard(0), open: heard(1.84), step: 0 };
{ // Walked out, frame by frame.
      stand(-0.93, 3, Math.PI); let was = null; const now = () => t.getAudioState().continuous.voices.burner.currentGain;
      press('w', 150, () => { const n = now(); if (was !== null) out.wall.step = Math.max(out.wall.step, Math.abs(n - was)); was = n; }); out.wall.out = t.player.z; }
    angle(0); turnTo(0);
    return out;
  });
  console.log(JSON.stringify(r));
  assert.ok(Math.abs(r.rest.wheel) < 0.02 && !r.rest.fuel && !r.rest.lit, 'starts shut and out');
  assert.ok(r.swell.boat > 0.03 && r.swell.moved < 0.001 && r.swell.wheelMoved < 0.05, `stays put in the swell ${JSON.stringify(r.swell)}`);
  assert.ok(r.swell.mug < 0.03, `a mug stays on it ${r.swell.mug}`);
  console.log('[PASS] Stays put in the swell, wheel and all, and a mug stays where it was put');
  assert.ok(r.pick.side === null && r.pick.top === null && [r.pick.hub, r.pick.between, r.pick.rim].every((n) => n === 'stove wheel'), `only the wheel is held ${JSON.stringify(r.pick)}`);
  assert.ok(r.open.held && r.open.after > 5.6, `one turn of the hand opens it ${JSON.stringify(r.open)}`);
  assert.ok(r.back.after < r.back.before - 2 && r.wide.left < 6.6 && [r.open, r.back, r.wide].every((o) => Math.abs(o.kept) < 0.01), `turns back, stops, and stays where left ${JSON.stringify([r.back, r.wide])}`);
  assert.ok(r.end.fuel === 2 && !r.end.lit && r.unlit.fuel === 2 && !r.unlit.lit, 'fuel alone does nothing');
  console.log('[PASS] Only the wheel is held; it turns with the hand, stops at its end and stays put');
  assert.ok(r.dry.touch && !r.dry.lit && !r.dry.far, `no fuel, no fire ${JSON.stringify(r.dry)}`);
  for (const o of [r.right, r.left]) assert.ok(o.touch && o.lit - o.touch >= 55 && o.lit - o.touch < 90 && o.glow < 0.6 && o.glows === 1, `lit at the ring in about a second, low then high ${JSON.stringify(o)}`);
  assert.ok(r.caught === 1 && r.high.glow === 1 && r.high.tint > 0.4 && r.high.flames && r.low.fuel === 1 && r.low.glow === 0.55 && r.again === 1 && r.smoke, `burns in steps ${JSON.stringify([r.high, r.low])}`);
  assert.ok(!r.shut.lit && !r.shut.tint && !r.shut.flames && !r.stays && !r.smokeGone, 'the wheel puts it out, for good');
  assert.ok(!r.off.lit && !r.off.touch && !r.waiting.lit && r.both, `not from a way off; opened under a waiting flame it catches ${JSON.stringify([r.off, r.waiting, r.both])}`);
  assert.ok(!r.blocked.lit && r.freed, `what stands on the ring is in the way ${JSON.stringify([r.blocked, r.freed])}`);
  console.log('[PASS] Lit by the lighter at the ring, only with fuel; low, high and out by the wheel');
  { const { shut, open, step } = r.wall;
    assert.ok(open.open === 1 && !shut.open && [shut, open].every((w) => w.by.gain > 0.75 && w.by.hz > 17000 && w.far.gain < 0.004), `clear inside, gone further off ${JSON.stringify(r.wall)}`);
    assert.ok(shut.beside.hz <= 320 && shut.beside.gain > 0.03 && shut.beside.gain < shut.by.gain / 4 && shut.aft.gain < shut.beside.gain / 3, `dull and faint through the wall ${JSON.stringify(shut)}`);
    assert.ok(open.beside.hz > shut.beside.hz * 2 && open.beside.hz < 1000 && open.beside.gain > shut.beside.gain * 1.5 && open.beside.gain < open.by.gain / 2, `less so with the door open ${JSON.stringify(open)}`);
    assert.ok(r.wall.out > 4.3 && step < 0.08, `no jump in the doorway (${step}, to ${r.wall.out})`); }
  console.log('[PASS] On deck the fire is dull and faint, more so with the door shut, and gone a few steps off');
  assert.deepEqual(errors, []);
  console.log('\nALL STOVE CHECKS PASSED!');
} finally {
  await browser.close();
}
