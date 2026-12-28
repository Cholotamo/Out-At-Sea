/**
 * Automated Playwright regression suite verifying the cabin door's intent-based
 * directional shoulder push, passive swing/auto-latch blocking, latch/detent
 * breaking, crate barricade honesty and the shut latch against the built ./index.html?test=1.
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

    const results = await page.evaluate(() => {
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      const DEG = Math.PI / 180;
      const door = t.constrained.find((c) => c.name === 'cabin door');
      const crate = t.props.find((p) => p.name === 'crate');
      const deckY = t.playerFeetY();
      const origCratePos = crate.body.translation();
      const origCrateRot = crate.body.rotation();

      t.startPlay(false);
      t.setSeaCalm(true);

      function pressKey(key, down) {
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
      }
      function releaseAllKeys() {
        ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((k) => pressKey(k, false));
      }
      function setDoor(thetaRad, omegaRad = 0) {
        // Door hinge axis is (0, -1, 0): positive theta/omega rotates about -Y.
        // Set COM linvel consistent with pure hinge rotation so Rapier's joint
        // solver doesn't kill 75% of omega on the first substep.
        const comR = door.colliderSpec.offset.x;
        const rx = Math.cos(thetaRad) * comR;
        const rz = Math.sin(thetaRad) * comR;
        door.body.setRotation({ x: 0, y: -Math.sin(thetaRad / 2), z: 0, w: Math.cos(thetaRad / 2) }, true);
        door.body.setAngvel({ x: 0, y: -omegaRad, z: 0 }, true);
        door.body.setLinvel({ x: -omegaRad * rz, y: 0, z: omegaRad * rx }, true);
        door.latchGraceUntil = 0;
        door.latchEngaged = thetaRad < door.latch.autoAngle;
        door.openDetent = thetaRad > door.joint.limits[1] - 0.16;
        door.bodyPushState.active = false;
        door.bodyPushState.sign = 0;
        door.bodyPushState.approach = 0;
        door.bodyPushState.torque = 0;
        door.detentTorque = 0;
      }
      function resetCrate() {
        crate.body.setTranslation({ x: origCratePos.x, y: origCratePos.y, z: origCratePos.z }, true);
        crate.body.setRotation({ x: origCrateRot.x, y: origCrateRot.y, z: origCrateRot.z, w: origCrateRot.w }, true);
        crate.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      function setPlayer(x, z, yaw) {
        t.player.x = x;
        t.player.z = z;
        t.player.yaw = yaw;
        t.player.vx = 0;
        t.player.vz = 0;
      }
      function stepFrames(n, onStep) {
        for (let i = 0; i < n; i++) {
          const prevX = t.player.x;
          const prevZ = t.player.z;
          t.updatePlayer(dt);
          t.stepPhysics(dt, prevX, prevZ);
          if (onStep) onStep(i);
        }
      }

      const out = {};

      // Scenario 1: Walk into room brushing 90° and 106° open door, then stop.
      out.s1 = {};
      for (const deg of [90, 106]) {
        const startTheta = deg * DEG;
        resetCrate();
        releaseAllKeys();
        setDoor(startTheta, 0);
        setPlayer(-1.03, 4.6, 0); // forward (-Z) into cabin while brushing door segment
        let minTheta = startTheta;
        pressKey('w', true);
        stepFrames(45, () => {
          minTheta = Math.min(minTheta, t.jointAngle(door));
        });
        const zAfterWalk = t.player.z;
        pressKey('w', false);
        // Allow input deceleration (~0.35 s = 25 frames), then measure drift over 65 frames.
        stepFrames(25, () => {
          minTheta = Math.min(minTheta, t.jointAngle(door));
        });
        const xSettle = t.player.x;
        const zSettle = t.player.z;
        stepFrames(65, () => {
          minTheta = Math.min(minTheta, t.jointAngle(door));
        });
        const driftAfterStop = Math.hypot(t.player.x - xSettle, t.player.z - zSettle);
        out.s1[deg] = {
          startTheta,
          minTheta,
          endTheta: t.jointAngle(door),
          zAfterWalk,
          driftAfterStop,
        };
      }

      // Scenario 2: Diagonal brush into doorway-facing side of 75° open door pushes it OPEN (away).
      resetCrate();
      releaseAllKeys();
      setDoor(75 * DEG, 0);
      setPlayer(-0.82, 4.75, 0.45); // aft deck walking diagonally forward-port into doorway face
      let s2Min = t.jointAngle(door);
      let s2Max = s2Min;
      pressKey('w', true);
      stepFrames(60, () => {
        const th = t.jointAngle(door);
        s2Min = Math.min(s2Min, th);
        s2Max = Math.max(s2Max, th);
      });
      pressKey('w', false);
      out.s2 = {
        startTheta: 75 * DEG,
        minTheta: s2Min,
        maxTheta: s2Max,
        endTheta: t.jointAngle(door),
      };

      // Scenario 3: Standing still next to open door (60°, 90°, 106°, both doorway and port sides).
      out.s3 = [];
      for (const deg of [60, 90, 106]) {
        const theta = deg * DEG;
        const dirX = Math.cos(theta);
        const dirZ = Math.sin(theta);
        // Normal pointing toward doorway (+X when theta=90) and port side (-X when theta=90).
        const nx = dirZ;
        const nz = -dirX;
        const midX = -1.37 + dirX * 0.55;
        const midZ = 3.94 + dirZ * 0.55;
        const dist = 0.345 + 0.008; // just clear of RADIUS (0.3) + playerBlocker.radius (0.045)
        for (const side of ['doorway', 'port']) {
          const sgn = side === 'doorway' ? 1 : -1;
          resetCrate();
          releaseAllKeys();
          setDoor(theta, 0);
          setPlayer(midX + nx * dist * sgn, midZ + nz * dist * sgn, 0);
          const x0 = t.player.x;
          const z0 = t.player.z;
          stepFrames(60);
          out.s3.push({
            deg,
            side,
            startTheta: theta,
            endTheta: t.jointAngle(door),
            deltaTheta: t.jointAngle(door) - theta,
            drift: Math.hypot(t.player.x - x0, t.player.z - z0),
          });
        }
      }

      // Scenario 4: Closed door from inside vs outside.
      resetCrate();
      releaseAllKeys();
      setDoor(0, 0);
      setPlayer(-0.93, 3.45, Math.PI); // inside cabin facing +Z (out)
      pressKey('w', true);
      stepFrames(90);
      pressKey('w', false);
      const s4Inside = {
        endTheta: t.jointAngle(door),
        playerZ: t.player.z,
      };

      resetCrate();
      releaseAllKeys();
      setDoor(0, 0);
      setPlayer(-0.93, 4.4, 0); // outside aft deck facing -Z (in)
      pressKey('w', true);
      stepFrames(60);
      pressKey('w', false);
      const s4Outside = {
        endTheta: t.jointAngle(door),
        playerZ: t.player.z,
      };
      out.s4 = { inside: s4Inside, outside: s4Outside };

      // Scenario 5: Back/port side of wide-open (106°) door.
      resetCrate();
      releaseAllKeys();
      setDoor(106 * DEG, 0);
      setPlayer(-1.9, 4.4, -Math.PI / 2); // port deck facing +X
      pressKey('w', true);
      stepFrames(60);
      const s5AfterPush = t.jointAngle(door);
      pressKey('w', false);
      stepFrames(60);
      out.s5 = {
        afterPushTheta: s5AfterPush,
        endTheta: t.jointAngle(door),
        endOmega: t.jointOmega(door),
      };

      // Scenario 6a: Fast closing fling vs stationary player in doorway.
      resetCrate();
      releaseAllKeys();
      setDoor(40 * DEG, -3.0); // closing fast at -3 rad/s
      setPlayer(-0.781, 3.938, 0); // stationary in doorway/closing path, clear of 40° slab and jamb
      const s6aX0 = t.player.x;
      const s6aZ0 = t.player.z;
      let s6aMinTheta = t.jointAngle(door);
      stepFrames(60, () => {
        s6aMinTheta = Math.min(s6aMinTheta, t.jointAngle(door));
      });
      out.s6a = {
        minTheta: s6aMinTheta,
        endTheta: t.jointAngle(door),
        endOmega: t.jointOmega(door),
        playerPush: Math.hypot(t.player.x - s6aX0, t.player.z - s6aZ0),
      };

      // Scenario 6b: Auto-latch creep vs stationary player right against doorway face.
      resetCrate();
      releaseAllKeys();
      const s6bStart = 7 * DEG;
      setDoor(s6bStart, 0);
      door.latchEngaged = true;
      // Closest point along 7° door around x=-0.93 (r ≈ 0.44 from hinge -1.37).
      const u7 = 0.44;
      const cx7 = -1.37 + Math.cos(s6bStart) * u7;
      const cz7 = 3.94 + Math.sin(s6bStart) * u7;
      // Doorway-side normal (pointing toward -Z inside cabin).
      const n7x = -Math.sin(s6bStart);
      const n7z = Math.cos(s6bStart);
      // Place player on the -Z (cabin/doorway) side so closing door moves into player.
      setPlayer(cx7 - n7x * 0.35, cz7 - n7z * 0.35, Math.PI);
      const s6bX0 = t.player.x;
      const s6bZ0 = t.player.z;
      stepFrames(90);
      out.s6b = {
        startTheta: s6bStart,
        endTheta: t.jointAngle(door),
        playerDrift: Math.hypot(t.player.x - s6bX0, t.player.z - s6bZ0),
        latchEngaged: door.latchEngaged,
      };

      // Scenario 7: Crate barricade honesty.
      releaseAllKeys();
      setDoor(0, 0);
      crate.body.setTranslation({ x: -0.82, y: deckY + 0.29, z: 4.32 }, true);
      crate.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      crate.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      crate.body.wakeUp();
      setPlayer(-0.93, 3.45, Math.PI); // inside cabin pushing +Z into closed door
      pressKey('w', true);
      stepFrames(90);
      pressKey('w', false);
      const ct = crate.body.translation();
      out.s7 = {
        endTheta: t.jointAngle(door),
        cratePos: { x: ct.x, y: ct.y, z: ct.z },
      };

      // Scenario 8: The latch: left a little ajar it draws itself shut, and a light knock does not open it.
      resetCrate();
      setPlayer(0, 9, 0);
      setDoor(5 * DEG, 0);
      stepFrames(120);
      out.s8 = { ajar: t.jointAngle(door), most: 0 };
      setDoor(0, 1);
      stepFrames(120, () => { out.s8.most = Math.max(out.s8.most, t.jointAngle(door)); });
      out.s8.end = t.jointAngle(door);

      resetCrate();
      return out;
    });

    const DEG = Math.PI / 180;

    // Assert Scenario 1
    for (const deg of [90, 106]) {
      const r = results.s1[deg];
      assert.ok(r.zAfterWalk < 4.15, `S1 (${deg}°): expected player to walk into doorway (z < 4.15), got z=${r.zAfterWalk.toFixed(4)}`);
      assert.ok(r.minTheta >= r.startTheta - 0.02, `S1 (${deg}°): door closed while walking in/stopping (start=${(r.startTheta / DEG).toFixed(2)}°, min=${(r.minTheta / DEG).toFixed(2)}°)`);
      assert.ok(r.driftAfterStop < 0.005, `S1 (${deg}°): player kept being pushed after stopping (drift=${r.driftAfterStop.toFixed(5)} m)`);
    }
    console.log(`[PASS] S1 walk-in & stop (90° min=${(results.s1[90].minTheta / DEG).toFixed(2)}° drift=${results.s1[90].driftAfterStop.toFixed(5)}m; 106° min=${(results.s1[106].minTheta / DEG).toFixed(2)}° drift=${results.s1[106].driftAfterStop.toFixed(5)}m)`);

    // Assert Scenario 2
    assert.ok(results.s2.minTheta >= results.s2.startTheta - 0.02, `S2: door closed during diagonal brush (min=${(results.s2.minTheta / DEG).toFixed(2)}°)`);
    assert.ok(results.s2.endTheta > 80 * DEG, `S2: expected diagonal brush to push 75° door past 80°, got ${(results.s2.endTheta / DEG).toFixed(2)}°`);
    console.log(`[PASS] S2 diagonal brush pushes 75° door open (${(results.s2.endTheta / DEG).toFixed(2)}°)`);

    // Assert Scenario 3
    for (const r of results.s3) {
      assert.ok(Math.abs(r.deltaTheta) < 0.02, `S3 (${r.deg}° ${r.side}): door moved while standing still (Δ=${(r.deltaTheta / DEG).toFixed(2)}°)`);
      assert.ok(r.drift < 0.002, `S3 (${r.deg}° ${r.side}): player drifted while standing still (${r.drift.toFixed(5)} m)`);
    }
    console.log(`[PASS] S3 standing still near 60°/90°/106° door (both sides, max |Δ|=${Math.max(...results.s3.map((r) => Math.abs(r.deltaTheta) / DEG)).toFixed(3)}°)`);

    // Assert Scenario 4
    assert.ok(results.s4.inside.endTheta > 0.6, `S4 inside: expected closed latch to break and open > 35° (0.6 rad), got ${(results.s4.inside.endTheta / DEG).toFixed(2)}°`);
    assert.ok(results.s4.outside.endTheta < 0.03, `S4 outside: expected closed door to stay shut (< 0.03 rad), got ${(results.s4.outside.endTheta / DEG).toFixed(2)}°`);
    console.log(`[PASS] S4 closed door (inside=${(results.s4.inside.endTheta / DEG).toFixed(2)}°, outside=${(results.s4.outside.endTheta / DEG).toFixed(2)}°)`);

    // Assert Scenario 5
    assert.ok(results.s5.afterPushTheta < 85 * DEG, `S5: expected port-side push to break 106° detent and close < 85°, got ${(results.s5.afterPushTheta / DEG).toFixed(2)}°`);
    assert.ok(Math.abs(results.s5.endOmega) < 0.05, `S5: expected door to coast to rest (|omega| < 0.05), got ${results.s5.endOmega.toFixed(4)}`);
    console.log(`[PASS] S5 back/port push breaks 106° detent (afterPush=${(results.s5.afterPushTheta / DEG).toFixed(2)}°, end=${(results.s5.endTheta / DEG).toFixed(2)}°, omega=${results.s5.endOmega.toFixed(4)})`);

    // Assert Scenario 6a
    assert.ok(Math.abs(results.s6a.endOmega) < 0.15, `S6a: expected fast closing door to stop (|omega| < 0.15), got ${results.s6a.endOmega.toFixed(4)}`);
    assert.ok(results.s6a.endTheta > 0.15, `S6a: door closed past stationary player (${(results.s6a.endTheta / DEG).toFixed(2)}°)`);
    assert.ok(results.s6a.playerPush < 0.08, `S6a: swinging door shoved stationary player too far (${results.s6a.playerPush.toFixed(4)} m)`);
    console.log(`[PASS] S6a fast fling blocked (end=${(results.s6a.endTheta / DEG).toFixed(2)}°, omega=${results.s6a.endOmega.toFixed(4)}, push=${results.s6a.playerPush.toFixed(4)}m)`);

    // Assert Scenario 6b
    assert.ok(results.s6b.endTheta > 0.09, `S6b: auto-latch crept shut against stationary player (end=${(results.s6b.endTheta / DEG).toFixed(2)}°)`);
    assert.ok(results.s6b.playerDrift < 0.01, `S6b: auto-latch pushed stationary player (${results.s6b.playerDrift.toFixed(5)} m)`);
    console.log(`[PASS] S6b auto-latch creep blocked (start=${(results.s6b.startTheta / DEG).toFixed(2)}°, end=${(results.s6b.endTheta / DEG).toFixed(2)}°, drift=${results.s6b.playerDrift.toFixed(5)}m)`);

    // Assert Scenario 7
    assert.ok(results.s7.endTheta < 0.35, `S7: crate barricade failed (door opened to ${(results.s7.endTheta / DEG).toFixed(2)}°)`);
    console.log(`[PASS] S7 crate barricade holds (end=${(results.s7.endTheta / DEG).toFixed(2)}°, crateZ=${results.s7.cratePos.z.toFixed(3)})`);

    // Assert Scenario 8
    const s8 = results.s8, said8 = `(ajar 5° ends ${(s8.ajar / DEG).toFixed(2)}°, knocked to ${(s8.most / DEG).toFixed(1)}°, ends ${(s8.end / DEG).toFixed(2)}°)`;
    assert.ok(Math.abs(s8.ajar) < 0.005, `S8: left ajar, it does not draw itself shut ${said8}`);
    assert.ok(s8.most < 0.16 && Math.abs(s8.end) < 0.005, `S8: a light knock opens it ${said8}`);
    console.log(`[PASS] S8 the latch draws it shut and holds it ${said8}`);

    assert.deepEqual(pageErrors, [], `pageErrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `consoleErrors: ${consoleErrors.join('; ')}`);
    console.log('\nALL CABIN DOOR CHECKS PASSED!');
    await context.close();
  } finally {
    server.close();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
