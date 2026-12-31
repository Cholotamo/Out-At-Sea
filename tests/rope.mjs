/**
 * The rope: lies still at first; taken anywhere, with one hand or both; hangs over the rail and stays there; lies on and is stopped by
 * loose things, the closed door and the wall; never opens at its joints, however it is swung, thrown or pulled; does not stop the player; a press on a PC keeps it
 * in the hand; sinks, and comes back only once all of it is lost; and what a step with it costs; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
const errors = [];
async function open(options) {
  const { page } = await openGame(browser, { errors, ...options });
  await page.evaluate(() => {
    const g = window.game, { t, P, V, step } = g, segs = t.props.filter((p) => /^rope /.test(p.name));
    const end = (p, y) => { const q = p.body.rotation(); return new V(0, y, 0).applyQuaternion(p.group.quaternion.clone().set(q.x, q.y, q.z, q.w)).add(p.body.translation()); };
    /** How far its joints stand open, the worst, mm. */
    const gap = () => { let m = 0; for (let i = 1; i < segs.length; i++) m = Math.max(m, end(segs[i - 1], -0.3).distanceTo(end(segs[i], 0.3))); return m * 1000; };
    const at = (i) => segs[i].body.translation();
    const speed = () => Math.max(...segs.map((s) => Math.hypot(...Object.values(s.body.linvel()))));
    const finite = () => segs.every((s) => Number.isFinite(at(segs.indexOf(s)).x));
    /** Over to there in `n` frames, or turned to there, as a person would. */
    const go = (x, z, n, each) => { const a = P.x, b = P.z; step(n, (i) => { P.x = a + (x - a) * (i + 1) / n; P.z = b + (z - b) * (i + 1) / n; if (each) each(); }); };
    const look = (yaw, pitch, n = 30, each) => { const a = P.yaw, b = P.pitch; step(n, (i) => { P.yaw = a + (yaw - a) * (i + 1) / n; P.pitch = b + (pitch - b) * (i + 1) / n; if (each) each(); }); };
    const aft = () => { g.drop(); t.respawnProp(segs[0]); g.stand(-1.4, 7.2); step(40); };
    window.rope = { segs, gap, at, speed, finite, go, look, aft };
  });
  return page;
}
try {
  const page = await open();
  const out = await page.evaluate(() => {
    const g = window.game, { t, P, step } = g, { segs, gap, at, speed, finite, go, look, aft } = window.rope, out = {};
    const lowest = () => Math.min(...segs.map((s, i) => at(i).y));
    step(120); out.start = { n: segs.length, speed: speed(), low: lowest(), gap: gap() };

    // A tap finds it, wherever.
    g.stand(-1.6, 6.5); out.tap = [0, 2, 4, 7, 9].map((i) => { const p = g.pickAt(at(i)); return !!p && /^rope/.test(p.prop.name); });

    // Swung about in the hand, its skin does not leap round.
    out.turn = 0; for (const held of [1, 2, 3]) { aft(); g.take(segs[held], at(held), 1); step(5); look(P.yaw, -0.4); step(90);
      const skin = t.sceneState.scene.children.find((m) => m.name === 'rope'), q = skin.geometry.attributes.position.array, y = P.yaw; let was = null;
      step(300, (n) => { P.yaw = y + Math.sin(n / 25) * 0.6; const now = [];
        for (let i = 1; i < 18; i++) { const k = i * 108, c = [0, 1, 2].map((a) => { let v = 0; for (let j = 0; j < 6; j++) v += q[k + j * 18 + a] / 6; return v; }); now.push(new g.V(q[k] - c[0], q[k + 1] - c[1], q[k + 2] - c[2]).normalize()); }
        if (was) now.forEach((v, i) => { out.turn = Math.max(out.turn, v.angleTo(was[i]) * 57.3); }); was = now; }); }

    // Picked up, it does not whirl about: how fast its segments turn, all through the first seconds and after.
    out.whirl = [0, 0, 0]; [1, 2, 5].forEach((k, n) => { aft(); g.stand(-1.6, 6.5); g.take(segs[k], at(k), 1); const p = P.pitch;
      step(180, (i) => { P.pitch = p + (-0.2 - p) * Math.min(1, i / 48); segs.forEach((s) => { const w = s.body.angvel(); out.whirl[n] += Math.hypot(w.x, w.y, w.z) / segs.length / 180; }); }); });

    // Carried about it is never jolted: no harder than the pillow, which stands 150 m/s² at worst.
    aft(); g.stand(-1.6, 6.5); g.take(segs[2], at(2), 1); { const p = P.pitch, y = P.yaw; let was = null; out.jolt = 0;
      step(330, (i) => { P.pitch = p + (-0.25 - p) * Math.min(1, i / 40); if (i > 90) P.yaw = y + Math.sin((i - 90) / 20) * 0.6;
        const v = segs.map((s) => s.body.linvel()); if (was) v.forEach((a, k) => { out.jolt = Math.max(out.jolt, Math.hypot(a.x - was[k].x, a.y - was[k].y, a.z - was[k].z) * 60); }); was = v; }); }

    // Let go by one hand, or by the only one, it comes down about as fast as anything falls: 1.5 m take half a second.
    out.fall = [[0, 3], [0, null], [3, null]].map(([gone, kept]) => { aft(); g.stand(-1.6, 6.5); g.take(segs[gone], at(gone), 1); if (kept !== null) { step(5); g.take(segs[kept], at(kept), -1); }
      const p = P.pitch, ys = []; step(130, (i) => { P.pitch = p * (1 - Math.min(1, (i + 1) / 40)); }); const top = at(gone).y;
      t.releaseGrab(false, t.holdForProp(segs[gone])); step(150, () => ys.push(at(gone).y)); const low = Math.min(...ys); return ys.findIndex((y) => y < low + 0.1 * (top - low)) / 60; });

    // One hand in the middle, then the other further on.
    aft(); g.take(segs[4], at(4), 1); step(5); look(0, -0.3); step(30);
    out.one = { held: g.holds(segs[4]), up: at(4).y, gap: gap() };
    g.take(segs[6], at(6), -1); step(5); look(0, -0.2); step(40);
    out.both = { held: t.holdList().map((h) => h.prop.name), up: [at(4).y, at(6).y], gap: gap() };
    // Swung about, the joints hold.
    out.swing = 0; for (let k = 0; k < 6; k++) look(k % 2 ? -1.2 : 1.2, k % 3 ? -0.6 : 0.5, 14, () => { out.swing = Math.max(out.swing, gap()); });
    out.swingOk = finite();
    g.drop(); step(600); out.dropped = { speed: speed(), low: lowest(), gap: gap(), hands: t.holdList().length };

    // Over the rail, a good piece of it, and let go: that stays hanging there.
    aft(); g.take(segs[1], at(1), 1); step(5); look(0, 0); go(1.2, 6.2, 100); go(2.9, 4.5, 100); go(3.43, 1, 130); look(-Math.PI / 2, 0); step(30); look(-Math.PI / 2, -1.1, 60); step(40);
    out.overHeld = { held: g.holds(segs[1]), x: at(0).x, y: at(0).y };
    g.drop(); step(900); out.over = { top: Math.max(...segs.map((s, i) => at(i).y)), end: at(0).y, deck: segs.filter((s, i) => at(i).y < 1.75).length, speed: speed(), gap: gap() };

    // The player walks through it.
    aft(); const x0 = P.x; g.stand(-2.25, 7.6); g.press('w', 60); out.through = 7.6 - P.z; void x0;

    // Thrown by one end, that goes well away, with the rest after it.
    aft(); const h = g.take(segs[0], at(0), 1); step(5); look(-0.9, 0.2); step(20); const from = { ...at(0) };
    t.throwHeld({ strength: 0.6 }, h); out.thrown = { far: 0, gap: 0 };
    step(120, () => { const p = at(0); out.thrown.far = Math.max(out.thrown.far, Math.hypot(p.x - from.x, p.z - from.z)); out.thrown.gap = Math.max(out.thrown.gap, gap()); });
    out.thrown.held = t.holdList().length;
    return out;
  });
  console.log(JSON.stringify(out, null, 1));
  assert.equal(out.start.n, 10); assert.ok(out.start.speed < 0.02 && out.start.low > 1.68 && out.start.gap < 2, 'lies still on the deck');
  assert.ok(out.tap.every(Boolean), 'a tap finds every part of it');
  assert.ok(out.turn < 45, 'its skin does not leap round');
  assert.ok(Math.max(...out.fall) < 1.1, 'let go, it drops');
  assert.ok(out.jolt < 120, 'carried about it is not jolted');
  assert.ok(Math.max(...out.whirl) < 2, 'picked up, it does not whirl about');
  assert.ok(out.one.held === 1 && out.one.up > 2.4 && out.one.gap < 10, 'held in one hand');
  assert.ok(out.both.held.length === 2 && Math.min(...out.both.up) > 2.4 && out.both.gap < 10, 'held in both hands');
  assert.ok(out.swingOk && out.swing < 40, 'joints hold while it is swung');
  assert.ok(out.dropped.speed < 0.1 && out.dropped.low > 1.67 && out.dropped.gap < 2 && !out.dropped.hands, 'dropped, it comes to rest on the deck');
  assert.ok(out.overHeld.held === 1 && out.overHeld.x > 3.9, 'held out over the rail');
  assert.ok(out.over.top > 2.6 && out.over.end < 2.4 && out.over.deck > 1 && out.over.speed < 0.15, 'let go, it stays over the rail');
  assert.ok(out.through > 1, 'does not stop the player');
  assert.ok(out.thrown.far > 1.2 && out.thrown.gap < 60 && !out.thrown.held, 'thrown');

  const more = await page.evaluate(() => {
    const g = window.game, { t, P, step } = g, { segs, gap, at, speed, go, look, aft, finite } = window.rope, out = {};
    // Lying over the crate, it rests on it.
    const crate = g.prop('crate'); aft(); g.stand(2.5, 8);
    // Straight across it, as much on one side as on the other.
    segs.forEach((s, i) => { s.body.setLinvel({ x: 0, y: 0, z: 0 }, true); s.body.setRotation({ x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 }, true); s.body.setTranslation({ x: 2.7 - 0.6 * i, y: 2.75, z: 6.5 }, true); });
    g.place(crate, 0, 1.68 + 0.4, 6.5); step(400);
    const c = crate.body.translation(); out.crate = { above: Math.max(...segs.map((s, i) => at(i).y)) - c.y, inside: segs.filter((s, i) => Math.hypot(at(i).x - c.x, at(i).z - c.z) < 0.15 && Math.abs(at(i).y - c.y) < 0.15).length, gap: gap() };
    t.respawnProp(crate);
    // Swung hard at the back wall of the cabin and its closed door, nothing of it gets in.
    aft(); g.take(segs[1], at(1), 1); step(5); look(0, 0); go(0, 6.3, 60);
    out.wall = 9; out.wallGap = 0; const wall = () => { out.wall = Math.min(out.wall, ...segs.map((s, i) => at(i).z)); out.wallGap = Math.max(out.wallGap, gap()); };
    for (let k = 0; k < 4; k++) { go(0, 7.4, 20, wall); go(0, 5.6, 14, wall); } for (let k = 0; k < 4; k++) look(k % 2 ? -1 : 1, 0, 12, wall);
    out.wallOk = finite(); out.door = t.constrained.map((d) => d.name + ' ' + (+t.jointAngle(d).toFixed(2)));

    // Pulled at while the other end is caught fast: the grip slips, as with other things.
    aft(); const post = segs[9].body; g.take(segs[8], at(8), 1); step(5); post.setBodyType(1, true); look(0, 0);
    out.tight = 0; go(3, 8.5, 150, () => { out.tight = Math.max(out.tight, gap()); }); out.slipped = !t.holdList().length; post.setBodyType(0, true); step(5); out.tightOk = finite();

    // One end in the sea: it stays. All of it: it sinks, is lost and comes back, whole.
    aft();
    const side = { x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 }, still = { x: 0, y: 0, z: 0 };
    segs.forEach((s, i) => { const outside = i < 6; s.body.setLinvel(still, true); s.body.setAngvel(still, true); s.body.setRotation(outside ? { x: 0, y: 0, z: 1, w: 0 } : side, true);
      s.body.setTranslation(outside ? { x: 4.25, y: 3.25 - 0.6 * (6 - i), z: 6 } : { x: 3.9 - 0.6 * (i - 6), y: 2.98, z: 6 }, true); });
    step(900); out.half = { wet: segs.filter((s, i) => at(i).y < 0).length, dry: segs.filter((s, i) => at(i).y > 1.6).length };
    segs.forEach((s, i) => { s.body.setTranslation({ x: 7 + 0.6 * i, y: 0.5, z: 3 }, true); s.body.setLinvel({ x: 0, y: 0, z: 0 }, true); s.body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true); });
    let back = 0; step(120); out.sinks = at(5).y; for (let i = 1; i < 60 * 60 && !back; i++) { step(); if (at(0).y > 1.6 && at(9).y > 1.6) back = i / 60; } step(60);
    out.back = back; out.backLies = { gap: gap(), speed: speed(), low: Math.min(...segs.map((s, i) => at(i).y)) };
    return out;
  });
  console.log(JSON.stringify(more, null, 1));
  assert.ok(more.crate.above > 0.2 && !more.crate.inside && more.crate.gap < 5, 'lies on the crate');
  assert.ok(more.wallOk && more.wall > 4 && more.wallGap < 60, 'joints hold against the wall');
  assert.ok(more.slipped && more.tightOk && more.tight < 60, 'pulled too hard, the hand slips and the rope stays whole');
  assert.ok(more.half.wet > 1 && more.half.dry > 2, 'with one end aboard it is not lost');
  assert.ok(more.sinks < 0 && more.back > 0 && more.backLies.gap < 3 && more.backLies.low > 1.67, 'all of it lost, it comes back whole');

  // PC: a press takes it and it stays; the next press on it lets go. Other things still go with the button.
  const pc = await page.evaluate(() => {
    const g = window.game, { t, step } = g, { segs, aft } = window.rope, out = {}, stage = t.sceneState.renderer.domElement;
    const press = (type) => stage.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: type === 'pointerdown' ? 1 : 0, bubbles: true, clientX: 640, clientY: 360 }));
    document.exitPointerLock && document.exitPointerLock();
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => stage });
    document.dispatchEvent(new Event('pointerlockchange'));
    const click = () => { press('pointerdown'); step(4); press('pointerup'); step(4); };
    aft(); g.stand(-1.6, 6.5); const seen = g.pickAt(window.rope.at(2)); out.seen = seen && seen.prop.name; click(); out.kept = t.holdList().map((h) => h.prop.name);
    step(30); const a = t.holdList()[0]; if (a) g.lookAt(a.prop.body.translation()); step(2); if (a) g.lookAt(a.prop.body.translation()); click(); out.gone = t.holdList().length;
    g.drop(); const w = g.prop('wrench'); step(30); { const q = w.body.translation(); g.stand(q.x + 0.5, q.z + 0.4); } for (let k = 0; k < 2; k++) g.pickAt(w.body.translation()); press('pointerdown'); step(4); out.wrench = g.holds(w); press('pointerup'); step(4); out.wrenchGone = !g.holds(w);
    return out;
  });
  console.log(pc);
  assert.ok(pc.kept.length === 1 && /^rope/.test(pc.kept[0]) && pc.gone === 0, 'on a PC it stays in the hand until pressed again');
  assert.ok(pc.wrench === 1 && pc.wrenchGone, 'the wrench still goes with the button');

  // The door shut on it, hard: it stays ajar.
  const door = await page.evaluate(() => {
    const g = window.game, { t, step } = g, { segs, gap, at, speed, aft, finite } = window.rope, d = g.fixture('cabin door'), out = { gap: 0 };
    const turn = (a, w) => { d.body.setTranslation(d.joint.anchor, true); d.body.setRotation({ x: 0, y: -Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); const r = d.colliderSpec.offset.x; d.body.setLinvel({ x: -w * Math.sin(a) * r, y: 0, z: w * Math.cos(a) * r }, true); d.body.setAngvel({ x: 0, y: -w, z: 0 }, true); };
    aft(); g.stand(2.5, 7.5); turn(1.4, -5); step(240); out.alone = t.jointAngle(d); turn(1.4, 0); const q = Math.SQRT1_2;
    segs.forEach((s, i) => { s.body.setRotation({ x: q, y: 0, z: 0, w: q }, true); s.body.setLinvel({ x: 0, y: 0, z: 0 }, true); s.body.setTranslation({ x: -0.7, y: 1.95, z: 7 - 0.6 * i }, true); });
    step(150); out.across = segs.filter((s, i) => at(i).z < 3.8).length; out.open = t.jointAngle(d);
    turn(1.4, -5); step(240, () => { out.gap = Math.max(out.gap, gap()); }); out.shut = t.jointAngle(d);
    let loud = 0; step(120, () => { loud = Math.max(loud, speed()); }); out.restless = loud; out.still = segs.filter((s, i) => at(i).z < 3.8).length; out.finite = finite(); turn(0, 0);
    return out;
  });
  console.log(door);
  assert.ok(Math.abs(door.alone) < 0.03 && door.shut > 0.03 && door.across > 1 && door.still > 1 && door.finite && door.gap < 60 && door.restless < 0.6, 'the door shut on it');

  // Phone: double taps, hand over hand.
  const phone = await open({ mode: 'touch', viewport: { width: 900, height: 415 } });
  const taps = await phone.evaluate(() => {
    const g = window.game, { t, V, step } = g, { segs, at, look, aft } = window.rope, stage = t.sceneState.stage, out = [];
    const tapAt = (i, p = at(i)) => { const v = new V().copy(p).project(t.camera), o = { pointerId: 11, pointerType: 'touch', bubbles: true, clientX: (v.x + 1) * 450, clientY: (1 - v.y) * 207.5 };
      for (let k = 0; k < 2; k++) { stage.dispatchEvent(new PointerEvent('pointerdown', o)); step(3); stage.dispatchEvent(new PointerEvent('pointerup', o)); step(4); }
      step(10); out.push(t.holdList().map((h) => segs.indexOf(h.prop) + (h.handSide > 0 ? 'R' : 'L')).sort().join(' ')); };
    aft(); g.stand(-1.6, 6.5); g.lookAt(at(0)); step(3); tapAt(0);
    // Carried, it does not pulse as if still to be taken by the other hand.
    { const mat = t.sceneState.scene.children.find((m) => m.name === 'rope').material; window.rope.glow = 0; look(g.P.yaw, -0.5); step(150); step(120, () => { window.rope.glow = Math.max(window.rope.glow, mat.uniforms.uEmissive.value.r); }); }
    // Tapped where it shows, without looking there: the held one goes with the look, and the other hand's may hide its middle.
    const spot = (i) => { for (let y = -0.28; y < 0.29; y += 0.07) { const q = segs[i].body.rotation(), p = new V(0, y, 0).applyQuaternion(segs[i].group.quaternion.clone().set(q.x, q.y, q.z, q.w)).add(at(i)), v = p.clone().project(t.camera);
      const hit = Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1 && t.pickProp(v.x, v.y); if (hit && hit.prop === segs[i]) return p; } return null; };
    for (let k = 0; k < 3; k++) {
      look(g.P.yaw, -0.8); step(40); if (!t.holdList().length) { out.push('to nothing held'); break; }
      const one = segs.indexOf(t.holdList()[0].prop); let next = one + 1; while (next < 9 && !spot(next)) next++;
      out.push('to ' + next); tapAt(next, spot(next) || undefined); step(40);
      // Pulled in, as one hauls, the hand that has it goes to its own side, clear of the other.
      { const h = t.holdForProp(segs[next]); if (h) t.setHeldDepthTarget(0.5, h); } step(60);
      // Not to be seen from here, one looks up or down a little.
      let first = spot(one); for (const p of [-0.5, -1.1, -0.2]) if (!first) { look(g.P.yaw, p); step(30); first = spot(one); }
      if (first) tapAt(one, first); else out.push('to none: the first one is hidden');
    }
    return out;
  });
  console.log(taps); const glow = await phone.evaluate(() => window.rope.glow); console.log({ glow }); assert.ok(glow < 0.01, 'in the hand it does not pulse');
  const hands = taps.filter((x) => !/^to/.test(x)).map((x) => x.split(' ').filter(Boolean).length);
  assert.deepEqual(hands, [1, 2, 1, 2, 1, 2, 1], 'hand over hand by double taps');

  // In a swell, held over the rail for a while.
  const sea = await open({ calm: false });
  const swell = await sea.evaluate(() => {
    const g = window.game, { t, step } = g, { segs, gap, at, go, look, aft, finite } = window.rope; let worst = 0;
    aft(); g.take(segs[1], at(1), 1); step(5); look(0, 0); go(1.2, 6.2, 100); go(2.9, 4.5, 100); go(3.43, 1, 130); look(-Math.PI / 2, 0); look(-Math.PI / 2, -1, 60);
    const held = t.holdList().length, body = t.holdList()[0]; step(900, () => { worst = Math.max(worst, gap()); });
    // What it costs: steps with it moving, against steps with it asleep and left out.
    const clock = g.clock, time = (n) => { const a = clock.realNow(); for (let i = 0; i < n; i++) step(); return (clock.realNow() - a) / n; };
    const moving = time(400); g.drop(); aft(); step(300); const still = time(400); segs.forEach((s) => s.body.setEnabled(false)); const without = time(400);
    return { held, still: !!body && true, worst, finite: finite(), ms: { moving, still, without } };
  });
  console.log(swell);
  assert.ok(swell.held === 1 && swell.finite && swell.worst < 40, 'steady in a swell');
  assert.deepEqual(errors, []);
  console.log('rope: PASS');
} finally { await browser.close(); }
