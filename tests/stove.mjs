/**
 * The galley's stove (docs/galley-design.md): level while the boat rolls and what stands on it staying there, rocked by
 * a shove but not to be taken hold of; its wheel turned by a hand going round, with real fingers too, stopping at both
 * ends, kept where it is left; fire only by lighter at the ring and only with fuel, low and high in steps, out with the
 * wheel; the lantern still lit as before; its sounds, smoke and glow; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { viewport: { width: 900, height: 415 }, audio: true, mode: 'touch' });

  const r = await page.evaluate(() => {
    const { t, step, stand, take, hand, drop, pickAt, place, prop, lookAt, V } = window.game, out = {};
    const s = t.stove, w = s.wheel, lt = t.lighter, S = t.sceneState;
    const lean = (q) => { const u = new V(0, 1, 0).applyQuaternion(S.boatRoot.quaternion.clone().copy(q)); return Math.atan2(-u.x, u.y); };
    const onStove = (x, y, z) => new V(x, y, z).applyQuaternion(s.group.quaternion).add(s.group.position);
    const ring = () => onStove(0.04, 0.2, -0.11), at = () => t.jointAngle(w), counts = () => t.getAudioState().impacts.counts;

    // 1. At rest, level, wheel shut, no fire.
    step(60);
    out.rest = { lean: lean(s.body.rotation()), wheel: at(), fuel: s.fuel, lit: s.lit };

    // 2. In the swell: how far the boat leans, and the stove; the crate's weight apart, a mug on its iron stays.
    const mug = prop('mug'); stand(1.2, -1);
    place(mug, ...onStove(0.12, 0.26, 0.1).toArray()); step(60);
    const rides = () => new V().copy(mug.body.translation()).sub(s.group.position), set = rides();
    t.setSeaCalm(false);
    let boat = 0, stove = 0, wheelMoved = 0;
    step(1500, () => { boat = Math.max(boat, Math.abs(lean(t.boatState.quat || S.boatRoot.quaternion))); stove = Math.max(stove, Math.abs(lean(s.body.rotation()))); wheelMoved = Math.max(wheelMoved, Math.abs(at())); });
        out.swell = { boat, stove, wheelMoved, mug: rides().distanceTo(set) };
    t.setSeaCalm(true); t.respawnProp(mug); step(200);

    // 3. Nothing to hold but the wheel; a shove rocks it, within its stops, and it comes to rest.
    stand(-0.75, 0.1);
    const pick = (p) => { const k = pickAt(p); return k && k.prop.name; };
    out.pick = { side: pick(onStove(0.22, 0.05, -0.12)), top: pick(onStove(0.1, 0.19, 0.1)), hub: pick(onStove(0.295, -0.03, 0.08)), between: pick(onStove(0.295, 0.01, 0.105)), rim: pick(onStove(0.295, 0.06, 0.08)) };
    s.body.applyTorqueImpulse({ x: 0, y: 0, z: 4 }, true);
    let rock = 0; step(200, () => { rock = Math.max(rock, Math.abs(lean(s.body.rotation()))); });
    step(200); out.shove = { rock, after: lean(s.body.rotation()) };

    // 4. The wheel by a hand going round, `turns` of a circle, `frames` to one.
    const PX = 0.0032, R = 0.09;
    const round = (from, turns, frames, side = 1, scale = 1) => {
      const c = onStove(0.295, -0.03, 0.08), p = c.clone().add(new V(0, R * Math.cos(from), R * Math.sin(from)));
      const k = pickAt(p); take(w, k.point, side); step(20);
      const before = at(); let a = from, rocked = 0;
      for (let i = 0; i < Math.round(Math.abs(turns) * frames); i++) {
        const b = a + Math.sign(turns) * 2 * Math.PI / frames;
        t.applyClutchDrag(-(Math.sin(b) - Math.sin(a)) * R * scale / PX, (Math.cos(a) - Math.cos(b)) * -R * scale / PX * -1, 'touch'); a = b;
        step(); rocked = Math.max(rocked, Math.abs(lean(s.body.rotation())));
      }
      step(20); const o = { before, after: at(), held: !!t.holdForProp(w), rocked }; drop(); step(90); o.left = at(); step(120); o.kept = at() - o.left; return o;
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
    out.blocked = { ...light(1, 0.1), on: crate.body.translation().y - s.group.position.y };
    t.respawnProp(crate); step(30); out.freed = light(1, 0.1).lit; turnTo(0); drop();
    return out;
  });
  console.log(JSON.stringify(r));
  assert.ok(Math.abs(r.rest.lean) < 0.01 && Math.abs(r.rest.wheel) < 0.02 && !r.rest.fuel && !r.rest.lit, 'starts level, shut and out');
  assert.ok(r.swell.boat > 0.03 && r.swell.stove < r.swell.boat * 0.6 && r.swell.wheelMoved < 0.05, `hangs level in the swell ${JSON.stringify(r.swell)}`);
  assert.ok(r.swell.mug < 0.03, `a mug stays on it ${r.swell.mug}`);
  console.log('[PASS] Level while the boat rolls, and a mug stays where it was put');
  assert.ok(r.pick.side === null && r.pick.top === null && [r.pick.hub, r.pick.between, r.pick.rim].every((n) => n === 'stove wheel'), `only the wheel is held ${JSON.stringify(r.pick)}`);
  assert.ok(r.shove.rock > 0.04 && r.shove.rock < 0.2 && Math.abs(r.shove.after) < 0.01, `rocks and settles ${JSON.stringify(r.shove)}`);
  assert.ok(r.open.held && r.open.after > 5.6 && r.open.rocked > 0.005 && r.open.rocked < 0.12, `one turn of the hand opens it ${JSON.stringify(r.open)}`);
  assert.ok(r.back.after < r.back.before - 2 && r.wide.left < 6.6 && [r.open, r.back, r.wide].every((o) => Math.abs(o.kept) < 0.01), `turns back, stops, and stays where left ${JSON.stringify([r.back, r.wide])}`);
  assert.ok(r.end.fuel === 2 && !r.end.lit && r.unlit.fuel === 2 && !r.unlit.lit, 'fuel alone does nothing');
  console.log('[PASS] Rocks when shoved; the wheel turns with the hand, stops at its end and stays put');
  assert.ok(r.dry.touch && !r.dry.lit && !r.dry.far, `no fuel, no fire ${JSON.stringify(r.dry)}`);
  for (const o of [r.right, r.left]) assert.ok(o.touch && o.lit - o.touch >= 55 && o.lit - o.touch < 90 && o.glow < 0.6 && o.glows === 1, `lit at the ring in about a second, low then high ${JSON.stringify(o)}`);
  assert.ok(r.caught === 1 && r.high.glow === 1 && r.high.tint > 0.4 && r.high.flames && r.low.fuel === 1 && r.low.glow === 0.55 && r.again === 1 && r.smoke, `burns in steps ${JSON.stringify([r.high, r.low])}`);
  assert.ok(!r.shut.lit && !r.shut.tint && !r.shut.flames && !r.stays && !r.smokeGone, 'the wheel puts it out, for good');
  assert.ok(!r.off.lit && !r.off.touch && !r.waiting.lit && r.both, `not from a way off; opened under a waiting flame it catches ${JSON.stringify([r.off, r.waiting, r.both])}`);
  assert.ok(!r.blocked.lit && r.freed, `what stands on the ring is in the way ${JSON.stringify([r.blocked, r.freed])}`);
  console.log('[PASS] Lit by the lighter at the ring, only with fuel; low, high and out by the wheel');
  assert.deepEqual(errors, []);
  console.log('\nALL STOVE CHECKS PASSED!');
} finally {
  await browser.close();
}
