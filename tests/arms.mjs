/**
 * One arm of the player's figure by itself, in thousands of places its hand might be: a grid around the body in front and
 * to the side, for either arm; from every place to the next; letting go in each of them; and hanging loose under a chest
 * bent and turned as far as it goes. And in the game itself: something held out over the low rail while looking to the other side, and
 * book, pen, compass and mug up close while the head goes down and up, and while the body goes from one pose to another. It shows where a new pose would be asking for trouble, before there is one.
 * What is wrong today is listed as known, and must not get worse. An arm goes by the chest alone, except near a rail (there, what
 * is let go of ends on the cap): so four postures will do.
 * Against the built ./index.html?test=1. `npm run test:arms`; `-- table` also lists the worst places.
 */
import { launchBrowser, openGame } from './kit.js';
import { armBad, installKit } from './stressKit.js';

const table = process.argv.includes('table');
const POSTURES = ['upright', 'over the low rail', 'at the bow rail', 'at the stern rail'];

function tryArms(posture) {
  const k = window.kit, { t, P, V, S } = k, F = P.figure, L = F.pose.limbs, Q = L.chest.turn.constructor, depth = k.inChest;
  const nod = (to) => { const from = P.pitch; k.run(700, (u) => { P.pitch = from + (to - from) * u; }); k.run(500); };
  ({ upright: () => k.stand(0, 7, 0, 0), 'over the low rail': () => { k.stand(3.43, 1, S, 0.1); nod(-1.3); }, 'at the bow rail': () => { k.stand(2.2, -9, S + 0.3, 0.1); nod(-1.3); }, 'at the stern rail': () => { k.stand(0, 10.5, Math.PI, 0.1); nod(-1.3); } })[posture]();
  // That body, standing still, with an arm of our own.
  const limbs = {}; for (const n in L) limbs[n] = { at: L[n].at.clone(), turn: L[n].turn.clone(), long: 1, root: new V() };
  const chest = limbs.chest, back = chest.turn.clone().invert(), feet = t.playerFeetWorld(), B = P.peek, dt = 1 / 60;
  const inBoat = (r) => { const o = t.sceneState.boatRoot.localToWorld(new V()), a = t.sceneState.boatRoot.localToWorld(new V(r.x, 0, r.z)).sub(o); return Math.atan2(-a.x, -a.z); };
  const square = B.by ? inBoat(B.rail) : P.yaw;
  const local = (p) => p.clone().sub(chest.at).applyQuaternion(back);
  const out = { peek: P.peek.by, n: 0, elbow: 0, arm: 0, deep: 0, roll: 0, rolled: 0, leap: 0, worst: [], moves: 0, leaps: 0, gone: 0, goneIn: 0, goneDeep: 0, hung: 0, hungIn: 0, hungDeep: 0, rolls: [], stuck: 0 };
  for (const side of [1, -1]) {
    const name = side > 0 ? 'right ' : 'left ', up = limbs[name + 'upper arm'], fore = limbs[name + 'forearm'];
    const socket = k.arm(side, limbs).shoulder, long = up.at.distanceTo(fore.at) / L[name + 'upper arm'].long;
    const shoulder = up.at.clone(), all = [];
    const RIGHT = new V(1, 0, 0), swung = (turn, by) => turn.clone().multiply(new Q().setFromAxisAngle(RIGHT, by));
    /** As it hangs by itself, a little bent, from a body turned that way. */
    const hang = (turn) => { up.at.copy(shoulder); up.turn.copy(swung(turn, -0.12)); fore.turn.copy(swung(turn, 0.25)); fore.at.set(0, -long, 0).applyQuaternion(up.turn).add(shoulder); };
    const newArm = () => { const hands = t.figureArm.newHands(), hand = hands.all.find((h) => h.side === side); hand.hold = { prop: { kind: 'constrained' } }; hand.grip = new V(); return { hands, hand }; };
    const pose = (a, at) => { hang(chest.turn); a.hand.grip.copy(at); t.figureArm.poseArm(a.hands, a.hand, limbs, feet, square, 0, dt); return local(fore.at); };
    /** One frame with nothing in the hand: it swings as `turn` has it, else with the chest. */
    const loose = (a, turn) => { hang(turn || chest.turn); t.figureArm.poseArm(a.hands, a.hand, limbs, feet, square, 0, dt); return local(fore.at); };
    for (let x = -0.3; x < 0.6; x += 0.1) for (let y = -0.35; y < 0.95; y += 0.1) for (let z = -0.6; z < 0.12; z += 0.1) {
      const q = new V(x * side, y, z), far = q.distanceTo(socket);
      if (far < 0.2 || far > 0.62 || x < 0.1 && z > -0.25) continue;   // out of reach, or only past its own body
      if (y < 0.4 && Math.hypot(q.x / 0.25, q.z / 0.18) < 1 || q.distanceTo(new V(0, 0.55, -0.03)) < 0.17) continue;  // in its own body or face
      all.push({ q, key: [x, y, z].map((v) => Math.round(v * 10)).join(), at: q.clone().applyQuaternion(chest.turn).add(chest.at) });
    }
    for (const a of all) {
      a.arm = newArm(); let e; for (let i = 0; i < 40; i++) e = pose(a.arm, a.at);
      if (a.arm.hand.joint.pole.length() < 0.99) out.stuck++;   // an elbow that points nowhere never turns, and all below would pass
      const m = k.arm(side, limbs), h = m.hand, s = m.shoulder; let arm = 0;
      for (let i = 4; i < 8; i++) arm = Math.max(arm, depth(s.clone().lerp(e, i / 8)));
      for (let i = 0; i < 8; i++) arm = Math.max(arm, depth(e.clone().lerp(h, i / 8)));
      const d = depth(e); out.n++; if (d > 0.02) out.elbow++; if (arm > 0.02) out.arm++; out.deep = Math.max(out.deep, d * 100);
      out.roll = Math.max(out.roll, m.over); if (m.over > 1) { out.rolled++; out.rolls.push({ side, over: Math.round(m.over), hand: a.q.toArray().map((v) => +v.toFixed(2)), elbow: e.toArray().map((v) => +v.toFixed(2)) }); }
      out.worst.push({ cm: +(arm * 100).toFixed(1), elbow: +(d * 100).toFixed(1), side, hand: a.q.toArray().map((v) => +v.toFixed(2)) });
    }
    // From each place to its neighbours, 10 cm in 6 frames.
    const by = new Map(all.map((a) => [a.key, a]));
    for (const a of all) for (const step of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const b = by.get(a.key.split(',').map((v, i) => +v + step[i]).join()); if (!b) continue;
      const arm = newArm(); let was; for (let i = 0; i < 25; i++) was = pose(arm, a.at).clone();
      let most = 0; for (let i = 1; i <= 20; i++) { const e = pose(arm, a.at.clone().lerp(b.at, Math.min(1, i / 6))); most = Math.max(most, e.distanceTo(was)); was = e.clone(); }
      out.moves++; if (most > 0.1) out.leaps++; out.leap = Math.max(out.leap, most * 100);
    }
    // Letting go: from each place down to where it hangs.
    for (const a of all) {
      const arm = newArm(); let was; for (let i = 0; i < 25; i++) was = pose(arm, a.at).clone();
      arm.hand.hold = null; arm.hand.grip = null; arm.hand.t = 0; arm.hand.from.copy(arm.hand.at).sub(arm.hand.shoulder).applyAxisAngle(new V(0, 1, 0), -P.yaw);
      let deep = 0; for (let i = 0; i < 30; i++) { arm.hand.t += dt; const e = loose(arm); deep = Math.max(deep, depth(e)); out.leap = Math.max(out.leap, e.distanceTo(was) * 100); was = e.clone(); }
      out.gone++; if (deep > 0.02) out.goneIn++; out.goneDeep = Math.max(out.goneDeep, deep * 100);
    }
    // Hanging loose from a chest that is turned and bent: the arms hang by the world, or nearly.
    const straight = chest.turn.clone(), up1 = new V(0, 1, 0), arm = newArm(); arm.hand.hold = null; arm.hand.grip = null;
    for (let turn = -0.6; turn < 0.61; turn += 0.1) for (let tip = 0; tip < 1; tip += 0.2) for (let way = -1; way < 1.1; way += 0.5) {
      chest.turn.setFromAxisAngle(new V(1, 0, 0).applyAxisAngle(up1, P.yaw + way), -tip).multiply(new Q().setFromAxisAngle(up1, turn + P.yaw)); back.copy(chest.turn).invert();
      shoulder.copy(socket).applyQuaternion(chest.turn).add(chest.at);
      let e; for (let i = 0; i < 20; i++) e = loose(arm, new Q().setFromAxisAngle(up1, P.yaw));
      const d = depth(e); out.hung++; if (d > 0.02) out.hungIn++; out.hungDeep = Math.max(out.hungDeep, d * 100);
    }
    chest.turn.copy(straight); back.copy(straight).invert();
  }
  out.worst = out.worst.filter((w) => w.cm > 2).sort((a, b) => b.cm - a.cm).slice(0, 8);
  return out;
}

