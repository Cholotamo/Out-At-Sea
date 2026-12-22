/**
 * Automated Playwright anti-tunneling & compound-performance verification suite
 * against the built ./index.html?test=1:
 *  T1: High-speed & sub-threshold impacts into closed 7 cm cabin door
 *  T2: High-speed & sub-threshold impacts into aft deckhouse wall & starboard bulwark
 *  T3: Real throwHeld() throws directly into closed cabin door
 *  T4: Held props whipped violently into closed cabin door & deckhouse wall
 *  T5: Wrench inside 6-sided hexagon bucket (collider counts, rimCollider toggle,
 *      containment during vigorous swinging, and stepPhysics timing)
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

async function openReadyPage(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(
    () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
    null,
    { timeout: 15000 }
  );
  await page.waitForTimeout(100);
  return { context, page, pageErrors, consoleErrors };
}

async function run() {
  assert.ok(fs.existsSync(builtHtmlPath), 'index.html missing — run npm run build first');
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();
  const baseUrl = `http://127.0.0.1:${port}/index.html?test=1`;

  try {
    const main = await openReadyPage(browser, baseUrl);
    const { page } = main;

    const results = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      const findProp = (name) => t.props.find((p) => p.name === name);
      const findCon = (name) => t.constrained.find((c) => c.name === name);

      function clearHolds() {
        t.holdList().slice().forEach((h) => t.releaseGrab(h.handSide));
      }
      function setPlayer(x, z, yaw = 0, pitch = 0) {
        t.player.x = x;
        t.player.z = z;
        t.player.yaw = yaw;
        t.player.pitch = pitch;
        t.player.vx = 0;
        t.player.vz = 0;
        t.player.knockVx = 0;
        t.player.knockVz = 0;
        t.syncCameraAndShadow();
      }
      function closeDoor() {
        const door = findCon('cabin door');
        const a = door.joint.anchor;
        door.body.setTranslation({ x: a.x, y: a.y, z: a.z }, true);
        door.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        door.latchGraceUntil = 0;
        door.latchEngaged = true;
        door.openDetent = false;
      }
      function setPropWorld(prop, x, y, z, rot, lv) {
        prop.body.setTranslation({ x, y, z }, true);
        prop.body.setRotation(rot || { x: 0, y: 0, z: 0, w: 1 }, true);
        prop.body.setLinvel(lv || { x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.enableCcd(false);
        prop.ccdEnabled = false;
        prop.inWater = false;
        prop.impactKnockCooldown = 0;
        if (prop.rimCollider) {
          prop.rimCollider.setEnabled(true);
          prop.rimEnabled = true;
        }
        prop.body.wakeUp();
      }
      function parkOthers(active) {
        if (active !== crate) setPropWorld(crate, -2.2, 1.97, 8.8);
        if (active !== wrench) setPropWorld(wrench, -2.2, 1.72, 7.6);
        if (active !== bucket) setPropWorld(bucket, -2.2, 1.91, 6.4);
      }
      function stepFrames(n, onStep) {
        for (let i = 0; i < n; i++) {
          const px = t.player.x, pz = t.player.z;
          t.updatePlayer(dt);
          t.updateHandDepth(dt);
          t.stepPhysics(dt, px, pz);
          t.syncBoatVisual();
          t.syncCameraAndShadow();
          if (onStep) onStep(i);
        }
      }

      t.startPlay(false);
      t.setSeaCalm(true);
      clearHolds();
      const bucket = findProp('bucket');
      const wrench = findProp('wrench');
      const crate = findProp('crate');
      const out = {};

      // ---- T1: High-speed & sub-threshold impacts into closed 7 cm cabin door (z = 3.94) ----
      function runDoorShot(prop, vz, settleFrames) {
        clearHolds();
        closeDoor();
        parkOthers(prop);
        setPlayer(2.0, 7.5, 0, 0);
        setPropWorld(prop, -0.93, 2.5, 5.1, null, { x: 0, y: 0, z: 0 });
        prop.body.setLinvel({ x: 0, y: 0, z: vz }, true);
        let minZ = Infinity;
        let sawCcdOn = false;
        stepFrames(60, () => {
          const p = prop.body.translation();
          minZ = Math.min(minZ, p.z);
          if (prop.ccdEnabled) sawCcdOn = true;
        });
        const midZ = prop.body.translation().z;
        stepFrames(settleFrames || 120, () => {
          const p = prop.body.translation();
          minZ = Math.min(minZ, p.z);
          if (prop.ccdEnabled) sawCcdOn = true;
        });
        return {
          name: prop.name,
          vz,
          minZ,
          midZ,
          endZ: prop.body.translation().z,
          sawCcdOn,
          endCcd: prop.ccdEnabled,
        };
      }
      out.t1 = [
        runDoorShot(wrench, -10.5, 180),
        runDoorShot(wrench, -4.0, 120),
        runDoorShot(bucket, -10.0, 180),
        runDoorShot(bucket, -4.0, 120),
        runDoorShot(crate, -8.5, 120),
      ];

      // ---- T2: Aft deckhouse wall (z = 3.92) & starboard bulwark (x ≈ 3.47 at z = 6.2) ----
      function runWallShot(prop, vz) {
        clearHolds();
        closeDoor();
        parkOthers(prop);
        setPlayer(-2.0, 7.5, 0, 0);
        setPropWorld(prop, 0.85, 2.5, 5.1, null, { x: 0, y: 0, z: vz });
        let minZ = Infinity;
        stepFrames(60, () => {
          minZ = Math.min(minZ, prop.body.translation().z);
        });
        return { name: prop.name, vz, minZ, endZ: prop.body.translation().z };
      }
      function runBulwarkShot(prop, vx) {
        clearHolds();
        closeDoor();
        parkOthers(prop);
        setPlayer(-2.0, 7.5, 0, 0);
        setPropWorld(prop, 2.0, 2.05, 6.2, null, { x: vx, y: 0, z: 0 });
        let maxX = -Infinity;
        let everInWater = false;
        stepFrames(60, () => {
          maxX = Math.max(maxX, prop.body.translation().x);
          if (prop.inWater) everInWater = true;
        });
        return { name: prop.name, vx, maxX, endX: prop.body.translation().x, everInWater };
      }
      out.t2Wall = [
        runWallShot(wrench, -10.5),
        runWallShot(wrench, -4.0),
        runWallShot(bucket, -10.0),
        runWallShot(bucket, -4.0),
      ];
      out.t2Bulwark = [
        runBulwarkShot(wrench, 10.5),
        runBulwarkShot(wrench, 4.0),
        runBulwarkShot(bucket, 10.0),
        runBulwarkShot(bucket, 4.0),
      ];

      // ---- T3: Real throwHeld() throws into closed cabin door ----
      function runRealThrow(prop) {
        clearHolds();
        closeDoor();
        parkOthers(prop);
        setPlayer(-0.93, 5.4, 0, -0.1);
        setPropWorld(prop, -0.93, 2.95, 4.65);
        const hold = t.grabProp(
          { prop, point: t.eyePos().clone().set(-0.93, 2.95, 4.65), dist: 0.78 },
          'desktop',
          1
        );
        if (!hold) throw new Error(`T3: failed to grab ${prop.name}`);
        stepFrames(10);
        const ok = t.throwHeld({ strength: 1.0 }, hold);
        if (!ok) throw new Error(`T3: throwHeld failed for ${prop.name}`);
        const ccdRightAfterThrow = prop.ccdEnabled;
        let minZ = Infinity;
        stepFrames(60, () => {
          minZ = Math.min(minZ, prop.body.translation().z);
        });
        return {
          name: prop.name,
          ccdRightAfterThrow,
          minZ,
          endZ: prop.body.translation().z,
        };
      }
      out.t3 = [runRealThrow(wrench), runRealThrow(bucket)];

      // ---- T4: Held props whipped violently into closed cabin door & deckhouse wall ----
      function runHeldWhip(prop) {
        clearHolds();
        closeDoor();
        parkOthers(prop);
        setPlayer(-0.93, 4.95, 0, -0.1);
        setPropWorld(prop, -0.93, 2.95, 4.35);
        const hold = t.grabProp(
          { prop, point: t.eyePos().clone().set(-0.93, 2.95, 4.35), dist: 0.70 },
          'desktop',
          1
        );
        if (!hold) throw new Error(`T4: failed to grab ${prop.name}`);
        t.setHeldDepthTarget(1.5, 'wheel', performance.now(), hold);
        let minZ = Infinity;
        stepFrames(120, (i) => {
          t.player.yaw = Math.sin(i * 0.28) * 0.9;
          t.player.pitch = -0.1 + Math.cos(i * 0.23) * 0.45;
          t.syncCameraAndShadow();
          minZ = Math.min(minZ, prop.body.translation().z);
        });
        clearHolds();
        return { name: prop.name, minZ };
      }
      out.t4 = [runHeldWhip(wrench), runHeldWhip(bucket)];

      // ---- T5: Wrench inside 6-sided hexagon bucket (counts, rim toggle, containment, timing) ----
      clearHolds();
      t.setSeaCalm(false);
      setPlayer(0, 6.5, 0, -0.2);
      setPropWorld(crate, -2.0, 1.97, 8.8);
      setPropWorld(bucket, 0, 2.35, 5.5);
      setPropWorld(wrench, 0.03, 2.45, 5.5, { x: 0.1, y: 0, z: Math.sin(0.7), w: Math.cos(0.7) });
      const bHold = t.grabProp(
        { prop: bucket, point: t.eyePos().clone().set(0, 2.79, 5.5), dist: 1.0 },
        'desktop',
        1
      );
      if (!bHold) throw new Error('T5: failed to grab bucket');
      stepFrames(25);
      const rimWhileHeld = bucket.rimCollider.isEnabled();
      const times = [];
      let inBucketFrames = 0;
      let sideWallEscape = false;
      let floorEscape = false;
      let exitInfo = 'none';
      let exited = false;
      for (let i = 0; i < 180; i++) {
        t.player.yaw = Math.sin(i * 0.13) * 0.65;
        t.player.pitch = -0.22 + Math.cos(i * 0.17) * 0.22;
        t.syncCameraAndShadow();
        const px = t.player.x, pz = t.player.z;
        t.updatePlayer(dt);
        t.updateHandDepth(dt);
        const t0 = performance.now();
        t.stepPhysics(dt, px, pz);
        const t1 = performance.now();
        t.syncBoatVisual();
        t.syncCameraAndShadow();
        times.push(t1 - t0);
        const bp = bucket.body.translation(), br = bucket.body.rotation(), wp = wrench.body.translation();
        const inv = t.boatState.quat.clone().set(br.x, br.y, br.z, br.w).invert();
        const v = t.eyePos().clone().set(wp.x - bp.x, wp.y - bp.y, wp.z - bp.z).applyQuaternion(inv);
        const r = Math.hypot(v.x, v.z);
        if (r < 0.27 && v.y > -0.26 && v.y < 0.45) {
          inBucketFrames++;
        } else if (!exited) {
          exited = true;
          if (v.y < -0.26) {
            floorEscape = true;
            exitInfo = `floor(i=${i},y=${v.y.toFixed(2)},r=${r.toFixed(2)})`;
          } else if (v.y <= 0.18) {
            sideWallEscape = true;
            exitInfo = `sideWall(i=${i},y=${v.y.toFixed(2)},r=${r.toFixed(2)})`;
          } else {
            exitInfo = `mouth(i=${i},y=${v.y.toFixed(2)},r=${r.toFixed(2)})`;
          }
        }
      }
      clearHolds();
      stepFrames(1);
      const rimAfterRelease = bucket.rimCollider.isEnabled();
      times.sort((a, b) => a - b);
      const meanMs = times.reduce((a, b) => a + b, 0) / times.length;
      out.t5 = {
        bucketCols: bucket.colliders.length,
        wrenchCols: wrench.colliders.length,
        rimWhileHeld,
        rimAfterRelease,
        inBucketFrames,
        sideWallEscape,
        floorEscape,
        exitInfo,
        meanMs,
        p95Ms: times[Math.floor(times.length * 0.95)],
        maxMs: times[times.length - 1],
      };

      return out;
    });

    // T1 assertions
    for (const s of results.t1) {
      assert.ok(s.minZ > 3.80, `T1: ${s.name} (vz=${s.vz}) tunneled cabin door (minZ=${s.minZ.toFixed(3)})`);
      assert.ok(s.endZ > 3.90, `T1: ${s.name} (vz=${s.vz}) ended past cabin door (endZ=${s.endZ.toFixed(3)})`);
      if (Math.abs(s.vz) >= 8 && s.name !== 'crate') {
        assert.equal(s.sawCcdOn, true, `T1: fast ${s.name} (vz=${s.vz}) should engage speed-gated CCD`);
        assert.equal(s.endCcd, false, `T1: settled ${s.name} (vz=${s.vz}) should turn CCD back off`);
      }
    }
    console.log(`[PASS] T1 cabin door anti-tunneling (${results.t1.map((s) => `${s.name}@${s.vz}:minZ=${s.minZ.toFixed(2)}`).join(', ')})`);

    // T2 assertions
    for (const s of results.t2Wall) {
      assert.ok(s.minZ > 3.80, `T2w: ${s.name} (vz=${s.vz}) tunneled deckhouse wall (minZ=${s.minZ.toFixed(3)})`);
      assert.ok(s.endZ > 3.90, `T2w: ${s.name} (vz=${s.vz}) ended past deckhouse wall (endZ=${s.endZ.toFixed(3)})`);
    }
    for (const s of results.t2Bulwark) {
      assert.ok(s.maxX < 3.60, `T2b: ${s.name} (vx=${s.vx}) tunneled starboard bulwark (maxX=${s.maxX.toFixed(3)})`);
      assert.equal(s.everInWater, false, `T2b: ${s.name} (vx=${s.vx}) entered water through bulwark`);
    }
    console.log(`[PASS] T2 deckhouse wall & bulwark anti-tunneling (wall minZ=${Math.min(...results.t2Wall.map((s) => s.minZ)).toFixed(2)}, bulwark maxX=${Math.max(...results.t2Bulwark.map((s) => s.maxX)).toFixed(2)})`);

    // T3 assertions
    for (const s of results.t3) {
      assert.equal(s.ccdRightAfterThrow, true, `T3: throwHeld(${s.name}) should arm CCD immediately`);
      assert.ok(s.minZ > 3.80, `T3: thrown ${s.name} tunneled cabin door (minZ=${s.minZ.toFixed(3)})`);
      assert.ok(s.endZ > 3.90, `T3: thrown ${s.name} ended past cabin door (endZ=${s.endZ.toFixed(3)})`);
    }
    console.log(`[PASS] T3 throwHeld into closed door (${results.t3.map((s) => `${s.name}:minZ=${s.minZ.toFixed(2)}`).join(', ')})`);

    // T4 assertions
    for (const s of results.t4) {
      assert.ok(s.minZ > 3.78, `T4: whipped held ${s.name} clipped through door/wall (minZ=${s.minZ.toFixed(3)})`);
    }
    console.log(`[PASS] T4 held whip against door/wall (${results.t4.map((s) => `${s.name}:minZ=${s.minZ.toFixed(2)}`).join(', ')})`);

    // T5 assertions
    assert.equal(results.t5.bucketCols, 7, `T5: expected 7 bucket colliders (floor + 6 hex walls), got ${results.t5.bucketCols}`);
    assert.equal(results.t5.wrenchCols, 5, `T5: expected 5 wrench colliders, got ${results.t5.wrenchCols}`);
    assert.equal(results.t5.rimWhileHeld, false, 'T5: bucket rimCollider should be disabled while held');
    assert.equal(results.t5.rimAfterRelease, true, 'T5: bucket rimCollider should re-enable after release');
    assert.equal(results.t5.sideWallEscape, false, `T5: wrench tunneled hex bucket side wall (${results.t5.exitInfo})`);
    assert.equal(results.t5.floorEscape, false, `T5: wrench tunneled hex bucket floor (${results.t5.exitInfo})`);
    assert.ok(results.t5.meanMs < 5.0, `T5: stepPhysics meanMs too high (${results.t5.meanMs.toFixed(2)}ms)`);
    console.log(`[PASS] T5 hex bucket + 5-box wrench swing (cols=${results.t5.bucketCols}/${results.t5.wrenchCols}, rim=${results.t5.rimWhileHeld}->${results.t5.rimAfterRelease}, in=${results.t5.inBucketFrames}/180 exit=${results.t5.exitInfo}, mean=${results.t5.meanMs.toFixed(2)}ms p95=${results.t5.p95Ms.toFixed(2)}ms max=${results.t5.maxMs.toFixed(2)}ms)`);

    assert.deepEqual(main.pageErrors, [], `pageErrors: ${main.pageErrors.join('; ')}`);
    assert.deepEqual(main.consoleErrors, [], `consoleErrors: ${main.consoleErrors.join('; ')}`);
    await main.context.close();

    console.log('\nALL ANTI-TUNNELING & TIMING CHECKS PASSED!');
  } finally {
    server.close();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
