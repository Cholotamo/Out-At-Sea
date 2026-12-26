/**
 * Automated Playwright suite for the small loose props in the cabin, the mug and
 * the can: they rest where they start and can be reached there, the mug is held
 * level by its handle, both carry, turn and pocket without buzzing, the can
 * rolls, and hard throws stay inside; against the built ./index.html?test=1.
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
      const t = window.__littleTugTest, dt = 1 / 60, FLOOR = 1.33, out = {};
      const prop = (n) => t.props.find((p) => p.name === n);
      const mug = prop('mug'), can = prop('can');
      t.startPlay(false);
      t.setSeaCalm(true);
      function setPlayer(x, z, yaw = 0, pitch = 0) {
        Object.assign(t.player, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
        t.updatePlayer(0);
      }
      function place(p, x, y, z, q = { x: 0, y: 0, z: 0, w: 1 }, v = { x: 0, y: 0, z: 0 }) {
        p.body.setTranslation({ x, y, z }, true); p.body.setRotation(q, true);
        p.body.setLinvel(v, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      function step(n, each) {
        for (let i = 0; i < n; i++) {
          const px = t.player.x, pz = t.player.z;
          t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, px, pz);
          if (each) each(i);
        }
      }
      const pos = (p) => ({ ...p.body.translation() });
      const up = (p) => { const q = p.body.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };
      const spin = (p) => { const w = p.body.angvel(); return Math.hypot(w.x, w.y, w.z); };
      function lookAt(p) {
        const e = t.eyePos(), q = p.body.translation(), dx = q.x - e.x, dz = q.z - e.z;
        t.player.yaw = Math.atan2(-dx, -dz);
        t.player.pitch = Math.atan2(q.y - e.y, Math.hypot(dx, dz));
        t.syncCameraAndShadow(); t.camera.updateMatrixWorld();
      }
      function take(p, side) { lookAt(p); const hit = t.pickProp(0, 0); if (hit) t.grabProp(hit, 'mouse', side); return hit && hit.prop.name; }

      // 1. At rest where they start, and within reach there.
      const m0 = pos(mug), c0 = pos(can);
      step(120);
      out.rest = [[mug, m0], [can, c0]].map(([p, a]) => { const b = pos(p); return { n: p.name, up: up(p), moved: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) }; });
      setPlayer(-1.1, 2.7); lookAt(can); out.canReach = (t.pickProp(0, 0) || { prop: {} }).prop.name;

      // 2. Each in the hand: still, turning on the spot, then through the rotate gesture.
      out.held = [[mug, 0.1, 0.25], [can, -1.1, 2.7]].map(([p, x, z]) => {
        setPlayer(x, z);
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
    // Pocketing runs on the clock, so let it finish.
    await page.waitForTimeout(700);
    const s = await page.evaluate(() => {
      const t = window.__littleTugTest, out = { pockets: t.getPockets() };
      for (const side of [-1, 1]) if (t.getPockets()[side]) t.retrievePocket(side);
      return out;
    });
    await page.waitForTimeout(900);
    const u = await page.evaluate(() => {
      const t = window.__littleTugTest, dt = 1 / 60, out = {};
      const mug = t.props.find((p) => p.name === 'mug'), can = t.props.find((p) => p.name === 'can');
      out.back = [mug, can].map((p) => !!t.holdForProp(p));
      for (const p of [mug, can]) if (t.holdForProp(p)) t.releaseGrab(false, t.holdForProp(p));
      const step = (n, each) => { for (let i = 0; i < n; i++) { t.stepPhysics(dt, t.player.x, t.player.z); if (each) each(); } };
      const flat = { x: 0, y: 0, z: 0, w: 1 }, side = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, zero = { x: 0, y: 0, z: 0 };
      function place(p, x, y, z, q, v) {
        p.body.setTranslation({ x, y, z }, true); p.body.setRotation(q, true);
        p.body.setLinvel(v, true); p.body.setAngvel(zero, true);
      }
      Object.assign(t.player, { x: 0, z: 6 });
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
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL SMALL PROP CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
