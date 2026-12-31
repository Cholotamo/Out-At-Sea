/**
 * The drawer unit's three drawers and the notebook in the middle one: grabbing,
 * sliding, latch, stop, swell and rough sea, slamming, body push, blocking, and
 * things in the way; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
const errors = [];
async function open(query, audio) {
  const { page } = await openGame(browser, { viewport: { width: 900, height: 415 }, query, audio, errors });
  await page.evaluate(() => {
    const g = window.game, { t } = g, h = window.h = { ...g };
    h.drawer = ['bottom drawer', 'middle drawer', 'top drawer'].map(g.fixture);
    h.book = g.prop('notebook');
    h.out = (d) => t.jointAngle(d);
    h.stand = (x, z, yaw = -Math.PI / 2, pitch = -0.5) => g.stand(x, z, yaw, pitch);
    h.front = (d, dy = 0.06, dz = 0.15) => { const p = d.body.translation(); return { x: p.x - 0.011, y: p.y + dy, z: p.z + dz }; };
    h.take = (d, dy, dz) => { const hit = g.pickAt(h.front(d, dy, dz)); if (hit) t.grabProp(hit, 'mouse', 1); return hit && hit.prop.name; };
    h.hold = () => t.getHands()['1'] || t.getHands()['-1'];
    h.slide = (d, m) => {   // straight to a place, at rest
      const p = d.joint.anchor; d.body.setTranslation({ x: p.x - m, y: p.y, z: p.z }, true);
      d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); d.latchEngaged = m < 0.01;
    };
    h.at = (p) => ({ ...p.body.translation() });
  });
  return page;
}

try {
  const page = await open('');
  const r = await page.evaluate(() => {
    const h = window.h, t = h.t, out = {};
    t.setSeaCalm(true);
    h.stand(0.75, 3.2); h.step(90);
    out.shut = h.drawer.map(h.out);
    out.bookRest = h.book.body.isSleeping() || Math.hypot(...Object.values(h.book.body.linvel())) < 0.02;
    // Shut, it hides what is in it.
    out.hidden = (h.pickAt(h.at(h.book)) || { prop: {} }).prop.name;

    // Each: taken where tapped, pulled out to its stop, left there, pushed back by hand.
    out.pull = h.drawer.map((d) => {
      h.stand(0.75, 3.2); const o = { took: h.take(d) }; const hold = h.hold();
      if (!hold) return o;
      const lz = hold.local.z; o.exact = Math.abs(lz - 0.15) < 0.02;
      h.step(20); o.still = h.out(d);
      t.setHeldDepthTarget(hold.depthTarget - 0.2); h.step(60); o.part = h.out(d);
      t.setHeldDepthTarget(hold.depthTarget - 0.4); h.step(60); o.full = h.out(d);
      const p = h.at(d); o.true = Math.hypot(p.y - d.joint.anchor.y, p.z - d.joint.anchor.z);
      h.drop(); h.step(120); o.left = h.out(d);
      h.stand(0.75, 3.2); o.lean = t.player.peek.drawer.by; o.again = h.take(d);   // from leaning over it
      t.setHeldDepthTarget(h.hold().depthTarget + 0.42); h.step(80); h.drop(); h.step(60); o.back = h.out(d);
      return o;
    });

    // The notebook comes out with the drawer, and into the hand.
    const mid = h.drawer[1];
    h.stand(0.75, 3.2); h.take(mid); const inside = h.at(h.book).x - h.at(mid).x;
    t.setHeldDepthTarget(0.3); h.step(80); h.drop(); h.step(30);
    out.carried = Math.abs(h.at(h.book).x - h.at(mid).x - inside);
    h.stand(0.85, 3.2); 
    const pick = h.pickAt(h.at(h.book)); out.bookPick = pick && pick.prop.name;
    if (pick) { t.grabProp(pick, 'mouse', 1); t.setHeldDepthTarget(0.5); t.player.pitch = -0.2; h.step(60); }
    out.bookUp = h.at(h.book).y - mid.joint.anchor.y; h.drop();

    // Sticking up out of the drawer, it stops it closing.
    const p = h.at(mid);
    const wrench = h.prop('wrench');
    h.place(h.book, 1.76, h.FLOOR + 0.93, 3.0);
    wrench.body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true);
    wrench.body.setTranslation({ x: p.x + 0.12, y: mid.joint.anchor.y + 0.09, z: p.z }, true);
    h.stand(0.75, 3.2, -Math.PI / 2); h.take(mid, 0.0, -0.2);
    t.setHeldDepthTarget(h.hold().depthTarget + 0.42);
    let most = 1; h.step(50, () => { most = Math.min(most, h.out(mid)); }); out.jam = most; h.drop();
    out.jamTrue = Math.hypot(h.at(mid).y - mid.joint.anchor.y, h.at(mid).z - mid.joint.anchor.z);
    h.place(wrench, 0, h.FLOOR + 0.1, 0.5);

    // Walked shut from the front; from the side it blocks.
    h.slide(mid, 0.35); h.step(5); h.stand(0.6, 3.2);
    let nearest = 9; h.step(100);
    out.standing = h.out(mid);
    h.slide(mid, 0.35); h.stand(0.6, 3.2);
    h.step(120, () => { t.player.vx = 1; t.movePlayerBy(1 / 60, 0); nearest = Math.min(nearest, h.at(mid).x - 0.011 - t.player.x); });
    out.walkedShut = h.out(mid); out.nearest = nearest;
    h.slide(mid, 0.35); h.stand(1.35, 2.2);
    h.step(90, () => { t.movePlayerBy(0, 1.5 / 60); });
    out.side = { z: t.player.z, out: h.out(mid), front: mid.joint.anchor.z - 0.45 };
    h.slide(mid, 0); h.stand(1.0, 2.2); h.step(90, () => { t.movePlayerBy(0, 1.5 / 60); });
    out.shutPass = t.player.z;

    // Thrown: slammed shut, the book tumbled but still in it, then soon at rest.
    h.stand(0.75, 3.2); h.step(5); h.slide(mid, 0.33); h.step(2);
    h.place(h.book, h.at(mid).x + 0.2, mid.joint.anchor.y - 0.07, mid.joint.anchor.z); h.step(20);
    out.slamTook = h.take(mid);
    out.threw = t.throwHeld({ strength: 0.6 }, h.hold());
    let fast = 0; h.step(40, () => { fast = Math.max(fast, -t.jointOmega(mid)); });
    out.slam = { fast, out: h.out(mid), held: !!h.hold() };
    h.step(90);
    const b = h.at(h.book);
    out.slamBook = { dx: b.x - mid.joint.anchor.x, dy: b.y - mid.joint.anchor.y,
      v: Math.hypot(...Object.values(h.book.body.linvel())) };

    // The thinnest things, dropped in: not through its floor. Then slammed from right out: not through its back either,
    // where they would be out of reach, and hold it open.
    out.thin = ['notebook', 'pen', 'lighter', 'compass'].map((name) => {
      const p = h.prop(name), a = mid.joint.anchor, inside = () => { const q = h.at(p), m = h.at(mid); return q.x > m.x && q.x < m.x + 0.46 && Math.abs(q.y - m.y) < 0.105; };
      h.stand(0.75, 3.2); [h.book, h.prop('pen')].forEach((q, i) => h.place(q, 0, h.FLOOR + 0.1, 0.5 + i * 0.3));
      h.slide(mid, 0.35); h.step(3); h.place(p, a.x - 0.15, a.y + 0.05, a.z - 0.1); h.step(40);
      const o = { name, dropped: inside() }; h.take(mid); t.throwHeld({ strength: 0.7 }, h.hold()); h.step(120);
      o.slammed = inside(); o.out = h.out(mid); t.respawnProp(p); return o;
    });
    [h.book, h.prop('pen')].forEach((q) => t.respawnProp(q));

    // Lost, it comes back into its drawer, wherever that stands.
    out.respawn = [0, 0.35].map((m) => {
      h.slide(mid, m); h.place(h.book, 0, 3, 8); h.step(3); t.respawnProp(h.book); h.step(60);
      const q = h.at(h.book); return { dx: q.x - h.at(mid).x, dy: q.y - h.at(mid).y, out: h.out(mid) };
    });

    // Swell: shut ones stay shut and open ones stay where they were left.
    t.setSeaCalm(false); h.stand(0, 0.8);
    h.slide(h.drawer[0], 0.2); h.slide(h.drawer[1], 0.35); h.slide(h.drawer[2], 0);
    h.step(60); const from = h.drawer.map(h.out);
    h.step(60 * 25); out.swell = h.drawer.map((d, i) => Math.abs(h.out(d) - from[i]));
    return out;
  });
  assert.ok(r.shut.every((v) => Math.abs(v) < 0.002), `drawers start shut (${r.shut})`);
  assert.ok(r.bookRest, 'the notebook starts at rest');
  assert.match(r.hidden, /drawer$/, `a shut drawer hides what is in it (${r.hidden})`);
  r.pull.forEach((o, i) => {
    const s = JSON.stringify(o), name = ['bottom', 'middle', 'top'][i] + ' drawer';
    assert.ok(o.took === name && o.again === name && o.exact, `${name}: held where tapped, shut and open ${s}`);
    assert.ok(o.still < 0.01, `${name}: taking hold does not move it ${s}`);
    assert.ok(o.part > 0.15 && o.part < 0.25, `${name}: follows the hand ${s}`);
    assert.ok(o.full > 0.34 && o.full < 0.355 && o.true < 0.003, `${name}: runs true to its stop ${s}`);
    assert.ok(Math.abs(o.left - o.full) < 0.005, `${name}: stays where it is left ${s}`);
    assert.ok(o.lean > 0.98 && o.back < 0.005, `${name}: pushed shut by hand ${s}`);
  });
  console.log('[PASS] Each drawer is held where tapped, pulls out to its stop, stays, and pushes shut');
  assert.ok(r.carried < 0.06, `the drawer brings the notebook along (${r.carried})`);
  assert.ok(r.bookPick === 'notebook' && r.bookUp > 0.2, `the notebook lifts out (${r.bookPick}, ${r.bookUp})`);
  assert.ok(r.jam > 0.05 && r.jam < 0.25 && r.jamTrue < 0.005, `a wrench sticking up stops it closing (${r.jam}, ${r.jamTrue})`);
  assert.ok(r.standing > 0.34, 'standing in front of it does nothing');
  assert.ok(r.walkedShut < 0.01 && r.nearest > 0.28, `walked shut (${r.walkedShut}, ${r.nearest})`);
  assert.ok(r.side.out > 0.34 && r.side.z < r.side.front - 0.2 && r.shutPass > 3.2, `blocks from the side only while open ${JSON.stringify(r.side)} ${r.shutPass}`);
  console.log('[PASS] Notebook carried and taken out; jams; walking shuts it from the front, not the side');
  assert.ok(r.slamTook && r.threw && r.slam.fast > 1.5 && r.slam.out < 0.005 && !r.slam.held, `slams ${JSON.stringify(r.slam)}`);
  assert.ok(r.slamBook.dx > 0 && r.slamBook.dx < 0.47 && Math.abs(r.slamBook.dy) < 0.11 && r.slamBook.v < 0.03,
    `what is inside stays in and comes to rest ${JSON.stringify(r.slamBook)}`);
  r.thin.forEach((o) => assert.ok(o.dropped && o.slammed && Math.abs(o.out) < 0.004, `thin things stay in it, and it stays shut ${JSON.stringify(o)}`));
  r.respawn.forEach((o) => assert.ok(o.dx > 0 && o.dx < 0.46 && Math.abs(o.dy) < 0.11, `comes back into its drawer ${JSON.stringify(o)}`));
  // The few biggest waves nudge the one left half open by some millimetres each, 8 to 11 in all; it runs 350.
  assert.ok(r.swell.every((v) => v < 0.015), `the swell moves none of them (${r.swell})`);
  console.log('[PASS] Slams, keeps and returns its contents, still in the swell');

  const rough = await open('&roughwaves=1');
  const w = await rough.evaluate(() => {
    const h = window.h, out = {};
    h.t.setSeaCalm(false); h.stand(0, 0.8); h.slide(h.drawer[0], 0.2); h.slide(h.drawer[1], 0.15);
    let lo = 1, hi = 0, shut = 0;
    h.step(60 * 25, () => { const v = h.out(h.drawer[0]); lo = Math.min(lo, v); hi = Math.max(hi, v); shut = Math.max(shut, h.out(h.drawer[2])); });
    return { lo, hi, shut, book: h.at(h.book).y - h.at(h.drawer[1]).y };
  });
  assert.ok(w.hi - w.lo > 0.05, `rough waves slide an open one (${w.lo} to ${w.hi})`);
  assert.ok(w.shut < 0.01 && Math.abs(w.book) < 0.11, `the latch holds, the notebook stays in (${w.shut}, ${w.book})`);
  console.log('[PASS] Slides in rough waves, latched ones hold');

  // Peeking into an open drawer: by looking into it, with free or small hands, and only when it is pulled right out.
  const lean = await open('');
  const n = await lean.evaluate(() => {
    const h = window.h, t = h.t, l = t.player, k = l.peek.drawer, out = {}, mid = h.drawer[1];
    const aim = (d, dx = 0.2) => { const p = h.at(d), e = { x: l.x, y: l.feetY + 1.65, z: l.z }; l.yaw = Math.atan2(e.x - p.x - dx, e.z - p.z); l.pitch = Math.atan2(p.y + 0.05 - e.y, Math.hypot(p.x + dx - e.x, p.z - e.z)); };
    const fresh = (d, m, x = 0.75, z = 3.2) => { h.drop(); h.drawer.forEach((o) => h.slide(o, 0)); h.slide(d, m); h.stand(x, z, -Math.PI / 2, 0); h.step(40); };
    const by = (count = 60) => { h.step(count); return +k.by.toFixed(2); };
    t.setSeaCalm(true);
    out.open = h.drawer.map((d) => {
      fresh(d, 0.35); const e0 = { ...t.eyePos() }; aim(d); let last = 0, jump = 0; h.step(60, () => { jump = Math.max(jump, Math.abs(k.y - last)); last = k.y; });
      // How much of the floor behind the front its top edge hides from the eyes.
      const p = h.at(d), hides = (e) => { const lip = p.x + 0.011 - e.x, up = e.y - p.y - 0.106; return Math.max(0, lip / up * 0.19); };
      const o = { by: k.by, jump, down: k.y, feet: l.x, before: hides(e0), after: hides(t.eyePos()) };
      l.pitch = -1.45; o.near = by(); l.pitch = 0; o.up = by(); return o;
    });
    fresh(mid, 0.25); aim(mid); out.half = by();
    fresh(mid, 0.35); aim(mid); by(); h.slide(mid, 0.25); aim(mid); out.slidIn = by(); h.slide(mid, 0.15); out.shutting = by();
    fresh(mid, 0.35); aim(mid, 0.5); l.pitch = -0.75; out.caseTop = by();
    fresh(mid, 0.35); aim(mid); by(); l.yaw += 1.8; out.away = by();
    fresh(mid, 0.35, 0.1); aim(mid); out.far = by();
    fresh(mid, 0.35, 1.3, 2.1); aim(mid); out.side = by();
    // Taking hold of it stands you up again, and that does not move it.
    fresh(mid, 0.35); aim(mid); by(); out.took = h.take(mid, 0.07, 0.1); let least = 9; h.step(80, () => { least = Math.min(least, h.out(mid)); });
    out.grab = { by: k.by, held: !!h.hold(), least };
    const hold = (name) => { fresh(mid, 0.35); const p = h.prop(name), q = t.eyePos().addScaledVector(t.lookDir(), 0.6); h.place(p, q.x, q.y, q.z); t.grabProp({ prop: p, point: q.clone(), dist: 0.6 }, 'touch', 1);
      h.step(20); aim(mid); const v = by(); return { v, held: !!t.holdForProp(p), pair: !!t.holdList()[0].pairPartner }; };
    out.mug = hold('mug'); out.crate = hold('crate');

    // Held, looking up and down does no more to it than turning the view does: the swing of the neck is left out.
    // Empty: put at 0.2 at once, it would leave the notebook wedged against its back.
    h.drop(); ['crate', 'mug'].forEach((q) => t.respawnProp(h.prop(q))); [h.book, h.prop('pen')].forEach((q, i) => h.place(q, 0, h.FLOOR + 0.1, 0.5 + i * 0.3));
    fresh(mid, 0.2); h.stand(0.75, 3.2, -Math.PI / 2, -0.5); h.take(mid); h.step(40);
    { const hold = t.holdList()[0], from = () => t.handAim(hold).addScaledVector(t.lookDir(), -hold.reach), was = from(), p0 = l.pitch, a = h.out(mid);
      out.nod = { moved: 0, off: 0 };
      for (const p of [p0 + 0.6, p0 - 0.3, p0]) { l.pitch = p; out.nod.moved = Math.max(out.nod.moved, from().distanceTo(was)); h.step(40); }
      out.nod.off = Math.abs(h.out(mid) - a); h.drop(); }

    // A tap beside a thing in it takes that thing, not the drawer again: px right of and below it on the screen.
    const pen = h.prop('pen');
    const beside = (dx, dy, how = 'touch', p = pen) => {
      const v = p.group.position.clone().project(t.camera), x = v.x + dx * 2 / innerWidth, y = v.y - dy * 2 / innerHeight;
      t.tryGrabAt(x, y, how, how === 'touch'); const got = t.holdList().map((q) => q.prop.name); return got.join('+');
    };
    const ready = () => { fresh(mid, 0.35); [pen, h.book].forEach((p) => t.respawnProp(p)); h.step(20); aim(mid); by(); };
    ready(); out.beside = [beside(-30, -20)]; ready(); out.beside.push(beside(0, -45)); ready(); out.beside.push(beside(-25, 0, 'desktop'));
    // By its front, and with nothing in it, it is still the drawer.
    ready(); h.stand(0.75, 3.2, -Math.PI / 2, -0.5); out.front = h.take(mid); h.drop();
    { ready(); const p = h.front(mid, 0.03, 0), v = new pen.group.position.constructor(p.x, p.y, p.z).project(t.camera); t.tryGrabAt(v.x, v.y, 'touch', true); out.frontTap = t.holdList().map((q) => q.prop.name).join('+'); }
    // Held by one hand already, a tap well beside the thing is not about it.
    { const v = pen.group.position.clone().project(t.camera), x = v.x - 60 / innerWidth, y = v.y + 40 / innerHeight;
      const q = t.pickAtTap(x, y); out.whileHeld = q && t.itemFirst(q.pick, x, y, 'touch').prop.name; }
    ready(); h.place(pen, 0, h.FLOOR + 0.1, 0.5); h.place(h.book, 0, h.FLOOR + 0.1, 1); h.step(10);
    { const p = h.at(mid), v = new pen.group.position.constructor(p.x + 0.2, p.y - 0.05, p.z).project(t.camera); t.tryGrabAt(v.x, v.y, 'touch', true); out.emptied = t.holdList().map((q) => q.prop.name).join('+'); }
    h.drop();
    return out;
  });
  const nj = JSON.stringify(n);
  n.open.forEach((o) => assert.ok(o.by > 0.98 && o.near > 0.98 && o.up < 0.02 && o.down < -0.25 && o.jump < 0.06 && Math.abs(o.feet - 0.75) < 0.01 && o.after < o.before / 2, `leans over it, sees behind its front, and comes up ${nj}`));
  assert.ok(n.half === 0 && n.slidIn > 0.98 && n.shutting < 0.02, `only right out, but not lost to a little sliding ${nj}`);
  assert.ok(n.caseTop === 0 && n.away < 0.02 && n.far === 0 && n.side > 0.98, `only by looking into it from close by, the side too ${nj}`);
  assert.ok(n.took === 'middle drawer' && n.grab.held && n.grab.by < 0.02 && n.grab.least > 0.33, `taking hold of it ends the lean and leaves it open ${nj}`);
  assert.ok(n.mug.held && n.mug.v > 0.98 && n.crate.held && n.crate.pair && n.crate.v === 0, `with a mug, not with a crate ${nj}`);
  console.log('[PASS] Peeking into an open drawer');
  assert.ok(n.nod.moved < 1e-6 && n.nod.off < 0.01, `looking up and down, the swing of the neck does not pull at it ${JSON.stringify(n.nod)}`);
  const items = JSON.stringify([n.beside, n.front, n.frontTap, n.whileHeld, n.emptied]);
  assert.deepEqual([n.beside, n.front, n.frontTap, n.whileHeld, n.emptied], [['pen', 'pen', 'pen'], 'middle drawer', 'middle drawer', 'middle drawer', 'middle drawer'], items);
  console.log('[PASS] A tap beside a thing in it takes the thing; its front and an empty one, the drawer');

  const loud = await open('', true);
  const s = await loud.evaluate(async () => {
    const h = window.h, t = h.t, mid = h.drawer[1], out = {};
    const heard = () => { const a = t.getAudioState(); (a.continuous.activeSummary || '').split(',').forEach((x) => labels.add(x)); labels.add(a.impacts.lastLabel); };
    let labels = new Set();
    t.setSeaCalm(true); h.stand(0.75, 3.2); h.step(120, heard);
    labels = new Set(); const c0 = { ...t.getAudioState().player.counts }, i0 = { ...t.getAudioState().impacts.counts };
    h.take(mid); t.setHeldDepthTarget(0.5); h.step(60, heard);
    out.open = [...labels]; labels = new Set();
    t.throwHeld({ strength: 0.7 }, h.hold()); h.step(90, heard);
    out.shut = [...labels]; labels = new Set();
    // Frames take no time, but sounds do: the slam's have to be over.
    await h.clock.real(700);
    h.place(h.book, 0, h.FLOOR + 0.8, 1.0); h.step(60, heard); out.drop = [...labels];
    const c1 = t.getAudioState().player.counts, i1 = t.getAudioState().impacts.counts;
    out.clicks = [c1.unlatch - c0.unlatch, c1.latch - c0.latch]; out.door = i1.doorSlam - i0.doorSlam;
    return out;
  });
  const sj = JSON.stringify(s);
  assert.ok(s.open.includes('drawer') && s.open.includes('drawerOpen'), `slides and knocks at its stop ${sj}`);
  assert.ok(s.shut.includes('drawerSlam') && s.clicks[0] === 1 && s.clicks[1] === 1 && s.door === 0, `unlatches, slams, latches ${sj}`);
  assert.ok(s.drop.includes('book'), `the notebook thumps ${sj}`);
  console.log('[PASS] Slide, latch, stop, slam and notebook sounds');
} finally {
  await browser.close();
}
assert.deepEqual(errors, []);
console.log('\nALL DRAWER CHECKS PASSED!');
