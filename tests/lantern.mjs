/**
 * Automated Playwright suite for the lantern: it hangs from its roof hook, is
 * taken down and put back only by hand, swings but is never knocked off, stands
 * up, survives throws alight, goes out overboard and returns dark; and its light
 * reaches what it should and nothing behind furniture, walls or the player;
 * against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

async function run() {
  const browser = await launchBrowser();
  try {
    const { page, errors } = await openGame(browser, { draw: true });

    const r = await page.evaluate(() => {
      const { t, step, drop, FLOOR, take, pickAt } = window.game, S = t.sceneState, l = t.player;
      const lamp = t.lantern, prop = lamp.prop, m = prop.magnet, out = {};
      const HOOK = m.cfg.hook, others = t.props.filter((p) => p !== prop);
      const player = (x, z) => window.game.stand(x, z, l.yaw, l.pitch);
      const lookAt = (x, y, z) => window.game.lookAt({ x, y, z });
      const place = (p, x, y, z, vel) => window.game.place(p, x, y, z, { vel });
      const at = () => { const p = prop.body.translation(); return { x: p.x, y: p.y, z: p.z }; };
      const up = () => { const q = prop.body.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };
      const handle = () => { const p = t.eyePos().clone().set(0, m.cfg.spot.y, 0).applyQuaternion(prop.body.rotation()); const c = at(); return { x: p.x + c.x, y: p.y + c.y, z: p.z + c.z }; };
      const hookGap = () => { const h = handle(), b = t.boatRoot.position.clone().set(HOOK.x, HOOK.y, HOOK.z).applyQuaternion(t.boatState.quat).add(t.boatState.pos); return Math.hypot(h.x - b.x, h.y - b.y, h.z - b.z); };
      const state = () => ({ on: m.connected, lit: lamp.lit, gap: hookGap(), up: up(), ...at() });
      const home = () => { drop(); Object.assign(lamp, { lit: true, oil: 1, litFor: 9 }); t.respawnProp(prop); step(30); };

      // 1. Hangs, in reach, taken by the handle wherever it is tapped.
      step(120); out.rest = state();
      out.cabin = [[0.1, 0.4], [1.5, 0.4]].map(([x, z]) => {
        home(); player(x, z); 
        const pick = pickAt(at());
        return pick && pick.prop.name;
      });
      const grab = () => {
        home(); player(0.1, 0.4); 
        const c = at(); return take(prop, { x: c.x, y: c.y - 0.08, z: c.z });
      };
      const hold = grab();
      out.grip = [hold.local.x, hold.local.y, hold.local.z];
      step(60); out.touched = { ...state(), held: !!t.holdForProp(prop) };
      drop(); step(60); out.letGo = state();

      // 2. Off by the hand going away; hangs below it; not drawn straight back.
      grab(); step(20); l.pitch = -0.3; l.yaw += 1.4; step(150); out.off = { ...state(), held: !!t.holdForProp(prop) };
      const hangs = []; step(60, () => hangs.push(up())); out.swing = Math.min(...hangs);
      const target = t.computeHandTarget(t.holdForProp(prop)), h1 = handle();
      out.inHand = Math.hypot(target.x - h1.x, target.y - h1.y, target.z - h1.z);
      // Turned by the rotate gesture.
      const q0 = prop.body.rotation(), y0 = Math.atan2(q0.y, q0.w) * 2, held = t.holdForProp(prop);
      while (held.clutchMode !== 'rotate') t.cycleClutchMode(held); t.beginClutch(held); for (let i = 0; i < 20; i++) { t.applyClutchDrag(12, 0, held); step(1); } step(20);
      const q1 = prop.body.rotation(); out.turned = Math.abs(Math.atan2(Math.sin(Math.atan2(q1.y, q1.w) * 2 - y0), Math.cos(Math.atan2(q1.y, q1.w) * 2 - y0)));
      t.endClutch(held);
      // 3. Brought near, the magnet does the rest, from a hand 25 cm off.
      const aim = (dy, dz) => lookAt(HOOK.x, HOOK.y + dy, HOOK.z + dz);
      aim(-0.2, 0.15); step(150); out.back = { ...state(), held: !!t.holdForProp(prop) };
      drop(); step(400); out.hung = state();   // it swings for a while
      // Beside the hook but let go of: it falls.
      grab(); step(5); l.yaw += 1.4; step(100); drop(); step(120); out.dropped = state();
      place(prop, HOOK.x, HOOK.y - m.cfg.spot.y - 0.1, HOOK.z); step(90); out.unheldNear = state();

      // 4. Nothing but the hand takes it down.
      home();
      const crate = t.props.find((p) => p.name === 'crate'), was = crate.body.translation(), back = { x: was.x, y: was.y, z: was.z };
      let far = 0, tip = 1;
      for (const v of [9, -9]) {
        place(crate, HOOK.x, 3.3, HOOK.z - Math.sign(v) * 1.2, { x: 0, y: 1, z: v });
        step(90, () => { far = Math.max(far, hookGap()); tip = Math.min(tip, up()); });
      }
      place(crate, back.x, back.y, back.z);
      step(600); out.hit = { ...state(), far, tip };
      grab(); t.throwHeld({ strength: 1 }, t.holdForProp(prop)); step(5); out.thrown = { ...state(), held: !!t.holdForProp(prop) };
      step(240); out.afterThrow = state();

      // 5. Swings with the boat, and settles.
      home(); t.setSeaCalm(false);
      let lo = 9, hi = -9, sea = 0;
      step(1200, () => { const h = at(), k = handle(); lo = Math.min(lo, h.x - k.x); hi = Math.max(hi, h.x - k.x); sea = Math.max(sea, hookGap()); });
      out.sea = { sway: hi - lo, gap: sea, on: m.connected };
      t.setSeaCalm(true); step(60);

      // 6. Stands on the table and floor; survives hard throws lit and inside.
      const stand = (x, y, z) => { home(); grab(); l.yaw += 1.4; step(60); drop(); place(prop, x, y + 0.13, z); step(240); return state(); };
      out.table = stand(1.0, FLOOR + 0.75, 0.6); out.floor = stand(-0.2, FLOOR, 0);
      out.hard = [[9, 2, 0], [-9, 0, 3], [0, -9, 0], [0, 3, -9]].map(([x, y, z]) => { place(prop, 0, 2.4, -0.6, { x, y, z }); step(300); return state(); });

      // 7. Overboard: out, sinks, back on its hook, dark.
      place(prop, 6, 1, 0); let wet = null;
      step(400, () => { if (!wet && prop.inWater) wet = { lit: lamp.lit }; });
      out.wet = wet; out.returned = state();

      // 8. Where the light reaches. Lit minus unlit brightness at a point, seen by the real renderer.
      home(); others.forEach((p, i) => { place(p, -1.4 + i * 0.4, 2.2, 7.5); }); step(200);
      const rt = S.rt, u = S.lampUniforms, R = S.renderer;
      function draw(bodyAt) {
        window.game.drawing = false; step(); window.game.drawing = true;   // then the shadow is drawn by hand: every side of it at once, and with the body where the case wants it
        if (bodyAt === 'round the flame') S.playerFigure.position.copy(prop.group.position).sub(t.player.figure.pose.limbs.chest.at).y -= 0.12;
        else if (bodyAt) { S.playerFigure.position.x = bodyAt[0]; S.playerFigure.position.z = bodyAt[1]; }
        for (let i = 0; i < 6; i++) t.renderShadowMap();
      }
      function seen(x, y, z, from, bodyAt) {
        player(from[0], from[1]); lookAt(x, y, z); draw(bodyAt);
        const shot = () => {
          R.setRenderTarget(rt); R.render(S.scene, S.camera);
          const px = new Uint8Array(4 * 64); R.readRenderTargetPixels(rt, rt.width / 2 - 4, rt.height / 2 - 4, 8, 8, px); R.setRenderTarget(null);
          let sum = 0; for (let i = 0; i < 64; i++) sum += px[i * 4]; return sum / 64;
        };
        const on = shot(), keep = u.uLampColor.value.clone(); u.uLampColor.value.set(0, 0, 0);
        const off = shot(); u.uLampColor.value.copy(keep); window.game.drawing = false; return on - off;
      }
      out.light = {
        table: seen(0.6, FLOOR + 0.75, 0.1, [0.0, 1.6]), underLamp: seen(0.8, FLOOR + 0.75, 0.4, [0.0, 1.6]),
        ceiling: seen(0.4, 3.65, 0.4, [-0.4, -0.6]), floor: seen(0.1, FLOOR, 0.4, [0, -1.0]),
        underTable: seen(0.72, FLOOR, 0.05, [-0.2, -0.3])
      };
      const spot = [2.04, 1.9, 0.4, [1.5, 2.0]];
      out.ownShadow = [seen(...spot), seen(...spot, [1.45, 0.3])];
      out.inside = seen(...spot, 'round the flame');   // the chest lets it out, or the room would go black
      out.quality = [0, 1, 2, 3, 4].map((q) => { S.shadowQuality = q; u.uShadowTaps.value = q ? 4 : 8; return seen(0.6, FLOOR + 0.75, 0.1, [0.0, 1.6]); });
      S.shadowQuality = 0; u.uShadowTaps.value = 8;
      grab(); l.yaw += 1.4; step(60); drop();
      const from = (x, y, z) => { place(prop, x, y, z); step(2); };
      from(-0.6, 2.4, 0.3);
      out.light.pastCasing = seen(-0.1, FLOOR, 1.6, [0, 2.6]); out.light.behindCasing = seen(-1.2, FLOOR, 1.7, [-0.6, 2.8]);
      from(2.5, 2.4, -0.2); out.light.deck = seen(2.5, 1.68, 0.1, [2.6, 1.3]);
      from(1.85, 2.4, -0.2); out.light.behindWall = seen(2.5, 1.68, 0.1, [2.6, 1.3]);
      return out;
    });
    console.log(JSON.stringify(r));
    const say = JSON.stringify;
    assert.ok(r.rest.on && r.rest.lit && r.rest.up > 0.999 && r.rest.gap < 0.01, `hangs ${say(r.rest)}`);
    assert.deepEqual(r.cabin, ['lantern', 'lantern'], 'reachable from both sides of the table');
    assert.deepEqual(r.grip, [0, 0.18, 0], 'taken by the handle');
    console.log('[PASS] Hangs lit from its hook, in reach, and is taken by the handle');
    assert.ok(r.touched.on && r.touched.held && r.letGo.on, `touching it does not take it down ${say([r.touched, r.letGo])}`);
    assert.ok(!r.off.on && r.off.held && r.off.gap > 0.4, `hand takes it away ${say(r.off)}`);
    assert.ok(r.swing > 0.985 && r.inHand < 0.08, `hangs quietly below the hand ${say([r.swing, r.inHand])}`);
    assert.ok(r.turned > 0.4, `rotate gesture turns it ${r.turned}`);
    console.log('[PASS] The hand takes it off; it hangs below the hand and turns');
    assert.ok(r.back.on && r.back.held && r.hung.on && r.hung.gap < 0.01 && r.hung.up > 0.98, `drawn back ${say([r.back, r.hung])}`);
    assert.ok(!r.dropped.on && r.dropped.lit && r.dropped.y < 2.4, `drops ${say(r.dropped)}`);
    assert.ok(!r.unheldNear.on && r.unheldNear.y < 2.4, 'the magnet works only from the hand');
    console.log('[PASS] Brought near the hook in the hand it hangs up; let go of anywhere else it falls');
    assert.ok(r.hit.on && r.hit.far < 0.12 && r.hit.tip < 0.95 && r.hit.up > 0.99, `hit by a crate ${say(r.hit)}`);
    assert.ok(!r.thrown.on && !r.thrown.held && !r.afterThrow.on && r.afterThrow.lit, `thrown off the hook ${say([r.thrown, r.afterThrow])}`);
    console.log('[PASS] A thrown crate swings it but never knocks it off; the hand can throw it');
    assert.ok(r.sea.on && r.sea.gap < 0.02 && r.sea.sway > 0.005 && r.sea.sway < 0.2, `sways ${say(r.sea)}`);
    console.log(`[PASS] Sways with the boat (${(r.sea.sway * 100).toFixed(1)} cm)`);
    for (const k of ['table', 'floor']) assert.ok(r[k].up > 0.999 && r[k].lit, `stands on the ${k} ${say(r[k])}`);
    for (const h of r.hard) assert.ok(h.lit && Math.abs(h.x) < 2.04 && h.z > -2.83 && h.z < 3.73 && h.y > 1.33 && h.y < 3.65, `stays in ${say(h)}`);
    console.log('[PASS] Stands on table and floor; hard throws leave it lit and inside');
    assert.ok(r.wet && !r.wet.lit && r.returned.on && !r.returned.lit, `overboard ${say([r.wet, r.returned])}`);
    console.log('[PASS] Goes out overboard and comes back to its hook dark');
    const L = r.light;
    for (const k of ['table', 'ceiling', 'floor', 'pastCasing', 'deck']) assert.ok(L[k] > 8, `${k} lit ${say(L)}`);
    for (const k of ['underLamp', 'underTable', 'behindCasing', 'behindWall']) assert.ok(L[k] < 1, `${k} dark ${say(L)}`);
    assert.ok(r.ownShadow[0] > 5 && r.ownShadow[1] < 1, `own shadow ${say(r.ownShadow)}`);
    assert.ok(r.inside > 5, `a flame inside the holder still lights the room ${r.inside}`);
    assert.ok(r.quality.every((v) => v > 8), `every quality level ${say(r.quality)}`);
    console.log('[PASS] Light is blocked by table, casing, walls and the player');

    assert.deepEqual(errors, []);
    console.log('\nALL LANTERN CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
