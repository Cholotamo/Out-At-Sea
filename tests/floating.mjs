/**
 * What floats and what sinks (docs/floating.md): every object of the game thrown in the sea, against what is expected of it below; that it follows from
 * the material and is written nowhere; that each lies still, and comes back aboard in time. A new object must be added to `EXPECTED`.
 * Vessels: empty, half and full, upright, on the side and upside down in the sea; the mug in the bucket, set down, dropped in, with tea in it, taken out,
 * and no litre and no colour lost; the bucket thrown; a mug in a bucket that is itself afloat; a lantern put into the bucket.
 * Against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

/** What was decided for each: 'floats' or 'sinks'. A vessel is meant empty. */
const EXPECTED = {
  bucket: 'floats', mug: 'floats', kettle: 'floats', crate: 'floats', chair: 'floats', notebook: 'floats', pillow: 'floats', 'coffee tin': 'floats', 'tea tin': 'floats',
  can: 'sinks', wrench: 'sinks', pen: 'sinks', lantern: 'sinks', lighter: 'sinks', compass: 'sinks', 'oil bottle': 'sinks'
};

const near = (a, b) => Math.abs(a - b) < 1e-6;
const browser = await launchBrowser();
const setup = () => {
  const g = window.game, t = g.t;
  /** Set a little over the sea beside the boat, vessels lower so that they do not dive and fill, still, and followed until each is back or `s` seconds are over. */
  window.atSea = (list, s, before) => {
    list.forEach((p, i) => { if (p.name === 'lantern') { g.hand(p, 0.6, 1); g.step(5); g.drop(); } const x = 8 + (i % 3) * 2, z = -7 + Math.floor(i / 3) * 2.4; g.place(p, x, t.waveHeight(x, z, t.boatState.waveTime) + (t.vessels.some((v) => v.prop === p) ? 0.1 : 0.6), z); });
    if (before) before();
    const all = list.map((p) => ({ name: p.name, in: 0, back: 0, deep: 0, still: 0, turning: 0 }));
    g.step(s * 60, (n) => list.forEach((p, i) => {
      const r = all[i], q = p.body.translation(), v = p.body.linvel(), w = p.body.angvel();
      if (p.inWater && !r.back) {
        if (!r.in) r.in = n;
        r.deep = t.waveHeight(q.x, q.z, t.boatState.waveTime) - q.y; r.still = Math.hypot(v.x, v.y, v.z); r.turning = Math.hypot(w.x, w.y, w.z);
        if (n - r.in === 90) r.at1 = r.deep;
      } else if (r.in && !r.back) r.back = (n - r.in) / 60;
    }));
    return all;
  };
};
try {
  const pages = await Promise.all([0, 1].map(async () => { const p = await openGame(browser, { draw: false }); await p.page.evaluate(setup); return p; }));
  const [r, m] = await Promise.all([
    pages[0].page.evaluate(() => {
      const t = window.game.t, F = t.floating, list = t.props.filter((p) => !p.whole && p.name !== 'kettle lid');
      const about = t.props.filter((p) => !p.whole).map((p) => {
        const v = t.vessels.find((q) => q.prop === p);
        return { name: p.name, material: p.tuning.material, kg: p.dryMass, solid: F.solidLitres(p), hollow: v ? F.hollowLitres(v) : 0, drawn: p.colliders.reduce((a, c) => a + c.volume() * 1000, 0) };
      });
      return { about, sea: window.atSea(list, 19) };
    }),
    // The same crate and can, of other stuff.
    pages[1].page.evaluate(() => {
      const g = window.game, crate = g.prop('crate'), can = g.prop('can'), was = [crate.tuning.material, can.tuning.material];
      crate.tuning.material = 'steel'; can.tuning.material = 'pine';
      const o = window.atSea([crate, can], 5); [crate.tuning.material, can.tuning.material] = was; return o;
    })
  ]);
  for (const o of r.about) {
    const takes = o.solid + o.hollow, floats = o.kg < takes * 1.025, s = r.sea.find((q) => q.name === o.name);
    console.log(`  ${o.name.padEnd(11)} ${o.material.padEnd(16)} ${o.kg.toFixed(2)} kg takes ${takes.toFixed(2)} l: ${floats ? `floats, ${Math.round(100 * o.kg / 1.025 / takes)}% under` : 'sinks'}`);
    assert.ok(EXPECTED[o.name], `the ${o.name} is new: decide whether it should float, and add it to EXPECTED in tests/floating.mjs (docs/floating.md)`);
    assert.equal(floats ? 'floats' : 'sinks', EXPECTED[o.name], `the ${o.name}: is its material in src/config/floating.js right?`);
    assert.ok(o.solid < o.drawn * 1.05, `the ${o.name} takes ${o.solid.toFixed(2)} l but is only ${o.drawn.toFixed(2)} l large: its mass or its material is wrong`);
    if (!s) continue;
    assert.ok(s.in, `the ${o.name} fell in ${JSON.stringify(s)}`);
    if (floats) assert.ok(Math.abs(s.deep) < 0.5 && Math.abs(s.back - 15) < 0.3 && s.still < 0.2 && s.turning < 0.3, `the ${o.name} floats, lies still, and is back after 15 s ${JSON.stringify(s)}`);
    else assert.ok(s.at1 > 0.25 && s.back > 1.9 && s.back < 4, `the ${o.name} sinks, and is back soon ${JSON.stringify(s)}`);
  }
  console.log('[PASS] Every object floats or sinks as decided, lies still, and comes back in time');
  assert.ok(m[0].back > 1.9 && m[0].back < 4 && !m[1].back && Math.abs(m[1].deep) < 0.1, `of steel the crate sinks, of pine the can floats ${JSON.stringify(m)}`);
  console.log('[PASS] It follows from the material');

  // Vessels, on both pages at once.
  const names = () => { const { g, t } = Object.assign(window, { g: window.game, t: window.game.t }); const by = (n) => t.vessels.find((v) => v.prop.name === n); Object.assign(window, { M: by('mug'), B: by('bucket'), K: by('kettle'), W: (x, y, z) => t.sceneState.boatRoot.localToWorld(new g.V(x, y, z)).toArray() }); };
  await Promise.all(pages.map((p) => p.page.evaluate(names)));
  const [s, c] = await Promise.all([
    pages[0].page.evaluate(() => {
      const { g, t, M, B, K } = window, out = {}, side = [Math.SQRT1_2, 0, 0, Math.SQRT1_2], over = [1, 0, 0, 0];
      const run = (v, litres, turn = [0, 0, 0, 1], high = 0.4, spin = 0) => {
        t.setLitres(v, 0); g.place(v.prop, 10, high, -3); v.prop.body.setRotation({ x: turn[0], y: turn[1], z: turn[2], w: turn[3] }, true); v.prop.body.setAngvel({ x: spin, y: 0, z: 0 }, true); t.setLitres(v, litres); v.strength = litres ? 1 : 0;
        let sunk = 0, had = 0, strong = 0; for (let i = 1; i < 480 && !sunk; i++) { g.step(1); if (v.prop.inWater) { had = v.litres; strong = v.strength; } if (v.prop.sunkTimer > 1) sunk = i / 60; }
        const o = { sunk, had, strong }; t.respawnProp(v.prop); g.step(2); o.back = v.litres; return o;
      };
      out.bucket = { empty: run(B, 0), half: run(B, 4), full: run(B, 8), side: run(B, 0, side), over: run(B, 0, over) };
      out.mug = { empty: run(M, 0, undefined, 0.05), full: run(M, 0.4, undefined, 0.05), side: run(M, 0, side) }; out.kettle = run(K, 0);
      out.thrown = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI; return run(B, 0, [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], 2.6, i % 3 - 1).sunk; });
      // In a dry bucket, afloat.
      g.place(B.prop, 10, 0.2, -3); g.step(120); { const q = B.prop.body.translation(); t.setLitres(M, 0); g.place(M.prop, q.x, q.y - 0.1, q.z); g.step(200); const m = M.prop.body.translation(), b = B.prop.body.translation(); out.nested = { mug: M.litres, off: Math.hypot(m.x - b.x, m.z - b.z), inside: M.prop.afloatIn === B, bucket: B.prop.inWater }; }
      return out;
    }),
    pages[1].page.evaluate(() => {
      const { g, t, M, B, W } = window, out = {}, at = () => B.prop.body.translation(), high = () => M.prop.body.translation().y - at().y;
      g.drop(); g.stand(0, 2.85); g.place(B.prop, ...W(0, 1.6, 2.2)); g.step(60);
      const put = (litres, strength, h) => { t.setLitres(M, 0); t.setLitres(B, 8); B.strength = B.heat = 0; g.place(M.prop, at().x, at().y + h, at().z); t.setLitres(M, litres); M.strength = strength; M.color = [0.6, 0.25, 0.04]; };
      const say = () => ({ mug: M.litres, bucket: B.litres, dye: M.litres * M.strength + B.litres * B.strength, strong: [M.strength, B.strength], high: high(), up: new g.V(0, 1, 0).applyQuaternion(M.prop.group.quaternion).y, inside: M.prop.afloatIn === B });
      put(0, 0, 0.17); g.step(300); out.set = say(); let moved = 0; { const y = high(); g.step(60, () => { moved = Math.max(moved, Math.abs(high() - y)); }); } out.still = moved;
      M.prop.body.setLinvel({ x: 0, y: -4, z: 0 }, true); g.step(120); out.pushed = say();
      const h = g.take(M.prop, M.prop.body.translation(), 1); g.step(120, () => { t.setHeldDepthTarget(Math.max(0.55, h.depthTarget - 0.01), h); t.player.pitch = Math.min(-0.3, t.player.pitch + 0.012); }); out.taken = say(); g.drop();
      put(0, 0, 0.6); g.step(200); out.dropped = say();
      put(0.2, 1, 0.17); g.step(30); out.tea = say(); g.step(600); out.later = say();
      const L = t.lantern, l = L.prop; g.hand(l, 0.6, 1); g.step(5); g.drop(); L.lit = true; t.respawnProp(M.prop); g.place(l, at().x, at().y + 0.2, at().z); g.step(120); out.lantern = { lit: L.lit, inside: l.afloatIn === B };
      return out;
    })
  ]);
  const b = s.bucket;
  assert.ok(!b.empty.sunk && !b.half.sunk && !b.over.sunk && !b.empty.had && b.over.had < 0.01 && b.full.sunk && b.side.had > 0.8, `the bucket in the sea ${JSON.stringify(b)}`);
  assert.ok(!s.mug.empty.sunk && s.mug.full.sunk && s.mug.full.strong < 0.9 && s.mug.side.sunk && s.mug.side.had > 0.35 && !s.kettle.sunk, `mug and kettle in the sea ${JSON.stringify([s.mug, s.kettle])}`);
  assert.ok([b.half, b.full, b.side, s.mug.side].every((x) => x.back === 0), `they come back empty ${JSON.stringify(s)}`);
  console.log('[PASS] In the sea vessels float while they hold air: full or let run full they sink, upside down they stay up');
  const down = s.thrown.filter((x) => x).length;
  console.log(`  thrown in, turned from upright to upside down: ${down} of 12 filled and sank`);
  assert.ok(down > 1 && down < 11, `it depends on how it lands ${JSON.stringify(s.thrown)}`);
  assert.ok(s.nested.inside && s.nested.bucket && s.nested.mug === 0 && s.nested.off < 0.2, `a mug in a bucket afloat stays dry ${JSON.stringify(s.nested)}`);
  console.log('[PASS] A bucket thrown in may fill and sink; what lies in one that floats stays dry');
  assert.ok(c.set.inside && c.set.mug < 0.03 && c.set.high > 0.08 && c.still < 0.005, `set down in the bucket the mug floats ${JSON.stringify([c.set, c.still])}`);
  assert.ok(c.pushed.mug > 0.39 && c.pushed.high < -0.1 && near(c.pushed.mug + c.pushed.bucket, 8), `pushed under it fills and sinks ${JSON.stringify(c.pushed)}`);
  assert.ok(c.taken.mug > 0.39 && c.taken.high > 0.2 && near(c.taken.mug + c.taken.bucket, 8), `and can be taken out, full ${JSON.stringify(c.taken)}`);
  assert.ok(c.dropped.mug > 0.39 && c.dropped.high < -0.1, `dropped in from above it goes under ${JSON.stringify(c.dropped)}`);
  assert.ok([c.tea, c.later].every((x) => near(x.dye, 0.2) && near(x.mug + x.bucket, 8.2)) && c.tea.strong[0] > 0.2 && c.later.strong[1] > 0.022 && c.later.strong[0] < 0.05, `the tea in it spreads, none lost ${JSON.stringify([c.tea, c.later])}`);
  assert.ok(c.lantern.inside && !c.lantern.lit, `a flame goes out in the bucket ${JSON.stringify(c.lantern)}`);
  console.log('[PASS] In the bucket the mug floats, fills when pushed under, mixes and comes out full; a lantern goes out');
  assert.deepEqual(pages.flatMap((p) => p.errors), []);
} finally { await browser.close(); }