/** Holding `thing` out over a rail as far down as it leans, then looking to the side of the other hand. `aside`: how far the elbow
 * gets round the arm from pointing out to its own side, degrees. */
function lookAcross([thing, side, far, x, z, turn]) {
  const k = window.kit, { P, V, S } = k, hand = P.figure.hands.all.find((h) => h.side === side);
  k.stand(x, z, S + turn, 0.1); k.give(thing, side, far); k.run(100); k.run(1000, (u) => { P.pitch = 0.1 - 1.55 * u; }); k.run(300);
  const from = P.yaw, out = { lean: P.peek.by, held: true, aside: 0, rolled: 0, leap: 0 };
  for (let i = 1; i <= 104; i++) {
    const was = hand.elbow.clone(); P.yaw = from + side * i / 80; k.clock.frame();
    const a = k.arm(side), line = a.hand.clone().sub(a.shoulder), way = a.elbow.clone().sub(a.shoulder).projectOnPlane(line);
    if (way.length() > 0.05) out.aside = Math.max(out.aside, way.angleTo(new V(side, 0, 0).projectOnPlane(line)) * 180 / Math.PI);
    out.held = out.held && !!hand.hold; out.rolled = Math.max(out.rolled, a.roll); out.leap = Math.max(out.leap, hand.elbow.distanceTo(was) * 100);
  }
  return out;
}

