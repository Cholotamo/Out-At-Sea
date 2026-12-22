/**
 * Automated Playwright verification suite for mass/momentum-tiered prop-vs-player
 * push and collision resistance against the built ./index.html?test=1:
 *  S1: Weight-tier classification defaults & per-prop pushWeight/pushTier overrides
 *  S2: Rolling bucket hitting a standing player (zero push; bucket stops/deflects)
 *  S3: Medium-light bucket kicks freely on open deck, blocks only when wedged
 *  S4: Tiny wrench walked straight over with subtle boot scoot
 *  S5: Force/momentum knockback threshold (10 kg·m/s) below vs above
 *  S6: Very heavy slow cargo (>= 15 kg) yields a standing player by mass ratio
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
      const DEG = Math.PI / 180;
      const findProp = (name) => t.props.find((p) => p.name === name);

      function pressKey(key, down) {
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key, code: `Key${key.toUpperCase()}`, bubbles: true }));
      }
      function releaseKeys() {
        ['w', 'a', 's', 'd'].forEach((k) => pressKey(k, false));
      }
      function setPlayer(x, z, yaw = 0) {
        t.player.x = x;
        t.player.z = z;
        t.player.yaw = yaw;
        t.player.pitch = 0;
        t.player.vx = 0;
        t.player.vz = 0;
        t.player.knockVx = 0;
        t.player.knockVz = 0;
        t.syncCameraAndShadow();
      }
      function clearHolds() {
        t.holdList().slice().forEach((h) => t.releaseGrab(h.handSide));
      }
      function placeBoatLocalProp(prop, lx, ly, lz, rotLocal, lvLocal) {
        const bq = t.boatState.quat.clone();
        const bp = t.boatState.pos.clone();
        const v = t.eyePos().clone().set(lx, ly, lz).applyQuaternion(bq).add(bp);
        const rq = rotLocal
          ? bq.clone().multiply(bq.clone().set(rotLocal.x, rotLocal.y, rotLocal.z, rotLocal.w))
          : bq;
        prop.body.setTranslation({ x: v.x, y: v.y, z: v.z }, true);
        prop.body.setRotation({ x: rq.x, y: rq.y, z: rq.z, w: rq.w }, true);
        const lvW = lvLocal
          ? t.eyePos().clone().set(lvLocal.x, lvLocal.y, lvLocal.z).applyQuaternion(bq)
          : { x: 0, y: 0, z: 0 };
        prop.body.setLinvel({ x: lvW.x, y: lvW.y, z: lvW.z }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.impactKnockCooldown = 0;
        prop.body.wakeUp();
      }
      function propBoatLocalPos(prop) {
        const p = prop.body.translation();
        const inv = t.boatState.quat.clone().invert();
        return t.eyePos().clone().set(p.x, p.y, p.z).sub(t.boatState.pos).applyQuaternion(inv);
      }
      function stepFrames(n, onStep) {
        for (let i = 0; i < n; i++) {
          const prevX = t.player.x;
          const prevZ = t.player.z;
          t.updatePlayer(dt);
          t.updateHandDepth(dt);
          t.stepPhysics(dt, prevX, prevZ);
          t.syncBoatVisual();
          t.syncCameraAndShadow();
          if (onStep) onStep(i);
        }
      }

      t.startPlay(false);
      clearHolds();

      const bucket = findProp('bucket');
      const crate = findProp('crate');
      const wrench = findProp('wrench');
      const out = {};

      // ---- S1: Tier classification & per-prop overrides ----
      const defaults = {
        wrenchWeight: t.propPushWeight(wrench),
        wrenchTier: t.propPushTier(wrench),
        bucketWeight: t.propPushWeight(bucket),
        bucketTier: t.propPushTier(bucket),
        crateWeight: t.propPushWeight(crate),
        crateTier: t.propPushTier(crate),
      };
      bucket.pushWeight = 5.0;
      const weightOverride = { w: t.propPushWeight(bucket), tier: t.propPushTier(bucket) };
      bucket.pushTier = 'tiny';
      const tierOverride = { w: t.propPushWeight(bucket), tier: t.propPushTier(bucket) };
      bucket.pushWeight = null;
      bucket.pushTier = null;
      out.s1 = { defaults, weightOverride, tierOverride };

      // Park unused props cleanly away from all test lanes.
      function parkOthers(active) {
        t.setSeaCalm(true);
        if (active !== crate) placeBoatLocalProp(crate, -2.1, 1.97, 8.8);
        if (active !== wrench) placeBoatLocalProp(wrench, -2.1, 1.72, 7.6);
        if (active !== bucket) placeBoatLocalProp(bucket, -2.1, 1.91, 6.4);
      }

      // ---- S2: Rolling bucket hitting a standing player (1.4° roll < 1.5° deadzone) ----
      parkOthers(bucket);
      t.setSeaCalm(false);
      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1.4 * DEG }, null, null, true);
      placeBoatLocalProp(crate, -2.1, 1.97, 8.8);
      placeBoatLocalProp(wrench, -2.1, 1.72, 7.6);
      setPlayer(-0.35, 6.45, Math.PI / 2);
      const s2P0 = { x: t.player.x, z: t.player.z };
      placeBoatLocalProp(bucket, -1.2, 1.95, 6.5, { x: Math.sin(Math.PI / 4), y: 0, z: 0, w: Math.cos(Math.PI / 4) });
      let s2MinDist = Infinity;
      let s2MaxPlayerMove = 0;
      stepFrames(240, () => {
        const c = t.playerPropContact(bucket, t.player.x, t.player.z);
        if (c) s2MinDist = Math.min(s2MinDist, c.dist);
        s2MaxPlayerMove = Math.max(s2MaxPlayerMove, Math.hypot(t.player.x - s2P0.x, t.player.z - s2P0.z));
      });
      const s2EndBucket = propBoatLocalPos(bucket);
      out.s2 = {
        minDist: s2MinDist,
        endBucketX: s2EndBucket.x,
        endBucketZ: s2EndBucket.z,
        playerX: t.player.x,
        playerMove: s2MaxPlayerMove,
      };

      // ---- S3: Medium-light bucket — open deck kick vs wedged against starboard bulwark ----
      parkOthers(bucket);
      placeBoatLocalProp(bucket, 0, 1.91, 6.2);
      setPlayer(0, 6.85, 0);
      const s3OpenB0 = propBoatLocalPos(bucket);
      const s3OpenP0Z = t.player.z;
      pressKey('w', true);
      stepFrames(90);
      releaseKeys();
      const s3OpenB1 = propBoatLocalPos(bucket);
      const s3Open = {
        bucketDeltaZ: s3OpenB1.z - s3OpenB0.z,
        playerDeltaZ: t.player.z - s3OpenP0Z,
      };

      // Starboard bulwark inner face at z = 6.2 (zLocal = 4.133) is ~3.47m.
      parkOthers(bucket);
      placeBoatLocalProp(bucket, 3.18, 1.91, 6.2);
      setPlayer(2.40, 6.2, -Math.PI / 2);
      pressKey('w', true);
      stepFrames(90);
      releaseKeys();
      const s3WedgeContact = t.playerPropContact(bucket, t.player.x, t.player.z);
      const s3WedgeB1 = propBoatLocalPos(bucket);
      out.s3 = {
        open: s3Open,
        wedged: {
          bucketX: s3WedgeB1.x,
          playerX: t.player.x,
          contactDist: s3WedgeContact ? s3WedgeContact.dist : null,
        },
      };

      // ---- S4: Tiny wrench — walk-over with subtle boot scoot ----
      parkOthers(wrench);
      placeBoatLocalProp(wrench, 0, 1.71, 6.0);
      const s4W0 = propBoatLocalPos(wrench);
      setPlayer(0, 6.8, 0);
      pressKey('w', true);
      stepFrames(60);
      releaseKeys();
      const s4W1 = propBoatLocalPos(wrench);
      out.s4 = {
        playerZ: t.player.z,
        wrenchMove: Math.hypot(s4W1.x - s4W0.x, s4W1.z - s4W0.z),
      };

      // ---- S5: Momentum-based knockback threshold (10 kg·m/s) ----
      // Below threshold: 1.2 kg * 4.0 m/s = 4.8 kg·m/s <= 10.
      parkOthers(bucket);
      setPlayer(0, 6.2, Math.PI / 2);
      placeBoatLocalProp(bucket, -0.85, 1.95, 6.2, null, { x: 4.0, y: 0, z: 0 });
      let s5LowMaxMove = 0;
      stepFrames(60, () => {
        s5LowMaxMove = Math.max(s5LowMaxMove, Math.hypot(t.player.x, t.player.z - 6.2));
      });

      // Above threshold: 1.2 kg * 13.0 m/s = 15.6 kg·m/s > 10.
      parkOthers(bucket);
      setPlayer(0, 6.2, Math.PI / 2);
      placeBoatLocalProp(bucket, -0.85, 1.95, 6.2, null, { x: 13.0, y: 0, z: 0 });
      stepFrames(60);
      out.s5 = {
        lowMaxMove: s5LowMaxMove,
        highPlayerX: t.player.x,
        highKnockSpeed: Math.hypot(t.player.knockVx, t.player.knockVz),
      };

      // ---- S6: Very heavy slow cargo (>= 15 kg) yields standing player by mass ratio ----
      parkOthers(crate);
      crate.pushWeight = 30;
      setPlayer(0, 6.2, Math.PI / 2);
      placeBoatLocalProp(crate, -0.62, 1.97, 6.2, null, { x: 0.25, y: 0, z: 0 });
      stepFrames(40, () => {
        const lv = crate.body.linvel();
        crate.body.setLinvel({ x: 0.25, y: lv.y, z: 0 }, true);
      });
      crate.pushWeight = null;
      out.s6 = {
        playerX: t.player.x,
        knockSpeed: Math.hypot(t.player.knockVx, t.player.knockVz),
      };

      return out;
    });

    // S1 assertions
    assert.equal(results.s1.defaults.wrenchWeight, 0.45);
    assert.equal(results.s1.defaults.wrenchTier, 'tiny');
    assert.equal(results.s1.defaults.bucketWeight, 1.2);
    assert.equal(results.s1.defaults.bucketTier, 'light');
    assert.equal(results.s1.defaults.crateWeight, 4.0);
    assert.equal(results.s1.defaults.crateTier, 'heavy');
    assert.equal(results.s1.weightOverride.w, 5.0);
    assert.equal(results.s1.weightOverride.tier, 'heavy');
    assert.equal(results.s1.tierOverride.tier, 'tiny');
    console.log('[PASS] S1 weight tiers & pushWeight/pushTier overrides');

    // S2 assertions
    assert.ok(results.s2.minDist <= 0.32, `S2: rolling bucket never reached player shins (minDist=${results.s2.minDist.toFixed(3)}m)`);
    assert.ok(results.s2.endBucketX < results.s2.playerX - 0.10, `S2: rolling bucket passed past player (bucketX=${results.s2.endBucketX.toFixed(3)}, playerX=${results.s2.playerX.toFixed(3)})`);
    assert.ok(results.s2.playerMove < 0.002, `S2: rolling bucket moved standing player by ${results.s2.playerMove.toFixed(5)}m`);
    console.log(`[PASS] S2 rolling bucket vs standing player (minDist=${results.s2.minDist.toFixed(3)}m, bucketX=${results.s2.endBucketX.toFixed(3)}m, playerMove=${results.s2.playerMove.toFixed(5)}m)`);

    // S3 assertions
    assert.ok(results.s3.open.bucketDeltaZ < -0.30, `S3a: open-deck bucket did not kick forward (Δz=${results.s3.open.bucketDeltaZ.toFixed(3)}m)`);
    assert.ok(results.s3.open.playerDeltaZ < -0.50, `S3a: player stalled kicking open-deck bucket (Δz=${results.s3.open.playerDeltaZ.toFixed(3)}m)`);
    assert.ok(results.s3.wedged.contactDist !== null && results.s3.wedged.contactDist >= 0.22, `S3b: wedged bucket failed to block player (dist=${results.s3.wedged.contactDist?.toFixed(3)}m)`);
    assert.ok(results.s3.wedged.bucketX < 3.55, `S3b: wedged bucket pushed outside starboard bulwark (x=${results.s3.wedged.bucketX.toFixed(3)}m)`);
    console.log(`[PASS] S3 light bucket (open: bucketΔz=${results.s3.open.bucketDeltaZ.toFixed(3)}m playerΔz=${results.s3.open.playerDeltaZ.toFixed(3)}m; wedged: dist=${results.s3.wedged.contactDist.toFixed(3)}m bucketX=${results.s3.wedged.bucketX.toFixed(3)}m)`);

    // S4 assertions
    assert.ok(results.s4.playerZ < 5.3, `S4: wrench blocked player walk (endZ=${results.s4.playerZ.toFixed(3)}m)`);
    assert.ok(results.s4.wrenchMove > 0.02 && results.s4.wrenchMove < 1.2, `S4: expected subtle boot scoot on wrench, got ${results.s4.wrenchMove.toFixed(3)}m`);
    console.log(`[PASS] S4 tiny wrench walk-over (playerZ=${results.s4.playerZ.toFixed(3)}m, scoot=${results.s4.wrenchMove.toFixed(3)}m)`);

    // S5 assertions
    assert.ok(results.s5.lowMaxMove < 0.002, `S5a: sub-threshold bucket moved player by ${results.s5.lowMaxMove.toFixed(5)}m`);
    assert.ok(results.s5.highPlayerX > 0.025 && results.s5.highPlayerX < 0.6, `S5b: above-threshold bucket knockback out of range (playerX=${results.s5.highPlayerX.toFixed(3)}m)`);
    assert.ok(results.s5.highKnockSpeed < 0.05, `S5b: knockback velocity did not decay (speed=${results.s5.highKnockSpeed.toFixed(4)}m/s)`);
    console.log(`[PASS] S5 momentum knockback (low=${results.s5.lowMaxMove.toFixed(5)}m, highX=${results.s5.highPlayerX.toFixed(3)}m, endVel=${results.s5.highKnockSpeed.toFixed(4)}m/s)`);

    // S6 assertions
    assert.ok(results.s6.playerX > 0.015, `S6: heavy slow cargo (>=15kg) did not yield standing player (playerX=${results.s6.playerX.toFixed(4)}m)`);
    console.log(`[PASS] S6 heavy slow cargo yield (playerX=${results.s6.playerX.toFixed(3)}m, knockVel=${results.s6.knockSpeed.toFixed(4)}m/s)`);

    assert.deepEqual(main.pageErrors, [], `pageErrors: ${main.pageErrors.join('; ')}`);
    assert.deepEqual(main.consoleErrors, [], `consoleErrors: ${main.consoleErrors.join('; ')}`);
    await main.context.close();

    console.log('\nALL PROP WEIGHT PUSH CHECKS PASSED!');
  } finally {
    server.close();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
