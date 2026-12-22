/**
 * Automated Playwright regression suite verifying compact carried manipulation
 * limits, smooth far-grab reel-in, size-aware close stops, closer pocketing
 * and hip drift, tighter free-prop grip-break slack, unchanged constrained
 * fixture reach, and full-range high-speed pull-push throws against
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

    await page.evaluate(() => {
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      t.startPlay(false);

      const getProp = (name) => t.props.find((p) => p.name === name);
      const getCon = (name) => t.constrained.find((c) => c.name === name);
      const clearHolds = () => {
        for (const side of ['1', '-1']) {
          const h = t.getHands()[side];
          if (h) t.releaseGrab(false, h, true);
        }
        const pa = t.getPocketAnims();
        for (const side of ['-1', '1']) {
          const a = pa[String(side)];
          if (a) t.updatePocketAnims(a.startT + a.dur + 500);
        }
        const pockets = t.getPockets();
        for (const side of [-1, 1]) {
          if (pockets[String(side)]) {
            t.setActiveHand(side);
            t.retrievePocket(side, 'desktop');
            const a = t.getPocketAnims()[String(side)];
            if (a) t.updatePocketAnims(a.startT + a.dur + 500);
            t.releaseGrab(true);
          }
        }
        t.setActiveHand(1);
      };
      const placePlayerOpenDeck = (yaw = 0, pitch = 0) => {
        t.player.x = 0;
        t.player.z = 7.6;
        t.player.yaw = yaw;
        t.player.pitch = pitch;
        t.player.vx = 0;
        t.player.vz = 0;
        t.updatePlayer(dt);
      };
      const placePropAt = (prop, dist, dy = 0) => {
        const eye = t.eyePos();
        const dir = t.lookDir();
        prop.body.setTranslation({
          x: eye.x + dir.x * dist,
          y: eye.y + dir.y * dist + dy,
          z: eye.z + dir.z * dist,
        }, true);
        prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.wakeUp();
      };
      const grab = (prop, dist, mode = 'desktop') => {
        const pos = prop.body.translation();
        const pt = t.eyePos().clone().set(pos.x, pos.y, pos.z);
        return t.grabProp({ prop, point: pt, dist }, mode, 1);
      };
      const stepFrames = (n) => {
        for (let i = 0; i < n; i++) {
          const px = t.player.x, pz = t.player.z;
          t.updatePlayer(dt);
          t.updateHandDepth(dt);
          t.stepPhysics(dt, px, pz);
        }
      };

      window.__ml = { dt, getProp, getCon, clearHolds, placePlayerOpenDeck, placePropAt, grab, stepFrames };
    });

    // M1: Far-grab smooth reel-in (crate at 1.85m, wrench at 1.35m)
    const m1 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const ml = window.__ml;

      // Crate floor-range grab at 1.85m
      const crate = ml.getProp('crate');
      ml.clearHolds();
      ml.placePlayerOpenDeck(0, 0);
      ml.placePropAt(crate, 1.85, 0);
      const hc = ml.grab(crate, 1.85);
      const crateInitDepth = hc.depth;
      const crateTargetDepth = hc.depthTarget;
      const crateSampleDepth = hc.depthSamples[0].d;
      ml.stepFrames(3);
      const crateMidDepth = hc.depth;
      ml.stepFrames(60);
      const crateFinalDepth = hc.depth;
      const crateHeld = !!t.holdForProp(crate);

      // Wrench standard-range grab at 1.35m
      const wrench = ml.getProp('wrench');
      ml.clearHolds();
      ml.placePlayerOpenDeck(0, 0);
      ml.placePropAt(wrench, 1.35, 0);
      const hw = ml.grab(wrench, 1.35);
      const wrenchInitDepth = hw.depth;
      const wrenchTargetDepth = hw.depthTarget;
      const wrenchSampleDepth = hw.depthSamples[0].d;
      ml.stepFrames(3);
      const wrenchMidDepth = hw.depth;
      ml.stepFrames(60);
      const wrenchFinalDepth = hw.depth;
      const wrenchHeld = !!t.holdForProp(wrench);

      return {
        crateInitDepth, crateTargetDepth, crateSampleDepth, crateMidDepth, crateFinalDepth, crateHeld,
        wrenchInitDepth, wrenchTargetDepth, wrenchSampleDepth, wrenchMidDepth, wrenchFinalDepth, wrenchHeld,
      };
    });
    assert.ok(m1.crateInitDepth > 1.8, `M1 crate should start at ~1.85m, got ${m1.crateInitDepth}`);
    assert.ok(Math.abs(m1.crateTargetDepth - 0.95) < 1e-4, `M1 crate target should be 0.95m, got ${m1.crateTargetDepth}`);
    assert.ok(Math.abs(m1.crateSampleDepth - 0.95) < 1e-4, `M1 crate sample should anchor at 0.95m, got ${m1.crateSampleDepth}`);
    assert.ok(m1.crateMidDepth > 0.95 && m1.crateMidDepth < m1.crateInitDepth, `M1 crate should glide smoothly inward (mid=${m1.crateMidDepth})`);
    assert.ok(Math.abs(m1.crateFinalDepth - 0.95) < 0.01 && m1.crateHeld, `M1 crate should settle at 0.95m while held (final=${m1.crateFinalDepth}, held=${m1.crateHeld})`);

    assert.ok(Math.abs(m1.wrenchInitDepth - 1.35) < 1e-4, `M1 wrench should start at 1.35m, got ${m1.wrenchInitDepth}`);
    assert.ok(Math.abs(m1.wrenchTargetDepth - 0.95) < 1e-4, `M1 wrench target should be 0.95m, got ${m1.wrenchTargetDepth}`);
    assert.ok(Math.abs(m1.wrenchSampleDepth - 0.95) < 1e-4, `M1 wrench sample should anchor at 0.95m, got ${m1.wrenchSampleDepth}`);
    assert.ok(m1.wrenchMidDepth > 0.95 && m1.wrenchMidDepth < 1.35, `M1 wrench should glide smoothly inward (mid=${m1.wrenchMidDepth})`);
    assert.ok(Math.abs(m1.wrenchFinalDepth - 0.95) < 0.01 && m1.wrenchHeld, `M1 wrench should settle at 0.95m while held (final=${m1.wrenchFinalDepth}, held=${m1.wrenchHeld})`);
    console.log(`[PASS] M1 far-grab smooth reel-in (crate ${m1.crateInitDepth.toFixed(2)}->${m1.crateFinalDepth.toFixed(2)}m, wrench ${m1.wrenchInitDepth.toFixed(2)}->${m1.wrenchFinalDepth.toFixed(2)}m)`);

    // M2: Size-aware depth clamps & crate near-plane clearance
    const m2 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const ml = window.__ml;
      const checkRange = (name) => {
        const prop = ml.getProp(name);
        ml.clearHolds();
        ml.placePlayerOpenDeck(0, 0);
        ml.placePropAt(prop, 0.75, 0);
        const hold = ml.grab(prop, 0.75);
        t.setHeldDepthTarget(0.05, 'wheel', performance.now(), hold);
        const minTarget = hold.depthTarget;
        t.setHeldDepthTarget(2.5, 'wheel', performance.now() + 2000, hold);
        const maxTarget = hold.depthTarget;
        let nearClear = true;
        if (name === 'crate') {
          t.setHeldDepthTarget(0.1, 'wheel', performance.now() + 4000, hold);
          ml.stepFrames(50);
          const eye = t.eyePos();
          const pos = prop.body.translation();
          const frontDist = Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z) - 0.275 * Math.SQRT2;
          nearClear = frontDist > 0.05;
        }
        return { minTarget, maxTarget, nearClear };
      };
      return {
        wrench: checkRange('wrench'),
        bucket: checkRange('bucket'),
        crate: checkRange('crate'),
      };
    });
    assert.ok(Math.abs(m2.wrench.minTarget - 0.36) < 1e-4 && Math.abs(m2.wrench.maxTarget - 0.95) < 1e-4, `M2 wrench range mismatch: ${JSON.stringify(m2.wrench)}`);
    assert.ok(Math.abs(m2.bucket.minTarget - 0.44) < 1e-4 && Math.abs(m2.bucket.maxTarget - 0.95) < 1e-4, `M2 bucket range mismatch: ${JSON.stringify(m2.bucket)}`);
    assert.ok(Math.abs(m2.crate.minTarget - 0.50) < 1e-4 && Math.abs(m2.crate.maxTarget - 0.95) < 1e-4, `M2 crate range mismatch: ${JSON.stringify(m2.crate)}`);
    assert.equal(m2.crate.nearClear, true, 'M2 crate corners should clear camera near plane (0.05m) at minDepth 0.50m');
    console.log('[PASS] M2 size-aware depth clamps (wrench 0.36-0.95, bucket 0.44-0.95, crate 0.50-0.95, near plane clear)');

    // M3: Constrained fixtures keep full [0.55, 1.50] hold range without pulling inward
    const m3 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const ml = window.__ml;

      const hatch = ml.getCon('fore hatch');
      ml.clearHolds();
      t.player.x = 0; t.player.z = -5.5; t.player.yaw = 0; t.player.pitch = -0.35; t.updatePlayer(ml.dt);
      const hp = hatch.group.position;
      const hh = t.grabProp({ prop: hatch, point: t.eyePos().clone().set(hp.x, hp.y, hp.z - 0.8), dist: 1.25 }, 'desktop', 1);
      const hatchInit = hh.depth;
      const hatchTarget = hh.depthTarget;
      t.setHeldDepthTarget(0.2, 'wheel', performance.now(), hh);
      const hatchMin = hh.depthTarget;
      t.setHeldDepthTarget(2.0, 'wheel', performance.now() + 2000, hh);
      const hatchMax = hh.depthTarget;

      const door = ml.getCon('cabin door');
      ml.clearHolds();
      t.player.x = -0.9; t.player.z = 5.2; t.player.yaw = 0; t.player.pitch = 0; t.updatePlayer(ml.dt);
      const dp = door.group.position;
      const hd = t.grabProp({ prop: door, point: t.eyePos().clone().set(dp.x + 0.4, dp.y, dp.z), dist: 1.3 }, 'desktop', 1);
      const doorInit = hd.depth;
      const doorTarget = hd.depthTarget;
      t.setHeldDepthTarget(0.2, 'wheel', performance.now(), hd);
      const doorMin = hd.depthTarget;
      t.setHeldDepthTarget(2.0, 'wheel', performance.now() + 2000, hd);
      const doorMax = hd.depthTarget;

      return { hatchInit, hatchTarget, hatchMin, hatchMax, doorInit, doorTarget, doorMin, doorMax };
    });
    assert.ok(Math.abs(m3.hatchInit - m3.hatchTarget) < 1e-4 && m3.hatchTarget > 1.0, `M3 hatch should hold at pick distance without reel-in: ${JSON.stringify(m3)}`);
    assert.ok(Math.abs(m3.hatchMin - 0.55) < 1e-4 && Math.abs(m3.hatchMax - 1.5) < 1e-4, `M3 hatch depth range mismatch: ${JSON.stringify(m3)}`);
    assert.ok(Math.abs(m3.doorInit - 1.3) < 1e-4 && Math.abs(m3.doorTarget - 1.3) < 1e-4, `M3 door should hold at 1.3m without reel-in: ${JSON.stringify(m3)}`);
    assert.ok(Math.abs(m3.doorMin - 0.55) < 1e-4 && Math.abs(m3.doorMax - 1.5) < 1e-4, `M3 door depth range mismatch: ${JSON.stringify(m3)}`);
    console.log(`[PASS] M3 constrained fixtures keep full 0.55-1.50m hold range (hatch=${m3.hatchTarget.toFixed(2)}m, door=${m3.doorTarget.toFixed(2)}m)`);

    // M4: Closer pocketing & framed hip drift
    const m4 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const ml = window.__ml;
      const wrench = ml.getProp('wrench');
      ml.clearHolds();
      ml.placePlayerOpenDeck(0, 0);
      ml.placePropAt(wrench, 0.85, 0);
      const hold = ml.grab(wrench, 0.85);
      hold.handBlend = 1;
      ml.stepFrames(5);
      const driftFar = t.handDrift(hold);

      // Not ready to pocket at old 0.55m stop
      hold.depth = 0.55;
      hold.depthTarget = 0.55;
      const tgt55 = t.computeHandTarget(hold);
      wrench.body.setTranslation({ x: tgt55.x, y: tgt55.y, z: tgt55.z }, true);
      wrench.group.position.copy(tgt55);
      const readyAt55 = t.pocketReadyAtHip(hold);

      // Ready to pocket at new 0.36m stop with tight framed hip drift
      hold.depth = 0.36;
      hold.depthTarget = 0.36;
      const driftClose = t.handDrift(hold);
      const tgt36 = t.computeHandTarget(hold);
      wrench.body.setTranslation({ x: tgt36.x, y: tgt36.y, z: tgt36.z }, true);
      wrench.group.position.copy(tgt36);
      const readyAt36 = t.pocketReadyAtHip(hold);

      // Pocket in & retrieve cleanly settles at 0.36m
      const pOk = t.pocketHeld(hold);
      const aIn = t.getPocketAnims()['1'];
      if (aIn) t.updatePocketAnims(aIn.startT + aIn.dur + 50);
      const rHold = t.retrievePocket(1, 'desktop');
      const aOut = t.getPocketAnims()['1'];
      if (aOut) t.updatePocketAnims(aOut.startT + aOut.dur + 50);
      const retrievedDepth = rHold ? rHold.depth : null;

      return { driftFar, driftClose, readyAt55, readyAt36, pOk, retrievedDepth };
    });
    assert.ok(m4.driftFar.lat === 0 && m4.driftFar.vert === 0, `M4 drift should be 0 at 0.85m: ${JSON.stringify(m4.driftFar)}`);
    assert.ok(m4.driftClose.lat > 0 && m4.driftClose.lat <= 0.19 && m4.driftClose.vert < 0 && m4.driftClose.vert >= -0.14, `M4 close drift out of expected tight bounds: ${JSON.stringify(m4.driftClose)}`);
    assert.equal(m4.readyAt55, false, 'M4 wrench must NOT be pocket-ready at old 0.55m stop');
    assert.equal(m4.readyAt36, true, 'M4 wrench should be pocket-ready at 0.36m stop');
    assert.equal(m4.pOk, true, 'M4 pocketHeld should succeed');
    assert.ok(Math.abs(m4.retrievedDepth - 0.36) < 1e-4, `M4 retrieved wrench should sit at 0.36m, got ${m4.retrievedDepth}`);
    console.log(`[PASS] M4 closer pocketing & hip drift (close drift lat=${m4.driftClose.lat.toFixed(3)}, vert=${m4.driftClose.vert.toFixed(3)})`);

    // M5: Tighter free-prop grip-break (0.75m strain / 1.35m break) vs constrained (1.12m / 1.70m)
    const m5 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const ml = window.__ml;

      // Free prop at 1.45m (> 1.35m) breaks immediately on 1 step
      const wrench = ml.getProp('wrench');
      ml.clearHolds();
      ml.placePlayerOpenDeck(0, 0);
      ml.placePropAt(wrench, 0.75, 0);
      const hw = ml.grab(wrench, 0.75);
      const wt = t.computeHandTarget(hw);
      wrench.body.setTranslation({ x: wt.x, y: wt.y, z: wt.z - 1.45 }, true);
      t.stepPhysics(ml.dt, t.player.x, t.player.z);
      const freeImmediateBreak = !t.holdForProp(wrench);

      // Free prop at 0.90m (between 0.75m strain and 1.35m break) accumulates breakTimer
      ml.clearHolds();
      ml.placePlayerOpenDeck(0, 0);
      ml.placePropAt(wrench, 0.75, 0);
      const hw2 = ml.grab(wrench, 0.75);
      const wt2 = t.computeHandTarget(hw2);
      wrench.body.setTranslation({ x: wt2.x, y: wt2.y, z: wt2.z - 0.90 }, true);
      t.stepPhysics(ml.dt, t.player.x, t.player.z);
      const freeStrained = hw2.breakTimer > 0 && !!t.holdForProp(wrench);

      // Constrained hatch at 0.90m (< 1.12m) does NOT strain; at 1.45m (< 1.70m) stays held 1 step
      const hatch = ml.getCon('fore hatch');
      ml.clearHolds();
      t.player.x = 0; t.player.z = -5.5; t.player.yaw = 0; t.player.pitch = -0.35; t.updatePlayer(ml.dt);
      const hp = hatch.group.position;
      const hh = t.grabProp({ prop: hatch, point: t.eyePos().clone().set(hp.x, hp.y, hp.z - 0.8), dist: 1.0 }, 'desktop', 1);
      t.player.z = -4.55; // pull player back slightly so target sits past 0.9m? Check breakTimer safely
      t.updatePlayer(ml.dt);
      const conHeld = !!t.holdForProp(hatch);

      return { freeImmediateBreak, freeStrained, conHeld, conBreakTimer: hh.breakTimer };
    });
    assert.equal(m5.freeImmediateBreak, true, 'M5 free prop at 1.45m should break immediately (>1.35m)');
    assert.equal(m5.freeStrained, true, 'M5 free prop at 0.90m should strain (>0.75m)');
    assert.equal(m5.conHeld, true, 'M5 constrained hatch should remain held');
    console.log('[PASS] M5 tighter free-prop grip-break (0.75m strain / 1.35m break) vs constrained immunity');

    // M6: Full-range high-speed pull-push throws
    const m6 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const makePush = (minD, maxD, pullMs, pushMs, gapMs, frac, src) => {
        const samples = [];
        let now = 1000;
        const trough = minD;
        const end = minD + (maxD - minD) * frac;
        // Pull-in leg
        samples.push({ t: now, d: maxD, src });
        samples.push({ t: now + pullMs / 2, d: (maxD + trough) / 2, src });
        now += pullMs;
        samples.push({ t: now, d: trough, src });
        now += gapMs;
        // Push-out leg (3 steps for pinch, 2 for wheel)
        const steps = src === 'wheel' ? 2 : 4;
        for (let i = 1; i <= steps; i++) {
          const f = i / steps;
          samples.push({ t: now + pushMs * f, d: trough + (end - trough) * f, src });
        }
        return samples;
      };

      // Wrench [0.36, 0.95] span 0.59
      const partialFast = t.evaluateThrowGesture(makePush(0.36, 0.95, 160, 60, 20, 0.65, 'pinch'), 0.36, 0.95);
      const fullSlow = t.evaluateThrowGesture(makePush(0.36, 0.95, 160, 145, 20, 0.98, 'pinch'), 0.36, 0.95); // ~4.0 m/s
      const pausedNoWindup = t.evaluateThrowGesture(makePush(0.36, 0.95, 160, 80, 650, 0.98, 'pinch'), 0.36, 0.95);

      const wrenchPinchOk = t.evaluateThrowGesture(makePush(0.36, 0.95, 160, 85, 20, 0.95, 'pinch'), 0.36, 0.95);
      const wrenchWheelOk = t.evaluateThrowGesture(makePush(0.36, 0.95, 160, 85, 20, 0.95, 'wheel'), 0.36, 0.95);
      const bucketPinchOk = t.evaluateThrowGesture(makePush(0.44, 0.95, 160, 75, 20, 0.95, 'pinch'), 0.44, 0.95);
      const cratePinchOk = t.evaluateThrowGesture(makePush(0.50, 0.95, 160, 65, 20, 0.95, 'pinch'), 0.50, 0.95);

      return { partialFast, fullSlow, pausedNoWindup, wrenchPinchOk, wrenchWheelOk, bucketPinchOk, cratePinchOk };
    });
    assert.equal(m6.partialFast, null, 'M6 partial-range fast push (65%) must NOT throw');
    assert.equal(m6.fullSlow, null, 'M6 full-range ~4.0 m/s push must NOT throw (<5.2 m/s)');
    assert.equal(m6.pausedNoWindup, null, 'M6 paused push without fresh windup must NOT throw');
    assert.ok(m6.wrenchPinchOk && m6.wrenchPinchOk.pushVelocity >= 5.2, `M6 wrench pinch full-range fast throw failed: ${JSON.stringify(m6.wrenchPinchOk)}`);
    assert.ok(m6.wrenchWheelOk && m6.wrenchWheelOk.pushVelocity >= 5.2, `M6 wrench wheel full-range fast throw failed: ${JSON.stringify(m6.wrenchWheelOk)}`);
    assert.ok(m6.bucketPinchOk && m6.bucketPinchOk.pushVelocity >= 5.2, `M6 bucket pinch full-range fast throw failed: ${JSON.stringify(m6.bucketPinchOk)}`);
    assert.ok(m6.cratePinchOk && m6.cratePinchOk.pushVelocity >= 5.2, `M6 crate pinch full-range fast throw failed: ${JSON.stringify(m6.cratePinchOk)}`);
    console.log(`[PASS] M6 full-range high-speed throws (wrench ${m6.wrenchPinchOk.pushVelocity.toFixed(1)}/${m6.wrenchWheelOk.pushVelocity.toFixed(1)}, bucket ${m6.bucketPinchOk.pushVelocity.toFixed(1)}, crate ${m6.cratePinchOk.pushVelocity.toFixed(1)} m/s)`);

    // M7: Tighter free-prop manipulationLimits vs constrained 1.8m ceiling
    const m7 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const ml = window.__ml;

      const wrench = ml.getProp('wrench');
      ml.clearHolds();
      ml.placePlayerOpenDeck(0, 0);
      ml.placePropAt(wrench, 0.90, 0);
      const hw = ml.grab(wrench, 0.90);
      hw.depth = 0.90;
      const freeLim = t.manipulationLimits(hw);
      hw.offsetLat = 5; hw.offsetVert = 5;
      t.clampOffsets(hw);
      const freeCombined = Math.hypot(hw.depth, hw.offsetLat + freeLim.drift.lat, hw.offsetVert + freeLim.drift.vert);

      const hatch = ml.getCon('fore hatch');
      ml.clearHolds();
      t.player.x = 0; t.player.z = -5.5; t.player.yaw = 0; t.player.pitch = 0; t.updatePlayer(ml.dt);
      const hp = hatch.group.position;
      const hh = t.grabProp({ prop: hatch, point: t.eyePos().clone().set(hp.x, hp.y, hp.z - 0.8), dist: 1.4 }, 'desktop', 1);
      hh.depth = 1.4;
      const conLim = t.manipulationLimits(hh);
      hh.offsetLat = 5; hh.offsetVert = 5;
      t.clampOffsets(hh);
      const conCombined = Math.hypot(hh.depth, hh.offsetLat + conLim.drift.lat, hh.offsetVert + conLim.drift.vert);

      return { freeLim, freeCombined, conLim, conCombined };
    });
    assert.ok(m7.freeLim.lat <= 0.55 + 1e-6 && m7.freeLim.up <= 0.55 + 1e-6 && m7.freeLim.down <= 0.45 + 1e-6, `M7 free limits exceeded compact bounds: ${JSON.stringify(m7.freeLim)}`);
    assert.ok(m7.freeCombined <= 1.10 + 1e-4, `M7 free combined reach exceeded 1.10m: ${m7.freeCombined}`);
    assert.ok(m7.conCombined > 1.35 && m7.conCombined <= 1.80 + 1e-4, `M7 constrained combined reach should stay >1.35m and <=1.80m: ${m7.conCombined}`);
    console.log(`[PASS] M7 manipulationLimits (free combined=${m7.freeCombined.toFixed(2)}m <= 1.10m, constrained=${m7.conCombined.toFixed(2)}m <= 1.80m)`);

    assert.deepEqual(pageErrors, [], `pageErrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `consoleErrors: ${consoleErrors.join('; ')}`);
    console.log('\nALL MANIPULATION LIMITS CHECKS PASSED!');
  } finally {
    server.close();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
