/**
 * Hauling: a spread brings the rope to the hip and the free hand takes the next piece, and so it stays; pushed away, that one lets go, but not what was
 * held already; the next spread is the other hand's. Standing, sitting, leaning over the rail; with up to 9 kg on the rope; with one hand
 * alone; paid out the same the other way, the weight never running; what is caught slips from the hand; the end goes out again as from the pocket; a throw is still a throw; and its arms do what
 * arms do; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame, installClock } from './kit.js';
import { installKit } from './stressKit.js';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const built = pathToFileURL(process.env.GAME || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href;
const browser = await launchBrowser(), errors = [];
const setUp = () => {
  const t = window.__littleTugTest, P = t.player, segs = t.props.filter((p) => /^rope /.test(p.name)), still = { x: 0, y: 0, z: 0 }, q = Math.SQRT1_2;
  const at = (i) => segs[i].body.translation(), frame = (n = 1, each) => { for (let i = 0; i < n; i++) { window.testClock.frame(); if (each) each(i); } };
  const put = (i, x, y, z, turn) => { const b = segs[i].body; b.setLinvel(still, true); b.setAngvel(still, true); b.setRotation(turn, true); b.setTranslation({ x, y, z }, true); };
  const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
  const who = () => t.holdList().map((h) => segs.indexOf(h.prop) + (h.handSide > 0 ? 'R' : 'L')).join(' ');
  const look = (yaw, pitch, n = 30) => { const a = P.yaw, b = P.pitch; frame(n, (i) => { P.yaw = a + (yaw - a) * (i + 1) / n; P.pitch = b + (pitch - b) * (i + 1) / n; }); };
  const take = (i, side) => { const p = new (t.eyePos().constructor)().copy(at(i)); t.grabProp({ prop: segs[i], point: p, dist: p.distanceTo(t.eyePos()) }, window.haulMode || 'touch', side); };
  /** Along the port side of the aft deck, its near end at the player's feet, looking along it. */
  const deck = () => {
    drop(); frame(20);
    segs.forEach((s, i) => (i < 7 ? put(i, -1.8, 1.71, 9 - 0.6 * i, { x: q, y: 0, z: 0, w: q }) : put(i, -1.5 + 0.6 * (i - 7), 1.71, 5.1, { x: 0, y: 0, z: q, w: q })));
    Object.assign(P, { x: -1.8, z: 5, yaw: Math.PI, pitch: -0.5, vx: 0, vz: 0 }); frame(3); take(6, 1); look(Math.PI, -0.3); frame(40);
  };
  /** Over the starboard rail, five pieces outside with `load` kg at the end, the rest aboard; `down`: how far the look is down, which leans out. */
  const rail = (load, down) => {
    drop(); frame(20); Object.assign(P, { x: 3.43, z: 1, yaw: -Math.PI / 2, pitch: 0, vx: 0, vz: 0 }); look(-Math.PI / 2, down, 40); frame(60);
    segs.forEach((s, i) => (i < 5 ? put(i, 4.35, 2.9 - (4 - i) * 0.6, 1, { x: 0, y: 0, z: 1, w: 0 }) : put(i, 4.05 - 0.6 * (i - 5), 3.2, 1, { x: 0, y: 0, z: -q, w: q })));
    take(4, 1); look(-Math.PI / 2, down, 20);
    const c = segs[0].colliders[0]; if (load) c.setMassProperties(load, still, { x: 0.1, y: 0.1, z: 0.1 }, { x: 0, y: 0, z: 0, w: 1 });
    frame(60);
  };
  const light = () => segs[0].colliders[0].setMassProperties(segs[0].mass, still, { x: 0.018, y: 0.018, z: 0.018 }, { x: 0, y: 0, z: 0, w: 1 });
  window.haul = { t, P, segs, at, frame, drop, who, look, take, put, deck, rail, light };
};
try {
  /** Each part on a page of its own, at the same time. */
  const part = async (name) => {
  const context = await browser.newContext({ viewport: { width: 415, height: 900 } }), phone = await context.newPage();
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.addInitScript(installClock); await phone.goto(built + '?test=1');
  await phone.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  await phone.evaluate(() => window.testClock.start()); await phone.evaluate(installKit); await phone.evaluate(setUp);
  return phone.evaluate((part) => {
    const k = window.kit, { t, P, segs, at, frame, drop, who, look, deck, rail, light, take } = window.haul, out = {};
    /** Spreads until nothing changes: who has it after each, the most hands on it at a time, how far the far end came, the frames till the change. */
    const pulls = (n, px = 150) => { const row = []; for (let i = 0; i < n; i++) { const was = who(), y = at(0).y; let seen = was, changed = 0, none = 0, both = 0, f = 0;
      const see = () => { f++; wall(); joints(); const now = who(); if (now !== seen) { seen = now; if (!changed) changed = f; row.changes = (row.changes || 0) + 1; } if (!now) none++; if (t.holdList().length > 1) both++; };
      k.pinch(px, 400, false, see); k.run(1170, see); row.push({ to: who(), up: +(at(0).y - y).toFixed(2), changed, none, both }); } return row; };
    /** How wide its joints come apart, m. */
    let open = 0; const joints = () => { const end = (g, y) => new k.V(0, y, 0).applyQuaternion(g.quaternion).add(g.position); for (let i = 1; i < segs.length; i++) open = Math.max(open, end(segs[i - 1].group, -0.3).distanceTo(end(segs[i].group, 0.3))); };
    /** Frames in which it goes through the side of the boat at the starboard rail (x 3.88, z 1), and not over it; lower down the hull falls away inwards. */
    let through = 0; const wall = () => { let was = null; for (let i = 0; i < segs.length; i++) for (const y of [0.3, -0.3]) { const p = new k.V(0, y, 0).applyQuaternion(segs[i].group.quaternion).add(segs[i].group.position);
      if (was && (was.x - 3.88) * (p.x - 3.88) < 0) { const u = (3.88 - was.x) / (p.x - was.x); const y1 = was.y + (p.y - was.y) * u; if (y1 > 1.95 && y1 < 2.6) { through++; return; } } was = p; } };
    const watched = (f) => { through = 0; open = 0; k.watch(); const r = f(), w = k.report(); return { row: r, through, open: +open.toFixed(3), changes: r.changes, arm: +w.arm.toFixed(2), armAt: w.armAt, elbow: +w.elbow.toFixed(2), elbowAt: w.elbowAt, bad: w.bad }; };
    if (part === 'deck') {
    deck(); out.deck = watched(() => pulls(4));
    deck(); out.long = watched(() => pulls(1, 340));   // one long spread is one pull
    // Half a pull stays where it is, and goes back.
    deck(); k.pinch(60, 300); frame(90); const h = t.holdList()[0]; out.half = { who: who(), depth: h.depth }; k.pinch(-60, 300); frame(60); out.half.back = h.depth;
    // Pushed away, in the same gesture or a new one, what the free hand took it lets go; pulled in again, it takes it again.
    const steps = (f) => { const l = [who()]; f(() => { frame(50); l.push(who()); }); return l; }, slow = (px) => k.pinch(px, 900, true);
    deck(); out.same = steps((then) => { slow(150); then(); slow(-60); then(); slow(70); then(); k.pinch(0, 20); then(); });
    deck(); out.anew = steps((then) => { k.pinch(150, 400); then(); k.pinch(-50, 900); then(); k.pinch(70, 400); then(); });
    // Held already, behind or ahead: that hand is not affected, until the next spread is its.
    for (const [name, i] of [['behind', 7], ['ahead', 5]]) { deck(); take(i, -1); frame(20); t.setActiveHand(1); look(Math.PI, -0.3);
      out[name] = steps((then) => { k.pinch(150, 400); then(); k.pinch(-50, 900); then(); k.pinch(70, 400); then(); k.pinch(150, 400); then(); }); }
    // Spreads in quick succession: none is lost.
    out.quick = [150, 300, 500].map((gap) => { deck(); for (let i = 0; i < 4; i++) { k.pinch(150, 350); k.run(gap); } frame(50); return who(); });
    // The hand at the hip let go of by itself: the other has it now, and pulls.
    deck(); out.other = steps((then) => { k.pinch(150, 400); then(); t.releaseGrab(false, t.holdList().find((x) => x.handSide > 0)); then(); k.pinch(150, 400); then(); });
    // What the free hand took let go of by itself: not taken again until the rope has been away from the hip.
    deck(); out.own = steps((then) => { k.pinch(150, 400); then(); t.releaseGrab(false, t.holdList().find((x) => x.handSide < 0)); then(); });
    // Let go altogether, it is all new.
    drop(); frame(3); out.over = [t.getHaul().way, t.getHaul().again];
    }
    if (part === 'rail') { out.rail = {}; for (const load of [0, 4, 9.2]) { rail(load, -1); out.rail['leaning ' + load] = watched(() => pulls(5));
      // Out again from the hip, as a thing from the pocket: low over the rail, not up by the face, where the elbow would roll over the shoulder.
      let high = 0; const up = () => { const h = P.figure.hands.all.find((x) => x.hold); if (h) high = Math.max(high, h.at.y); };
      frame(30); up(); k.pinch(-120, 500, false, up); k.run(700, up); out.rail['leaning ' + load].back = { who: who(), high: +high.toFixed(2) }; light(); rail(load, -0.35); out.rail['upright ' + load] = watched(() => pulls(5)); light(); } }
    // One hand, the other with the wrench.
    if (part === 'one') { out.one = {}; for (const load of [0, 4, 9.2]) { rail(load, -1); const w = k.prop('wrench'); w.body.setTranslation(t.eyePos().addScaledVector(t.lookDir(), 0.5), true);
      t.grabProp({ prop: w, point: t.eyePos().addScaledVector(t.lookDir(), 0.5), dist: 0.5 }, 'touch', -1); t.setActiveHand(1); frame(30); out.one[load] = watched(() => pulls(5)); out.one[load].wrench = !!t.holdForProp(w); light(); } }
    if (part === 'more') {
    // Caught fast at the next piece: the hands do not change, and the grip slips.
    deck(); segs[5].body.setBodyType(1, true); { const h2 = t.holdList()[0], z = P.z; frame(60, (i) => { P.z = z - 0.5 * (i + 1) / 60; }); void h2; } out.caught = pulls(1); segs[5].body.setBodyType(0, true);
    // Pulled in and pushed off fast: thrown, not passed on.
    deck(); look(Math.PI, 0.2); k.pinch(125, 160, true); k.pinch(-140, 90); let thrown = 0; const from = { ...at(6) }; frame(60, () => { thrown = Math.max(thrown, Math.hypot(at(6).x - from.x, at(6).z - from.z)); }); out.thrown = { who: who(), far: thrown };
    // Which way: only what is overboard or ahead is still to come. `n` pieces outside, the rest aboard behind the player; `i` is taken, and pulled at twice.
    out.way = {}; const way = (name, n, i, down, turn) => { rail(0, down); drop();
      segs.forEach((s, j) => (j < n ? window.haul.put(j, 4.35, 2.9 - (n - 1 - j) * 0.6, 1, { x: 0, y: 0, z: 1, w: 0 }) : window.haul.put(j, 4.05 - 0.6 * (j - n), 3.2, 1, { x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 })));
      take(i, 1); look(-Math.PI / 2, down, 20); if (turn) { look(Math.PI / 2, -0.3, 40); frame(30); } const l = [who()]; for (let j = 0; j < 2; j++) { k.pinch(150, 400); frame(70); l.push(who()); } out.way[name] = l; };
    way('end, leaning', 1, 0, -1); way('end, upright', 1, 0, -0.35); way('near the end', 2, 1, -1); way('the middle', 4, 3, -1); way('turned to it', 1, 0, -0.35, true);
    // In the middle of a haul: turned round and back, a look aside, and a hold taken by hand on either side.
    const mid = (name, f) => { rail(0, -0.35); take(4, 1); frame(30); const l = [], note = () => { frame(60); l.push(who()); }, pull = () => { k.pinch(150, 400); note(); }; pull(); f(pull, note); out.way[name] = l; };
    const face = (yaw) => { look(yaw, -0.35, 40); };
    mid('turns round', (pull, note) => { face(Math.PI / 2); note(); pull(); face(-Math.PI / 2); note(); pull(); });
    mid('looks aside', (pull, note) => { face(0); note(); face(-Math.PI / 2); pull(); });
    const by = (i) => (pull, note) => { t.releaseGrab(false, t.holdList().find((x) => x.handSide < 0)); if (i > 4) { const e = t.eyePos(); look(-0.1, Math.atan2(at(i).y - e.y, Math.hypot(at(i).x - e.x, at(i).z - e.z)), 40); } /* to see it */ take(i, -1); note(); pull(); pull(); };
    mid('by hand, back', by(5)); mid('by hand, on', by(3));
    // To the end on deck, the last piece pushed out, off with it and towards the rope again: less of a turn than the other way takes. On the spot nothing changes.
    for (const off of [true, false]) { deck(); const l = [], pull = () => { k.pinch(150, 400); frame(70); }; for (let i = 0; i < 7; i++) pull(); l.push(who()); k.pinch(-90, 900); frame(40);
      if (off) { look(1.5 * Math.PI, -0.3, 40); k.stick(0, 1); k.run(2600); k.stick(0, 0); look(Math.PI / 2, -0.3, 40); frame(20); out.off = +P.x.toFixed(1); } for (let i = 0; i < 3; i++) { pull(); l.push(who()); } out.way[off ? 'walks off' : 'stays there'] = l; }
    // Walking backwards, never turning, till the rope lies ahead: with the end in hand, and with one piece still to come.
    for (const n of [7, 5]) { deck(); const l = [], pull = () => { k.pinch(150, 400); frame(70); }; for (let i = 0; i < n; i++) pull(); l.push(who()); k.stick(0, -1); k.run(1500); k.stick(0, 0); frame(40); l.push(who());
      for (let i = 0; i < 4; i++) { pull(); l.push(who()); } out.way['backwards ' + n] = l; }
    // A long rope leading off ahead, somewhat aside, and across.
    for (const [name, off] of [['straight', 0], ['aside', 0.7], ['across', 1.35]]) { deck(); drop(); segs.forEach((s, i) => { s.body.setTranslation({ x: -1.8, y: 1.9, z: 5.6 + 0.58 * i }, true); s.body.setRotation({ x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true); });
      P.x = -1.8; P.z = 5; take(0, 1); look(Math.PI + off, -0.3, 30); const l = [who()]; for (let i = 0; i < 2; i++) { k.pinch(150, 400); frame(70); l.push(who()); } out.way[name] = l; }
    // Seated.
    deck(); drop(); segs.forEach((s, i) => window.haul.put(i, -2.4, 1.75, 9.4 - 0.55 * i, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })); k.takeChair(0.8, 7.4, Math.PI, 1, k.DECK); k.seat(); k.drop(); out.sat = P.sit.phase;
    k.give('rope 6', 1); frame(40); t.getHaul().way = -1; /* it lies straight across: neither end is ahead */ out.seated = watched(() => pulls(2)); out.satPush = [who()]; for (let i = 0; i < 3; i++) { k.pinch(-130, 500); frame(60); out.satPush.push(who()); } out.stillSat = P.sit.phase;
    }
    // Paying out: the same the other way.
    if (part === 'pay') { out.pay = {};
      const push = (px = -130, ms = 500) => { k.pinch(px, ms); frame(60); }, list = (f) => { const l = [who()]; f(() => l.push(who())); return l; };
      for (const [how, load, down] of [['leaning 0', 0, -1], ['leaning 9.2', 9.2, -1], ['upright 4', 4, -0.35]]) { rail(load, down); out.pay[how] = watched(() => pulls(7, -130)); light(); }
      const some = out.pay.some = {};
      // In from there, and out again; the bare end, all the rest aboard; less than all the way out; one long push.
      rail(4, -1); some.turned = list((then) => { push(); then(); push(); then(); k.pinch(150, 400); frame(60); then(); k.pinch(150, 400); frame(60); then(); push(); then(); push(); then(); }); light();
      rail(0, -1); drop(); segs.forEach((s, j) => window.haul.put(j, 4.1 - 0.6 * j, 3.2, 1, { x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 })); take(0, 1); look(-Math.PI / 2, -1, 20); some.end = list((then) => { for (let i = 0; i < 3; i++) { push(); then(); } });
      rail(4, -1); some.part = list((then) => { k.pinch(150, 400); frame(60); then(); push(-60); then(); push(-60); then(); push(-60); then(); }); light();
      rail(4, -1); some.long = list((then) => { push(-400, 900); then(); }); light();
      // Held by hand already, behind; that hand is the next.
      rail(4, -1); take(5, -1); t.setActiveHand(1); look(-Math.PI / 2, -1, 20); some.held = list((then) => { push(); then(); push(); then(); push(); then(); }); light();
      // Fast, in quick succession.
      some.quick = [300, 500].map((gap) => { rail(4, -1); for (let i = 0; i < 4; i++) { k.pinch(-130, 300); k.run(gap); } frame(50); light(); return who(); });
      // One hand, the other with the wrench.
      rail(9.2, -1); const w = k.prop('wrench'); w.body.setTranslation(t.eyePos().addScaledVector(t.lookDir(), 0.5), true); t.grabProp({ prop: w, point: t.eyePos().addScaledVector(t.lookDir(), 0.5), dist: 0.5 }, 'touch', -1); t.setActiveHand(1); frame(30);
      some.one = list((then) => { for (let i = 0; i < 5; i++) { push(); then(); } }); some.wrench = !!t.holdForProp(w); drop(); light();
      // Caught behind: it does not go, and the rope slips from the hand in the end.
      rail(0, -1); segs[7].body.setBodyType(1, true); some.caught = list((then) => { for (let i = 0; i < 4; i++) { push(); then(); } frame(60); then(); }); segs[7].body.setBodyType(0, true);
      // From wherever, and with a pinch of the usual length: all aboard with the middle in hand, the end with the heap in front, across the deck. None is without effect.
      const q = Math.SQRT1_2; out.pay.from = {};
      for (const [name, set] of [['middle', () => { rail(0, -0.6); drop(); segs.forEach((s, j) => window.haul.put(j, 3.3, 2.4, -1.5 + 0.58 * j, { x: -q, y: 0, z: 0, w: q })); take(4, 1); }],
        ['end', () => { deck(); for (let i = 0; i < 7; i++) { k.pinch(150, 400); frame(60); } k.pinch(-90, 900); k.stick(0, -1); k.run(1500); k.stick(0, 0); }], ['across', () => { deck(); look(Math.PI + 1.35, -0.3, 30); }]])
        for (const px of [90, 150]) { set(); frame(30); out.pay.from[name + px] = list((then) => { for (let i = 0; i < 3; i++) { push(-px, 300); then(); } }); }
      rail(9.2, -0.8); k.pinch(150, 400); k.run(500); k.pinch(150, 300); k.run(150); k.pinch(-130, 150); k.run(900); out.pay.switch = who(); light();
      // The hand that waits is where it is in hauling, as seen from the hips, which go along with the other arm.
      out.pay.hip = [-1, -0.35].map((down) => { rail(4, down); const held = (side) => { const x = t.holdList().find((h) => h.handSide === side); return x.local.clone().applyQuaternion(x.prop.group.quaternion).add(x.prop.group.position).sub(P.figure.pose.limbs.pelvis.at); };
        k.pinch(150, 400); frame(70); const hip = held(1); k.pinch(-130, 400); frame(70); k.pinch(-130, 400); frame(70); const at = held(1); light(); return +at.distanceTo(hip).toFixed(2); });
    }
    return out;
  }, name);
  };
  const out = Object.assign({}, ...await Promise.all(['deck', 'rail', 'one', 'more', 'pay'].map(part)));
  console.log(JSON.stringify(out, (k, v) => (k === 'row' || Array.isArray(v) ? JSON.stringify(v) : v), 1));

  const { page } = await openGame(browser, { errors }); await page.evaluate(() => { window.haulMode = 'desktop'; }); await page.evaluate(setUp);
  const pc = await page.evaluate(() => {
    const { t, frame, who, deck } = window.haul, el = t.sceneState.renderer.domElement, out = [];
    const scroll = (n, by) => frame(n, () => el.dispatchEvent(new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true })));
    deck(); out.push(who()); scroll(120, 30); out.push(who()); frame(30); scroll(24, 30); frame(40); out.push(who()); frame(30); scroll(24, 30); frame(40); out.push(who());
    for (let i = 0; i < 2; i++) { frame(30); scroll(60, -30); frame(40); out.push(who()); }
    return out;
  });
  console.log({ pc });

  /** One hand goes out as the other takes hold further in, each time. */
  const inwards = (row, what, on = 1) => { let was = null; for (const now of row) { const [a, b] = ['L', 'R'].map((s) => +(now.match(new RegExp('(\\d)' + s)) || [0, -1])[1]), left = (a - b) * on > 0, side = left ? 'L' : 'R', inner = left ? a : b, out = left ? b : a;
    if (now.length > 2) { if (was) assert.ok(side !== was.side && out === was.inner, `${what}: hand over hand, ${row}`); was = { side, inner }; } } };
  const ok = (r, what, to) => {
    if (to) assert.deepEqual(r.row.map((p) => p.to), to, what + ': hand over hand'); assert.ok(r.row.every((p) => !p.none), what + ': never out of both hands');
    assert.ok(r.open < (to ? 0.1 : 0.15), `${what}: a joint comes ${r.open} m apart`); assert.ok(!r.bad, r.bad);
    assert.ok(r.arm < 0.35, `${what}: an arm is bent wrong for ${r.arm} s, ${r.armAt}`); assert.ok(r.elbow < 0.2, `${what}: an elbow leaps ${r.elbow} m, ${r.elbowAt}`);
  };
  ok(out.deck, 'deck', ['5L 6R', '5L 4R', '3L 4R', '3L 2R']); ok(out.long, 'a long spread is one pull', ['5L 6R']);
  assert.ok(out.half.who === '6R' && out.half.depth > 0.5 && out.half.depth < 0.75 && out.half.back > 0.85, 'half a pull stays, and goes back');
  assert.deepEqual(out.quick.slice(1), ['3L 2R', '3L 2R'], 'spread after spread');
  assert.deepEqual(out.same, ['6R', '5L 6R', '6R', '5L 6R', '5L 6R'], 'in one gesture: in, away, in, and the fingers lifted');
  assert.deepEqual(out.anew, ['6R', '5L 6R', '6R', '5L 6R'], 'away and in again in gestures of their own');
  assert.deepEqual(out.behind, ['7L 6R', '7L 6R', '7L 6R', '7L 6R', '7L 6R'], 'held already, behind: it stays, and pulls next');
  assert.deepEqual(out.ahead, ['5L 6R', '5L 6R', '5L 6R', '5L 6R', '5L 4R'], 'held already, ahead: it stays, and pulls next');
  assert.deepEqual(out.other, ['6R', '5L 6R', '5L', '5L 4R'], 'the hip lets go: the other hand has it'); assert.deepEqual(out.own, ['6R', '5L 6R', '6R']);
  assert.deepEqual(out.over, [0, null]);
  assert.ok(!out.thrown.who && out.thrown.far > 0.8, 'thrown');
  assert.deepEqual(out.way, { 'end, leaning': ['0R', '0R', '0R'], 'end, upright': ['0R', '0R', '0R'], 'near the end': ['1R', '0L 1R', '0L'],
    'the middle': ['3R', '2L 3R', '2L 1R'], 'turned to it': ['0R', '1L 0R', '1L 2R'],
    'turns round': ['3L 4R', '5L 4R', '5L 6R', '5L 4R', '3L 4R'], 'looks aside': ['3L 4R', '3L 4R', '3L 2R'],
    'walks off': ['0R', '1L 0R', '1L 2R', '3L 2R'], 'stays there': ['0R', '0R', '0R', '0R'],
    straight: ['0R', '1L 0R', '1L 2R'], aside: ['0R', '1L 0R', '1L 2R'], across: ['0R', '0R', '0R'],
    'backwards 7': ['0R', '1L 0R', '1L 2R', '3L 2R', '3L 4R', '5L 4R'], 'backwards 5': ['1L 2R', '1L 2R', '1L 0R', '1L 0R', '1L 2R', '3L 2R'],
    'by hand, back': ['3L 4R', '5L 4R', '5L 6R', '7L 6R'], 'by hand, on': ['3L 4R', '3L 4R', '3L 2R', '1L 2R'] }, 'which way it hauls');
  inwards(out.satPush.slice(1), 'paid out seated');
  for (const [how, r] of Object.entries(out.pay)) if (r.row) { ok(r, 'paying out ' + how, null); inwards(r.row.map((p) => p.to), how); assert.match(r.row.at(-1).to, /^9[LR]$/, how + ': to the end');
    assert.ok(r.row.every((p) => p.up > -1.3), how + ': it never runs out by itself'); assert.ok(r.row.reduce((a, p) => a - p.up, 0) > 2, how + ': it goes down'); assert.ok(r.through < 5, `${how}: through the side in ${r.through} frames`); }
  const some = out.pay.some, both = /^\dL \dR$/;
  const [half, hauled] = some.turned.slice(3, 5).map((to) => Math.min(...to.match(/\d/g))); assert.ok(both.test(some.turned[4]) && hauled < half, `pulled in again it is hauled, ${some.turned}`); inwards(some.turned.slice(1, 3), 'out'); inwards(some.turned.slice(5), 'out again');
  for (const [name, row] of [['the bare end', some.end], ...Object.entries(out.pay.from)]) { inwards(row, name, name.startsWith('across') ? -1 : 1); assert.equal(new Set(row).size, 4, `${name}: every pinch does something, ${row}`); }
  assert.ok(some.part[2] === '4R' && both.test(some.part[3]), 'part of the way only pushes out'); assert.match(some.long[1], both, 'one long push is one'); inwards(some.held.slice(1), 'held already');
  some.quick.forEach((to) => assert.match(to, /^(\dL \dR|9[LR])$/, 'fast: none is lost, and it is no throw'));
  assert.deepEqual(some.one, ['-1L 4R', '-1L 4R', '-1L 5R', '-1L 6R', '-1L 7R', '-1L 8R'], 'one hand'); assert.ok(some.wrench);
  out.pay.hip.forEach((d) => assert.ok(d < 0.25, `the hand that waits is ${d} m from the hip`)); assert.match(out.pay.switch, both, 'hauled and at once paid out, fast: no throw');
  assert.equal(out.pay.some.caught.at(-1), '', 'caught behind, it slips in the end');
  assert.ok(!out.caught[0].to, 'caught: it slips');
  for (const [how, r] of Object.entries(out.rail)) {
    ok(r, how, ['3L 4R', '3L 2R', '1L 2R', '1L 0R', '0R']);
    if (r.back) assert.ok(r.back.who === '2L 0R' && r.back.high < 1.2, `${how}: pushed out again, the hand goes ${r.back.high} m up`);
    assert.ok(r.row.reduce((a, p) => a + p.up, 0) > 2, how + ': it comes up'); assert.ok(r.through < 5, `${how}: through the side of the boat in ${r.through} frames`);
  }
  for (const [load, r] of Object.entries(out.one)) { assert.ok(r.wrench && r.row.reduce((a, p) => a + p.up, 0) > 2, `one hand, ${load} kg`); ok(r, 'one hand ' + load, ['-1L 4R', '-1L 3R', '-1L 2R', '-1L 1R', '-1L 0R']); }
  assert.ok(out.sat === 'seated' && out.stillSat === 'seated', 'sits'); ok(out.seated, 'seated', ['4L 5R', '4L 3R']);
  assert.deepEqual(pc.slice(0, 4), ['6R', '5L 6R', '5L 4R', '3L 4R'], 'one scroll is one pull'); inwards(pc.slice(4), 'or one push');
  assert.deepEqual(errors, []);
  console.log('haul: PASS');
} finally { await browser.close(); }
