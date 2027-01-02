/**
 * Hauling and paying out with the rope tied: where it goes taut between the hand and the knot is its end. The push or pull stops there and the hand keeps it, however often it is
 * tried again, and nothing looks stretched; the other way it goes as usual; the free hand takes neither a piece with which it could go no further nor the tied end; walking off
 * slows the player, and then it slips; the knot stays. Close to it and further off, a bollard and a ring, touch and the wheel, the other hand on the tied end, leaning out with the
 * rope over the rail; what is caught and not tied slips as ever; against the built ./index.html?test=1. ONLY=<part of a name> plays only those.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [], only = process.env.ONLY || '';
/** In the page: `window.taut(c)` plays one case. `way`: 'pay' or 'haul'; `place`: which tying place; `d`: how far from it the player stands; `i`: the piece in the right hand. */
const scene = () => {
  const { t, P, segs, drop, look, frame, put } = window.haul, k = window.kit, V = k.V, UP = new V(0, 1, 0), places = t.tyingPlaces;
  const aim = (at) => { const e = k.eyes(); return [Math.atan2(-(at.x - e.x), -(at.z - e.z)), Math.atan2(at.y - e.y, Math.hypot(at.x - e.x, at.z - e.z))]; };
  const end = (i, y) => new V(0, y, 0).applyQuaternion(segs[i].body.rotation()).add(segs[i].body.translation());
  const gap = () => { let most = 0; for (let i = 1; i < segs.length; i++) most = Math.max(most, end(i - 1, -0.3).distanceTo(end(i, 0.3))); return most; };
  /** Tied as the player does it. */
  const tie = (p) => {
    k.cancelAll(); drop(); t.respawnProp(segs[0]); frame(30);
    const ring = p.spec.look === 'ring', x = p.at.x - (ring ? Math.sign(p.at.x) * 0.9 : 0), z = p.at.z - (ring ? 0 : Math.sign(p.at.z) * 0.9);
    k.stand(x, z, Math.atan2(-(p.at.x - x), -(p.at.z - z)), -0.2); k.give(segs[0], 1, 0.6); frame(20); look(...aim(p.at), 20); frame(70, () => { const a = aim(p.at); P.yaw = a[0]; P.pitch = a[1]; });
    drop(); frame(20); if (p.tied !== segs[0]) throw new Error('not tied');
  };
  /** Laid along those points, from its first end on. */
  const lay = (points) => {
    const line = points.map((p) => new V(...p)), on = (s) => { for (let i = 1; i < line.length; i++) { const long = line[i].distanceTo(line[i - 1]); if (s <= long || i === line.length - 1) return line[i - 1].clone().addScaledVector(line[i].clone().sub(line[i - 1]).normalize(), s); s -= long; } return null; };
    segs.forEach((g, i) => { const a = on(0.6 * i), b = on(0.6 * (i + 1)), m = a.clone().add(b).multiplyScalar(0.5); put(i, m.x, m.y, m.z, g.body.rotation().constructor ? new P.figure.pose.limbs.chest.turn.constructor().setFromUnitVectors(UP, a.clone().sub(b).normalize()) : null); });
  };
  const take = (i, side) => { const p = new V().copy(segs[i].body.translation()); return t.grabProp({ prop: segs[i], point: p, dist: Math.min(1.2, p.distanceTo(t.eyePos())) }, window.haulMode || 'touch', side); };
  const el = t.sceneState.renderer.domElement, scroll = (by) => el.dispatchEvent(new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true }));
  /** Leaning out over the rail with the rope across it, and paid out. */
  const rail = (c, p, out) => {
    const z = p.at.z - 0.9; drop(); Object.assign(P, { x: 3.43, z, yaw: -Math.PI / 2, pitch: 0, vx: 0, vz: 0 }); look(-Math.PI / 2, -1, 40); frame(60);
    lay([[p.at.x, p.at.y, p.at.z], [p.at.x - 0.05, 3.25, p.at.z - 0.1], [4.1, 3.25, z], [4.35, 3, z], [4.35, -3, z]]); frame(1); take(c.i, 1); if (window.haulMode) t.holdList()[0].mode = 'desktop'; frame(60);
    let none = 0, open = 0, last = 0, end = false; const see = () => { if (!t.holdList().length) none++; const g = gap(); open = Math.max(open, g); last = g; if (t.holdForProp(segs[0])) end = true; }, row = [window.haul.who()];
    for (let n = 0; n < 6; n++) { k.pinch(-140, 350, false, see); k.run(900, see); row.push(window.haul.who()); }
    k.run(1500, see); return Object.assign(out, { row, none, open: +open.toFixed(3), rest: +last.toFixed(3), end, tied: !!p.tied });
  };
  window.taut = (c) => {
    const p = places[c.place], out = { name: c.name }, x = c.x ?? (p.spec.look === 'ring' ? 3 : 2.7), z = p.at.z - c.d, y = 1.72, face = c.way === 'pay' ? 0 : Math.PI;
    tie(p); if (c.rail) return rail(c, p, out);
    if (c.caught) { drop(); t.respawnProp(segs[0]); frame(2); if (p.tied) throw new Error('still tied'); }
    // From the knot to the player with what is left of that much rope lying in a bend, and the rest away on the player's other side.
    const far = Math.hypot(p.at.x - x, c.d), need = 0.6 * c.i + 0.3, aside = Math.sqrt(Math.max(0.01, need * need - far * far)) / 2;
    lay([[p.at.x, p.at.y, p.at.z], [(p.at.x + x) / 2 - aside, y, p.at.z - c.d / 2], [x, y, z], [x, y, z - 6]]);
    if (c.caught) segs[0].body.setBodyType(1, true);   // not tied, but it does not come
    Object.assign(P, { x, z, yaw: face, pitch: -1.3, vx: 0, vz: 0 }); frame(2);   // looking down at it, to take it up
    const hold = take(c.i, 1); if (window.haulMode) hold.mode = 'desktop'; frame(20); look(face, c.pitch ?? -0.3, 30); frame(50);
    if (c.other) { take(0, -1); t.setActiveHand(1); frame(20); }
    // A rest lets it all settle; then again and again.
    const count = { none: 0, open: 0, end: false }, see = () => { if (!t.holdList().length) count.none++; count.open = Math.max(count.open, gap()); if (!c.other && t.holdForProp(segs[0])) count.end = true; if (!p.tied) count.undone = true; };
    const go = (sign) => { if (!window.haulMode) k.pinch(sign * 140, 350, false, see); else k.run(350, () => { scroll(sign * 20); see(); }); k.run(900, see); };
    const way = c.way === 'pay' ? -1 : 1, hand = () => { const h = t.holdList().find((q) => t.getActiveHand() === q.handSide); return h ? new V().copy(h.prop.body.translation()) : null; };
    if (c.caught) { let n = 0; while (n < 8 && t.holdList().length) { go(way); n++; } segs[0].body.setBodyType(0, true); return Object.assign(out, { n, slipped: !t.holdList().length }); }
    const row = [window.haul.who()], depths = [];
    for (let n = 0; n < (c.n || 6); n++) { go(way); row.push(window.haul.who()); const h = t.holdList().find((q) => t.getActiveHand() === q.handSide); depths.push(h ? +h.depth.toFixed(2) : null); }
    Object.assign(out, { row, depths, none: count.none, open: +count.open.toFixed(3), end: count.end, undone: !!count.undone });
    if (c.walk) {
      const from = new V().copy(P), was = { x: P.x, z: P.z }; let slip = 0, slow = 9, fast = 0; const speed = () => { const v = Math.hypot(P.x - was.x, P.z - was.z) * 60; was.x = P.x; was.z = P.z; return v; };
      k.stick(0, way < 0 ? 1 : -1); k.run(5000, (u, n) => { const v = speed(); if (slip) fast = Math.max(fast, v); else if (n > 15) slow = Math.min(slow, v); if (!slip && !t.holdList().length) slip = Math.hypot(P.x - from.x, P.z - from.z); }); k.stick(0, 0);
      return Object.assign(out, { slip: +slip.toFixed(2), slow: +slow.toFixed(2), fast: +fast.toFixed(2), tied: !!p.tied });
    }
    const a = hand(); go(way); go(way); const b = hand(); k.run(2500, see); out.rest = +gap().toFixed(3); out.moved = a && b ? +a.distanceTo(b).toFixed(2) : null; out.kept = window.haul.who(); out.still = !count.none;
    const pieces = (s) => s.split(' ').filter(Boolean).map((q) => parseInt(q, 10));
    const active = t.holdList().find((q) => t.getActiveHand() === q.handSide), i = active ? segs.indexOf(active.prop) : 0;
    out.slack = active ? +(0.6 * i + 0.3 - new V().copy(active.prop.body.translation()).distanceTo(end(0, 0.3))).toFixed(2) : null;
    // The other way, as ever.
    const was = active && active.depth; go(-way); go(-way); go(-way); out.back = window.haul.who(); out.went = pieces(out.back).length ? Math.max(...pieces(out.back)) > i || Math.abs((t.holdList().find((q) => t.getActiveHand() === q.handSide) || { depth: was }).depth - was) > 0.1 : false;
    out.tied = !!p.tied; return out;
  };
};
const open = async (mode) => {
  const { page } = await openGame(browser, { viewport: { width: 956, height: 440 }, mode: mode === 'wheel' ? 'mouse' : 'touch', errors });
  await page.evaluate((m) => { if (m === 'wheel') window.haulMode = 'desktop'; }, mode);
  await page.evaluate(installKit); await page.evaluate(setUp); await page.evaluate(scene);
  if (mode === 'wheel') await page.evaluate(() => document.body.classList.remove('touch'));
  return page;
};
const BOLLARD = 3, RING = 5, cases = [];
for (const [what, place] of [['bollard', BOLLARD], ['ring', RING]]) for (const way of ['pay', 'haul']) {
  cases.push({ name: `${what} ${way} far`, place, way, d: way === 'pay' ? 1.6 : 2.6, i: 5 });
  cases.push({ name: `${what} ${way} close`, place, way, d: way === 'pay' ? 0.7 : 1.5, i: 4 });
}
cases.push({ name: 'tied is next, pay', place: BOLLARD, way: 'pay', d: 0.1, i: 2, pitch: -0.9, next: true }, { name: 'tied is next, haul', place: BOLLARD, way: 'haul', d: 0.55, i: 2, next: true });
cases.push({ name: 'other hand on the end, pay', place: BOLLARD, way: 'pay', d: 0.6, i: 3, other: true }, { name: 'other hand on the end, haul', place: BOLLARD, way: 'haul', d: 0.8, i: 2, other: true });
for (const way of ['pay', 'haul']) cases.push({ name: `walking off, ${way}`, place: BOLLARD, way, d: way === 'pay' ? 1.6 : 2.6, i: 5, walk: true }, { name: `caught, not tied, ${way}`, place: BOLLARD, way, d: way === 'pay' ? 0.7 : 1.5, i: 4, caught: true });
for (const i of [2, 3, 4]) cases.push({ name: `over the rail ${i}`, place: RING, way: 'pay', i, d: 1, rail: true });
const wheel = cases.filter((c) => /bollard|next, pay|end, haul|ring pay far/.test(c.name)).map((c) => ({ ...c, name: 'wheel ' + c.name, wheel: true }));
try {
  const todo = [...cases, ...wheel].filter((c) => c.name.includes(only)), done = [];
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) { const c = todo.shift(); const page = await open(c.wheel ? 'wheel' : 'touch'); done.push({ c, r: await page.evaluate((q) => window.taut(q), c) }); await page.context().close(); } }));
  done.forEach(({ r }) => console.log(JSON.stringify(r)));
  const wrong = [];
  for (const { c, r } of done) {
    const check = (ok, what) => { if (!ok) wrong.push(`${c.name}: ${what}`); };
    if (c.caught) { check(r.slipped, 'it no longer slips'); continue; }
    if (c.walk) { check(r.slip > 0.1 && r.slip < 2.5, `it does not slip, ${r.slip}`); check(r.slow < 0.8 * r.fast, `not slowed, ${r.slow} of ${r.fast}`); check(r.tied, 'untied'); continue; }
    if (c.rail) { check(!r.none, 'the hand lets go'); check(r.rest < 0.02 && r.open < 0.06, `stretched, ${r.open}, ${r.rest}`); check(r.tied && !r.end, 'the knot'); continue; }
    check(!r.none && r.still, 'the hand lets go'); check(r.rest < 0.02, `stretched at rest, ${r.rest}`); check(r.open < 0.06, `stretched, ${r.open}`);
    check(r.tied && !r.undone, 'untied'); check(!r.end, 'the tied end is taken'); check(r.moved !== null && r.moved < 0.05, `it still moves, ${r.moved}`); check(r.went, 'not back the other way');
  }
  assert.ok(!wrong.length, '\n' + wrong.join('\n')); assert.deepEqual(errors, []); console.log('taut: PASS');
} finally { await browser.close(); }
