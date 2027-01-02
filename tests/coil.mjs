/**
 * The rope coiled up (docs/rope-design.md, The coil). It starts coiled, lies flat and hangs from the hand. One tap on it in the hand makes it loose with an end in that hand, where the hand was; one
 * tap anywhere on the loose rope in the hand coils it up in that hand, another hand on it lets go, and what else that one has it keeps. A double tap lets go and changes neither. Tied to the boat or
 * the bucket, the tap does nothing. Thrown, it goes out loose and straight and the hand keeps its end. In tight places nothing of it ends up in the deck, the side or a wall, and its joints hold. A pinch moves the coil, without hauling, and no tying place draws it. Lost overboard, coiled
 * or loose, it comes back coiled. What is seen of it has no gaps or leaps.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';

const browser = await launchBrowser(), errors = [];
const setUp = () => {
  const g = window.game, { t, P, V } = g, k = window.kit, rope = t.ropes[0], coil = rope.coil, segs = rope.segments, half = rope.half, still = { x: 0, y: 0, z: 0 };
  const end = (s, y) => new V(0, y, 0).applyQuaternion(s.body.rotation()).add(s.body.translation());
  const gap = () => (rope.coiled ? 0 : Math.max(...segs.slice(1).map((s, i) => end(segs[i], -half).distanceTo(end(s, half)))));
  const parts = () => (rope.coiled ? coil.pieces : segs).map((p) => k.rel(new V().copy(p.body.translation())));
  const frame = (n, each) => { for (let i = 0; i < n; i++) { window.testClock.frame(); if (each) each(i); } };
  const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
  const names = () => t.holdList().map((h) => h.prop.name + (h.handSide > 0 ? 'R' : 'L')).join(' ');
  const has = (coiled) => rope.coiled === coiled && (t.props.indexOf(coil) >= 0) === coiled && segs.every((s) => (t.props.indexOf(s) >= 0) === !coiled && s.body.isEnabled() === !coiled) && coil.pieces.every((p) => p.body.isEnabled() === coiled);
  const take = (p, side, depth) => { const at = new V().copy(p.body.translation()), h = t.grabProp({ prop: p, point: at, dist: at.distanceTo(t.eyePos()) }, 'touch', side); if (h && depth) h.depthTarget = depth; return h; };
  /** The coil in the hand there, hanging. */
  const coilIn = (side, x = 0, z = 8, yaw = Math.PI, pitch = -0.3, depth = 0.9) => {
    k.cancelAll(); drop(); t.respawnProp(segs[0]); frame(5); k.stand(x, z, yaw, pitch);
    const e = k.eyes(); coil.pieces.forEach((p, i) => { p.body.setTranslation({ x: e.x - Math.sin(yaw) * 0.8 + (i - 1) * 0.15, y: e.y - 0.5, z: e.z - Math.cos(yaw) * 0.8 }, true); p.body.setRotation({ ...still, w: 1 }, true); p.body.setLinvel(still, true); });
    const h = take(coil, side, depth); frame(120); return h;
  };
  /** A finger on that spot of the screen where it is drawn. */
  const spotOf = (at) => { const v = at.clone().project(t.camera), r = document.getElementById('stage').getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
  const handAt = (h) => h.local.clone().applyQuaternion(h.prop.body.rotation()).add(h.prop.body.translation());
  /** A tap on what is held, where the hand has it or else where else it can be seen. Says whether it can be seen at all. */
  const use = () => {
    const h = t.holdList()[0], s = spotOf(handAt(h)), r = document.getElementById('stage').getBoundingClientRect(), hit = t.pickProp((s.x - r.left) / r.width * 2 - 1, 1 - (s.y - r.top) / r.height * 2);
    const at = hit && (hit.prop === h.prop || h.prop.whole && hit.prop.whole === h.prop.whole) ? s : k.spot(h.prop); if (at) k.tap(at); k.run(330); return !!at;
  };
  window.coil = { g, t, P, V, k, rope, coil, segs, half, end, gap, parts, frame, drop, names, has, take, coilIn, spotOf, handAt, use };
};
const open = async () => {
  const made = { newContext: async (o) => { const c = await browser.newContext(o); await c.addInitScript(() => { window.keepCoils = true; }); return c; } };
  const { page } = await openGame(made, { viewport: { width: 956, height: 440 }, mode: 'touch', errors });
  await page.evaluate(installKit); await page.evaluate(setUp); return page;
};

