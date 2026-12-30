/**
 * What floats and what sinks (docs/floating.md): every object of the game thrown in the sea, against what is expected of it below; that it follows from
 * the material and is written nowhere; that each lies still, and comes back aboard in time. A new object must be added to `EXPECTED`.
 * Against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

/** What was decided for each: 'floats' or 'sinks'. A vessel is meant empty. */
const EXPECTED = {
  bucket: 'floats', mug: 'floats', kettle: 'floats', crate: 'floats', chair: 'floats', notebook: 'floats', pillow: 'floats', 'coffee tin': 'floats', 'tea tin': 'floats',
  can: 'sinks', wrench: 'sinks', pen: 'sinks', lantern: 'sinks', lighter: 'sinks', compass: 'sinks', 'oil bottle': 'sinks'
};

const browser = await launchBrowser();
const setup = () => {
  const g = window.game, t = g.t;
  /** Set a little over the sea beside the boat, still, and followed until each is back or `s` seconds are over. */
  window.atSea = (list, s, before) => {
    list.forEach((p, i) => { if (p.name === 'lantern') { g.hand(p, 0.6, 1); g.step(5); g.drop(); } g.place(p, 8 + (i % 3) * 2, 0.7, -7 + Math.floor(i / 3) * 2.4); });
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
    else assert.ok(s.at1 > 0.4 && s.back > 1.9 && s.back < 4, `the ${o.name} sinks, and is back soon ${JSON.stringify(s)}`);
  }
  console.log('[PASS] Every object floats or sinks as decided, lies still, and comes back in time');
  assert.ok(m[0].back > 1.9 && m[0].back < 4 && !m[1].back && Math.abs(m[1].deep) < 0.1, `of steel the crate sinks, of pine the can floats ${JSON.stringify(m)}`);
  console.log('[PASS] It follows from the material');
  assert.deepEqual(pages.flatMap((p) => p.errors), []);
} finally { await browser.close(); }
