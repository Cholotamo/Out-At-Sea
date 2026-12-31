/**
 * Hauling: a full pull brings the rope to the hip, the other hand takes the next piece and only when that arm is there the first lets go; one spread or one scroll is
 * one pull; standing, sitting, leaning over the rail; with up to 9 kg on the rope; with one hand alone; what is caught slips from the
 * hand; the end stays in it, and goes out again as from the pocket; a throw is still a throw; and its arms do what arms do; against the built ./index.html?test=1.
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
    // The other hand behind it lets go and goes on ahead; ahead of it, it has the next already.
    deck(); take(7, -1); frame(20); t.setActiveHand(1); look(Math.PI, -0.3); out.behind = [who(), ...pulls(1).map((r) => r.to)];
    deck(); take(5, -1); frame(20); t.setActiveHand(1); look(Math.PI, -0.3); out.ahead = [who(), ...pulls(1).map((r) => r.to)];
    // Let go while the hands change: the one that was leaving leaves all the same, and nothing is left holding on.
    deck(); { let n = 0; k.pinch(150, 400, false); while (t.holdList().length < 2 && n++ < 90) frame(); t.releaseGrab(false, t.holdList().find((h) => !h.leaves)); frame(40); out.midway = { n, who: who() }; }
    // Let go altogether, it is all new.
    drop(); frame(3); out.over = JSON.stringify(t.getHaul());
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
    // Seated.
    deck(); drop(); segs.forEach((s, i) => window.haul.put(i, -2.4, 1.75, 9.4 - 0.55 * i, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })); k.takeChair(0.8, 7.4, Math.PI, 1, k.DECK); k.seat(); k.drop(); out.sat = P.sit.phase;
    k.give('rope 6', 1); frame(40); out.seated = watched(() => pulls(2)); out.stillSat = P.sit.phase;
    }
    return out;
  }, name);
  };
  const out = Object.assign({}, ...await Promise.all(['deck', 'rail', 'one', 'more'].map(part)));
  console.log(JSON.stringify(out, (k, v) => (k === 'row' || Array.isArray(v) ? JSON.stringify(v) : v), 1));

  const { page } = await openGame(browser, { errors }); await page.evaluate(() => { window.haulMode = 'desktop'; }); await page.evaluate(setUp);
  const pc = await page.evaluate(() => {
    const { t, frame, who, deck } = window.haul, el = t.sceneState.renderer.domElement, out = [];
    const scroll = (n, by) => frame(n, () => el.dispatchEvent(new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true })));
    deck(); out.push(who()); scroll(120, 30); out.push(who()); frame(30); scroll(24, 30); frame(40); out.push(who()); frame(30); scroll(24, 30); frame(40); out.push(who());
    return out;
  });
  console.log({ pc });

  const ok = (r, what, n) => { assert.ok(r.row.every((p) => !p.changed || p.both > 14 && p.both < 24), `${what}: the first hand holds on until the other is there, ${r.row.map((p) => p.both)} frames`); assert.ok(r.open < 0.1, `${what}: a joint comes ${r.open} m apart`); assert.equal(r.row.filter((p) => p.changed).length, n, what + ': hands change at each full pull'); assert.ok(!r.bad, r.bad); assert.ok(r.arm < 0.35, `${what}: an arm is bent wrong for ${r.arm} s, ${r.armAt}`); assert.ok(r.elbow < 0.2, `${what}: an elbow leaps ${r.elbow} m, ${r.elbowAt}`); };
  ok(out.deck, 'deck', 4); assert.deepEqual(out.deck.row.map((p) => p.to), ['5L', '4R', '3L', '2R'], 'hand over hand');
  assert.ok(out.deck.row.every((p) => !p.none), 'never out of both hands');
  assert.ok(out.midway.n < 90 && !out.midway.who, 'let go while the hands change');
  assert.equal(out.long.row[0].to, out.deck.row[0].to, 'a long spread is one pull');
  assert.ok(out.half.who === '6R' && out.half.depth > 0.5 && out.half.depth < 0.75 && out.half.back > 0.85, 'half a pull stays, and goes back');
  assert.equal(out.over, '{"way":0,"again":null}');
  assert.ok(!out.thrown.who && out.thrown.far > 0.8, 'thrown');
  assert.ok(!out.caught[0].changed || !out.caught[0].to, 'caught: it slips');
  assert.deepEqual([out.behind[1], out.ahead[1]], ['5L', '5L'], 'the other hand comes along from wherever it was');
  for (const [how, r] of Object.entries(out.rail)) {
    ok(r, how, 4); if (r.back) assert.ok(r.back.who === '0R' && r.back.high < 1.2, `${how}: pushed out again, the hand goes ${r.back.high} m up`); assert.deepEqual(r.row.map((p) => p.to), ['3L', '2R', '1L', '0R', '0R'], how + ': to the end, which stays in the hand');
    assert.ok(r.row.reduce((a, p) => a + p.up, 0) > 2 && r.row.every((p) => !p.none), how + ': it comes up'); assert.ok(r.through < 5, `${how}: through the side of the boat in ${r.through} frames`);
  }
  for (const [load, r] of Object.entries(out.one)) assert.ok(r.wrench && r.row[4].to === '-1L 0R' && r.row.slice(1, 4).reduce((a, p) => a + p.up, 0) > 1.2, `one hand, ${load} kg`);
  assert.ok(out.sat === 'seated' && out.stillSat === 'seated', 'sits'); ok(out.seated, 'seated', 2);
  assert.deepEqual(pc, ['6R', '5L', '4R', '3L'], 'one scroll is one pull');
  assert.deepEqual(errors, []);
  console.log('haul: PASS');
} finally { await browser.close(); }
