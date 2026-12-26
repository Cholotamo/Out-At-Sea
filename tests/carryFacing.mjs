/**
 * Automated Playwright regression suite verifying carried-object facing
 * preservation on camera turns (carry-yaw stabilization, pair-offset lead,
 * pitch invariance, natural rim-grab dangle, rotate-clutch handoff and settle
 * tail, gripped-tool player-yaw clutch rotation, obstacle lead-cap slip,
 * constrained hatch immunity, and hand passing) against ./index.html?test=1.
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

    // Helper functions installed inside page context once for clean multi-step tests.
    await page.evaluate(() => {
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      t.startPlay(false);

      const qMul = (a, b) => ({
        x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
        y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
        w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
      });
      const qInv = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
      const qRotY = (ang) => ({ x: 0, y: Math.sin(ang / 2), z: 0, w: Math.cos(ang / 2) });
      const qVec = (q, v) => {
        const u = { x: q.x, y: q.y, z: q.z };
        const s = q.w;
        const dotUV = u.x * v.x + u.y * v.y + u.z * v.z;
        const dotUU = u.x * u.x + u.y * u.y + u.z * u.z;
        const cx = u.y * v.z - u.z * v.y;
        const cy = u.z * v.x - u.x * v.z;
        const cz = u.x * v.y - u.y * v.x;
        return {
          x: 2 * dotUV * u.x + (s * s - dotUU) * v.x + 2 * s * cx,
          y: 2 * dotUV * u.y + (s * s - dotUU) * v.y + 2 * s * cy,
          z: 2 * dotUV * u.z + (s * s - dotUU) * v.z + 2 * s * cz,
        };
      };
      const wrapAngle = (a) => {
        while (a > Math.PI) a -= Math.PI * 2;
        while (a <= -Math.PI) a += Math.PI * 2;
        return a;
      };
      const worldYawDelta = (qFrom, qTo) => {
        const qd = qMul(qTo, qInv(qFrom));
        const sign = qd.w < 0 ? -1 : 1;
        const qy = qd.y * sign;
        const qw = qd.w * sign;
        if (qy * qy + qw * qw < 1e-10) return 0;
        return wrapAngle(2 * Math.atan2(qy, qw));
      };
      const qAngleDist = (a, b) => {
        const d = qMul(a, qInv(b));
        const w = Math.min(1, Math.max(-1, Math.abs(d.w)));
        return 2 * Math.acos(w);
      };
      const cloneQ = (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w });
      const getProp = (name) => t.props.find((p) => p.name === name);
      const getCon = (name) => t.constrained.find((c) => c.name === name);
      const clearHolds = () => {
        const h1 = t.getHands()['1'];
        if (h1) t.releaseGrab(false, h1, true);
        const hL = t.getHands()['-1'];
        if (hL) t.releaseGrab(false, hL, true);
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
      const placePropInFront = (prop, dist = 1.0, dy = 0, yaw = 0) => {
        const eye = t.eyePos();
        const dir = t.lookDir();
        prop.body.setTranslation({
          x: eye.x + dir.x * dist,
          y: eye.y + dir.y * dist + dy,
          z: eye.z + dir.z * dist,
        }, true);
        prop.body.setRotation(qRotY(yaw), true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.wakeUp();
      };
      const stepFrames = (n, onStep) => {
        for (let i = 0; i < n; i++) {
          const px = t.player.x, pz = t.player.z;
          t.updatePlayer(dt);
          t.updateHandDepth(dt);
          t.stepPhysics(dt, px, pz);
          if (onStep) onStep(i);
        }
      };
      const grabAtWorldOffset = (prop, localOffset, dist = 1.0, mode = 'desktop') => {
        const pos = prop.body.translation();
        const rot = cloneQ(prop.body.rotation());
        const worldOff = qVec(rot, localOffset);
        const point = t.eyePos().clone().set(
          pos.x + worldOff.x,
          pos.y + worldOff.y,
          pos.z + worldOff.z
        );
        return t.grabProp({ prop, point, dist }, mode, 1);
      };
      const turnBy = (totalYaw, turnSteps, settleSteps) => {
        const startYaw = t.player.yaw;
        for (let i = 1; i <= turnSteps; i++) {
          t.player.yaw = startYaw + totalYaw * (i / turnSteps);
          stepFrames(1);
        }
        stepFrames(settleSteps);
      };
      const horizYawOfLocalZ = (q) => {
        const fwd = qVec(q, { x: 0, y: 0, z: 1 });
        return Math.atan2(fwd.x, fwd.z);
      };

      window.__cf = {
        dt, DEG: Math.PI / 180,
        qMul, qInv, qRotY, qVec, wrapAngle, worldYawDelta, qAngleDist, cloneQ,
        getProp, getCon, clearHolds, placePlayerOpenDeck, placePropInFront,
        stepFrames, grabAtWorldOffset, turnBy, horizYawOfLocalZ,
      };
    });

    // T1: Crate 90° smooth turn & 180° fast whip-turn (face grab + corner grab)
    const t1 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const crate = cf.getProp('crate');

      function runCase(localOff, label, settle90, settle180) {
        cf.clearHolds();
        cf.placePlayerOpenDeck(0, 0);
        cf.placePropInFront(crate, 0.85, 0, 0);
        const hold = cf.grabAtWorldOffset(crate, localOff, 0.85);
        if (!hold) throw new Error(`${label}: failed to grab crate`);
        cf.stepFrames(50);

        const q0 = cf.cloneQ(crate.body.rotation());
        const yaw0 = t.player.yaw;
        cf.turnBy(90 * cf.DEG, 30, settle90);
        const q1 = cf.cloneQ(crate.body.rotation());
        const delta90 = cf.worldYawDelta(q0, q1);
        const avAfter90 = Math.abs(crate.body.angvel().y);
        const heldAfter90 = !!t.holdForProp(crate);

        // Fast 180° whip-turn over 15 steps (250 ms = 720°/s)
        cf.turnBy(180 * cf.DEG, 15, settle180);
        const q2 = cf.cloneQ(crate.body.rotation());
        const delta180 = cf.worldYawDelta(q1, q2);
        const avAfter180 = Math.abs(crate.body.angvel().y);
        const heldAfter180 = !!t.holdForProp(crate);

        return {
          label,
          yaw0Deg: yaw0 / cf.DEG,
          delta90Deg: delta90 / cf.DEG,
          avAfter90,
          heldAfter90,
          delta180Deg: delta180 / cf.DEG,
          avAfter180,
          heldAfter180,
        };
      }

      return {
        face: runCase({ x: 0, y: 0, z: 0.275 }, 'face', 80, 110),
        corner: runCase({ x: 0.24, y: 0, z: 0.24 }, 'corner', 80, 110),
        topCorner: runCase({ x: 0.24, y: 0.2, z: 0.24 }, 'top_corner', 160, 240),
      };
    });

    for (const c of [t1.face, t1.corner, t1.topCorner]) {
      assert.equal(c.heldAfter90, true, `T1 (${c.label}): grip broke during 90° turn`);
      assert.ok(Math.abs(c.delta90Deg - 90) <= 6, `T1 (${c.label}): 90° turn got ${c.delta90Deg.toFixed(2)}°`);
      assert.ok(c.avAfter90 < 0.25, `T1 (${c.label}): 90° turn did not damp (|av.y|=${c.avAfter90.toFixed(3)})`);
      assert.equal(c.heldAfter180, true, `T1 (${c.label}): grip broke during 180° whip-turn`);
      assert.ok(Math.abs(Math.abs(c.delta180Deg) - 180) <= 8, `T1 (${c.label}): 180° whip-turn got ${c.delta180Deg.toFixed(2)}°`);
      assert.ok(c.avAfter180 < 0.25, `T1 (${c.label}): 180° whip-turn did not damp (|av.y|=${c.avAfter180.toFixed(3)})`);
    }
    console.log(`[PASS] T1 crate 90° smooth & 180° whip-turn (face: ${t1.face.delta90Deg.toFixed(1)}°/${t1.face.delta180Deg.toFixed(1)}°, corner: ${t1.corner.delta90Deg.toFixed(1)}°/${t1.corner.delta180Deg.toFixed(1)}°, top_corner: ${t1.topCorner.delta90Deg.toFixed(1)}°/${t1.topCorner.delta180Deg.toFixed(1)}°)`);

    // T2: Pitch invariance
    const t2 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const crate = cf.getProp('crate');
      cf.clearHolds();
      cf.placePlayerOpenDeck(0, 0);
      cf.placePropInFront(crate, 0.85, 0, 0);
      const hold = cf.grabAtWorldOffset(crate, { x: 0, y: 0, z: 0.275 }, 0.85);
      cf.stepFrames(40);

      t.player.pitch = 0.9;
      cf.stepFrames(50);
      const upPos = cf.qVec(crate.body.rotation(), { x: 0, y: 1, z: 0 }).y;
      const errPos = Math.abs(hold.carryYaw.err);

      t.player.pitch = -0.7;
      cf.stepFrames(50);
      const upNeg = cf.qVec(crate.body.rotation(), { x: 0, y: 1, z: 0 }).y;
      const errNeg = Math.abs(hold.carryYaw.err);

      return { upPos, errPos, upNeg, errNeg };
    });
    assert.ok(t2.upPos > 0.9, `T2: crate tilted at pitch +0.9 (up.y=${t2.upPos.toFixed(3)})`);
    assert.ok(t2.upNeg > 0.9, `T2: crate tilted at pitch -0.7 (up.y=${t2.upNeg.toFixed(3)})`);
    assert.ok(t2.errPos < 0.1 && t2.errNeg < 0.1, `T2: carryYaw.err drifted on pitch (${t2.errPos.toFixed(3)}, ${t2.errNeg.toFixed(3)})`);
    console.log(`[PASS] T2 pitch invariance (up.y=${t2.upPos.toFixed(3)} / ${t2.upNeg.toFixed(3)})`);

    // T3: One-handed bucket rim grab + natural gravity dangle
    const t3 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const bucket = cf.getProp('bucket');
      cf.clearHolds();
      cf.placePlayerOpenDeck(0, 0);
      cf.placePropInFront(bucket, 0.80, 0, 0);
      const hold = cf.grabAtWorldOffset(bucket, { x: 0.24, y: 0.22, z: 0 }, 0.80);
      if (!hold) throw new Error('T3: failed to grab bucket');
      cf.stepFrames(90);

      const q0 = cf.cloneQ(bucket.body.rotation());
      const up0 = cf.qVec(q0, { x: 0, y: 1, z: 0 }).y;
      const hy0 = cf.horizYawOfLocalZ(q0);

      cf.turnBy(90 * cf.DEG, 30, 180);
      const q1 = cf.cloneQ(bucket.body.rotation());
      const up1 = cf.qVec(q1, { x: 0, y: 1, z: 0 }).y;
      const hy1 = cf.horizYawOfLocalZ(q1);
      const deltaYaw = cf.wrapAngle(hy1 - hy0);

      return {
        held: !!t.holdForProp(bucket),
        up0,
        up1,
        deltaYawDeg: deltaYaw / cf.DEG,
      };
    });
    assert.equal(t3.held, true, 'T3: bucket grip broke');
    assert.ok(t3.up0 < 0.95, `T3: bucket did not tilt under gravity on rim grab (up0.y=${t3.up0.toFixed(3)})`);
    assert.ok(t3.up1 < 0.95, `T3: bucket lost gravity tilt after turn (up1.y=${t3.up1.toFixed(3)})`);
    assert.ok(Math.abs(t3.deltaYawDeg - 90) <= 8, `T3: bucket horizontal facing turned ${t3.deltaYawDeg.toFixed(2)}°`);
    console.log(`[PASS] T3 bucket rim grab dangle + 90° turn (up.y=${t3.up0.toFixed(3)}->${t3.up1.toFixed(3)}, yaw=${t3.deltaYawDeg.toFixed(1)}°)`);

    // T4: Rotate clutch handoff + immediate turn during settle tail
    const t4Setup = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const crate = cf.getProp('crate');
      cf.clearHolds();
      cf.placePlayerOpenDeck(0, 0);
      cf.placePropInFront(crate, 0.85, 0, 0);
      const hold = cf.grabAtWorldOffset(crate, { x: 0, y: 0, z: 0.275 }, 0.85);
      cf.stepFrames(35);

      while (hold.clutchMode !== 'rotate') t.cycleClutchMode(hold); t.beginClutch(hold);
      t.applyClutchDrag(233, 0, 'desktop', hold); // ~60° horizontal drag (233 * 0.0045 ≈ 1.05 rad)
      cf.stepFrames(60);
      t.endClutch(hold);

      const tq0 = cf.cloneQ(hold.targetQuat);
      // Immediately turn +45° during the 280 ms settle tail
      cf.turnBy(45 * cf.DEG, 6, 0);
      const tqAfterTailTurn = cf.cloneQ(hold.targetQuat);
      const tailTargetDeltaDeg = cf.worldYawDelta(tq0, tqAfterTailTurn) / cf.DEG;
      return { tailTargetDeltaDeg, settleUntil: hold.rotateSettleUntil, now: performance.now() };
    });
    assert.ok(
      Math.abs(t4Setup.tailTargetDeltaDeg - 45) <= 4,
      `T4a: targetQuat did not follow camera turn during settle tail (got ${t4Setup.tailTargetDeltaDeg.toFixed(2)}°)`
    );

    // Wait for the 280 ms settle tail to expire in real wall-clock time
    await page.waitForTimeout(340);

    const t4After = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const crate = cf.getProp('crate');
      const hold = t.holdForProp(crate);
      cf.stepFrames(40);
      const qBeforeTurn = cf.cloneQ(crate.body.rotation());
      const settleCleared = hold.rotateSettleUntil === 0;
      cf.turnBy(90 * cf.DEG, 30, 80);
      const qAfterTurn = cf.cloneQ(crate.body.rotation());
      const delta90Deg = cf.worldYawDelta(qBeforeTurn, qAfterTurn) / cf.DEG;
      return { settleCleared, delta90Deg };
    });
    assert.equal(t4After.settleCleared, true, 'T4b: rotateSettleUntil did not clear after settle tail');
    assert.ok(Math.abs(t4After.delta90Deg - 90) <= 8, `T4b: post-clutch heading turned ${t4After.delta90Deg.toFixed(2)}°`);
    console.log(`[PASS] T4 rotate clutch handoff (settle-tail targetQuat=${t4Setup.tailTargetDeltaDeg.toFixed(1)}°, post-settle=${t4After.delta90Deg.toFixed(1)}°)`);

    // T5: Wrench post-clutch yaw consistency
    const t5Setup = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const wrench = cf.getProp('wrench');
      cf.clearHolds();
      cf.placePlayerOpenDeck(0, 0);
      cf.placePropInFront(wrench, 0.75, 0, 0);
      const hold = cf.grabAtWorldOffset(wrench, { x: 0, y: 0, z: 0 }, 0.75);
      if (!hold) throw new Error('T5: failed to grab wrench');
      cf.stepFrames(45);

      while (hold.clutchMode !== 'rotate') t.cycleClutchMode(hold); t.beginClutch(hold);
      t.applyClutchDrag(0, 120, 'desktop', hold);
      cf.stepFrames(60);
      t.endClutch(hold);
      return true;
    });
    assert.equal(t5Setup, true);
    await page.waitForTimeout(340);

    const t5 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const wrench = cf.getProp('wrench');
      cf.stepFrames(50);
      const yaw0 = t.player.yaw;
      const q0 = cf.cloneQ(wrench.body.rotation());
      const qRel0 = cf.qMul(cf.qRotY(-yaw0), q0);

      cf.turnBy(90 * cf.DEG, 30, 80);
      const yaw1 = t.player.yaw;
      const q1 = cf.cloneQ(wrench.body.rotation());
      const qRel1 = cf.qMul(cf.qRotY(-yaw1), q1);
      const relErrDeg = cf.qAngleDist(qRel0, qRel1) / cf.DEG;
      return { relErrDeg, held: !!t.holdForProp(wrench) };
    });
    assert.equal(t5.held, true, 'T5: wrench grip broke');
    assert.ok(t5.relErrDeg < 10, `T5: clutch-rotated wrench drifted relative to player.yaw by ${t5.relErrDeg.toFixed(2)}°`);
    console.log(`[PASS] T5 wrench post-clutch yaw consistency (relErr=${t5.relErrDeg.toFixed(2)}°)`);

    // T6: Obstacle deflection spring-back & lead cap
    const t6 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const crate = cf.getProp('crate');
      cf.clearHolds();
      cf.placePlayerOpenDeck(0, 0);
      cf.placePropInFront(crate, 0.85, 0, 0);
      const hold = cf.grabAtWorldOffset(crate, { x: 0, y: 0, z: 0.275 }, 0.85);
      cf.stepFrames(40);

      // (a) Small 25° external twist -> should spring back cleanly
      const qOrig = cf.cloneQ(crate.body.rotation());
      crate.body.setRotation(cf.qMul(cf.qRotY(25 * cf.DEG), qOrig), true);
      crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      cf.stepFrames(90);
      const qRecovered = cf.cloneQ(crate.body.rotation());
      const recoverErrDeg = Math.abs(cf.worldYawDelta(qOrig, qRecovered)) / cf.DEG;

      // (b) Heavy snag: pin crate rotation to qPinned while turning +120° over 25 steps
      const qPinned = cf.cloneQ(crate.body.rotation());
      const startYaw = t.player.yaw;
      for (let i = 1; i <= 25; i++) {
        t.player.yaw = startYaw + (120 * cf.DEG) * (i / 25);
        crate.body.setRotation(qPinned, true);
        crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        cf.stepFrames(1);
      }
      // Keep pinned briefly so stallTimer reaches CARRY_YAW_STALL_TIME
      for (let i = 0; i < 15; i++) {
        crate.body.setRotation(qPinned, true);
        crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        cf.stepFrames(1);
      }
      const cappedErr = Math.abs(hold.carryYaw.err);

      // Unpin and measure peak angular velocity during release
      let maxAvY = 0;
      cf.stepFrames(90, () => {
        const av = Math.abs(crate.body.angvel().y);
        if (av > maxAvY) maxAvY = av;
      });
      const heldAfterUnpin = !!t.holdForProp(crate);
      return { recoverErrDeg, cappedErr, maxAvY, heldAfterUnpin };
    });
    assert.ok(t6.recoverErrDeg <= 6, `T6a: crate did not spring back from 25° twist (err=${t6.recoverErrDeg.toFixed(2)}°)`);
    assert.ok(t6.cappedErr <= 1.05 + 0.05, `T6b: carryYaw.err exceeded lead cap (${t6.cappedErr.toFixed(3)} rad)`);
    assert.ok(t6.maxAvY < 12, `T6b: snag release spiked angular velocity (max |av.y|=${t6.maxAvY.toFixed(2)})`);
    assert.equal(t6.heldAfterUnpin, true, 'T6b: grip broke on snag release');
    console.log(`[PASS] T6 obstacle deflection & lead cap (recover=${t6.recoverErrDeg.toFixed(2)}°, capped=${t6.cappedErr.toFixed(3)} rad, maxAvY=${t6.maxAvY.toFixed(2)})`);

    // T7: Constrained fore hatch unaffected
    const t7 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const hatch = cf.getCon('fore hatch');
      cf.clearHolds();
      const center = hatch.group.position;
      t.player.x = 0;
      t.player.z = -5.5;
      t.player.yaw = 0;
      t.player.pitch = -0.35;
      t.updatePlayer(cf.dt);
      const hit = t.eyePos().clone().set(center.x, center.y, center.z - 0.8);
      const hold = t.grabProp({ prop: hatch, point: hit, dist: 1.0 }, 'desktop', 1);
      if (!hold) throw new Error('T7: failed to grab fore hatch');
      cf.turnBy(60 * cf.DEG, 20, 20);
      return { err: hold.carryYaw.err };
    });
    assert.equal(t7.err, 0, `T7: constrained fore hatch carryYaw.err should be 0, got ${t7.err}`);
    console.log('[PASS] T7 constrained fore hatch unaffected (err=0)');

    // T8: Bucket hand pass (right -> left)
    const t8 = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const cf = window.__cf;
      const bucket = cf.getProp('bucket');
      cf.clearHolds();
      cf.placePlayerOpenDeck(0, 0);
      cf.placePropInFront(bucket, 0.80, 0, 0);
      const hold = cf.grabAtWorldOffset(bucket, { x: 0.24, y: 0.22, z: 0 }, 0.80);
      if (!hold) throw new Error('T8: failed to grab bucket');
      cf.stepFrames(50);

      t.setActiveHand(-1);
      const passedToLeft = !!t.getHands()['-1'] && !t.getHands()['1'];
      cf.stepFrames(50);
      const hy0 = cf.horizYawOfLocalZ(cf.cloneQ(bucket.body.rotation()));
      cf.turnBy(60 * cf.DEG, 20, 150);
      const hy1 = cf.horizYawOfLocalZ(cf.cloneQ(bucket.body.rotation()));
      const deltaYawDeg = cf.wrapAngle(hy1 - hy0) / cf.DEG;
      return { passedToLeft, deltaYawDeg, held: !!t.holdForProp(bucket) };
    });
    assert.equal(t8.passedToLeft, true, 'T8: failed to pass bucket to left hand');
    assert.equal(t8.held, true, 'T8: bucket grip broke after hand pass');
    assert.ok(Math.abs(t8.deltaYawDeg - 60) <= 8, `T8: bucket after hand pass turned ${t8.deltaYawDeg.toFixed(2)}°`);
    console.log(`[PASS] T8 bucket hand pass + 60° turn (yaw=${t8.deltaYawDeg.toFixed(1)}°)`);

    assert.deepEqual(pageErrors, [], `pageErrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `consoleErrors: ${consoleErrors.join('; ')}`);
    console.log('\nALL CARRY FACING CHECKS PASSED!');
  } finally {
    server.close();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