/** Things pulled up close, `[thing, side]` each, while the head goes slowly down and up and back. `aims`: of those arms, in every frame. */
function upClose(things) {
  const k = window.kit, { P } = k, out = { aims: [], held: true };
  k.stand(0.1, 2.4, 0, 0); k.t.setActiveHand(things[0][1]);
  things.forEach(([thing, side]) => k.give(thing, side, 0.45));
  k.t.setActiveHand(things[things.length - 1][1]); k.pinch(120, 300); k.run(900);
  for (const to of [-1.45, 1.2, 0]) { const from = P.pitch; k.run(1500, (u) => { P.pitch = from + (to - from) * u; things.forEach(([, side]) => out.aims.push(k.arm(side).aim)); }); }
  out.held = things.every(([thing]) => k.held(thing));
  return out;
}

/** Something held close while the body goes from one pose to another: `where` it leans and what the other hand then takes hold of, and lets go of.
 * How near it comes to the figure's face, and how far it moves in a frame, seen from its head; m. */
function betweenPoses([thing, side, where]) {
  const k = window.kit, { t, P, V, S } = k, L = P.figure.pose.limbs, out = { near: 9, leap: 0 }; let was = null, hit = null;
  const nod = (to, ms, each) => { const from = P.pitch; k.run(ms, (u) => { P.pitch = from + (to - from) * u; if (each) each(); }); k.run(700, each); };
  const hold = () => { const h = k.give(thing, side, 0.45); h.depth = h.depthTarget = 0.22; k.run(800); };
  const look = () => {
    const at = t.heldPoint(k.prop(thing), new V(), new V()).sub(k.face()); out.near = Math.min(out.near, at.length());
    at.applyQuaternion(L.head.turn.clone().invert()); if (was) out.leap = Math.max(out.leap, at.distanceTo(was)); was = at;
  };
  if (where === 'low rail') { k.stand(3.43, 1, S, -0.2); hold(); nod(-1.3, 400, look); out.lean = P.peek.by; nod(-0.2, 400, look); return { ...out, held: k.held(thing), taken: true }; }
  if (where === 'bucket') { k.stand(0.1, 2.4, 0, -0.95); hold(); const b = k.prop('bucket'); k.place(b, 0.1 - side * 0.2, 1.5, 1.75); k.run(300); hit = { prop: b, point: b.group.position.clone(), dist: b.group.position.distanceTo(t.eyePos()) }; out.lean = 1; }
  else {
    const d = k.fixture(where); k.stand(0.75, d.joint.anchor.z, S, -0.2); k.slide(d, 0.35); k.run(200); P.pitch = -0.75; k.run(300); hold(); nod(-1.2, 500); out.lean = P.peek.drawer.by;
    for (let y = -0.95; y < 0.95 && !hit; y += 0.03) for (let x = -0.95; x < 0.95 && !hit; x += 0.05) { const q = t.pickProp(x, y); if (q && q.prop === d) hit = q; }
  }
  if (hit) t.grabProp(hit, 'touch', -side);
  k.run(1700, look); out.taken = !!t.getHands()[-side]; t.setActiveHand(-side); t.releaseGrab(false); k.run(1700, look);
  return { ...out, held: k.held(thing) };
}

