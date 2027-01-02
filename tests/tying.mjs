/**
 * Tying a rope end to a bollard or a ring, and untying it: only with the end segment in the hand and the hand aimed there, not by picking it up beside one, by
 * walking past, or from the hip; the knot stays whoever lets go, whoever walks off, however it is hauled, and with 9 kg over the rail; only a spread on that
 * segment undoes it, not a small one, a push or a look away; one knot to a place, and both ends can be tied; a tap on the knot takes the end; against the built ./index.html?test=1.
 * SHOTS=<folder> takes pictures too.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [], shots = process.env.SHOTS;
/** In the page: `window.tying`. */
const scene = () => {
  const { t, P, segs, drop, look, frame } = window.haul, k = window.kit, V = k.V, places = t.tyingPlaces;
  const tipAt = (i, end) => k.rel(new V(0, end * 0.3, 0).applyQuaternion(segs[i].body.rotation()).add(segs[i].body.translation()));
  const aim = (at) => { const e = k.eyes(); return [Math.atan2(-(at.x - e.x), -(at.z - e.z)), Math.atan2(at.y - e.y, Math.hypot(at.x - e.x, at.z - e.z))]; };
  const reset = () => { k.cancelAll(); drop(); P.figure && frame(2); t.respawnProp(segs[0]); frame(40); };
  /** Before that place, `d` m off on the inboard side, looking over it. */
  const before = (p, d = 0.9) => { const ring = p.spec.look === 'ring', x = p.at.x - (ring ? Math.sign(p.at.x) * d : 0), z = p.at.z - (ring ? 0 : Math.sign(p.at.z) * d); k.stand(x, z, Math.atan2(-(p.at.x - x), -(p.at.z - z)), -0.2); };
  /** Look at it, and go on looking while the eyes move. */
  const at = (p, n = 90) => { look(...aim(p.at), 20); frame(n, () => { const a = aim(p.at); P.yaw = a[0]; P.pitch = a[1]; }); };
  const tie = (p, i = 0, d = 0.9) => { before(p, d); k.give(segs[i], 1, 0.6); frame(20); at(p); return p.tied === segs[i]; };
  const hold = (i = 0) => t.holdForProp(segs[i]);
  const gap = () => Math.max(...segs.slice(1).map((s, i) => new V(0, -0.3, 0).applyQuaternion(segs[i].body.rotation()).add(segs[i].body.translation()).distanceTo(new V(0, 0.3, 0).applyQuaternion(s.body.rotation()).add(s.body.translation()))));
  window.tying = { t, P, segs, drop, look, frame, k, V, places, tipAt, aim, reset, before, at, tie, hold, gap };
};
const open = async (more = {}) => {
  const { page } = await openGame(browser, { viewport: { width: 956, height: 440 }, mode: 'touch', errors, draw: !!shots, ...more });
  await page.evaluate((m) => { window.haulMode = m; }, more.mode === 'mouse' ? 'desktop' : 'touch');
  await page.evaluate(installKit); await page.evaluate(setUp); await page.evaluate(scene); return page;
};
try {
  const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { window.game.drawing = true; window.testClock.frame(); }); await page.screenshot({ path: `${shots}/${name}.png` }); await page.evaluate(() => { window.game.drawing = false; }); };

  const places = async (which) => { const page = await open(); for (const i of which) {
    const r = await page.evaluate((i) => {
      const { places, reset, tie, drop, frame, tipAt, hold, segs, look, P } = window.tying, p = places[i], out = { name: p.spec.name, hidden: !p.mesh.visible };
      reset(); out.tied = tie(p, i % 2 ? 9 : 0); out.held = !!hold(i % 2 ? 9 : 0); out.seen = p.mesh.visible;
      drop(); frame(90); out.still = p.tied === segs[i % 2 ? 9 : 0]; out.off = tipAt(i % 2 ? 9 : 0, i % 2 ? -1 : 1).distanceTo(p.at); look(P.yaw, -0.9, 10); return out;
    }, i);
    console.log(JSON.stringify(r)); await shot(page, 'tied ' + i);
    assert.ok(r.hidden && r.tied && r.held && r.seen && r.still, `${r.name}: ties, stays in the hand, and holds when let go`); assert.ok(r.off < 0.02, `${r.name}: its end is in the knot, ${r.off}`);
  } };

  const part = async (name) => (await open()).evaluate((name) => {
    const { t, P, segs, drop, look, frame, k, places, reset, before, at, tie, hold, gap, tipAt } = window.tying, ring = places[5], post = places[3], out = {};
    /* ----- What does not tie ----- */
    if (name === 'ties') {
    // Taken up right beside it, already looked at; then once it has been aimed elsewhere.
    reset(); tie(post); drop(); { const a = post.tied; t.grabProp({ prop: a, point: new k.V().copy(a.body.translation()), dist: 1.2 }, 'touch', 1); frame(20); k.pinch(150, 400); frame(20); out.undone = !post.tied; t.holdList().forEach((h) => { if (h !== hold()) t.releaseGrab(false, h); }); k.pinch(-50, 400); t.holdList().forEach((h) => { if (h !== hold()) t.releaseGrab(false, h); }); frame(30); at(post); out.again = !!post.tied; look(P.yaw + 1.2, -0.2, 30); frame(20); at(post); out.later = !!post.tied; }
    // From the hip, and a piece that is no end.
    reset(); before(post); k.give(segs[0], 1, 0.6); k.pinch(160, 400); frame(40); out.hipWas = hold() && hold().atHip; at(post); out.hip = !!post.tied;
    reset(); before(post); k.give(segs[3], 1, 0.6); frame(20); at(post); out.middle = !!post.tied;
    // Walking by, looking ahead.
    reset(); k.stand(1.2, 4.6, Math.PI, -0.35); k.give(segs[0], 1, 0.6); k.stick(0, 1); k.run(2500); k.stick(0, 0); out.past = places.some((p) => p.tied);
    // A place has one knot.
    reset(); tie(post); drop(); frame(30); out.second = (() => { before(post); k.give(segs[9], 1, 0.6); frame(20); at(post); return post.tied === segs[0]; })();

    }
    /* ----- Hauled in to its very end ----- */
    if (name === 'hauledEnd') for (const how of ['out', 'half', 'hip', 'going on']) {
      reset(); before(post); look(Math.PI / 2, -1); k.give(segs[0], 1, 0.75); frame(20); const row = [];
      for (let i = 0; i < 14 && !hold(9); i++) { k.pinch(150, 400); k.run(700); row.push(window.haul.who()); }
      const h = hold(9), o = { row: row.join(' > '), got: !!h }; out[how] = o; if (!h) continue;
      // The pull that makes it that hand's: then it is at the hip, and out again, or not; or that pull goes on while it is aimed there.
      if (how !== 'going on') { k.pinch(150, 400); k.run(900); o.in = h.depthTarget; if (how !== 'hip') { k.pinch(-200, 400); k.run(700); if (how === 'half') { h.depthTarget = 0.6; frame(40); } } }
      o.who = window.haul.who(); o.depth = h.depthTarget; at(post, how === 'going on' ? 5 : 90); if (how === 'going on') k.pinch(150, 400, false, () => { o.during = o.during || !!post.tied; });
      o.tied = post.tied === segs[9]; o.held = hold(9) === h; frame(60); o.stays = post.tied === segs[9] && hold(9) === h; if (o.tied) { k.pinch(150, 400); frame(10); o.undone = !post.tied && hold(9) === h; }
    }
    /* ----- What does not untie ----- */
    if (name === 'unties') {
    reset(); tie(post); k.pinch(24, 300); out.small = [!!post.tied, +post.pulled.toFixed(3)]; frame(60); out.forgotten = post.pulled; k.pinch(24, 300); frame(60); out.smallAgain = !!post.tied;
    k.pinch(-100, 400); frame(30); out.push = !!post.tied;
    reset(); tie(post); look(P.yaw + 1.5, -0.2, 40); frame(60); out.looks = !!post.tied;
    // Walking off with the end: held back, and then it slips; the knot stays.
    reset(); tie(post); { k.stick(0, -1); let slip = 0, gone = 0; const from = P.z; k.run(4000, (f, i) => { if (!slip && !hold()) { slip = i; gone = Math.abs(P.z - from); } }); k.stick(0, 0); out.walks = { tied: !!post.tied, held: !!hold(), slip, far: +gone.toFixed(2) }; }
    // Hauled from the other end until there is no more: the free hand never takes the tied end, and nothing undoes it.
    reset(); tie(post); drop(); frame(60); { const z = post.at.z; segs.forEach((s, i) => { if (i) { s.body.setTranslation(new k.V(post.at.x - 0.1, 1.71, z - 0.35 - 0.58 * i), true); s.body.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true); s.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } }); }
    k.stand(post.at.x - 0.4, post.at.z - 2.6, Math.PI, -0.5); frame(40); { const s = segs[4], e = new k.V().copy(s.body.translation()); t.grabProp({ prop: s, point: e, dist: 1.2 }, 'touch', 1); frame(40); const l = []; let most = 0, end = false;
      for (let i = 0; i < 8; i++) { k.pinch(150, 400); k.run(900, () => { most = Math.max(most, gap()); end = end || !!t.holdForProp(segs[0]); }); l.push(window.haul.who()); } out.hauled = { l, tied: !!post.tied, most, end }; }

    }
    /* ----- The knot itself ----- */
    if (name === 'knot') {
    reset(); tie(post); drop(); frame(60); at(post, 20); { out.tap = 0; for (let x = -0.3; x <= 0.3; x += 0.03) for (let y = -0.4; y <= 0.4; y += 0.04) { const h = t.pickProp(x, y); if (h && h.prop === segs[0]) out.tap++; } }
    // Both ends, each to its own.
    reset(); const a = tie(places[2]); drop(); frame(60); { const e = new k.V().copy(segs[9].body.translation()); t.grabProp({ prop: segs[9], point: e, dist: 0.8 }, 'touch', 1);
      look(P.yaw, -0.2, 20); const from = P.x, to = places[3].at.x; frame(150, (i) => { P.x = from + (to - from) * (i + 1) / 150; }); at(places[3]); drop(); frame(240); }
    out.both = [a, places[2].tied === segs[0], places[3].tied === segs[9], +gap().toFixed(3)];
    // Put back where it starts, it is tied nowhere.
    t.respawnProp(segs[0]); frame(5); out.back = places.some((p) => p.tied || p.mesh.visible);
    }
    return out;
  }, name);

  // From the ring over the rail, with 9 kg at the far end.
  const loaded = async () => { const page = await open(), load = await page.evaluate(() => {
    const { t, segs, frame, k, places, reset, tie, drop, gap, tipAt, P } = window.tying, ring = places[5], put = window.haul.put, q = Math.SQRT1_2, at = ring.at;
    reset(); tie(ring); drop(); segs.forEach((s, i) => { if (!i) put(0, at.x, at.y + 0.3, at.z, { x: 1, y: 0, z: 0, w: 0 }); else if (i === 1) put(1, at.x + 0.3, at.y + 0.62, at.z, { x: 0, y: 0, z: q, w: q }); else put(i, at.x + 0.62, at.y + 0.3 - 0.6 * (i - 2), at.z, { x: 0, y: 0, z: 0, w: 1 }); });
    segs[9].colliders[0].setMassProperties(9, { x: 0, y: 0, z: 0 }, { x: 0.1, y: 0.1, z: 0.1 }, { x: 0, y: 0, z: 0, w: 1 });
    frame(400); let moved = 0, most = 0; const was = segs.map((s) => new k.V().copy(s.body.translation()));
    frame(120, () => { segs.forEach((s, i) => { if (i < 4) moved = Math.max(moved, was[i].distanceTo(s.body.translation())); }); most = Math.max(most, gap()); });
    k.stand(2.4, 1.7, -1, -0.55);
    return { tied: !!ring.tied, off: tipAt(0, 1).distanceTo(at), moved, most, outside: k.rel(new k.V().copy(segs[5].body.translation())).x > 3.9, high: Math.max(...segs.map((s) => k.rel(new k.V().copy(s.body.translation())).y)) - at.y };
  });
  await shot(page, 'over the rail'); return load; };

  const mouse = async () => (await open({ mode: 'mouse' })).evaluate(() => {
    const { t, places, reset, tie, frame } = window.tying, p = places[3], el = t.sceneState.renderer.domElement, out = [];
    const scroll = (n, by) => frame(n, () => el.dispatchEvent(new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true })));
    document.body.classList.remove('touch'); reset(); out.push(tie(p)); window.tying.hold().mode = 'desktop'; scroll(1, 30); frame(60); out.push(!!p.tied); scroll(1, 30); frame(60); out.push(!!p.tied); scroll(4, 30); frame(10); out.push(!!p.tied); return out;
  });
  // Four at a time.
  const jobs = [() => places([0, 1, 2]), () => places([3, 4, 5]), () => part('ties'), () => part('unties'), () => part('knot'), loaded, mouse, () => part('hauledEnd')], done = [];
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const n = 8 - jobs.length; done[n] = await jobs.shift()(); } }));
  const out = Object.assign({}, done[2], done[3], done[4]), load = done[5], wheel = done[6], end = done[7];
  console.log(JSON.stringify({ out, load, wheel, end }));

  assert.ok(out.undone && !out.again && out.later, 'undone by a spread; tied again only once it has been away');
  assert.ok(out.hipWas > 0.9 && !out.hip, 'not from the hip'); assert.ok(!out.middle, 'no other piece ties'); assert.ok(!out.past, 'not by walking past'); assert.ok(out.second, 'one knot to a place');
  assert.ok(out.small[0] && out.small[1] > 0.01 && out.forgotten === 0 && out.smallAgain, 'small spreads do not add up'); assert.ok(out.push, 'a push does not undo it'); assert.ok(out.looks, 'nor a look away');
  assert.ok(out.walks.tied && !out.walks.held && out.walks.slip > 30 && out.walks.far < 2.5, 'walking off, it slips from the hand, and stays tied');
  assert.ok(out.hauled.tied && !out.hauled.end && out.hauled.most < 0.06 && out.hauled.l.every(Boolean), 'hauling does not undo it, nor take its end');
  assert.ok(out.tap >= 6, `the knot is found by a tap: ${out.tap}`);
  assert.deepEqual(out.both.slice(0, 3), [true, true, true], 'both ends'); assert.ok(out.both[3] < 0.03); assert.ok(!out.back, 'put back: untied');
  assert.ok(load.tied && load.off < 0.03 && load.moved < 0.03 && load.most < 0.03 && load.outside, '9 kg over the rail hang still'); assert.ok(load.high < 0.75, 'and the rope lies on the rail, not above it');
  assert.deepEqual(wheel, [true, true, true, false], 'the wheel: a notch now and then does not undo it, a scroll does');
  for (const n of ['out', 'half', 'hip', 'going on']) assert.ok(end[n].got, `${n}: hauled in to its end`);
  for (const n of ['out', 'half']) assert.ok(end[n].tied && end[n].held && end[n].stays && end[n].undone, `hauled in to its end and that hand sent ${n} again, it ties as any other, and a pull undoes it`);
  assert.ok(!end.hip.tied, 'not while that hand is still at the hip'); assert.ok(!end['going on'].during && !end['going on'].tied, 'nor in passing, by a pull');
  assert.deepEqual(errors, []); console.log('tying: PASS');
} finally { await browser.close(); }
