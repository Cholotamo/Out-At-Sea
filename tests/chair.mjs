/**
 * Automated Playwright regression suite for the cabin chair and the "dragged" hold
 * class: it stands still, slides upright in one hand, climbs and descends the
 * companionway, stands up when grabbed lying down, turns but never tips on the
 * floor, lifts for a raised hand but not a slow look up, and is shoved along upright by
 * walking into it; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

async function run() {
  const browser = await launchBrowser();
  try {
    const { page, errors } = await openGame(browser);
    const r = await page.evaluate(() => {
      const { t, FLOOR, DECK, prop, fixture, step, key, place, stand, take } = window.game, HALF = 0.525;
      const door = fixture('cabin door'), chair = prop('chair'), wrench = prop('wrench'), crate = prop('crate'), bucket = prop('bucket');
      function setDoor(th) {
        door.body.setRotation({ x: 0, y: -Math.sin(th / 2), z: 0, w: Math.cos(th / 2) }, true);
        door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        door.latchEngaged = th < 0.1;
        door.openDetent = th > 1.6;
      }
      const at = () => chair.body.translation();
      const tilt = () => {
        const q = chair.body.rotation();
        return Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z)));
      };
      const heading = () => { const q = chair.body.rotation(); return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)); };
      const held = () => t.holdsForProp(chair).length;
      // Take hold of a point given in the chair's own space (y above its feet).
      function grab(x, y, z) {
        const q = chair.body.rotation(), c = at();
        const p = t.eyePos().clone().set(x, y - HALF, z).applyQuaternion({ x: q.x, y: q.y, z: q.z, w: q.w });
        p.x += c.x; p.y += c.y; p.z += c.z;
        take(chair, p);
        step(20);
      }
      function letGo() { t.releaseGrab(true); step(60); }
      const out = {};
      place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5);
      setDoor(1.84);

      // 1. Stands where it starts.
      stand(-0.2, 2.6); step(120);
      const c0 = { ...at() }, s0 = chair.spawn;
      out.stand = { moved: Math.hypot(c0.x - s0.x, c0.y - s0.y, c0.z - s0.z), tilt: tilt() };

      // 2. Pulled backwards by the top rail, looking level: stays down and upright.
      const track = () => { const r = { tilt: 0, top: 0, n: 0 }; return [r, () => {
        r.tilt = Math.max(r.tilt, tilt()); r.top = Math.max(r.top, at().y - HALF - FLOOR); r.n++; }]; };
      place(chair, 0.2, FLOOR + HALF, 0.0); stand(0.2, -1.0, Math.PI); step(30);
      grab(0, 1.0, -0.2);
      out.hands = held();
      const down = t.player.pitch;
      step(60, (i) => { t.player.pitch = down * (1 - i / 59); });
      let [a, ta] = track();
      const z0 = at().z;
      key('s', true); step(80, ta); key('s', false); step(20, ta);
      out.pull = { ...a, dz: at().z - z0, held: held(), walked: t.player.z + 1 };
      // ...and pushed ahead, then swung round with a turn.
      let [b, tb] = track();
      const z1 = at().z;
      key('w', true); step(120, tb); key('w', false); step(20, tb);
      out.push = { ...b, dz: at().z - z1, held: held() };
      let [c, tc] = track();
      const h0 = heading();
      step(60, (i) => { t.player.yaw += (Math.PI / 2) / 60; tc(); }); step(60, tc);
      out.turn = { ...c, d: Math.atan2(Math.sin(heading() - h0), Math.cos(heading() - h0)), held: held() };

      // 3. Rotate clutch on the floor: sideways turns it, up and down does nothing.
      const fresh = () => {   // back to open floor, held by the top rail
        if (held()) letGo();
        place(chair, 0, FLOOR + HALF, -0.6); stand(0, -1.6, Math.PI); step(30);
        grab(0, 1.0, -0.2);
      };
      fresh();
      let [d, td] = track();
      const h1 = heading();
      while (t.getHeld().clutchMode !== 'rotate') t.cycleClutchMode(t.getHeld()); t.beginClutch(); step(40, () => { t.applyClutchDrag(4, 6, 'desktop'); td(); }); t.endClutch(); step(40, td);
      out.rotate = { ...d, d: Math.atan2(Math.sin(heading() - h1), Math.cos(heading() - h1)), held: held() };

      // 4. Hand well up lifts it, lowering sets it back, and it cannot be thrown off the floor.
      fresh();
      out.throwOnFloor = t.throwHeld({ strength: 1 });
      // Slowly up to level keeps it down; quickly to the same height lifts; so does an upward wipe.
      const p0 = t.player.pitch;
      step(180, (i) => { t.player.pitch = p0 * (1 - i / 179); });
      out.slowLook = at().y - HALF - FLOOR;
      fresh();
      step(60, (i) => { t.player.pitch = p0 * (1 - 0.85 * Math.min(1, i / 15)); });
      out.quickRaise = { up: at().y - HALF - FLOOR, held: held() };
      fresh();
      while (t.getHeld().clutchMode !== 'window') t.cycleClutchMode(t.getHeld()); t.beginClutch(); step(60, () => t.applyClutchDrag(0, -5, 'desktop')); t.endClutch();
      out.wipe = { up: at().y - HALF - FLOOR, held: held() };
      fresh();
      t.player.pitch = 0.12; step(80);
      out.lift = { up: at().y - HALF - FLOOR, held: held() };
      t.player.pitch = -0.6; step(120);
      out.setDown = { up: at().y - HALF - FLOOR, tilt: tilt(), held: held() };
      letGo();
      out.after = { up: at().y - HALF - FLOOR, tilt: tilt() };

      // 5. Lying on any side, or upside down: a grab stands it up.
      out.right = [[1, 0, 0, 1], [-1, 0, 0, 1], [0, 0, 1, 1], [0, 0, -1, 1], [1, 0, 0, 0]].map(([x, y, z, w]) => {
        place(chair, 0, FLOOR + 0.6, -0.8);
        const n = Math.hypot(x, y, z, w);
        chair.body.setRotation({ x: x / n, y: y / n, z: z / n, w: w / n }, true);
        stand(0, 0.5); step(120);
        const lying = tilt();
        grab(0, 0.5, 0);
        const mid = tilt();
        step(60);
        const res = { lying, mid, tilt: tilt(), up: at().y - HALF - FLOOR, held: held() };
        letGo();
        return { ...res, rest: tilt() };
      });

      // 6. Out through the door: pushed up the steps, then pulled back down them.
      place(chair, -0.93, FLOOR + HALF, 2.55); stand(-0.55, 1.6, Math.PI);
      step(30); grab(0, 1.0, -0.2);
      stand(-0.93, 1.75, Math.PI, -0.45); step(30);   // well below where a high hand lifts it
      const steps = (frames, k) => { const r = { tilt: 0, heldFor: 0 }; const p0 = at().z; key(k, true);
        step(frames, () => { r.tilt = Math.max(r.tilt, tilt()); if (held()) r.heldFor++;}); key(k, false);
        return { ...r, frames, from: p0, z: at().z, feet: at().y - HALF, player: t.player.z }; };
      out.up = steps(195, 'w');   // slower on the companionway, a step per tread
      out.down = steps(240, 's');
      if (held()) letGo();

      // 7. Walking into it shoves it along upright.
      place(chair, 0.1, FLOOR + HALF, 0.6); stand(0.1, 2.2, 0); step(30);
      let [e, te] = track();
      const z2 = at().z;
      key('w', true); step(130, te); key('w', false); step(30, te);
      out.shove = { ...e, dz: z2 - at().z };

      // 8. A rolling sea does not unsettle it in the hand.
      fresh();
      t.setSeaCalm(false);
      let [f, tf] = track();
      step(240, tf);
      out.sea = { held: held(), tilt: f.tilt };
      t.setSeaCalm(true);
      return out;
    });

    const DECK = 1.68;
    const say = (o) => JSON.stringify(o);
    assert.ok(r.stand.moved < 0.02 && r.stand.tilt < 0.01, `stands still ${say(r.stand)}`);
    assert.equal(r.hands, 1, 'one hand takes it');
    for (const [name, m] of [['pull', r.pull], ['push', r.push], ['turn', r.turn], ['rotate', r.rotate]]) {
      assert.ok(m.held === 1 && m.tilt < 0.1 && m.top < 0.03, `${name}: stays held, down and upright ${say(m)}`);
    }
    assert.ok(r.pull.dz < -1.2 && r.push.dz > 2, `follows the player ${say([r.pull, r.push])}`);
    assert.ok(Math.abs(r.turn.d - Math.PI / 2) < 0.25, `swings round with you ${say(r.turn)}`);
    assert.ok(r.rotate.d > 0.4 && r.rotate.d < 1, `clutch turns it ${say(r.rotate)}`);
    console.log('[PASS] Chair slides upright, swings round with you and turns without tipping');
    assert.equal(r.throwOnFloor, false, 'no throw off the floor');
    assert.ok(r.slowLook < 0.02, `a slow look up keeps it down (${r.slowLook})`);
    assert.ok(r.quickRaise.held === 1 && r.quickRaise.up > 0.2, `a quick raise lifts it ${say(r.quickRaise)}`);
    assert.ok(r.wipe.held === 1 && r.wipe.up > 0.2, `an upward wipe lifts it ${say(r.wipe)}`);
    assert.ok(r.lift.held === 1 && r.lift.up > 0.4, `raised hand lifts it ${say(r.lift)}`);
    assert.ok(r.setDown.held === 1 && Math.abs(r.setDown.up) < 0.01 && r.setDown.tilt < 0.02, `lowered hand sets it down ${say(r.setDown)}`);
    assert.ok(Math.abs(r.after.up) < 0.01 && r.after.tilt < 0.02, `stands after letting go ${say(r.after)}`);
    console.log('[PASS] A quick raise, a wipe or a high hand lifts it, a slow look does not, and lowering sets it back down');
    for (const q of r.right) {
      assert.ok(q.lying > 1.2 && q.mid > 0.02 && q.tilt < 0.02 && q.rest < 0.02 && Math.abs(q.up) < 0.01 && q.held === 1, `stands up when grabbed ${say(q)}`);
    }
    console.log('[PASS] Grabbing a fallen chair stands it up from every side');
    assert.ok(r.up.heldFor === r.up.frames && r.up.z > 5 && Math.abs(r.up.feet - DECK) < 0.02 && r.up.tilt < 0.35, `up the steps ${say(r.up)}`);
    assert.ok(r.down.heldFor === r.down.frames && r.down.z < 3.1 && r.down.feet < 1.46 && r.down.tilt < 0.35, `down the steps ${say(r.down)}`);
    console.log('[PASS] Dragged up the companionway and back down it');
    assert.ok(r.shove.dz > 1 && r.shove.tilt < 0.05, `walking shoves it upright ${say(r.shove)}`);
    assert.ok(r.sea.held === 1 && r.sea.tilt < 0.1, `steady in a rolling sea ${say(r.sea)}`);
    console.log('[PASS] Shoved along upright, and steady in a rolling sea');

    assert.deepEqual(errors, []);
    console.log('\nALL CHAIR CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
