/**
 * Automated Playwright suite for the small loose props in the cabin, the mug and
 * the can: they rest where they start and can be reached there, the mug is held
 * level by its handle, both carry, turn and pocket without buzzing, the can
 * rolls, and hard throws stay inside; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

async function run() {
  const browser = await launchBrowser();
  try {
    const { page, errors } = await openGame(browser);

    const r = await page.evaluate(() => {
      const { t, prop, step, stand, pickAt } = window.game, out = {};
      const mug = prop('mug'), can = prop('can');
      const pos = (p) => ({ ...p.body.translation() });
      const up = (p) => { const q = p.body.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };
      const spin = (p) => { const w = p.body.angvel(); return Math.hypot(w.x, w.y, w.z); };
      const see = (p) => { const hit = pickAt(p.body.translation()); return hit && hit.prop.name; };
      function take(p, side) { const n = see(p); if (n === p.name) window.game.take(p, p.body.translation(), side); return n; }

      // 1. At rest where they start, and within reach there.
      const m0 = pos(mug), c0 = pos(can);
      step(120);
      out.rest = [[mug, m0], [can, c0]].map(([p, a]) => { const b = pos(p); return { n: p.name, up: up(p), moved: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) }; });
      stand(-1.1, 2.7); out.canReach = see(can);

      // 2. Each in the hand: still, turning on the spot, then through the rotate gesture.
      out.held = [[mug, -1.1, -1.42], [can, -1.1, 2.7]].map(([p, x, z]) => {
        stand(x, z);
        const o = { n: p.name, took: take(p, p === mug ? 1 : -1) };
        t.setHeldDepthTarget(0.6); t.player.pitch = -0.2;
        step(90);
        o.up = up(p); o.buzz = 0;
        step(60, () => { o.buzz = Math.max(o.buzz, spin(p)); });
        o.minUp = 1;
        step(60, () => { t.player.yaw += 0.03; o.minUp = Math.min(o.minUp, up(p)); });
        step(150); o.after = spin(p);
        const hold = t.getHeld();
        while (hold.clutchMode !== 'rotate') t.cycleClutchMode(hold); t.beginClutch(hold);
        step(40, () => t.applyClutchDrag(0, 6, 'mouse'));
        o.tipped = up(p);
        t.endClutch(hold); step(150); o.settled = spin(p);
        t.setHeldDepthTarget(0.36); step(40);
        o.pocketed = t.pocketHeld(t.getHeld());
        return o;
      });
      return out;
    });
    const s = await page.evaluate(() => {
      const { t, step } = window.game; step(42);
      const out = { pockets: { ...t.getPockets() } };
      for (const side of [-1, 1]) if (t.getPockets()[side]) t.retrievePocket(side);
      step(54); return out;
    });
    const u = await page.evaluate(() => {
      const { t, step } = window.game, out = {};
      const mug = t.props.find((p) => p.name === 'mug'), can = t.props.find((p) => p.name === 'can');
      out.back = [mug, can].map((p) => !!t.holdForProp(p));
      for (const p of [mug, can]) if (t.holdForProp(p)) t.releaseGrab(false, t.holdForProp(p));
      const flat = { x: 0, y: 0, z: 0, w: 1 }, side = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, zero = { x: 0, y: 0, z: 0 };
      function place(p, x, y, z, q, v) {
        p.body.setTranslation({ x, y, z }, true); p.body.setRotation(q, true);
        p.body.setLinvel(v, true); p.body.setAngvel(zero, true);
      }
      window.game.stand(0, 6);
      // 3. Pushed on its side the can rolls rather than slides.
      place(can, -0.5, 1.38, 2.0, side, { x: 0.8, y: 0, z: 0 });
      step(20); out.roll = { ...can.audioMotion };
      out.rolled = can.body.translation().x + 0.5;
      // 4. Hard throws at every side stay in the cabin.
      out.escaped = [];
      for (const p of [mug, can]) {
        for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [1, 0, -1], [-1, 0, 1], [0.6, 0, 1], [0, -1, 0], [0, 1, 0], [1, 0.31, 0.49]]) {
          const v = 13 / Math.hypot(...d);
          place(p, 0.6, 2.5, 0.4, flat, { x: d[0] * v, y: d[1] * v, z: d[2] * v });
          step(70);
          const q = p.body.translation();
          if (Math.abs(q.x) > 2.04 || q.z < -2.83 || q.z > 3.73 || q.y < 1.32 || q.y > 3.65) out.escaped.push({ n: p.name, d, q: { ...q } });
        }
      }
      return out;
    });

    console.log(JSON.stringify(r.held));
    for (const p of r.rest) assert.ok(p.up > 0.999 && p.moved < 0.01, `rests where it starts ${JSON.stringify(p)}`);
    assert.equal(r.canReach, 'can');
    const [mug, can] = r.held;
    assert.equal(mug.took, 'mug'); assert.equal(can.took, 'can');
    assert.ok(mug.up > 0.98 && mug.minUp > 0.9, `mug stays level ${JSON.stringify(mug)}`);
    assert.ok(mug.tipped < 0.8, `rotate gesture tips the mug ${JSON.stringify(mug)}`);
    for (const p of r.held) assert.ok(p.buzz < 0.6 && p.after < 0.8 && p.settled < 0.8, `no buzz in the hand ${JSON.stringify(p)}`);
    assert.ok(mug.pocketed && can.pocketed && Object.values(s.pockets).sort().join() === 'can,mug', JSON.stringify(s));
    assert.deepEqual(u.back, [true, true], 'both come back out');
    console.log('[PASS] Mug and can rest, reach, hold, turn and pocket');
    assert.ok(u.rolled > 0.15 && u.roll.rollSpeed > 6 && u.roll.slideSpeed < 0.25, `can rolls ${JSON.stringify(u.roll)}`);
    assert.deepEqual(u.escaped, []);
    console.log('[PASS] Can rolls on its side, and hard throws stay inside');
    assert.deepEqual(errors, []);
    console.log('\nALL SMALL PROP CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