const scenes = {
  taps: () => {
    const { t, k, rope, coil, segs, frame, drop, names, has, take, coilIn, spotOf, handAt, use, gap, parts, P } = window.coil, out = {};
    frame(120); out.starts = has(true); const q = coil.pieces.map((p) => p.body.translation()); out.lies = [Math.max(...q.map((p) => p.y)) - Math.min(...q.map((p) => p.y)), k.rel(new k.V().copy(q[1])).y - 1.68];
    for (const side of [1, -1]) {
      const o = out[side] = {}; let h = coilIn(side); const p = coil.pieces.map((x) => x.body.translation().y); o.hangs = Math.abs(p[2] - p[0]);
      o.before = names(); const was = handAt(h); use(); h = t.holdList()[0]; o.loose = names(); o.looseIn = has(false); o.moved = handAt(h).distanceTo(was); o.depth = h.depthTarget; let worst = 0; frame(120, () => { worst = Math.max(worst, gap()); }); o.worst = worst;
      o.still = names(); o.low = Math.min(...parts().map((a) => a.y)); const then = handAt(h); use(); h = t.holdList()[0]; o.coiled = names(); o.coiledIn = has(true); o.back = handAt(h).distanceTo(then); frame(60); o.after = handAt(h).distanceTo(then);
      // Tapped twice: let go as it is.
      const s = spotOf(handAt(h)); k.tap(s); k.run(100); k.tap(s); k.run(500); o.let = [names(), has(true)];
    }
    // Anywhere along it, with both hands on it: the nearer one keeps it.
    coilIn(1); use(); frame(60); P.pitch = -0.75; frame(40); take(segs[2], -1); frame(40); out.both = names(); { const s = spotOf(new k.V().copy(segs[1].body.translation()).lerp(segs[2].body.translation(), 0.7)); k.tap(s); k.run(400); } out.bothThen = names(); frame(60);
    // With something else in the other hand, which stays.
    drop(); coilIn(1); const w = k.prop('wrench'); k.give(w, -1, 0.7); out.other = names(); t.setActiveHand(1); window.game.key('f', true); frame(1); window.game.key('f', false); frame(60); out.otherLoose = names(); out.active = t.getActiveHand(); window.game.key('f', true); frame(1); window.game.key('f', false); frame(60); out.otherCoiled = names();
    return out;
  },
  tied: () => {
    const { t, k, rope, segs, frame, drop, names, has, coilIn, coil, use, P } = window.coil, out = {}, post = t.tyingPlaces.find((p) => p.spec.name === 'bollard 4'), pail = t.tyingPlaces.find((p) => p.spec.on === 'bucket');
    const aim = (place) => { const at = place.prop ? place.at.clone().applyQuaternion(place.prop.body.rotation()).add(place.prop.body.translation()) : place.at, e = k.eyes(); P.yaw = Math.atan2(-(at.x - e.x), -(at.z - e.z)); P.pitch = Math.atan2(at.y - e.y, Math.hypot(at.x - e.x, at.z - e.z)); };
    coilIn(1, post.at.x - 0.1, post.at.z - 1, Math.PI, 0.3); frame(90, () => aim(post)); out.notCoiled = !post.tied && names();
    for (const place of [post, pail]) {
      if (place.prop) { t.respawnProp(place.prop); frame(60); }
      const at = place.prop ? k.rel(new k.V().copy(place.prop.body.translation())) : place.at; coilIn(1, at.x, at.z - (place.prop ? 0.6 : 1), Math.PI, 0.3); use(); frame(60); frame(120, () => aim(place));
      const o = out[place.spec.name] = { tied: !!place.tied }; use(); o.stays = has(false) && !!place.tied; drop(); frame(30);
      // The other end of it in the hand is no different.
      const p = new k.V().copy(segs[4].body.translation()); t.grabProp({ prop: segs[4], point: p, dist: 1 }, 'touch', 1); frame(20); window.game.key('f', true); frame(1); window.game.key('f', false); frame(40); o.middle = has(false) && !!place.tied;
      t.respawnProp(segs[0]); frame(5); o.back = has(true) && !place.tied;
    }
    // A pinch brings it nearer and out again, and nothing else takes hold.
    coilIn(1); const far = t.holdList()[0].depth; k.pinch(60, 300); frame(40); out.near = t.holdList()[0] && t.holdList()[0].depth - far; k.pinch(150, 500); frame(60); out.pinched = names(); out.pocket = coil.pocketedSide;
    return out;
  },
  tight: () => {
    const { t, k, rope, segs, frame, drop, names, has, coilIn, use, gap, parts, coil } = window.coil, out = {};
    const spots = { 'deck, looking down': [0, 8, 0, -1.2, 1.4], 'beside the rail': [3, 2, -Math.PI / 2, -0.5, 1.1], 'over the rail': [3.4, 1, -Math.PI / 2, -0.35, 1.2], 'against the cabin': [-1.2, 4.7, 0, -0.3, 1], 'in the cabin': [0.2, 0.5, 0, -0.5, 1], 'aft corner': [1.6, 9, Math.PI, -0.6, 1.2] };
    for (const [name, [x, z, yaw, pitch, depth]] of Object.entries(spots)) {
      const o = out[name] = { low: 9, worst: 0, out: 0 }; coilIn(1, x, z, yaw, pitch, depth); o.had = names(); o.saw = use(); o.loose = has(false);
      let fast = 0; frame(150, (i) => { o.worst = Math.max(o.worst, gap()); segs.forEach((s) => { const v = s.body.linvel(); fast = Math.max(fast, Math.hypot(v.x, v.y, v.z)); }); }); o.fast = fast;
      o.low = Math.min(...parts().map((p) => p.y)); o.held = names(); if (!t.holdList().length) continue;
      t.setActiveHand(1); o.sawLoose = use(); o.coiled = has(true); frame(60); o.coilHeld = names(); drop(); frame(150); o.coilLow = Math.min(...parts().map((p) => p.y)); o.coil = parts()[1].toArray().map((v) => +v.toFixed(2));
    }
    return out;
  },
  thrown: () => {
    const { t, k, frame, drop, names, has, coilIn, gap, parts, handAt, P } = window.coil, out = {};
    const fling = (from, how) => {
      coilIn(...from); const yaw = P.yaw; how(t.holdList()[0]); const o = { now: names(), loose: has(false), far: 0, worst: 0, off: 0, kept: true };
      frame(240, () => { const e = k.eyes(), l = parts().pop(), h = t.holdList()[0]; if (h) o.off = Math.max(o.off, handAt(h).distanceTo(t.handAim(h))); else o.kept = false;
        const d = Math.hypot(l.x - e.x, l.z - e.z); if (d > o.far) { o.far = d; o.aside = Math.abs(k.wrap(Math.atan2(-(l.x - e.x), -(l.z - e.z)) - yaw)) * d; } o.worst = Math.max(o.worst, gap()); });
      const e = k.eyes(), p = parts(), l = p[p.length - 1]; o.end = Math.hypot(l.x - e.x, l.z - e.z); o.low = Math.min(...p.map((q) => q.y)); o.then = names(); return o;
    };
    const aft = [1, -1.2, 4.9, Math.PI, 0], by = (strength) => (h) => t.throwHeld({ strength }, h);
    const pinch = () => { k.pinch(220, 350, true); k.pinch(-300, 110); };
    out.hard = fling(aft, by(1)); out.soft = fling(aft, by(0.1)); out.pinch = fling(aft, pinch); out.left = fling([-1, 1.2, 4.9, Math.PI, 0], pinch); out.sea = fling([1, 3.4, 1, -Math.PI / 2, 0.1], by(1)); out.wall = fling([1, 0.8, 4.9, 0, 0], by(1)); out.through = Math.min(...[-1.6, 0.8, 1.4, 2].map((x) => { coilIn(1, x, 4.9, 0, 0, 0.9); by(1)(t.holdList()[0]); frame(150); return Math.min(...parts().map((p) => p.z)); })); out.down = fling([1, -1.2, 4.9, Math.PI, -1.1], by(1));
    // Thrown, it can be coiled up again; the loose rope thrown leaves the hand, as it always did.
    coilIn(...aft); by(1)(t.holdList()[0]); frame(120); t.setActiveHand(1); window.game.key('f', true); frame(1); window.game.key('f', false); frame(40); out.again = [names(), has(true)];
    coilIn(1); window.coil.use(); frame(60); by(0.6)(t.holdList()[0]); frame(5); out.looseThrown = names();
    return out;
  },
  sea: () => {
    const { t, k, rope, segs, coil, frame, drop, has, coilIn, use, V, parts } = window.coil, out = {}, still = { x: 0, y: 0, z: 0 };
    drop(); coil.pieces.forEach((p, i) => p.body.setTranslation({ x: 6 + i * 0.15, y: 0.5, z: 2 }, true)); let n = 0; frame(3600, () => { if (coil.body.translation().y < 1.2 || !n) n += 1; }); out.coil = [has(true), parts()[1].y > 1.6, n];
    coilIn(1); use(); frame(30); drop(); segs.forEach((s, i) => { s.body.setTranslation({ x: 6, y: 0.5, z: 5 - i * 0.6 }, true); s.body.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true); s.body.setLinvel(still, true); }); frame(20); out.inSea = has(false); frame(3600); out.loose = [has(true), parts()[1].y > 1.6];
    // Falls dead: no bounce, and bends over an edge.
    coilIn(1, 0, 8, Math.PI, 0.5); drop(); let top = 0, low = 9; frame(120, () => { const y = parts().reduce((a, p) => a + p.y / 3, 0); low = Math.min(low, y); top = Math.max(top, y - low); }); out.bounce = top;
    const crate = k.prop('crate'), c = k.rel(new V().copy(crate.body.translation())); coil.pieces.forEach((p, i) => { p.body.setTranslation({ x: c.x + 0.16 + i * 0.15, y: c.y + 0.36, z: c.z }, true); p.body.setRotation({ ...still, w: 1 }, true); p.body.setLinvel(still, true); p.body.setAngvel(still, true); });
    let bend = 0; frame(60, () => { const d = coil.pieces.map((p) => new V(1, 0, 0).applyQuaternion(p.body.rotation())); bend = Math.max(bend, d[0].angleTo(d[2])); }); out.bend = bend;
    return out;
  },
  arm: () => {
    const { t, k, rope, coil, frame, coilIn, use, P } = window.coil, out = {};
    // The figure's arm, carrying it about in every way: as for anything else it is watched.
    for (const side of [1, -1]) {
      coilIn(side); k.watch([]); k.look(Math.PI, -1, 600); k.look(Math.PI + 1, 0.5, 600); k.stick(0, 1); k.run(900); k.stick(0, 0); k.pinch(90, 400); k.run(500); k.pinch(-120, 500); k.run(500);
      use(); k.run(700); use(); k.run(700); const r = k.report(); out[side] = { leap: r.leap, leapAt: r.leapAt, arm: r.arm, armAt: r.armAt, elbow: r.elbow, bad: r.bad, lost: !t.holdList().length };
    }
    const ms = (n, f) => { const a = window.testClock.realNow(); for (let i = 0; i < n; i++) f(); return (window.testClock.realNow() - a) / n; };
    const cost = () => { const all = []; for (let i = 0; i < 5; i++) all.push(ms(60, () => t.syncPropMeshes())); return Math.min(...all); };
    coilIn(1); out.coil = cost(); use(); k.run(700); out.loose = cost(); return out;
  },
  seen: () => {
    const { t, k, rope, coil, frame, coilIn, use, P, handAt } = window.coil, out = {}, pos = (m) => m.geometry.attributes.position.array;
    /** Through both changes: every corner that is drawn is a number, none of them jumps, and the rope's near end is at the hand. */
    for (const walk of [0, 1]) {
      const o = out[walk ? 'walking' : 'standing'] = { leap: 0, off: 0, frames: 0, bad: 0, turns: [] }; coilIn(1); frame(30); if (walk) k.stick(0, -0.6);
      for (const into of [false, true]) {
        window.game.key('f', true); frame(1); window.game.key('f', false); let was = null;
        for (let i = 0; i < 45; i++) {
          const skin = rope.skin, now = skin.mesh.visible ? skin.ends.map((p) => p.clone()) : null; if (now) { o.frames++; if (!pos(skin.mesh).every(Number.isFinite)) o.bad++; if (was) now.forEach((p, n) => { o.leap = Math.max(o.leap, p.distanceTo(was[n])); }); }
          was = now; if (i % 6 === 0) o.turns.push((coil.group.visible ? Math.min(coil.skin.mesh.geometry.drawRange.count, 9999) : -1)); frame(1);
        }
        o.done = [rope.roll === null, rope.skin.mesh.visible === !into, coil.group.visible === into];
        o.all = o.all === undefined ? o.done.every(Boolean) : o.all && o.done.every(Boolean);
      }
      if (walk) k.stick(0, 0); k.cancelAll();
    }
    return out;
  },
  /* S39, S40 in docs/stress-cases.md. */
  stress: () => {
    const { t, P, k, rope, coil, drop, names, coilIn, spotOf, handAt } = window.coil, out = {};
    coilIn(-1, 0.8, 7, 0); k.takeChair(0.8, 7.4, Math.PI, 1, k.DECK); k.seat(); out.sat = [P.sit.phase, names()]; k.stick(0, -1); k.run(1200); k.stick(0, 0); k.run(900); out.up = [P.sit.phase, names()]; drop();
    coilIn(1); for (let i = 0; i < 3; i++) { const h = t.holdList()[0]; if (h) k.tap(spotOf(handAt(h))); k.run(350); } k.run(900); out.taps = [names(), rope.coiled, rope.roll]; void coil; return out;
  },
};
try {
  const only = process.argv[2], got = {};
  await Promise.all(Object.keys(scenes).filter((n) => !only || n === only).map(async (n) => { const page = await open(); got[n] = await page.evaluate(scenes[n]); await page.close(); }));
  for (const n in got) console.log(n, JSON.stringify(got[n]));
  const flaws = [], want = (ok, say) => { if (!ok) flaws.push(say); };
  if (got.taps) {
    const a = got.taps; want(a.starts, 'starts coiled'); want(a.lies[0] < 0.01 && Math.abs(a.lies[1]) < 0.1, `lies flat on the deck ${a.lies}`);
    for (const s of ['1', '-1']) { const o = a[s], h = s > 0 ? 'R' : 'L';
      want(o.hangs > 0.27, `hangs from the hand ${o.hangs}`); want(o.before === 'coiled rope' + h && o.loose === 'rope 1' + h && o.looseIn && o.still === o.loose, `a tap loosens it, an end in that hand: ${o.loose}, ${o.still}`);
      want(o.moved < 0.12 && o.back < 0.12 && o.after < 0.1, `the hand stays where it was ${o.moved} ${o.back} ${o.after}`); want(o.worst < 0.1, `its joints hold ${o.worst}`); want(o.low < 1.85 && o.low > 1.66, `the rest falls to the deck ${o.low}`);
      want(o.coiled === 'coiled rope' + h && o.coiledIn, `another coils it: ${o.coiled}`); want(o.let[0] === '' && o.let[1], `a double tap lets go: ${o.let}`); }
    want(a.both === 'rope 3L rope 1R' && a.bothThen === 'coiled rope' + 'L', `both hands on it: ${a.both}, ${a.bothThen}`); want(a.other === 'wrenchL coiled ropeR' && a.otherLoose === 'wrenchL rope 1R' && a.otherCoiled === a.other && a.active === 1, `what the other has stays: ${a.other}, ${a.otherLoose}, ${a.otherCoiled}`);
  }
  if (got.tied) { const d = got.tied; want(d.notCoiled === 'coiled ropeR', 'the coil is not drawn to a bollard'); for (const n of ['bollard 4', 'bucket handle']) want(d[n].tied && d[n].stays && d[n].middle && d[n].back, `tied to the ${n}, a tap does nothing ${JSON.stringify(d[n])}`); want(d.near < -0.1 && d.pinched === 'coiled ropeR' && !d.pocket, `a pinch only moves it ${d.near} ${d.pinched}`); }
  if (got.tight) for (const [n, o] of Object.entries(got.tight)) { want(o.loose && o.coiled && o.held && o.coilHeld === 'coiled ropeR', `${n}: back and forth ${JSON.stringify(o)}`); want(o.worst < 0.12 && o.fast < 9, `${n}: its joints hold, and nothing is flung ${o.worst} ${o.fast}`); if (!/rail/.test(n)) want(o.low > (/cabin$/.test(n) && /^in/.test(n) ? 1.3 : 1.66) && o.coilLow > (/^in/.test(n) ? 1.3 : 1.68), `${n}: not in the deck ${o.low} ${o.coilLow}`); }
  if (got.thrown) { const w = got.thrown;
    for (const n of ['hard', 'soft', 'pinch', 'left', 'sea', 'wall', 'down']) { const o = w[n], hand = n === 'left' ? 'rope 1L' : 'rope 1R'; want(o.now === hand && o.loose && o.kept && o.then === hand, `thrown ${n}: loose, with its end kept ${JSON.stringify(o)}`); want(o.worst < 0.1 && o.off < 0.6, `thrown ${n}: its joints and the grip hold ${o.worst} ${o.off}`); if (n !== 'sea') want(o.low > 1.68, `thrown ${n}: not in the deck ${o.low}`); }
    for (const n of ['hard', 'pinch', 'left']) want(w[n].far > 5 && w[n].aside < 1 && w[n].end > 4.5, `thrown ${n}: stretched out the way they look ${JSON.stringify(w[n])}`);
    want(w.through > 3.55, `thrown at the cabin it does not go through its wall ${w.through}`);
    want(w.soft.far < w.hard.far - 0.4, `thrown softly it goes less far ${w.soft.far} ${w.hard.far}`); want(w.sea.far > 5.5 && w.sea.low < 1, `thrown over the rail ${w.sea.far}`);
    want(w.again[0] === 'coiled ropeR' && w.again[1] && w.looseThrown === '', `coiled again, and the loose rope's throw as before ${w.again} ${w.looseThrown}`); }
  if (got.sea) { const s = got.sea; want(s.coil[0] && s.coil[1] && s.coil[2] > 60, `lost coiled, back coiled ${s.coil}`); want(s.inSea && s.loose.every(Boolean), `lost loose, back coiled ${s.loose}`); want(s.bounce < 0.05, `no bounce ${s.bounce}`); want(s.bend > 0.3, `flops over an edge ${s.bend}`); }
  if (got.arm) for (const s of ['1', '-1']) { const o = got.arm[s]; want(!o.lost && !o.bad.length && o.arm < 0.2 && o.leap < 0.2, `carried in the ${s > 0 ? 'right' : 'left'} hand ${JSON.stringify(o)}`); }
  if (got.seen) for (const [n, o] of Object.entries(got.seen)) want(!o.bad && o.all && o.leap < 0.75 && o.frames > 50, `${n}: seen whole ${JSON.stringify(o)}`);
  if (got.stress) {
    assert.deepEqual([got.stress.sat[0], got.stress.up[0]], ['seated', ''], 'the coil in the other hand is not in the way of sitting down'); assert.ok(/coil/.test(got.stress.sat[1]) && /coil/.test(got.stress.up[1]), 'and stays in it');
    assert.ok(got.stress.taps[0] && !got.stress.taps[2], `tapped again while it runs in or out, it stays in the hand ${JSON.stringify(got.stress.taps)}`);
  }
  assert.deepEqual(flaws, []); assert.deepEqual(errors, []); console.log('coil: PASS');
} finally { await browser.close(); }
