/**
 * Automated Playwright regression suite for the cabin chair and the "dragged" hold
 * class: it stands still, slides upright in one hand, climbs and descends the
 * companionway, stands up when grabbed lying down, turns but never tips on the
 * floor, lifts for a raised hand but not a slow look up, and is shoved along upright by
 * walking into it; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builtHtmlPath = path.join(repoRoot, 'index.html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const filePath = path.join(rootDir, safePath === '/' ? 'index.html' : safePath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function launchBrowser() {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-gpu-sandbox',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  });
}

async function run() {
  assert.ok(fs.existsSync(builtHtmlPath), 'index.html missing — run npm run build first');
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();

  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/index.html?test=1`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(
      () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
      null,
      { timeout: 15000 }
    );
    await page.waitForTimeout(100);

    const r = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      const DECK = 1.68, FLOOR = 1.33, HALF = 0.525;
      const door = t.constrained.find((c) => c.name === 'cabin door');
      const prop = (n) => t.props.find((p) => p.name === n);
      const chair = prop('chair'), wrench = prop('wrench'), crate = prop('crate'), bucket = prop('bucket');
      t.startPlay(false);
      t.setSeaCalm(true);

      const key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k }));
      function setDoor(th) {
        door.body.setRotation({ x: 0, y: -Math.sin(th / 2), z: 0, w: Math.cos(th / 2) }, true);
        door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        door.latchEngaged = th < 0.1;
        door.openDetent = th > 1.6;
      }
      function setPlayer(x, z, yaw = 0, pitch = 0) {
        Object.assign(t.player, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
        t.updatePlayer(0);
      }
      function place(p, x, y, z, v = { x: 0, y: 0, z: 0 }) {
        p.body.setTranslation({ x, y, z }, true);
        p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        p.body.setLinvel(v, true);
        p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      function step(n, each) {
        for (let i = 0; i < n; i++) {
          const px = t.player.x, pz = t.player.z;
          t.updatePlayer(dt);
          t.updateHandDepth(dt);
          t.stepPhysics(dt, px, pz);
          if (each) each(i);
        }
      }
      function walk(n, yaw) {
        let last = t.playerFeetY(), maxStep = 0, reversals = 0, dir = 0;
        t.player.yaw = yaw;
        key('w', true);
        step(n, () => {
          const y = t.playerFeetY(), d = y - last;
          maxStep = Math.max(maxStep, Math.abs(d));
          if (Math.abs(d) > 1e-5) { if (dir && Math.sign(d) !== dir) reversals++; dir = Math.sign(d); }
          last = y;
        });
        key('w', false);
        return { x: t.player.x, z: t.player.z, feet: last, maxStep, reversals };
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
        const e = t.eyePos();
        t.player.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z));
        t.player.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
        t.grabProp({ prop: chair, point: p, dist: p.distanceTo(e) }, 'mouse');
        step(20);
      }
      function letGo() { t.releaseGrab(true); step(60); }
      const out = {};
      place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5);
      setDoor(1.84);

      // 1. Stands where it starts.
      setPlayer(-0.2, 2.6); step(120);
      const c0 = { ...at() }, s0 = chair.spawn;
      out.stand = { moved: Math.hypot(c0.x - s0.x, c0.y - s0.y, c0.z - s0.z), tilt: tilt() };

      // 2. Pulled backwards by the top rail, looking level: stays down and upright.
      const track = () => { const r = { tilt: 0, top: 0, n: 0 }; return [r, () => {
        r.tilt = Math.max(r.tilt, tilt()); r.top = Math.max(r.top, at().y - HALF - FLOOR); r.n++; }]; };
      place(chair, 0.2, FLOOR + HALF, 0.0); setPlayer(0.2, -1.0, Math.PI); step(30);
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
        place(chair, 0, FLOOR + HALF, -0.6); setPlayer(0, -1.6, Math.PI); step(30);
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
        setPlayer(0, 0.5); step(120);
        const lying = tilt();
        grab(0, 0.5, 0);
        const mid = tilt();
        step(60);
        const res = { lying, mid, tilt: tilt(), up: at().y - HALF - FLOOR, held: held() };
        letGo();
        return { ...res, rest: tilt() };
      });

      // 6. Out through the door: pushed up the steps, then pulled back down them.
      place(chair, -0.93, FLOOR + HALF, 2.55); setPlayer(-0.55, 1.6, Math.PI);
      step(30); grab(0, 1.0, -0.2);
      setPlayer(-0.93, 1.75, Math.PI); t.player.pitch = -0.45; step(30);   // well below where a high hand lifts it
      const steps = (frames, k) => { const r = { tilt: 0, heldFor: 0 }; const p0 = at().z; key(k, true);
        step(frames, () => { r.tilt = Math.max(r.tilt, tilt()); if (held()) r.heldFor++;}); key(k, false);
        return { ...r, frames, from: p0, z: at().z, feet: at().y - HALF, player: t.player.z }; };
      out.up = steps(195, 'w');   // slower on the companionway, a step per tread
      out.down = steps(240, 's');
      if (held()) letGo();

      // 7. Walking into it shoves it along upright.
      place(chair, 0.1, FLOOR + HALF, 0.6); setPlayer(0.1, 2.2, 0); step(30);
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

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL CHAIR CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