const browser = await launchBrowser(), errors = [], wrong = [];
const got = await Promise.all(POSTURES.map(async (posture) => {
  const { page } = await openGame(browser, { viewport: { width: 900, height: 415 }, hasTouch: true, mode: 'touch', errors });
  await page.evaluate(installKit);
  return [posture, await page.evaluate(tryArms, posture)];
}));
const close = await Promise.all([[['notebook', 1]], [['notebook', -1]], [['pen', -1], ['notebook', 1]], [['pen', 1], ['notebook', -1]], [['compass', 1]], [['mug', -1]]].map(async (things) => {
  const { page } = await openGame(browser, { viewport: { width: 900, height: 415 }, hasTouch: true, mode: 'touch', errors });
  await page.evaluate(installKit);
  return [things, await page.evaluate(upClose, things)];
}));
const between = await Promise.all([1, -1].map(async (side) => {
  const { page } = await openGame(browser, { viewport: { width: 900, height: 415 }, hasTouch: true, mode: 'touch', errors }), found = [];
  await page.evaluate(installKit);
  for (const where of ['top drawer', 'middle drawer', 'bottom drawer', 'bucket', 'low rail']) for (const thing of ['compass', 'notebook', 'mug']) {
    await page.evaluate(() => { const k = window.kit; k.drop(); k.t.props.forEach((p) => p.body && k.t.respawnProp(p)); ['top drawer', 'middle drawer', 'bottom drawer'].forEach((n) => k.slide(k.fixture(n), 0)); k.t.setActiveHand(1); });
    found.push([thing, side, where, await page.evaluate(betweenPoses, [thing, side, where])]);
  }
  return found;
}));
const across = await Promise.all([
  ['wrench', 1, 0.7, 3.43, 1, 0], ['compass', 1, 0.4, 3.43, 1, 0], ['wrench', -1, 0.7, 3.43, 1, 0], ['compass', -1, 0.4, 3.43, 1, 0],
  ['wrench', 1, 0.5, 3.43, 1, 0], ['wrench', 1, 0.35, 3.4, 4, 0], ['wrench', 1, 0.7, -3.1, 7.6, Math.PI],
].map(async (way) => {
  const { page } = await openGame(browser, { viewport: { width: 900, height: 415 }, hasTouch: true, mode: 'touch', errors });
  await page.evaluate(installKit);
  return [way, await page.evaluate(lookAcross, way)];
}));
await browser.close();
const say = (ok, text) => { console.log(`[${ok ? 'PASS' : 'FAIL'}] ${text}`); if (!ok) wrong.push(text); };
/** Known, as printed below: % in the trunk by more than 2 cm, or cm. */
const KNOWN = {
  // Let go from beside or behind the top of the head: past the chest, and fast.
  upright: { arm: 0.8, leap: 23, 'letting go': 2.5, 'then as deep as': 7 },
  // Leaps: let go of high up or behind, and on its way to the cap.
  'over the low rail': { arm: 0.8, leap: 18 }, 'at the bow rail': { arm: 0.8, leap: 20 }, 'at the stern rail': { arm: 0.8, leap: 16 },
};
for (const [posture, r] of got) {
  const pct = (n, of) => Math.round(1000 * n / of) / 10, known = KNOWN[posture];
  const now = { elbow: pct(r.elbow, r.n), arm: pct(r.arm, r.n), rolled: r.rolled, 'letting go': pct(r.goneIn, r.gone), 'then as deep as': Math.round(r.goneDeep), hanging: pct(r.hungIn, r.hung), 'hanging as deep as': Math.round(r.hungDeep) };
  const worse = Object.keys(now).filter((w) => now[w] > (known[w] || 0) + 0.3);
  say(r.n > 300 && !r.stuck && (posture === 'upright') === !r.peek && !worse.length, `${posture}: ${r.n} places, ${r.gone} times let go, ${r.hung} ways to hang: ${JSON.stringify(now)}${worse.length ? '; worse: ' + worse : ''}`);
  say(r.leap < known.leap, `${posture}: no elbow leaps in ${r.moves} moves: ${r.leap.toFixed(1)} cm in a frame at most`);
  if (table) r.rolls.concat(r.worst).forEach((w) => console.log('      ', JSON.stringify(w)));
}
for (const [[thing, side, far, x, z], r] of across) say(r.held && r.lean > 0.3 && r.rolled < 96 && r.leap < 5 && r.aside < 60,
  `${thing} ${far} m out over the rail at ${x}, ${z} in the ${side > 0 ? 'right' : 'left'} hand, looking to the other side: elbow ${r.aside.toFixed()} degrees from its side, upper arm rolled ${r.rolled.toFixed()} degrees at most, elbow ${r.leap.toFixed(1)} cm in a frame`);
