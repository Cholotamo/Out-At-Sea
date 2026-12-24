/**
 * Automated Playwright regression suite for special interactions (magnets):
 * the chair is drawn under the shut cabin door's handle only from the hand,
 * keeps the door shut by friction, survives rolling seas and a brush past, and
 * comes away when dragged, shoved or knocked hard enough; against the built
 * ./index.html?test=1.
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
      place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5);
      setDoor(1.84);

      const m = t.magnets[0];
      const ang = () => t.jointAngle(door);
      const state = () => ({ on: m.connected, tilt: tilt(), x: at().x, z: at().z, feet: chair.colliders[2].friction() });
      const clear = () => {
        t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
        place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5); setDoor(0);
      };
      // Drag it up to the door the way a player does.
      const bring = (x, yaw = 0, theta = 0) => {
        clear(); setDoor(theta);
        place(chair, x, DECK + HALF, 5.4);
        chair.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
        setPlayer(x, 6.4, 0); step(30); grab(0, 0.95, -0.2);
        t.player.yaw = 0; t.player.pitch = -0.5;
        key('w', true); step(50); key('w', false); step(100);
      };
      const wedge = () => { bring(-0.8); t.releaseGrab(false); step(40); };
      const walkAt = (x, z, yaw, n) => { setPlayer(x, z, yaw); step(30); key('w', true); step(n); key('w', false); step(60); };
      const out = {};

      // 1. Forgiving to line up; stays after letting go; feet grip only while connected.
      out.offsets = [-1.1, -0.93, -0.68].map((x) => { bring(x); return m.connected; });
      out.restFriction = chair.colliderFriction;
      wedge(); out.wedged = state();

      // 2. Not with the door open, not back to front, and never without the hand.
      bring(-0.8, 0, 1.84); out.openDoor = m.connected;
      bring(-0.8, Math.PI); out.backward = m.connected;
      clear(); setPlayer(1.5, 7.5); place(chair, -0.94, DECK + HALF + 0.02, 4.42); step(60); out.loose = m.connected;

      // 3. The door: pulled, flung and shouldered from inside.
      wedge(); let most = 0; const watch = () => { most = Math.max(most, ang()); };
      setPlayer(-1.9, 4.9);
      const e = t.eyePos(), p = e.clone().set(-0.6, 2.59, 4.0);
      t.player.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z)); t.player.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
      t.grabProp({ prop: door, point: p, dist: p.distanceTo(e) }, 'mouse');
      out.doorHeld = t.holdsForProp(door).length;
      step(10, watch); t.player.yaw += Math.PI; key('w', true); step(40, watch); key('w', false);
      if (t.holdsForProp(door).length) t.throwHeld({ strength: 1 });
      step(90, watch);
      setPlayer(-0.93, 3.0, Math.PI); key('w', true); step(180, watch); key('w', false);
      out.door = { most, ...state() };

      // 4. Rolling sea, brushing past, small knocks: still wedged.
      wedge(); t.setSeaCalm(false); setPlayer(1.5, 7.5); step(1200); t.setSeaCalm(true); out.sea = state();
      wedge(); walkAt(-2.1, 5.0, 0, 60); out.brush = state();
      const kick = (x, y, z) => { wedge(); setPlayer(1.5, 7.5); chair.body.applyImpulse({ x, y, z }, true); step(120); return state(); };
      out.nudge = kick(0, 0, 5);

      // 5. Enough force on the chair parts them.
      out.knock = kick(0, 0, 18);
      wedge(); walkAt(-2.1, 4.6, -Math.PI / 2, 100); out.shove = state();
      wedge(); setPlayer(1.5, 7.5); place(crate, -2.0, 2.3, 4.5, { x: 7, y: 1, z: 0 }); step(120); out.crate = state();
      wedge(); setPlayer(-0.8, 5.6, 0); grab(0, 0.95, -0.2); key('s', true); step(60); key('s', false); step(40);
      out.away = { ...state(), held: held(), door: ang() };
      return out;
    });

    const say = (o) => JSON.stringify(o);
    assert.deepEqual(r.offsets, [true, true, true], 'connects across the width of the door');
    assert.ok(r.wedged.on && r.wedged.tilt > 0.5 && r.wedged.tilt < 0.7, `leans under the handle ${say(r.wedged)}`);
    assert.ok(r.wedged.feet > r.restFriction + 0.3, `feet grip while wedged ${say(r.wedged)}`);
    console.log('[PASS] Chair is drawn under the door handle and stays after letting go');
    assert.deepEqual([r.openDoor, r.backward, r.loose], [false, false, false], 'needs a shut door, its back to it, and a hand');
    console.log('[PASS] No connection with the door open, back to front, or by itself');
    assert.equal(r.doorHeld, 1);
    assert.ok(r.door.most < 0.03 && r.door.on, `door stays shut ${say(r.door)}`);
    console.log(`[PASS] Pulling, flinging and shouldering the door only rattles it (max ${(r.door.most * 57.3).toFixed(2)} deg)`);
    assert.ok(r.sea.on && r.brush.on && r.nudge.on, `holds ${say([r.sea, r.brush, r.nudge])}`);
    console.log('[PASS] Rolling sea, a brush past and a nudge leave it wedged');
    for (const k of ['knock', 'shove', 'crate', 'away']) {
      assert.ok(!r[k].on && Math.abs(r[k].feet - r.restFriction) < 1e-3, `${k} parts them ${say(r[k])}`);
    }
    assert.ok(r.away.held === 1 && r.away.tilt < 0.05 && r.away.z > 5 && r.away.door < 0.02, `dragged clear and upright ${say(r.away)}`);
    console.log('[PASS] A hard knock, a steady shove, a thrown crate or dragging it away parts them');

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL MAGNET CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
