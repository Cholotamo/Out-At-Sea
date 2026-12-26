/**
 * Automated Playwright suite for the pillow: it lies flat on the bunk, hangs
 * limp from the exact spot it is held by, springs back flat when dropped, thumps
 * like bedding, stays inside when thrown hard, floats and returns from the sea,
 * and takes a new weight and limpness while running; against the built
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
      const t = window.__littleTugTest, dt = 1 / 60, out = {};
      const prop = (n) => t.props.find((p) => p.name === n);
      const pillow = prop('pillow'), l = t.player;
      t.startPlay(false);
      t.setSeaCalm(true);
      const step = (n, each) => {
        for (let i = 0; i < n; i++) {
          t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, l.x, l.z); t.syncPropMeshes();
          if (each) each();
        }
      };
      const up = (b) => { const q = b.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };
      const bends = () => pillow.hinges.map((h, i) => {
        const a = pillow.pieces[i].body.rotation(), b = pillow.pieces[i + 1].body.rotation();
        return 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * 180 / Math.PI;
      });
      const spin = () => Math.max(...pillow.pieces.map((p) => { const w = p.body.angvel(); return Math.hypot(w.x, w.y, w.z); }));
      const ys = () => pillow.pieces.map((p) => p.body.translation().y);
      const heldSpot = () => {
        const h = t.getHeld(), q = pillow.body.rotation(), p = pillow.body.translation();
        return h.local.clone().applyQuaternion(t.camera.quaternion.clone().set(q.x, q.y, q.z, q.w)).add(p);
      };
      const zero = { x: 0, y: 0, z: 0 };
      function lay(x, y, z, v = zero) {
        for (const p of pillow.pieces) {
          p.body.setTranslation({ x: x + p.x, y, z }, true); p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
          p.body.setLinvel(v, true); p.body.setAngvel(zero, true);
        }
        step(1);
      }

      // 1. At rest on the bunk.
      const a0 = { ...pillow.body.translation() };
      step(120);
      const a1 = pillow.body.translation();
      out.rest = { moved: Math.hypot(a0.x - a1.x, a0.y - a1.y, a0.z - a1.z), up: pillow.pieces.map((p) => up(p.body)), y: a1.y };

      // 2. Held by an end, by the middle and by a corner, on open deck.
      function hold(tap) {
        Object.assign(l, { x: 0, z: 6.5, yaw: 0, pitch: -0.1, vx: 0, vz: 0 });
        t.updatePlayer(0); t.syncCameraAndShadow();
        const e = t.eyePos();
        lay(0, e.y - 0.2, e.z - 0.8);
        t.grabProp({ prop: pillow, point: e.clone().set(tap[0], e.y - 0.2 + tap[1], e.z - 0.8 + tap[2]), dist: 0.8 }, 'mouse', 1);
        const o = { piece: pillow.pieces.findIndex((p) => p.body === pillow.body) };
        step(150); o.bend = bends(); o.ys = ys().map((y) => y - pillow.body.translation().y); o.still = spin();
        o.gap = heldSpot().distanceTo(t.computeHandTarget(t.getHeld()));
        step(40, () => { l.yaw += 0.04; }); step(200); o.turned = spin();
        const h = t.getHeld();
        while (h.clutchMode !== 'rotate') t.cycleClutchMode(h); t.beginClutch(h); step(30, () => t.applyClutchDrag(6, 0, 'mouse')); t.endClutch(h); step(200);
        o.rotated = spin();
        t.releaseGrab(false);
        o.middleAgain = pillow.body === pillow.pieces[1].body;
        step(15); o.falling = Math.max(...bends()); step(180); o.flat = Math.max(...bends()); o.stopped = spin();
        return o;
      }
      out.end = hold([-0.24, 0.02, 0]);
      out.corner = hold([0.22, 0.02, 0.14]);
      out.middle = hold([0, 0.07, 0]);

      // 3. The skin follows the pieces, and picking finds it.
      const pos = pillow.skin.mesh.geometry.attributes.position.array;
      out.skinOk = pos.every((v) => Number.isFinite(v) && Math.abs(v) < 0.6);

      // 4. Hard throws at every side of the cabin.
      Object.assign(l, { x: 0, z: 6 });
      out.escaped = [];
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [1, 0, -1], [-1, 0, 1], [0, -1, 0], [0, 1, 0], [1, 0.31, 0.49]]) {
        const v = 12 / Math.hypot(...d);
        lay(0.4, 2.6, 0.4, { x: d[0] * v, y: d[1] * v, z: d[2] * v });
        step(80);
        for (const p of pillow.pieces) {
          const q = p.body.translation();
          if (Math.abs(q.x) > 2.04 || q.z < -2.83 || q.z > 3.73 || q.y < 1.32 || q.y > 3.65) out.escaped.push({ d, q: { ...q } });
        }
      }
      const wide = pillow.hinges.map((h, i) => {
        const a = pillow.pieces[i].body.translation(), b = pillow.pieces[i + 1].body.translation();
        return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      });
      out.apart = Math.max(...wide);

      // Against the fore wall it flops instead of bouncing, whichever way it lands.
      out.back0 = [];
      const h = Math.SQRT1_2;
      for (const q of [{ x: h, y: 0, z: 0, w: h }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: h, z: 0, w: h }, { x: 0, y: 0.34, z: 0, w: 0.94 }]) {
        for (const speed of [3, 6, 9]) {
          const ax = 1 - 2 * q.y * q.y, az = -2 * q.w * q.y;
          for (const p of pillow.pieces) {
            p.body.setTranslation({ x: 0.2 + p.x * ax, y: 2.7, z: -1.6 + p.x * az }, true); p.body.setRotation(q, true);
            p.body.setLinvel({ x: 0, y: 0.5, z: -speed }, true); p.body.setAngvel(zero, true);
          }
          const vz = () => pillow.pieces.reduce((m, p) => m + p.body.linvel().z / 3, 0);
          let hit = -1, back = 0, i = 0;
          step(60, () => { i++; if (hit < 0 && vz() > -speed * 0.5) hit = i; if (hit >= 0 && i < hit + 8) back = Math.max(back, vz()); });
          out.back0.push(hit < 0 ? 99 : back);
        }
      }

      // 5. A wrench on the pillow and the pillow on the floor both count as bedding.
      lay(0, 1.4, 2.6); step(60);
      const wrench = prop('wrench'), at = pillow.body.translation();
      wrench.body.setTranslation({ x: at.x, y: at.y + 0.1, z: at.z }, true);
      wrench.body.setLinvel(zero, true); step(20);
      out.soft = { wrench: wrench.audioMotion.onBedding, pillow: pillow.audioMotion.onBedding };
      wrench.body.setTranslation({ x: -2.6, y: 2.0, z: 6.4 }, true);

      // 6. Weight and limpness can change while running (wet cloth, later).
      const dry = out.middle.bend[0];
      pillow.colliders.forEach((c) => c.setMass(0.6)); pillow.mass = 1.8;
      pillow.hinges.forEach((h) => h.configureMotorPosition(0, 150, 25));
      out.wet = { dry, wet: hold([0, 0.07, 0]).bend[0], mass: pillow.pieces[0].body.mass() };
      pillow.colliders.forEach((c) => c.setMass(0.2)); pillow.mass = 0.6;
      pillow.hinges.forEach((h) => h.configureMotorPosition(0, 500, 25));

      // 7. Overboard: afloat for a few seconds, then back on the bunk, flat.
      lay(7, 1.0, 0);
      let afloat = 0, low = 9;
      step(200, () => { if (pillow.inWater) { afloat++; low = Math.min(low, pillow.body.translation().y); } });
      out.sea = { afloat, low, y: pillow.body.translation().y };
      step(300);
      const b = pillow.body.translation();
      out.back = { x: b.x - a1.x, y: b.y - a1.y, z: b.z - a1.z, bend: Math.max(...bends()) };
      return out;
    });
    console.log(JSON.stringify(r));

    assert.ok(r.rest.moved < 0.03 && r.rest.up.every((u) => u > 0.98), JSON.stringify(r.rest));
    console.log('[PASS] Lies flat on the bunk');
    assert.equal(r.end.piece, 0); assert.equal(r.middle.piece, 1); assert.equal(r.corner.piece, 2);
    assert.ok(r.end.ys[2] < -0.28, `far end hangs well down ${r.end.ys}`);
    assert.ok(r.corner.ys[0] < -0.25, `far end hangs well down ${r.corner.ys}`);
    for (const b of r.middle.bend) assert.ok(b > 30 && b < 60, `ends droop ${r.middle.bend}`);
    for (const o of [r.end, r.corner, r.middle]) {
      assert.ok(o.gap < 0.13, `held at the exact spot ${o.gap}`);
      assert.ok(o.still < 2.5 && o.turned < 1.2 && o.rotated < 1.2, `calms down in the hand ${JSON.stringify(o)}`);
      assert.ok(o.middleAgain && o.flat < 8 && o.stopped < 0.1, `springs back flat ${JSON.stringify(o)}`);
    }
    assert.ok(r.skinOk);
    console.log('[PASS] Hangs limp from the held spot, calms down, and springs back flat');
    assert.deepEqual(r.escaped, []);
    for (const v of r.back0) assert.ok(v < 0.4, `flops off a wall ${r.back0}`);
    assert.ok(r.apart < 0.2, `pieces stay together ${r.apart}`);
    console.log('[PASS] Hard throws stay inside, in one piece, and never bounce off a wall');
    assert.deepEqual(r.soft, { wrench: true, pillow: true });
    assert.ok(r.wet.wet > r.wet.dry + 10 && r.wet.mass > 0.5, JSON.stringify(r.wet));
    console.log('[PASS] Counts as bedding, and takes a new weight and limpness');
    assert.ok(r.sea.afloat > 60 && r.sea.low > -0.6, JSON.stringify(r.sea));
    assert.ok(Math.hypot(r.back.x, r.back.y, r.back.z) < 0.12 && r.back.bend < 8, JSON.stringify(r.back));
    console.log('[PASS] Floats, then returns to the bunk');
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL PILLOW CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
