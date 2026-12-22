/**
 * Automated Playwright verification suite for the physics-driven rocking boat:
 *  T1: Coastal swell amplitudes, mooring bounds, and finite stability over 12+ s
 *  T2: Two-way player & off-center cargo weight shift heel
 *  T3: Strictly level camera horizon (0% tilt) while camera rides moving deck
 *  T4: Sea-legs footing deadzone, downhill drift, and uphill/downhill speed bias
 *  T5: Wet-deck prop response & hinged cabin door latch/open-catch/free-swing
 *  T6: Held-item grip stability through waves & throws inheriting boat velocity
 *  T7: Overboard material split (crate/bucket float ~4.5-4.8s, wrench sinks ~2s)
 *  T8: prefers-reduced-motion calm sea & stationary boat
 *  T9: Unified boatRoot hierarchy and boat-local fore-hatch cutout occlusion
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

async function openReadyPage(browser, url, contextOpts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...contextOpts });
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
      const findCon = (name) => t.constrained.find((c) => c.name === name);

      function syncVisualMeshes() {
        const all = t.props.concat(t.constrained);
        for (let i = 0; i < all.length; i++) {
          const item = all[i];
          if (!item.body || item.pocketedSide) continue;
          const pos = item.body.translation();
          const rot = item.body.rotation();
          item.group.position.set(pos.x, pos.y, pos.z);
          item.group.quaternion.set(rot.x, rot.y, rot.z, rot.w);
          item.group.updateMatrixWorld(true);
        }
        t.camera.updateMatrixWorld(true);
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
          syncVisualMeshes();
          if (onStep) onStep(i);
        }
      }
      function pressKey(key, down) {
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
      }
      function releaseKeys() {
        ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((k) => pressKey(k, false));
      }
      function clearHolds() {
        const h1 = t.getHands()['1'];
        if (h1) t.releaseGrab(false, h1, true);
        const hL = t.getHands()['-1'];
        if (hL) t.releaseGrab(false, hL, true);
      }
      function placeBoatLocalProp(prop, lx, ly, lz, rotLocal) {
        const bq = t.boatState.quat.clone();
        const bp = t.boatState.pos.clone();
        const wp = bq.clone();
        const v = t.eyePos().clone().set(lx, ly, lz).applyQuaternion(bq).add(bp);
        const rq = rotLocal ? bq.multiply(rotLocal) : bq;
        prop.body.setTranslation({ x: v.x, y: v.y, z: v.z }, true);
        prop.body.setRotation({ x: rq.x, y: rq.y, z: rq.z, w: rq.w }, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.wakeUp();
        prop.inWater = false;
        prop.overboardTimer = 0;
        syncVisualMeshes();
        void wp;
      }
      function propBoatLocalPos(prop) {
        const p = prop.body.translation();
        const inv = t.boatState.quat.clone().invert();
        return t.eyePos().clone().set(p.x, p.y, p.z).sub(t.boatState.pos).applyQuaternion(inv);
      }

      t.startPlay(false);
      const out = {};

      // ---- T1: Coastal swell amplitudes, mooring bounds, finite stability (14 s) ----
      let maxRoll = 0, maxPitch = 0, maxHeave = 0, maxXZ = 0, maxYaw = 0;
      let allFinite = true;
      let maxCamZ = 0;
      let minCamY = Infinity, maxCamY = -Infinity;
      t.setSeaCalm(false);
      t.setBoatPose(null);
      t.player.x = 0; t.player.z = 7.6; t.player.vx = 0; t.player.vz = 0;
      stepFrames(14 * 60, () => {
        const b = t.boatState;
        maxRoll = Math.max(maxRoll, Math.abs(b.roll));
        maxPitch = Math.max(maxPitch, Math.abs(b.pitch));
        maxHeave = Math.max(maxHeave, Math.abs(b.pos.y));
        maxXZ = Math.max(maxXZ, Math.hypot(b.pos.x, b.pos.z));
        maxYaw = Math.max(maxYaw, Math.abs(b.yaw));
        maxCamZ = Math.max(maxCamZ, Math.abs(t.camera.rotation.z));
        minCamY = Math.min(minCamY, t.camera.position.y);
        maxCamY = Math.max(maxCamY, t.camera.position.y);
        if (!Number.isFinite(b.pos.x + b.pos.y + b.pos.z + b.roll + b.pitch + b.yaw)) {
          allFinite = false;
        }
      });
      out.t1 = { maxRollDeg: maxRoll / DEG, maxPitchDeg: maxPitch / DEG, maxHeave, maxXZ, maxYaw, allFinite };
      out.t3 = { maxCamZ, camYRange: maxCamY - minCamY };

      // ---- T2: Subtle two-way weight shift (port vs starboard rail + crate) ----
      // Run buoyancy on a flat wave surface by overriding waveHeight via seaCalm=false + manual test?
      // Instead, average steady-state roll over 6 s? Better: place boat unlocked with player at rail
      // after measuring pure wave-free torque? Wait: we can temporarily hold waveTime or just compare
      // same 12 s window? No — waveTime advances, so check same waveTime reset!
      function measureWeightRoll(px, crateX) {
        t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, null, null, false);
        t.boatState.waveTime = 0;
        const crate = findProp('crate');
        const bucket = findProp('bucket');
        const wrench = findProp('wrench');
        // Keep props centered unless testing crate offset.
        placeBoatLocalProp(crate, crateX, 1.955, 7.6);
        placeBoatLocalProp(bucket, 0, 1.905, 8.2);
        placeBoatLocalProp(wrench, 0, 1.74, 8.4);
        t.player.x = px; t.player.z = 7.6; t.player.vx = 0; t.player.vz = 0;
        let sumRoll = 0, count = 0;
        stepFrames(10 * 60, (i) => {
          t.player.x = px; t.player.z = 7.6; t.player.vx = 0; t.player.vz = 0;
          if (i >= 4 * 60) {
            sumRoll += t.boatState.roll;
            count++;
          }
        });
        return (sumRoll / count) / DEG;
      }
      const rollPort = measureWeightRoll(-3.1, 0);
      const rollStbd = measureWeightRoll(3.1, 0);
      const rollStbdCrate = measureWeightRoll(3.1, 3.0);
      out.t2 = { rollPort, rollStbd, rollStbdCrate, diffRail: rollPort - rollStbd, crateDelta: rollStbdCrate - rollStbd };

      // ---- T4: Sea-legs footing deadzone + downhill drift + uphill/downhill speed ----
      t.setSeaCalm(false);
      // Park props aft/outboard so they cannot collide with the player during footing checks.
      placeBoatLocalProp(findProp('crate'), 2.4, 1.96, 8.8);
      placeBoatLocalProp(findProp('bucket'), -2.4, 1.91, 8.8);
      placeBoatLocalProp(findProp('wrench'), -2.4, 1.71, 8.0);
      // 2.5 deg roll (inside 4.2 deg deadzone)
      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2.5 * DEG }, null, null, true);
      t.player.x = 0; t.player.z = 7.6; t.player.vx = 0; t.player.vz = 0;
      stepFrames(60);
      const driftDeadzone = Math.hypot(t.player.x - 0, t.player.z - 7.6);

      // 6.5 deg roll (starboard down: -Z rotation drops +X side)
      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -6.5 * DEG }, null, null, true);
      t.player.x = 0; t.player.z = 7.6; t.player.vx = 0; t.player.vz = 0;
      stepFrames(60);
      const driftDownX = t.player.x;

      // Downhill walk (+X, key 'd' with yaw = 0) vs uphill walk (-X, key 'a' with yaw = 0)
      t.player.x = 0; t.player.z = 7.6; t.player.yaw = 0; t.player.vx = 0; t.player.vz = 0;
      pressKey('d', true);
      stepFrames(40);
      pressKey('d', false);
      const downhillDist = t.player.x;

      releaseKeys();
      t.player.x = 0; t.player.z = 7.6; t.player.yaw = 0; t.player.vx = 0; t.player.vz = 0;
      pressKey('a', true);
      stepFrames(40);
      pressKey('a', false);
      const uphillDist = -t.player.x;
      releaseKeys();
      out.t4 = { driftDeadzone, driftDownX, downhillDist, uphillDist };

      // ---- T5: Wet-deck prop response & cabin door latch / open-catch / free-swing ----
      const bucket = findProp('bucket');
      const crate = findProp('crate');
      const wrench = findProp('wrench');
      const door = findCon('cabin door');

      // 5a: On 7 deg roll (starboard down), wrench & bucket creep while crate holds on 5 deg.
      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -5.0 * DEG }, null, null, true);
      placeBoatLocalProp(crate, 0, 1.96, 7.2);
      stepFrames(120);
      const crateSlide5Deg = Math.abs(propBoatLocalPos(crate).x);

      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -7.0 * DEG }, null, null, true);
      placeBoatLocalProp(bucket, -0.8, 1.91, 7.0);
      placeBoatLocalProp(wrench, -0.8, 1.71, 6.2);
      // Wait for props to settle onto deck and check creep.
      stepFrames(15);
      const bStartX = propBoatLocalPos(bucket).x;
      const wStartX = propBoatLocalPos(wrench).x;
      stepFrames(105);
      const bucketSlide7Deg = propBoatLocalPos(bucket).x - bStartX;
      const wrenchSlide7Deg = propBoatLocalPos(wrench).x - wStartX;

      // 5b: Cabin door: closed latch (0°), open catch (106°), unlatched mid-swing (45°).
      function setDoorLocal(thetaRad) {
        const bq = t.boatState.quat.clone();
        const bp = t.boatState.pos.clone();
        const a = door.joint.anchor.clone().applyQuaternion(bq).add(bp);
        const qRel = t.boatState.quat.clone().setFromAxisAngle({ x: 0, y: -1, z: 0 }, thetaRad);
        const qW = bq.multiply(qRel);
        door.body.setTranslation({ x: a.x, y: a.y, z: a.z }, true);
        door.body.setRotation({ x: qW.x, y: qW.y, z: qW.z, w: qW.w }, true);
        door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        door.latchGraceUntil = 0;
        door.latchEngaged = thetaRad < door.latch.autoAngle;
        door.openDetent = thetaRad > door.joint.limits[1] - 0.16;
      }
      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -6.0 * DEG }, null, null, true);
      setDoorLocal(0);
      stepFrames(90);
      const doorClosedEndDeg = t.jointAngle(door) / DEG;

      setDoorLocal(106 * DEG);
      stepFrames(90);
      const doorOpenEndDeg = t.jointAngle(door) / DEG;

      setDoorLocal(45 * DEG);
      stepFrames(90);
      const doorMidSwingEndDeg = t.jointAngle(door) / DEG;

      out.t5 = { crateSlide5Deg, bucketSlide7Deg, wrenchSlide7Deg, doorClosedEndDeg, doorOpenEndDeg, doorMidSwingEndDeg };

      // ---- T6: Held-item grip stability through waves & throws inherit boat velocity ----
      clearHolds();
      t.setSeaCalm(false);
      t.setBoatPose(null);
      t.player.x = 0; t.player.z = 7.6; t.player.yaw = 0; t.player.pitch = 0; t.player.vx = 0; t.player.vz = 0;
      const eye = t.eyePos();
      const dir = t.lookDir();
      crate.body.setTranslation({ x: eye.x + dir.x, y: eye.y + dir.y, z: eye.z + dir.z }, true);
      crate.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      const gCrate = t.grabProp({ prop: crate, point: eye.clone().add(dir), dist: 1.0 }, 'desktop', 1);
      let stayedHeld = !!gCrate;
      stepFrames(180, () => {
        if (!t.holdForProp(crate)) stayedHeld = false;
      });
      // Test throw inherits boat velocity (compare locked velocity +vx vs -vx).
      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 2.0, y: 0, z: 0 }, null, true);
      const eyeP = t.eyePos();
      const dirP = t.lookDir();
      bucket.body.setTranslation({ x: eyeP.x + dirP.x, y: eyeP.y + dirP.y, z: eyeP.z + dirP.z }, true);
      bucket.body.setLinvel({ x: 2.0, y: 0, z: 0 }, true);
      clearHolds();
      const gB1 = t.grabProp({ prop: bucket, point: eyeP.clone().add(dirP), dist: 1.0 }, 'desktop', 1);
      t.throwHeld({ strength: 0.5 }, gB1);
      const throwPosVx = bucket.body.linvel().x;

      t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: -2.0, y: 0, z: 0 }, null, true);
      bucket.body.setTranslation({ x: eyeP.x + dirP.x, y: eyeP.y + dirP.y, z: eyeP.z + dirP.z }, true);
      bucket.body.setLinvel({ x: -2.0, y: 0, z: 0 }, true);
      const gB2 = t.grabProp({ prop: bucket, point: eyeP.clone().add(dirP), dist: 1.0 }, 'desktop', 1);
      t.throwHeld({ strength: 0.5 }, gB2);
      const throwNegVx = bucket.body.linvel().x;
      out.t6 = { stayedHeld, throwPosVx, throwNegVx, throwVelDiff: throwPosVx - throwNegVx };

      // ---- T7: Overboard material split (crate/bucket float ~4.5-4.8s, wrench sinks ~2s) ----
      clearHolds();
      t.setSeaCalm(false);
      t.setBoatPose(null);
      function dropOverboard(prop, x, z) {
        prop.body.setTranslation({ x: x, y: 0.6, z: z }, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.wakeUp();
        prop.inWater = false;
        prop.overboardTimer = 0;
      }
      dropOverboard(crate, 12.0, -2.5);
      dropOverboard(bucket, 12.0, 0.0);
      dropOverboard(wrench, 12.0, 2.5);
      let crateMinRelWaveAt2s = null, bucketMinRelWaveAt2s = null, wrenchRelWaveAt1_5s = null;
      let crateRespawnT = null, bucketRespawnT = null, wrenchRespawnT = null;
      stepFrames(7 * 60, (i) => {
        const sec = (i + 1) / 60;
        const cPos = crate.body.translation();
        const bPos = bucket.body.translation();
        const wPos = wrench.body.translation();
        if (i === 120) {
          crateMinRelWaveAt2s = cPos.y - t.waveHeight(cPos.x, cPos.z, t.boatState.waveTime);
          bucketMinRelWaveAt2s = bPos.y - t.waveHeight(bPos.x, bPos.z, t.boatState.waveTime);
        }
        if (i === 90) {
          wrenchRelWaveAt1_5s = wPos.y - t.waveHeight(wPos.x, wPos.z, t.boatState.waveTime);
        }
        if (crateRespawnT === null && sec > 1.0 && Math.hypot(cPos.x, cPos.z) < 10.5) crateRespawnT = sec;
        if (bucketRespawnT === null && sec > 1.0 && Math.hypot(bPos.x, bPos.z) < 10.5) bucketRespawnT = sec;
        if (wrenchRespawnT === null && sec > 1.0 && Math.hypot(wPos.x, wPos.z) < 10.5) wrenchRespawnT = sec;
      });
      out.t7 = {
        crateRelWaveAt2s: crateMinRelWaveAt2s,
        bucketRelWaveAt2s: bucketMinRelWaveAt2s,
        wrenchRelWaveAt1_5s,
        crateRespawnT,
        bucketRespawnT,
        wrenchRespawnT,
      };

      // ---- T9: Unified hierarchy & boat-local fore-hatch occlusion ----
      t.setBoatPose({ x: 0, y: 0.35, z: 0 }, { x: 4 * DEG, y: 0, z: -6 * DEG }, null, null, true);
      const hierarchyOk = !!(t.boatRoot && t.boatWorldParts && t.boatWorldParts.parent === t.boatRoot && t.boatRoot.position.y > 0.3);
      // Place player standing right over open fore hatch in boat-local frame looking down into hold.
      const hatch = findCon('fore hatch');
      // Swing hatch open (95 deg) so lid doesn't block.
      const hbq = t.boatState.quat.clone();
      const hbp = t.boatState.pos.clone();
      const hAnchorW = hatch.joint.anchor.clone().applyQuaternion(hbq).add(hbp);
      const hQ = hbq.multiply(t.boatState.quat.clone().setFromAxisAngle({ x: 1, y: 0, z: 0 }, 95 * DEG));
      hatch.body.setTranslation({ x: hAnchorW.x, y: hAnchorW.y, z: hAnchorW.z }, true);
      hatch.body.setRotation({ x: hQ.x, y: hQ.y, z: hQ.z, w: hQ.w }, true);
      hatch.latchEngaged = false;
      hatch.openDetent = true;
      // Put bucket inside the hold right under the cutout (starboard side so player abeam is within floorHoriz).
      placeBoatLocalProp(bucket, 0.55, 1.68, -7.43);
      t.player.x = 1.55; t.player.z = -7.43; t.player.yaw = Math.PI / 2; t.player.pitch = -1.0;
      stepFrames(2);
      const bWorld = bucket.body.translation();
      const camPos = t.camera.position;
      // Project bucket center into NDC.
      const bNdc = t.eyePos().clone().set(bWorld.x, bWorld.y, bWorld.z).project(t.camera);
      const holdPick = t.pickProp(bNdc.x, bNdc.y);
      // Now place bucket under the solid aft deck (outside cutout) and ensure pickProp is occluded!
      placeBoatLocalProp(bucket, 0, 1.0, 5.5);
      t.player.x = 0; t.player.z = 5.5; t.player.yaw = 0; t.player.pitch = -1.2;
      stepFrames(2);
      const bUnder = bucket.body.translation();
      const uNdc = t.eyePos().clone().set(bUnder.x, bUnder.y, bUnder.z).project(t.camera);
      const occludedPick = t.pickProp(uNdc.x, uNdc.y);
      void camPos;
      out.t9 = {
        hierarchyOk,
        holdPickName: holdPick ? holdPick.prop.name : null,
        occludedPickName: occludedPick ? occludedPick.prop.name : null,
      };

      return out;
    });

    // Assert T1
    assert.equal(results.t1.allFinite, true, 'T1: boat state went non-finite');
    assert.ok(results.t1.maxRollDeg >= 3 && results.t1.maxRollDeg <= 10, `T1: roll peak ${results.t1.maxRollDeg.toFixed(2)}° outside [3, 10]`);
    assert.ok(results.t1.maxPitchDeg >= 1 && results.t1.maxPitchDeg <= 5.5, `T1: pitch peak ${results.t1.maxPitchDeg.toFixed(2)}° outside [1, 5.5]`);
    assert.ok(results.t1.maxHeave >= 0.15 && results.t1.maxHeave <= 0.6, `T1: heave peak ${results.t1.maxHeave.toFixed(3)}m outside [0.15, 0.6]`);
    assert.ok(results.t1.maxXZ < 0.5, `T1: moored boat drifted too far (${results.t1.maxXZ.toFixed(3)}m)`);
    assert.ok(results.t1.maxYaw < 0.15, `T1: moored boat yawed too far (${results.t1.maxYaw.toFixed(3)}rad)`);
    console.log(`[PASS] T1 coastal swell (roll=${results.t1.maxRollDeg.toFixed(2)}°, pitch=${results.t1.maxPitchDeg.toFixed(2)}°, heave=${results.t1.maxHeave.toFixed(3)}m, drift=${results.t1.maxXZ.toFixed(3)}m)`);

    // Assert T2
    assert.ok(results.t2.diffRail > 1.2 && results.t2.diffRail < 5.0, `T2: expected port-vs-starboard rail heel diff in (1.2, 5.0) deg, got ${results.t2.diffRail.toFixed(3)}° (port=${results.t2.rollPort.toFixed(2)}°, stbd=${results.t2.rollStbd.toFixed(2)}°)`);
    assert.ok(results.t2.crateDelta < -0.1, `T2: off-center starboard crate should deepen starboard heel, got delta=${results.t2.crateDelta.toFixed(3)}°`);
    console.log(`[PASS] T2 weight shift (railDiff=${results.t2.diffRail.toFixed(2)}°, crateDelta=${results.t2.crateDelta.toFixed(3)}°)`);

    // Assert T3
    assert.equal(results.t3.maxCamZ, 0, `T3: camera roll must stay strictly 0, got ${results.t3.maxCamZ}`);
    assert.ok(results.t3.camYRange > 0.2, `T3: camera should heave with rocking deck (range=${results.t3.camYRange.toFixed(3)}m)`);
    console.log(`[PASS] T3 level camera horizon (max |rot.z|=0, heaveRange=${results.t3.camYRange.toFixed(3)}m)`);

    // Assert T4
    assert.ok(results.t4.driftDeadzone < 0.005, `T4: inside deadzone should hold steady, drifted ${results.t4.driftDeadzone.toFixed(5)}m`);
    assert.ok(results.t4.driftDownX > 0.02 && results.t4.driftDownX < 0.6, `T4: expected gentle downhill drift on 6.5° roll, got ${results.t4.driftDownX.toFixed(4)}m`);
    assert.ok(results.t4.downhillDist > results.t4.uphillDist + 0.15, `T4: downhill walk (${results.t4.downhillDist.toFixed(3)}m) should beat uphill (${results.t4.uphillDist.toFixed(3)}m)`);
    console.log(`[PASS] T4 sea-legs footing (dz=${results.t4.driftDeadzone.toFixed(5)}m, drift=${results.t4.driftDownX.toFixed(3)}m, down=${results.t4.downhillDist.toFixed(3)}m vs up=${results.t4.uphillDist.toFixed(3)}m)`);

    // Assert T5
    assert.ok(results.t5.crateSlide5Deg < 0.03, `T5: crate should hold on 5° roll, slid ${results.t5.crateSlide5Deg.toFixed(4)}m`);
    assert.ok(results.t5.bucketSlide7Deg > 0.05, `T5: wet bucket should creep on 7° roll, slid ${results.t5.bucketSlide7Deg.toFixed(4)}m`);
    assert.ok(results.t5.wrenchSlide7Deg > 0.05, `T5: wet wrench should creep on 7° roll, slid ${results.t5.wrenchSlide7Deg.toFixed(4)}m`);
    assert.ok(results.t5.doorClosedEndDeg < 3, `T5: closed latched door should hold on 6° roll, moved to ${results.t5.doorClosedEndDeg.toFixed(2)}°`);
    assert.ok(results.t5.doorOpenEndDeg > 98, `T5: full-open door catch should hold on 6° roll, moved to ${results.t5.doorOpenEndDeg.toFixed(2)}°`);
    assert.ok(Math.abs(results.t5.doorMidSwingEndDeg - 45) > 3, `T5: unlatched mid-swing door should swing on 6° roll, ended at ${results.t5.doorMidSwingEndDeg.toFixed(2)}°`);
    console.log(`[PASS] T5 wet-deck & door (crate=${results.t5.crateSlide5Deg.toFixed(3)}m, bucket=${results.t5.bucketSlide7Deg.toFixed(3)}m, wrench=${results.t5.wrenchSlide7Deg.toFixed(3)}m; door closed=${results.t5.doorClosedEndDeg.toFixed(1)}° open=${results.t5.doorOpenEndDeg.toFixed(1)}° mid=${results.t5.doorMidSwingEndDeg.toFixed(1)}°)`);

    // Assert T6
    assert.equal(results.t6.stayedHeld, true, 'T6: held crate broke free during 3s of live waves');
    assert.ok(results.t6.throwVelDiff > 3.0, `T6: throws should inherit boat velocity (posVx=${results.t6.throwPosVx.toFixed(2)}, negVx=${results.t6.throwNegVx.toFixed(2)})`);
    console.log(`[PASS] T6 held stability & throw inheritance (held3s=true, throwDiff=${results.t6.throwVelDiff.toFixed(2)}m/s)`);

    // Assert T7
    assert.ok(results.t7.crateRelWaveAt2s > -0.35 && results.t7.crateRelWaveAt2s < 0.45, `T7: crate should float near waveHeight at 2s, got rel=${results.t7.crateRelWaveAt2s?.toFixed(3)}m`);
    assert.ok(results.t7.bucketRelWaveAt2s > -0.35 && results.t7.bucketRelWaveAt2s < 0.45, `T7: bucket should float near waveHeight at 2s, got rel=${results.t7.bucketRelWaveAt2s?.toFixed(3)}m`);
    assert.ok(results.t7.wrenchRelWaveAt1_5s < -0.5, `T7: wrench should sink below waves by 1.5s, got rel=${results.t7.wrenchRelWaveAt1_5s?.toFixed(3)}m`);
    assert.ok(results.t7.crateRespawnT >= 4.0 && results.t7.crateRespawnT <= 6.2, `T7: crate respawn time ${results.t7.crateRespawnT}s outside [4.0, 6.2]`);
    assert.ok(results.t7.bucketRespawnT >= 4.0 && results.t7.bucketRespawnT <= 6.0, `T7: bucket respawn time ${results.t7.bucketRespawnT}s outside [4.0, 6.0]`);
    assert.ok(results.t7.wrenchRespawnT >= 1.7 && results.t7.wrenchRespawnT <= 3.2, `T7: wrench respawn time ${results.t7.wrenchRespawnT}s outside [1.7, 3.2]`);
    console.log(`[PASS] T7 overboard buoyancy (crate=${results.t7.crateRespawnT?.toFixed(2)}s rel=${results.t7.crateRelWaveAt2s?.toFixed(2)}m, bucket=${results.t7.bucketRespawnT?.toFixed(2)}s rel=${results.t7.bucketRelWaveAt2s?.toFixed(2)}m, wrench=${results.t7.wrenchRespawnT?.toFixed(2)}s rel=${results.t7.wrenchRelWaveAt1_5s?.toFixed(2)}m)`);

    // Assert T9
    assert.equal(results.t9.hierarchyOk, true, 'T9: boatWorldParts must be mounted under moving boatRoot');
    assert.equal(results.t9.holdPickName, 'bucket', `T9: bucket in fore-hatch hold should remain pickable through tilted deck cutout, got ${results.t9.holdPickName}`);
    assert.equal(results.t9.occludedPickName, null, `T9: bucket beneath tilted solid deck should be occluded, got ${results.t9.occludedPickName}`);
    console.log('[PASS] T9 unified boatRoot hierarchy & tilted fore-hatch cutout occlusion');

    assert.deepEqual(main.pageErrors, [], `pageErrors: ${main.pageErrors.join('; ')}`);
    assert.deepEqual(main.consoleErrors, [], `consoleErrors: ${main.consoleErrors.join('; ')}`);
    await main.context.close();

    // ---- T8: prefers-reduced-motion calm sea & stationary boat ----
    const rm = await openReadyPage(browser, baseUrl, { reducedMotion: 'reduce' });
    const t8 = await rm.page.evaluate(() => {
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      t.startPlay(false);
      let maxRoll = 0, maxPitch = 0, maxY = 0;
      for (let i = 0; i < 180; i++) {
        t.updatePlayer(dt);
        t.stepPhysics(dt, t.player.x, t.player.z);
        t.syncBoatVisual();
        t.syncCameraAndShadow();
        maxRoll = Math.max(maxRoll, Math.abs(t.boatState.roll));
        maxPitch = Math.max(maxPitch, Math.abs(t.boatState.pitch));
        maxY = Math.max(maxY, Math.abs(t.boatState.pos.y));
      }
      return { seaCalm: t.boatState.seaCalm, maxRoll, maxPitch, maxY };
    });
    assert.equal(t8.seaCalm, true, 'T8: boatState.seaCalm should be true under prefers-reduced-motion');
    assert.ok(t8.maxRoll < 1e-4 && t8.maxPitch < 1e-4 && t8.maxY < 1e-4, `T8: boat moved under reduced motion: ${JSON.stringify(t8)}`);
    assert.deepEqual(rm.pageErrors, [], `T8 pageErrors: ${rm.pageErrors.join('; ')}`);
    assert.deepEqual(rm.consoleErrors, [], `T8 consoleErrors: ${rm.consoleErrors.join('; ')}`);
    console.log('[PASS] T8 prefers-reduced-motion calm sea & stationary boat');
    await rm.context.close();

    console.log('\nALL BOAT PHYSICS CHECKS PASSED!');
  } finally {
    server.close();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
