/**
 * Paying out a rope hand over hand (src/interaction/payOut.js), stepped frame by frame, with the fingers of a person and not of a machine: they wobble, open again
 * as they lift, and close at different rates. Every pinch then pays out, from the hip, hand over hand, with any load, and the rope never leaves both hands; it
 * is no wilder than hauling; a throw is still a throw; across the rope nothing happens; and a clear pull hauls again.
 */
import { strict as assert } from 'node:assert';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser();
try {
  const on = async (f, arg, mode = 'touch') => {
    const { page } = await openGame(browser, { mode }); await page.evaluate(installKit); await page.evaluate((m) => { window.haulMode = m; }, mode === 'touch' ? 'touch' : 'desktop'); await page.evaluate(setUp);
    await page.evaluate(() => {
      const k = window.kit, h = window.haul, { t, segs, at, frame, who } = h, W = innerWidth, y = 0.22 * innerHeight;
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      /** A pinch of `px`, by fingers that open `tail` px as they lift and `head` before they close, tremble by `wobble` px, or drift; or only one of them moves. */
      h.pinch = (px = 130, { ms = 450, tail = 0, head = 0, wobble = 0, drift = 0, one = false } = {}, each) => {
        const from = 200, l = W / 2 - from / 2; k.down('a', l, y); k.down('b', l + from, y);
        const put = (g, u) => { g += (rnd() * 2 - 1) * wobble; const a = one ? l : W / 2 - g / 2; k.move('a', a, y + drift * u); k.move('b', a + g, y + drift * u); };
        if (head) k.run(80, (u) => { put(from + head * u, 0); if (each) each(); });
        k.run(ms, (u) => { put(from + head - px * u, u); if (each) each(); });
        if (tail || wobble) k.run(90, (u) => { put(from + head - px + tail * u, 1); if (each) each(); });
        k.up('a'); k.up('b');
      };
      /** `n` strokes: who has it after each, the frames in which nobody does, the fastest any piece gets (m/s, over 3 frames), and how far the end goes. */
      h.strokes = (n, stroke) => {
        const row = [who()], was = []; let none = 0, top = 0; const y0 = at(0).y;
        const see = () => { if (!who()) none++; const now = segs.map((_, i) => ({ ...at(i) })); was.push(now); if (was.length > 3) was.shift();
          if (was.length > 2) now.forEach((p, i) => { const q = was[0][i]; top = Math.max(top, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * 30); }); };
        for (let i = 0; i < n; i++) { stroke(see); frame(60, see); was.length = 0; row.push(who()); }
        return { row, none, top: +top.toFixed(1), down: +(y0 - at(0).y).toFixed(1) };
      };
    });
    const r = await page.evaluate(f, arg); await page.close(); return r;
  };
  /** The free hand always has it further in than the one that is out, and that one lets go as the other goes on. */
  const handOverHand = (row, what, end = 9) => {
    let inner = -1, side = '';
    for (const now of row.slice(1)) {
      const got = [...now.matchAll(/(\d)([LR])/g)].map((m) => ({ i: +m[1], side: m[2] })).sort((a, b) => a.i - b.i);
      if (got.length < 2) { assert.ok(got.length && got[0].i === end, `${what}: one hand only, ${row}`); continue; }
      if (side) assert.ok(got[0].i === inner && got[0].side === side, `${what}: every pinch pays out, ${row}`);
      inner = got[1].i; side = got[1].side;
    }
  };
  const fingers = { clean: {}, 'open 2 px as they lift': { tail: 2 }, 'open 6': { tail: 6 }, 'open 15': { tail: 15 }, 'open first': { head: 6 }, tremble: { wobble: 1.5 }, 'tremble more': { wobble: 3 }, drift: { drift: 40 },
    'one still': { one: true }, fast: { ms: 200 }, slow: { ms: 1100 }, all: { tail: 5, head: 4, wobble: 1.5, drift: 25 } };
  const human = (names) => on(({ fingers }) => Object.fromEntries(Object.entries(fingers).map(([name, how]) => { const h = window.haul; return [name, [0, 4, 9.2].map((load, i) => { h.rail(load, [-0.8, -0.35, -1][i]); const r = h.strokes(4, (see) => h.pinch(130, how, see)); h.light(); return r; })]; })),
    { fingers: Object.fromEntries(names.map((n) => [n, fingers[n]])) });
  const names = Object.keys(fingers), third = (n) => names.filter((_, i) => i % 3 === n);
  const [a, b, c, misc, pc, ...seats] = await Promise.all([human(third(0)), human(third(1)), human(third(2)),
    on(() => {
      const h = window.haul, k = window.kit, { t, P, segs, at, frame, drop, who, look, take, put, deck, rail, light } = h, out = {}, q = Math.SQRT1_2;
      const list = (...steps) => { const l = [who()]; steps.forEach((f) => { f(); frame(60); l.push(who()); }); return l; }, push = () => h.pinch(), pull = (px = 150) => k.pinch(px, 450);
      // Hauled aboard, and out again: the same rope, no wilder.
      rail(4, -0.8); out.hauled = h.strokes(5, (see) => k.pinch(150, 450, false, see)); out.out = h.strokes(5, (see) => h.pinch(130, {}, see)); light();
      rail(4, -0.8); out.small = list(push, push, () => pull(20), push); light();
      rail(4, -0.8); out.back = list(push, push, () => pull(60), pull); light();
      // The bare end, all the rest aboard behind; from the hip to less than right out.
      rail(0, -0.8); drop(); segs.forEach((s, j) => put(j, 4.1 - 0.6 * j, 3.2, 1, { x: 0, y: 0, z: -q, w: q })); take(0, 1); look(-Math.PI / 2, -0.8, 20); out.end = list(push, push, push);
      const groups = () => new Set(segs.map((p) => p.colliders[0].collisionGroups())).size, touch = () => { drop(); frame(5); return groups(); };
      rail(4, -0.8); push(); frame(60); out.touch = [touch()]; rail(4, -0.8); push(); frame(60); push(); frame(15); out.touch.push(touch()); rail(4, -0.8); push(); frame(8); out.touch.push(touch()); light(); deck(); push(); frame(70); out.touch.push(touch());
      rail(4, -0.8); out.part = list(pull, () => h.pinch(50)); light();
      // Seen from the hips, the hand that waits is where hauling has it.
      out.hip = [-1, -0.8, -0.6, -0.5, -0.4, -0.35].map((down) => { rail(4, down); const held = () => { const x = t.holdList().find((w) => w.handSide > 0); return x.local.clone().applyQuaternion(x.prop.group.quaternion).add(x.prop.group.position).sub(P.figure.pose.limbs.pelvis.at); };
        pull(); frame(70); const hip = held(); push(); frame(70); push(); frame(70); const d = held().distanceTo(hip); light(); return +d.toFixed(2); });
      // On deck, the rope straight ahead and behind; then across, until they turn to it. What is ahead goes out.
      const line = (yaw) => { deck(); look(yaw, -0.4, 30); frame(20); };
      line(Math.PI); out.ahead = list(push, push); line(Math.PI / 2); out.across = list(push, push, () => look(Math.PI, -0.4, 40), push);
      // A fast pull and push throws, as ever, in the middle of a haul too; one push after the other never does.
      const thrown = (f) => { f(); k.pinch(125, 160, true); k.pinch(-140, 90); let far = 0; const from = { ...at(6) }; frame(60, () => { far = Math.max(far, Math.hypot(at(6).x - from.x, at(6).z - from.z)); }); return { who: who(), far }; };
      out.thrown = thrown(() => { deck(); look(Math.PI, 0.2); }); out.thrownMid = thrown(() => { deck(); look(Math.PI, 0.2); pull(); frame(60); });
      rail(4, -0.8); out.quick = list(() => { for (let i = 0; i < 3; i++) { h.pinch(150, { ms: 100 }); k.run(250); } }); light();
      // One hand, the other with the wrench.
      rail(9.2, -0.8); const w = k.prop('wrench'), to = t.eyePos().addScaledVector(t.lookDir(), 0.5); w.body.setTranslation(to, true); t.grabProp({ prop: w, point: to, dist: 0.5 }, 'touch', -1); t.setActiveHand(1); frame(30);
      out.one = list(push, push, push); out.wrench = !!t.holdForProp(w); light();
      return out;
    }),
    on(() => {
      const h = window.haul, k = window.kit, { t, rail, who, frame } = h, out = []; rail(4, -0.8); out.push(who());
      for (let i = 0; i < 3; i++) { for (let j = 0; j < 20; j++) { t.sceneState.renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY: -30, bubbles: true, cancelable: true })); frame(); } frame(70); out.push(who()); }
      return out;
    }, null, 'desktop'),
    ...[1, 3].map((seed) => on((seed) => {
      const h = window.haul, k = window.kit, { t, P, segs, frame, drop, who, put, deck } = h, q = Math.SQRT1_2, out = [];
      for (let r = 0; r < 10; r++) { deck(); drop(); frame(r * 3 + seed * 7); segs.forEach((s, i) => put(i, -2.4, 1.75, 9.4 - 0.55 * i, { x: q, y: 0, z: 0, w: q })); k.takeChair(0.8, 7.4, Math.PI, 1, k.DECK); k.seat(); k.drop();
        k.give('rope 6', 1); frame(40); t.getHaul().way = -1; const row = [who()]; for (let i = 0; i < 2; i++) { k.pinch(150, 400); frame(70); } for (let i = 0; i < (r < 9 ? 3 : 1); i++) { h.pinch(); frame(60); row.push(who()); } const sat = P.sit.phase; drop(); frame(5); out.push({ row, sat, touch: new Set(segs.map((p) => p.colliders[0].collisionGroups())).size }); P.sit.phase = 'clear'; }
      return out;
    }, seed))]);
  console.log(JSON.stringify({ ...a, ...b, ...c }).replace(/\]\},/g, ']},\n').slice(0, 9000)); console.log(JSON.stringify(misc, null, 1), JSON.stringify(seats), pc);
  for (const [name, rows] of Object.entries({ ...a, ...b, ...c })) rows.forEach((r, i) => { const what = `fingers ${name}, ${[0, 4, 9.2][i]} kg`; handOverHand(r.row, what); assert.equal(r.none, 0, what + ': never out of both hands'); assert.ok(r.down > 1.2, `${what}: it goes down ${r.down} m`); });
  assert.ok(misc.out.top < 8.5, `a piece goes at ${misc.out.top} m/s, hauled at ${misc.hauled.top}`); handOverHand(misc.out.row, 'hauled, and out again');
  handOverHand(misc.small.filter((_, i) => i !== 3), 'a small pull between'); assert.equal(misc.small[3], misc.small[2], 'a small pull changes nothing');
  const least = (to) => Math.min(...to.match(/\d/g)); assert.match(misc.back[3], /^\d[LR]$/, 'a clear pull: the free hand lets go'); assert.ok(least(misc.back[4]) < least(misc.back[3]), `and it is hauled, ${misc.back}`);
  handOverHand(misc.end, 'the bare end'); assert.match(misc.part[2], /^\d[LR]$/, 'part of the way only pushes out');
  assert.deepEqual(misc.touch, [1, 1, 1, 1], 'let go, every piece touches things as before');
  // With the rope taut it gives way a little.
  assert.ok(misc.hip.filter((d) => d < 0.1).length >= 4 && misc.hip.every((d) => d < 0.35), `the hand that waits is at the hip, ${misc.hip} m from it`);
  assert.ok(!misc.thrown.who && misc.thrown.far > 0.5 && !misc.thrownMid.who && misc.thrownMid.far > 0.5, `thrown, ${JSON.stringify([misc.thrown, misc.thrownMid])}`); assert.ok(misc.quick[1], 'a push after a push is no throw');
  assert.ok(/\d[LR] \d[LR]/.test(misc.ahead[1]) && misc.ahead[2] !== misc.ahead[1], `on deck, ${misc.ahead}`); assert.ok(misc.across[1] === '6R' && misc.across[2] === '6R' && / /.test(misc.across[3]), `across nothing happens, until they turn, ${misc.across}`);
  assert.ok(misc.wrench && new Set(misc.one).size === 3 && misc.one.every((w) => /R/.test(w)), `one hand, ${misc.one}`);
  seats.flat().forEach((r) => { assert.equal(r.sat, 'seated', 'the chair stays'); assert.equal(r.touch, 1, 'let go, every piece touches things as before'); assert.equal(new Set(r.row).size, r.row.length, `seated, ${r.row}`); });
  handOverHand(pc, 'one scroll is one push');
  console.log('payOut: PASS');
} finally { await browser.close(); }
