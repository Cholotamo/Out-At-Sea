/**
 * The bucket on the rope: an end ties to the top of its handle by being aimed there, not as both are only carried; it hangs from the hand, empty and full, and a hand takes it there
 * wherever it is tapped; only a pull on the tied end undoes it. Over the rail it is lowered and hauled up, by touch, upright and leaning out, stops under the rail, keeps most of its
 * water, and the free hand lifts it over. Tied to what is aboard it is not lost, afloat or sunk; all of it in the sea, it comes back untied; against the built ./index.html?test=1.
 * SHOTS=<folder> takes pictures too.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [], shots = process.env.SHOTS;
/** In the page: `window.pail`. */
const scene = () => {
  const { t, P, segs, drop, look, frame } = window.haul, k = window.kit, V = k.V, q = Math.SQRT1_2, places = t.tyingPlaces;
  const B = t.vessels.find((v) => v.prop.name === 'bucket'), b = B.prop, place = places.find((p) => p.prop === b), none = { x: 0, y: 0, z: 0 };
  const point = (body, y) => new V(0, y, 0).applyQuaternion(body.rotation()).add(body.translation());
  const handle = () => point(b.body, 0.46), where = () => k.rel(new V().copy(b.body.translation())), up = () => new V(0, 1, 0).applyQuaternion(b.body.rotation()).y;
  const aim = (at) => { const e = t.eyePos(); return [Math.atan2(-(at.x - e.x), -(at.z - e.z)), Math.atan2(at.y - e.y, Math.hypot(at.x - e.x, at.z - e.z))]; };
  /** Look at it, and go on looking. */
  const at = (of = handle, n = 90) => { look(...aim(of()), 20); frame(n, () => { const a = aim(of()); P.yaw = a[0]; P.pitch = a[1]; }); };
  const set = (body, x, y, z, turn = { ...none, w: 1 }) => { body.setLinvel(none, true); body.setAngvel(none, true); body.setRotation(turn, true); body.setTranslation({ x, y, z }, true); };
  const gap = () => { let m = place.tied ? handle().distanceTo(point(segs[0].body, 0.3)) : 0; for (let i = 1; i < segs.length; i++) m = Math.max(m, point(segs[i - 1].body, -0.3).distanceTo(point(segs[i].body, 0.3))); return m; };
  const before = (x = 1, z = 6.5) => { k.cancelAll(); drop(); t.respawnProp(segs[0]); t.respawnProp(b); frame(40); set(b.body, x, 1.95, z); frame(40); k.stand(x, z - 0.9, Math.PI, -0.2); };
  const tie = (litres = 0, x, z) => { before(x, z); B.litres = litres; k.give(segs[0], 1, 0.6); frame(20); at(); };
  /** Over the starboard rail at `z`, `n` pieces of it outside and the last of those in the hand. */
  const over = (litres, n, pitch, z = 1) => {
    tie(); drop(); frame(10); Object.assign(P, { x: 3.43, z, yaw: -Math.PI / 2, pitch: 0, vx: 0, vz: 0 }); look(-Math.PI / 2, pitch, 40); frame(60);
    segs.forEach((s, i) => (i < n ? set(s.body, 4.35, 2.9 - (n - 1 - i) * 0.6, z, { x: 0, y: 0, z: 1, w: 0 }) : set(s.body, 4.05 - 0.6 * (i - n), 3.2, z, { x: 0, y: 0, z: -q, w: q })));
    set(b.body, 4.35, 2.9 - (n - 1) * 0.6 - 0.76, z); window.haul.take(n - 1, 1); look(-Math.PI / 2, pitch, 20); frame(60); B.litres = litres; frame(30);
  };
  window.pail = { t, P, segs, drop, look, frame, k, V, B, b, place, places, handle, where, up, aim, at, set, gap, before, tie, over, who: window.haul.who };
};
const open = async () => {
  const { page } = await openGame(browser, { viewport: { width: 956, height: 440 }, mode: 'touch', errors, draw: !!shots });
  await page.evaluate(installKit); await page.evaluate(setUp); await page.evaluate(scene); return page;
};
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { window.game.drawing = true; window.testClock.frame(); }); await page.screenshot({ path: `${shots}/${name}.png` }); await page.evaluate(() => { window.game.drawing = false; }); };
const plays = {
  ties: async () => { const page = await open(); const out = await page.evaluate(() => {
    const { t, P, segs, drop, look, frame, k, B, b, place, handle, where, up, aim, at, gap, before, tie } = window.pail, out = {};
    tie(); out.tied = [place.tied === segs[0], !!t.holdForProp(segs[0]), place.mesh.visible]; const low = where().y;
    look(P.yaw, 0, 40); frame(200); out.hangs = { up: where().y - low, straight: up(), gap: gap() };
    k.stick(0, 1); k.run(1200); k.stick(0, 0); frame(60); k.pinch(24, 300); frame(60); out.small = !!place.tied;
    k.pinch(150, 400); frame(10); out.pulled = [!!place.tied, !!t.holdForProp(segs[0]), place.mesh.visible];
    // Full, let go of: a tap on the knot, or anywhere on it, takes it by the handle, and the rope does not turn it over.
    tie(8); out.full = !!place.tied; drop(); frame(60); at(handle, 20); const hit = t.pickProp(0, 0); out.knot = hit && hit.prop.name;
    out.grips = [0, 8].map((l) => { tie(l); drop(); frame(20); const p = new k.V(0.25, 0.225, 0).applyQuaternion(b.body.rotation()).add(b.body.translation()); t.grabProp({ prop: b, point: p, dist: 1 }, 'touch', 1); look(P.yaw, -0.2, 30); frame(100); k.stick(0, 1); k.run(1500); k.stick(0, 0); return [+up().toFixed(2), +B.litres.toFixed(1), !!place.tied]; });
    // Both only carried, looked up and down with: no knot.
    before(); k.give(segs[0], 1, 0.6); look(P.yaw, 0.1, 20); frame(20); k.give(b, -1, 0.8); out.both = false; [0.5, 0.7, 0.95].forEach((d) => { t.holdList().forEach((h) => { h.depthTarget = d; }); look(P.yaw, -0.9, 20); frame(40); look(P.yaw, 0.2, 20); frame(40); out.both = out.both || !!place.tied; });
    // Put back where it starts, either of them: untied.
    tie(); drop(); t.respawnProp(b); frame(5); out.back = !!place.tied; tie(); drop(); t.respawnProp(segs[0]); frame(5); out.ropeBack = !!place.tied; void aim; return out;
  }); await page.context().close(); return out; },
  lowers: async () => { const page = await open(); const out = await page.evaluate(() => {
    const { t, k, place, where, gap, over, who } = window.pail;
    return [0, 8].map((l) => { over(l, 2, -1); let none = 0, most = 0; const row = [who()], high = where().y, see = () => { if (!t.holdList().length) none++; most = Math.max(most, gap()); }; for (let n = 0; n < 5; n++) { k.pinch(-120, 350, false, see); k.run(1000, see); row.push(who()); } return { l, row, none, most, down: high - where().y, tied: !!place.tied }; });
  }); await page.context().close(); return out; },
  sea: async () => { const page = await open(); const out = await page.evaluate(() => {
    const { t, P, segs, drop, look, frame, k, B, b, place, places, where, aim, set, tie } = window.pail, out = [], q = Math.SQRT1_2;
    // Its other end on a ring, lying on deck, or nowhere.
    for (const [how, l] of [['ring', 0], ['ring', 8], ['aboard', 0], ['loose', 0]]) {
      const ring = places.find((p) => p.spec.name === 'starboard ring');
      tie(0, 1.5, 0.5 + 2); drop(); frame(10);
      if (how === 'ring') { const to = () => aim(new k.V().copy(ring.at)); k.stand(2.5, 0.5, -Math.PI / 2, -0.2); k.give(segs[9], 1, 0.6); frame(20); look(...to(), 20); frame(90, () => { const a = to(); P.yaw = a[0]; P.pitch = a[1]; }); drop(); }
      const tied = [!!place.tied, !!ring.tied];
      segs.forEach((s, i) => {
        if (how === 'ring') { if (i === 9) set(s.body, ring.at.x, ring.at.y + 0.3, 0.5); else set(s.body, 4.4, 3.1 - 0.6 * (8 - i), 0.5, { x: 0, y: 0, z: 1, w: 0 }); }
        else if (how === 'aboard') { if (i < 5) set(s.body, 4.45, 0.8 + 0.55 * i, 1, { x: 0, y: 0, z: 1, w: 0 }); else set(s.body, 4.05 - 0.6 * (i - 5), 3.1, 1, { x: 0, y: 0, z: -q, w: q }); }
        else set(s.body, 5.2 + 0.6 * i, 0.3, 1, { x: 0, y: 0, z: q, w: q });
      });
      set(b.body, 4.9, 0.1, how === 'ring' ? 0.5 : 1); B.litres = l; k.stand(-1, 5, 0, 0);
      let back = 0, sunk = 0; for (let i = 0; i < 18 * 60 && !back; i++) { frame(1); sunk = Math.max(sunk, b.sunkTimer); const w = where(); if (w.y > 1.5 && w.x < 3) back = i / 60; }
      out.push({ how, l, tied, back: +back.toFixed(1), sunk: +sunk.toFixed(1), still: !!place.tied });
    } return out;
  }); await page.context().close(); return out; }
};
/** Hauled up as far as it goes, and then lifted over with the free hand, looking up. */
for (const [l, pitch, z] of [[0, -1, 1], [8, -1, 1], [8, -1, 3], [8, -0.35, 1], [0, -0.35, 3]]) plays[`hauls ${l} l, ${pitch > -0.5 ? 'upright' : 'leaning'}, z ${z}`] = async () => {
  const page = await open(); const out = await page.evaluate(([l, pitch, z]) => {
    const { t, k, place, where, gap, up, over, who, B } = window.pail; over(l, 5, pitch, z); let none = 0, most = 0, high = -9; const row = [who()], see = () => { if (!t.holdList().length) none++; most = Math.max(most, gap()); high = Math.max(high, where().y); };
    for (let n = 0; n < 6; n++) { k.pinch(150, 400, false, see); k.run(900, see); row.push(who()); } k.run(1500, see); return { row, none, most, high, at: where().toArray().map((n) => +n.toFixed(2)), up: up(), litres: B.litres, tied: !!place.tied };
  }, [l, pitch, z]); await shot(page, `hauled ${l} ${pitch} ${z}`);
  Object.assign(out, await page.evaluate(() => {
    const { t, P, k, b, B, place, look, frame, where, drop, who } = window.pail, side = -t.holdList()[0].handSide; look(-Math.PI / 2, -1.3, 30); frame(40); const spot = k.spot(b); if (!spot) return { spot };
    const r = document.getElementById('stage').getBoundingClientRect(); t.grabProp(t.pickProp(2 * spot.x / r.width - 1, 1 - 2 * spot.y / r.height), 'touch', side); frame(40);
    look(-Math.PI / 2, 0.35, 50); frame(60); k.stick(0, -1); k.run(900); k.stick(0, 0); const held = who(), w = where(), litres = B.litres; look(-Math.PI / 2, -0.5, 30); frame(30); drop(); frame(120);
    return { spot: true, held, over: w.x < 3.6 && w.y > 2.5, carried: litres, aboard: where().x < 3.7 && where().y < 2.4, still: !!place.tied, yaw: P.yaw };
  })); await shot(page, `aboard ${l} ${pitch} ${z}`); await page.context().close(); return out;
};
try {
  const todo = Object.keys(plays).filter((n) => n.includes(process.env.ONLY || '')), got = {};
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) { const n = todo.shift(); got[n] = await plays[n](); console.log(n, JSON.stringify(got[n])); } }));
  if (got.ties) { const o = got.ties;
    assert.deepEqual(o.tied, [true, true, true], 'aimed at the handle it ties, and stays in the hand'); assert.ok(o.hangs.up > 0.5 && o.hangs.straight > 0.95 && o.hangs.gap < 0.02, 'it hangs straight from the hand');
    assert.ok(o.small, 'a small pull does not undo it'); assert.deepEqual(o.pulled, [false, true, false], 'a pull on the tied end does, and the hand keeps that'); assert.ok(o.full); assert.equal(o.knot, 'bucket', 'a tap on the knot takes the bucket');
    assert.ok(o.grips.every((g) => g[0] > 0.5 && g[2]) && o.grips[1][1] > 7, 'taken by its side with the rope on it, it does not turn over'); assert.ok(!o.both, 'both only carried: no knot'); assert.ok(!o.back && !o.ropeBack, 'put back: untied'); }
  if (got.lowers) for (const o of got.lowers) { assert.ok(!o.none && o.tied && o.down > 0.8 && o.most < 0.12, `lowered with ${o.l} l`); assert.ok(o.row.every((r) => !/\b0[LR]/.test(r))); }
  if (got.sea) for (const o of got.sea) { assert.ok(o.tied[0] && o.tied[1] === (o.how === 'ring'), 'tied'); if (o.how === 'loose') assert.ok(o.back > 1 && !o.still, 'all of it in the sea: back, untied'); else assert.ok(!o.back && o.still, `${o.how}: not lost`); if (o.l) assert.ok(o.sunk > 5, 'and that one had sunk'); }
  for (const n in got) if (n.startsWith('hauls')) { const o = got[n], full = n.includes(' 8 l');
    assert.ok(!o.none && o.tied && o.most < 0.1, `${n}: never out of both hands, nor pulled apart`); assert.ok(o.row.every((r) => !/\b0[LR]/.test(r)), `${n}: the free hand does not take the tied end`);
    assert.ok(o.at[0] > 3.9 && o.at[1] > 1.5 && o.high < 2.3 && o.up > 0.9, `${n}: it ends hanging under the rail, outside`); if (full) assert.ok(o.litres > 4, `${n}: most of its water comes up, ${o.litres}`);
    assert.ok(o.spot && o.over && o.aboard && o.still && o.held.includes(' '), `${n}: the free hand lifts it over`); if (full) assert.ok(o.carried > o.litres - 1.5, `${n}: with its water`); }
  assert.deepEqual(errors, []); console.log('bucket: PASS');
} finally { await browser.close(); }
