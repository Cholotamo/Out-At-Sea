/**
 * Paying out: a pinch pushes the rope out along the pocket's way until the arm is straight, the free hand takes the next piece and waits on that way, and the
 * next pinch is that hand's. Standing, upright at the rail, leaning over it, sitting; with 9 kg on the rope; half a push; an arm that is out already; which side
 * goes out; to hauling and back; one hand alone; never a throw; its arms do what arms do; on a PC; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [];
/** Each part on a page of its own, at the same time. */
async function part(name) {
  const { page } = await openGame(browser, { viewport: { width: 415, height: 900 }, mode: 'touch', errors });
  await page.evaluate(installKit); await page.evaluate(setUp);
  return page.evaluate((part) => {
    const k = window.kit, { t, P, segs, at, frame, drop, who, look, deck, rail, light, take, put } = window.haul, out = {}, q = Math.SQRT1_2;
    const end = (g, y) => new k.V(0, y, 0).applyQuaternion(g.quaternion).add(g.position);
    let open = 0, none = 0; const see = () => { if (!t.holdList().length) none++; for (let i = 1; i < segs.length; i++) open = Math.max(open, end(segs[i - 1].group, -0.3).distanceTo(end(segs[i].group, 0.3))); };
    const push = (px = 120, ms = 350, rest = 1000) => { k.pinch(-px, ms, false, see); k.run(rest, see); return who(); };
    const pull = () => { k.pinch(150, 400, false, see); k.run(1000, see); return who(); };
    const depth = (side) => t.holdList().find((h) => h.handSide === side).depth;
    /** A hand from the feet: to its own side, up, and ahead. */
    const hand = (side) => { const h = P.figure.hands.all.find((x) => x.side === side).at, s = Math.sin(P.yaw), c = Math.cos(P.yaw); return new k.V((h.x * c - h.z * s) * side, h.y, -h.x * s - h.z * c); };
    /** Every frame of a push, that hand. */
    const way = (side) => { const l = []; k.pinch(-120, 350, false, () => l.push(hand(side))); k.run(1000, () => l.push(hand(side))); return l; };
    const off = (p, line) => { let d = 9; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i].clone().sub(a), u = Math.max(0, Math.min(1, p.clone().sub(a).dot(b) / (b.lengthSq() || 1))); d = Math.min(d, a.clone().addScaledVector(b, u).distanceTo(p)); } return d; };
    const sit = () => { deck(); drop(); segs.forEach((s, i) => put(i, -2.4, 1.75, 9.4 - 0.55 * i, { x: q, y: 0, z: 0, w: q })); k.takeChair(0.8, 7.4, Math.PI, 1, k.DECK); k.seat(); k.drop(); k.give('rope 6', 1); frame(40); t.getHaul().way = -1; };
    /** Hauled in twice, then out again hand over hand. */
    const posture = (scene) => {
      scene(); open = none = 0; k.watch(); const l = [pull(), pull()], y = at(0).y, hip = way(-1); l.push(who());
      const waits = hand(1), atWait = { off: +off(waits, hip).toFixed(2), ahead: +waits.z.toFixed(2), depth: +depth(1).toFixed(2) }, on = way(1); l.push(who());
      for (let i = 0; i < 2; i++) l.push(push());
      const down = y - at(0).y; l.push(pull(), pull()); const w = k.report(), sat = P.sit.phase;
      return { l, atWait, way: +Math.max(...on.map((p) => off(p, hip))).toFixed(2), down: +down.toFixed(2), open: +open.toFixed(3), none, arm: +w.arm.toFixed(2), armAt: w.armAt, elbow: +w.elbow.toFixed(2), elbowAt: w.elbowAt, bad: w.bad, sat };
    };
    if (part === 'deck') out.deck = posture(deck);
    if (part === 'sat') out.seated = posture(sit);
    if (part === 'leaning') out.leaning = posture(() => rail(0, -1));
    if (part === 'loaded') { out['leaning, 9 kg'] = posture(() => rail(9.2, -1)); light(); }
    if (part === 'upright') { out.upright = posture(() => rail(0, -0.35)); light(); out['upright, 9 kg'] = posture(() => rail(9.2, -0.35)); light(); }
    if (part === 'pinches') {
      // Half a push stays where it is; the next pinch does the rest of it, and no more.
      deck(); pull(); out.half = [push(50), +depth(1).toFixed(2), push(50), +depth(1).toFixed(2), push(50), push(50), +depth(-1).toFixed(2)];
      // The arm out already, as on taking it: that pinch only brings the other hand. One long pinch is one push.
      deck(); k.run(1000); out.taken = [who(), push(), push(340), push(340)];
      // Fingers that lift spread a little, as on a phone: the next pinch is the next push all the same.
      deck(); out.lifted = [3, 6, 10, 12].map((px) => { k.down('a', 120, 200); k.down('b', 300, 200); k.run(400, (u) => { k.move('a', 120 + 60 * u, 200); k.move('b', 300 - 60 * u, 200); }); k.run(50, (u) => k.move('b', 240 + px * u, 200)); k.up('a'); k.up('b'); k.run(800); return who(); });
      // A quick push straight after hauling, and then a rest: both hands still have it.
      out.rested = [[120, 200], [170, 350]].map(([px, ms]) => { deck(); for (let i = 0; i < 3; i++) pull(); return push(px, ms, 2500); });
      // Fast and slow, never thrown.
      out.never = [60, 100, 200].map((ms) => { deck(); push(); push(120, ms, 700); push(120, ms, 700); return who(); });
      out.quick = [300, 500].map((rest) => { deck(); push(); for (let i = 0; i < 4; i++) push(120, 350, rest); k.run(700); return who(); });
      // To the end: the hand keeps it.
      deck(); out.end = []; for (let i = 0; i < 6; i++) out.end.push(push());
      // A spread, and it is hauled; a small one only ends the waiting.
      deck(); out.back = [push(), pull(), pull(), push(), push()]; deck(); push(); k.pinch(30, 300); k.run(600); out.small = who();
      // The one that waits let go of: not taken again till the next pinch. The outer one let go of: the other has it, and pushes.
      deck(); push(); t.releaseGrab(false, t.holdList().find((h) => h.handSide < 0)); k.run(600); out.own = [who(), push()];
      deck(); push(); t.releaseGrab(false, t.holdList().find((h) => h.handSide > 0)); k.run(600); out.other = [who(), push()];
      // One hand alone, the other with the wrench: in and out, and no further; then the other is free.
      deck(); const w = k.prop('wrench'), p = t.eyePos().addScaledVector(t.lookDir(), 0.5); w.body.setTranslation(p, true); t.grabProp({ prop: w, point: p, dist: 0.5 }, 'touch', -1); t.setActiveHand(1); frame(30);
      out.one = [push(), push(), pull(), pull(), push(), push(), +depth(1).toFixed(2)]; t.releaseGrab(false, t.holdForProp(w)); k.run(900); out.freed = who();
      // Pulled in and pushed off fast in the middle of it: a throw, as ever.
      deck(); push(); look(Math.PI, 0.2); k.pinch(150, 300, true); k.pinch(-140, 90); k.run(700); out.thrown = !t.holdList().some((h) => h.handSide > 0);
    }
    if (part === 'side') {
      /** All of it in a row on deck, its first piece in the hand, drawn out `turn` from straight ahead. */
      const row = (i, turn, then, off = i ? 0.5 : 0.6) => { deck(); drop(); segs.forEach((s, j) => put(j, 0, 1.76, 9.4 - 0.58 * j, { x: q, y: 0, z: 0, w: q })); Object.assign(P, { x: 0, z: 9.4 - 0.58 * i - off, yaw: Math.PI, pitch: -0.5, vx: 0, vz: 0 }); frame(3);
        look(Math.PI, -0.9, 20); take(i, 1); look(Math.PI + turn, -0.3, 30); frame(40); return then ? then() : [who(), push(), push(), push()]; };
      out.end = row(0, 0); out.ahead = row(0, Math.PI); out.across = row(0, Math.PI / 2); out.middle = row(4, 0); out.turned = row(4, Math.PI, null, 0);
      // Always the side that hauling would take from.
      out.same = [[0, 0.5], [0.8, 0.5], [1.57, 0.5], [2.2, 0], [3.14, 0]].map(([a, off]) => [() => push(), () => pull()].map((f) => row(4, a, () => { f(); return t.getHaul().way; }, off)));
      // Turned right round with an arm out: the hand that waits takes the other side. A look aside changes nothing.
      deck(); const l = [push(), push()]; look(0, -0.3, 40); frame(70); l.push(who(), push()); out.round = l;
      // All of it paid out, and turned round, on the spot, walking off or at the rail: that end goes out there, to the other end, and round again. Across: nothing.
      const round = (scene, by, walk, rest = 1500) => { scene(); for (let i = 0; i < 7; i++) push(150, 400, 700); const l = [who()]; look(P.yaw + by, -0.3); if (walk) { k.stick(0, 1); k.run(900); k.stick(0, 0); } k.run(rest); l.push(who()); return l; };
      const all = round(deck, Math.PI); for (let i = 0; i < 9; i++) push(150, 400, 700); all.push(who()); look(P.yaw + Math.PI, -0.3); k.run(1500); all.push(who(), push()); out.again = all;
      out.off = [...round(deck, Math.PI, true), push()]; out.rail = [...round(() => rail(0, -0.35), Math.PI), push()]; out.aside90 = [...round(deck, Math.PI / 2), push()];
      const soon = round(deck, Math.PI, false, 50); push(150, 300, 200); push(150, 300, 1500); push(); k.run(1500); out.soon = [soon[0], t.holdList().length, t.getHaul().way];
      // In the middle of it too the hands keep it, turned round and left so.
      out.keep = [1, 2, 3].map((n) => { deck(); for (let i = 0; i < n; i++) push(150, 400, 700); look(P.yaw + Math.PI, -0.3); k.run(4000); return who(); });
      rail(0, -0.35); const m = [push()]; look(0, -0.35, 40); frame(30); m.push(who()); look(-Math.PI / 2, -0.35, 40); frame(40); m.push(push()); out.aside = m;
    }
    return out;
  }, name);
}
try {
  const out = Object.assign({}, ...await Promise.all([['deck', 'sat', 'leaning', 'loaded'], ['upright', 'pinches', 'side']].flat().map(async (n) => { const o = await part(n); return n === 'pinches' || n === 'side' ? { [n]: o } : o; })));
  const { page } = await openGame(browser, { errors }); await page.evaluate(() => { window.haulMode = 'desktop'; }); await page.evaluate(setUp);
  const pc = await page.evaluate(() => {
    const { t, frame, who, deck } = window.haul, el = t.sceneState.renderer.domElement, l = [];
    const scroll = (n) => { frame(n, () => el.dispatchEvent(new WheelEvent('wheel', { deltaY: -30, bubbles: true, cancelable: true }))); frame(60); l.push(who()); };
    deck(); scroll(24); scroll(120); scroll(24); return l;
  });
  for (const [n, v] of Object.entries({ ...out, pc })) console.log(n, JSON.stringify(v));

  for (const [how, r] of Object.entries(out)) {
    if (how === 'pinches' || how === 'side') continue;
    const first = how === 'deck' ? 6 : how === 'seated' ? 5 : 4, L = (i) => first + i, left = how === 'seated' ? L(-1) : L(-1), right = first;
    assert.deepEqual(r.l, [`${left}L ${right}R`, `${left}L ${right - 2}R`, `${left}L ${right}R`, `${left + 2}L ${right}R`, `${left + 2}L ${right + 2}R`, `${left + 4}L ${right + 2}R`, `${left + 2}L ${right + 2}R`, `${left + 2}L ${right}R`], how + ': hand over hand, and hauled again');
    assert.ok(!r.none && !r.bad, how + ': never out of both hands'); assert.ok(r.open < 0.1, `${how}: a joint comes ${r.open} m apart`);
    assert.ok(r.arm < 0.35, `${how}: an arm is bent wrong for ${r.arm} s, ${r.armAt}`); assert.ok(r.elbow < 0.2, `${how}: an elbow leaps ${r.elbow} m, ${r.elbowAt}`);
    assert.ok(r.atWait.off < 0.15 && r.way < 0.15, `${how}: it waits ${r.atWait.off} m and goes ${r.way} m off the way out of the hip`);
    if (/upright|leaning/.test(how)) assert.ok(r.down > 0.6, `${how}: it goes down ${r.down} m`);
    if (how === 'seated') assert.equal(r.sat, 'seated');
  }
  const p = out.pinches, s = out.side;
  assert.ok(p.half[0] === '6R' && p.half[1] < 0.75 && p.half[2] === '6R' && p.half[4] === '7L 6R' && p.half[5] === '7L' && p.half[6] < 0.85, 'half a push stays there, and the next pinch goes on with it');
  assert.deepEqual(p.taken, ['6R', '7L 6R', '7L 8R', '9L 8R'], 'the arm out already: the other hand first; a long pinch is one push');
  assert.deepEqual(p.lifted, ['7L 6R', '7L 8R', '9L 8R', '9L'], 'fingers lifted unevenly');
  assert.deepEqual(p.rested, ['5L 4R', '5L 4R'], 'a quick push and a rest');
  assert.deepEqual(p.never, ['9L 8R', '9L 8R', '9L 8R'], 'a pinch is never a throw'); assert.ok(p.thrown, 'pulled in and pushed off fast is');
  assert.deepEqual(p.quick, ['9L', '9L'], 'push after push'); assert.deepEqual(p.end, ['7L 6R', '7L 8R', '9L 8R', '9L', '9L', '9L'], 'the hand keeps the end');
  assert.deepEqual(p.back, ['7L 6R', '5L 6R', '5L 4R', '5L 6R', '7L 6R'], 'hauled and paid out in turn'); assert.equal(p.small, '6R', 'a spread ends the waiting');
  assert.deepEqual(p.own, ['6R', '7L 6R']); assert.deepEqual(p.other, ['7L', '7L 8R'], 'the outer hand lets go: the other has it');
  assert.deepEqual(p.one, [...Array(6).fill('-1L 6R'), 0.95], 'one hand alone'); assert.equal(p.freed, '7L 6R');
  assert.deepEqual(s.end, ['0R', '1L 0R', '1L 2R', '3L 2R'], 'the very end, the rest behind'); assert.deepEqual([s.ahead, s.across], Array(2).fill(Array(4).fill('0R')), 'the rest ahead or across: nothing');
  assert.deepEqual(s.middle, ['4R', '5L 4R', '5L 6R', '7L 6R']); assert.deepEqual(s.turned, ['4R', '3L 4R', '3L 2R', '1L 2R'], 'the side they face goes out');
  assert.equal(new Set(s.same.flat()).size, 2); s.same.forEach(([a, b]) => assert.equal(a, b, 'the same side as in hauling'));
  assert.deepEqual(s.round, ['7L 6R', '7L 8R', '7L 6R', '5L 6R'], 'turned right round'); assert.deepEqual(s.aside, ['5L 4R', '5L 4R', '5L 6R'], 'a look aside');
  assert.deepEqual(s.again, ['9L', '9L 8R', '0R', '1L 0R', '1L 2R'], 'turned round at the end, twice'); assert.deepEqual(s.off, ['9L', '9L 8R', '7L 8R'], 'walking off'); assert.deepEqual(s.rail, ['9L', '9L 8R', '7L 8R'], 'from the rail');
  assert.deepEqual(s.aside90, ['9L', '9L', '9L'], 'across'); assert.deepEqual(s.soon, ['9L', 2, 1], 'pinched while still turning'); assert.deepEqual(s.keep, ['5L 6R', '7L 6R', '7L 8R'], 'turned round in the middle and left so');
  assert.deepEqual(pc, ['7L 6R', '7L 8R', '9L 8R'], 'one scroll is one push');
  assert.deepEqual(errors, []);
  console.log('payout: PASS');
} finally { await browser.close(); }