for (const [things, r] of close) {
  const bad = r.aims.filter((aim) => armBad(aim));
  say(r.held && r.aims.length > 200 && !bad.length, `${things.map(([thing, side]) => `${thing} in the ${side > 0 ? 'right' : 'left'} hand`).join(', ')}, looking down and up: arm bent badly in ${bad.length} of ${r.aims.length} frames${bad.length ? ', as ' + bad[bad.length >> 1].map((v) => v.toFixed(1)) : ''}`);
}
for (const [thing, side, where, r] of between.flat()) say(r.held && r.taken && r.lean > 0.9 && r.near > 0.14 && r.leap < 0.08,
  `${thing} close in the ${side > 0 ? 'right' : 'left'} hand, ${where === 'low rail' ? 'out over the low rail and back' : `${where === 'bucket' ? 'taking the bucket from the floor' : `leaning into the ${where}, taking hold of it`} and letting go`}: ${(r.near * 100).toFixed()} cm from its face at the nearest, ${(r.leap * 100).toFixed(1)} cm in a frame${r.held && r.taken && r.lean > 0.9 ? '' : ' (' + JSON.stringify(r) + ')'}`);
say(!errors.length, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
console.log(wrong.length ? `\n${wrong.length} ARM CHECKS FAILED` : '\nALL ARM CHECKS PASSED');
process.exit(wrong.length ? 1 : 0);
