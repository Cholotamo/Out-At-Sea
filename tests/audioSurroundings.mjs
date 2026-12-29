/**
 * Automated Playwright verification suite for Out-At-Sea audio (Slices 1-5):
 * offline base64 MP3 decoding (HTTP, file://, Vite dev), start-card silence
 * & unlock, rail proximity/panning, yaw inversion, look-down boost, cabin
 * cabin & hinged door muffling, engine door-leak, seaCalm softening,
 * M mute toggle, roll-reactive creaks, material impacts/slams/splashes,
 * continuous drag/roll/hinge loops, footsteps/rustles/latch, cues and gulls,
 * and the opt-in ?audioDebug=1 tuner panel.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builtHtmlPath = path.join(repoRoot, 'index.html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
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

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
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
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
}

async function runAudioSuite(browser, url, { allowOrigin = null, disallowAllNetwork = false, label }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  const badRequests = [];

  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (req) => {
    const u = req.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    if (disallowAllNetwork) {
      if (!u.startsWith('file://')) badRequests.push(u);
      return;
    }
    if (allowOrigin && !u.startsWith(allowOrigin)) {
      badRequests.push(u);
    }
  });

  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(
    () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
    null,
    { timeout: 15000 }
  );

  // 1. Before startPlay: completely silent/inactive, no debug UI.
  const before = await page.evaluate(() => ({
    audio: window.__littleTugTest.getAudioState(),
    hasDebugPanel: !!document.getElementById('audioDebug'),
  }));
  assert.equal(before.audio.started, false, `${label}: audio should not start on start card`);
  assert.equal(before.audio.unlocked, false, `${label}: audio should not be unlocked before start`);
  assert.equal(before.audio.decodedCount, 0, `${label}: buffers should not decode before start`);
  assert.equal(before.hasDebugPanel, false, `${label}: #audioDebug must not render without ?audioDebug=1`);

  // 2. Start via real #startBtn click and wait for all 67 MP3 buffers to decode.
  await page.click('#startBtn');
  await page.waitForFunction(
    () => {
      const a = window.__littleTugTest.getAudioState();
      return a.buffersReady && a.boatBuffersReady && a.impactBuffersReady &&
        a.continuousBuffersReady && a.playerBuffersReady && a.gullBuffersReady && a.decodedCount === 67;
    },
    null,
    { timeout: 25000 }
  );

  const afterStart = await page.evaluate(() => window.__littleTugTest.getAudioState());
  assert.equal(afterStart.started, true, `${label}: audio started after #startBtn`);
  assert.equal(afterStart.decodedCount, 67, `${label}: expected 67 decoded buffers`);
  assert.equal(afterStart.decodeErrors, 0, `${label}: expected 0 decode errors`);

  await takeOver(page);

  // 3. Evaluate Slice 1 + Slice 2 checks.
  const res = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const door = t.constrained.find((c) => c.name === 'cabin door');
    const crate = t.props.find((p) => p.name === 'crate');

    function setDoor(thetaRad) {
      door.body.setRotation({ x: 0, y: -Math.sin(thetaRad / 2), z: 0, w: Math.cos(thetaRad / 2) }, true);
      door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      door.latchEngaged = thetaRad < door.latch.autoAngle;
      door.openDetent = thetaRad > door.joint.limits[1] - 0.16;
    }

    function sample(x, z, yaw, pitch, doorRad, calm) {
      t.setSeaCalm(!!calm);
      t.player.x = x;
      t.player.z = z;
      t.player.yaw = yaw;
      t.player.pitch = pitch;
      setDoor(doorRad);
      t.updateAudio(1 / 60);
      return t.getAudioState();
    }

    const centerDeck = sample(0, 6, 0, 0, 0, false);
    const stbdRail = sample(3.2, 0, 0, 0, 0, false);
    const portRail = sample(-3.2, 0, 0, 0, 0, false);
    const stbdTurned = sample(3.2, 0, Math.PI, 0, 0, false);
    const stbdLookDown = sample(3.2, 0, 0, -0.8, 0, false);
    const stbdCalm = sample(3.2, 0, 0, 0, 0, true);

    const cabinOpen = sample(-0.93, 3.1, 0, 0, 1.3, false);
    const cabinShut = sample(-0.93, 3.1, 0, 0, 0, false);
    const doorOutOpen = sample(-0.93, 4.6, 0, 0, 1.3, false);
    const doorOutShut = sample(-0.93, 4.6, 0, 0, 0, false);

    // M hotkey mute toggle.
    const muted0 = t.getAudioState().muted;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
    const muted1 = t.getAudioState().muted;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
    const muted2 = t.getAudioState().muted;

    // --- Slice 2: Roll-reactive water lap modulation ---
    t.setSeaCalm(false);
    t.resetCreakCooldowns();
    t.player.x = 0; t.player.z = 6; t.player.yaw = 0; t.player.pitch = 0;
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -0.05 }, { x: 0, y: 0.15, z: 0 }, { x: 0, y: 0, z: -0.04 }, true);
    t.updateAudio(1 / 60);
    const rollStbdCenter = t.getAudioState().metrics;
    const afterStrongTrigger = t.getAudioState().creaks;

    // Immediately updating again while activeUntil guards monophonic rocking creaks.
    t.updateAudio(1 / 60);
    const afterMonophonicGuard = t.getAudioState().creaks;

    // Starboard rail dipping vs flat.
    t.player.x = 3.2;
    t.updateAudio(1 / 60);
    const rollStbdRail = t.getAudioState().metrics;

    // Flip roll positive (port dip): center-deck pan should nudge port (< -0.03).
    t.player.x = 0;
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.05 }, { x: 0, y: 0.15, z: 0 }, { x: 0, y: 0, z: 0.04 }, true);
    t.updateAudio(1 / 60);
    const rollPortCenter = t.getAudioState().metrics;

    // Weak rocking creak trigger.
    t.resetCreakCooldowns();
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.025 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.016 }, true);
    t.updateAudio(1 / 60);
    const afterWeakTrigger = t.getAudioState().creaks;

    // Release manual lock & test seaCalm honesty.
    t.setBoatPose(null);
    t.resetCreakCooldowns();
    t.setSeaCalm(true);
    t.updateAudio(1 / 60);
    const calmBefore = t.getAudioState();
    const calmImpactOk = t.notifyDeckPropLanding(crate, 14, 0, 5, { force: true });
    const calmAfterImpact = t.getAudioState();

    // Footstep stride tracking (20 small steps of 0.1m each at 60Hz -> 2.0m walked cleanly).
    t.player.x = 0; t.player.z = 6;
    t.updateAudio(1 / 60);
    for (let i = 0; i < 20; i++) {
      t.player.z += 0.1;
      t.updateAudio(1 / 60);
    }
    const afterWalk = t.getAudioState();

    return {
      centerDeck: centerDeck.metrics,
      stbdRail: stbdRail.metrics,
      portRail: portRail.metrics,
      stbdTurned: stbdTurned.metrics,
      stbdLookDown: stbdLookDown.metrics,
      stbdCalm: stbdCalm.metrics,
      cabinOpen: cabinOpen.metrics,
      cabinShut: cabinShut.metrics,
      doorOutOpen: doorOutOpen.metrics,
      doorOutShut: doorOutShut.metrics,
      muteCycle: [muted0, muted1, muted2],
      rollStbdCenter,
      rollStbdRail,
      rollPortCenter,
      afterStrongTrigger,
      afterMonophonicGuard,
      afterWeakTrigger,
      calmBefore,
      calmImpactOk,
      calmAfterImpact,
      afterWalk,
    };
  });

  // Rail proximity & stereo panning (Slice 1)
  assert.ok(res.stbdRail.waterLapGain > res.centerDeck.waterLapGain * 1.8, `${label}: starboard rail should boost water lap`);
  assert.ok(res.stbdRail.railFactor > res.centerDeck.railFactor + 0.5, `${label}: starboard railFactor should increase`);
  assert.ok(res.stbdRail.waterLapPan > 0.25, `${label}: starboard rail pan should be > 0.25 (got ${res.stbdRail.waterLapPan})`);
  assert.ok(res.portRail.waterLapPan < -0.25, `${label}: port rail pan should be < -0.25 (got ${res.portRail.waterLapPan})`);
  assert.ok(res.stbdTurned.waterLapPan < -0.25, `${label}: turned 180 at starboard rail pan should flip < -0.25 (got ${res.stbdTurned.waterLapPan})`);

  // Look-down boost
  assert.ok(res.stbdLookDown.waterLapGain > res.stbdRail.waterLapGain, `${label}: looking down should boost water lap`);

  // Cabin & door muffling + boatBusGain boost
  assert.ok(res.cabinOpen.enclosure >= 0.40 && res.cabinOpen.enclosure <= 0.55, `${label}: cabin open enclosure (${res.cabinOpen.enclosure})`);
  assert.ok(res.cabinOpen.outdoorCutoffHz >= 2000 && res.cabinOpen.outdoorCutoffHz <= 3200, `${label}: cabin open cutoff (${res.cabinOpen.outdoorCutoffHz})`);
  assert.ok(res.cabinShut.enclosure > 0.90, `${label}: cabin shut enclosure (${res.cabinShut.enclosure})`);
  assert.ok(res.cabinShut.outdoorCutoffHz <= 900, `${label}: cabin shut cutoff (${res.cabinShut.outdoorCutoffHz})`);
  assert.ok(res.cabinShut.mainGain < res.cabinOpen.mainGain * 0.6, `${label}: shutting door should muffle harbour main bed`);
  assert.ok(res.cabinShut.waterLapGain < res.cabinOpen.waterLapGain * 0.6, `${label}: shutting door should muffle water lap`);
  assert.ok(res.cabinShut.engineGain > res.centerDeck.engineGain * 0.95, `${label}: engine should feel warmer/closer in cabin`);
  assert.ok(Math.abs(res.cabinShut.boatBusGain - 1.2) < 0.02, `${label}: cabin boatBusGain should be ~1.20 (got ${res.cabinShut.boatBusGain})`);
  assert.ok(Math.abs(res.centerDeck.boatBusGain - 1.0) < 0.02, `${label}: deck boatBusGain should be ~1.00 (got ${res.centerDeck.boatBusGain})`);
  assert.ok(res.doorOutOpen.doorLeak > 0.5, `${label}: open door leak should be active outside doorway`);
  assert.ok(res.doorOutOpen.engineGain > res.doorOutShut.engineGain, `${label}: open doorway should leak engine warmth outside`);

  // seaCalm softening (Slice 1) + rocking silence / impact allowed (Slice 2)
  assert.ok(res.stbdCalm.waterLapGain < res.stbdRail.waterLapGain, `${label}: seaCalm should soften water lap`);
  assert.ok(res.stbdCalm.mainGain > 0 && res.stbdCalm.engineGain > 0, `${label}: seaCalm keeps harbour & engine running`);
  assert.equal(res.calmBefore.metrics.waterLapRollMul, 1.0, `${label}: seaCalm waterLapRollMul must be 1.0`);
  assert.equal(res.calmBefore.creaks.counts.weak, res.afterWeakTrigger.counts.weak, `${label}: seaCalm must not trigger weak rocking creaks`);
  assert.equal(res.calmBefore.creaks.counts.strong, res.afterWeakTrigger.counts.strong, `${label}: seaCalm must not trigger strong rocking creaks`);
  assert.equal(res.calmImpactOk, true, `${label}: forced prop deck impact creak should fire in seaCalm`);
  assert.equal(res.calmAfterImpact.creaks.counts.impact, res.calmBefore.creaks.counts.impact + 1, `${label}: impact count increments in seaCalm`);
  assert.equal(res.calmAfterImpact.creaks.lastType, 'impact', `${label}: lastType updates to impact`);

  // Roll-reactive water lap modulation (Slice 2)
  assert.ok(res.rollStbdCenter.waterLapRollMul > 1.08, `${label}: rolling should boost waterLapRollMul > 1.08 (got ${res.rollStbdCenter.waterLapRollMul})`);
  assert.ok(res.rollStbdCenter.waterLapPan > 0.03, `${label}: starboard dip should nudge center pan > 0.03 (got ${res.rollStbdCenter.waterLapPan})`);
  assert.ok(res.rollPortCenter.waterLapPan < -0.03, `${label}: port dip should nudge center pan < -0.03 (got ${res.rollPortCenter.waterLapPan})`);
  assert.ok(res.rollStbdRail.waterLapGain > res.stbdRail.waterLapGain, `${label}: dipping starboard rail should raise water lap gain`);

  // Rocking creaks & monophonic guard (Slice 2)
  assert.equal(res.afterStrongTrigger.counts.strong, 1, `${label}: strong roll pose should trigger strong creak`);
  assert.equal(res.afterMonophonicGuard.counts.strong, 1, `${label}: monophonic guard prevents double strong creak`);
  assert.equal(res.afterMonophonicGuard.counts.weak, 0, `${label}: monophonic guard prevents weak creak over active strong`);
  assert.equal(res.afterWeakTrigger.counts.weak, 1, `${label}: gentle roll pose should trigger weak creak`);

  // Mute toggle
  assert.deepEqual(res.muteCycle, [false, true, false], `${label}: M key should toggle mute false -> true -> false`);

  // --- Slice 3 Batch A: material routing & prop-vs-prop pairing (<= 7 voices) ---
  const batchA = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const crate = t.props.find((p) => p.name === 'crate');
    const bucket = t.props.find((p) => p.name === 'bucket');
    const wrench = t.props.find((p) => p.name === 'wrench');
    t.setSeaCalm(true);
    t.player.x = 0; t.player.z = 6; t.player.yaw = 0; t.player.pitch = 0;
    t.updateAudio(1 / 60);
    t.resetImpactState(0);

    const c0 = { ...t.getAudioState().impacts.counts };
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: 0, localZ: 6, force: true });
    const cCrate = t.getAudioState().impacts.counts.crate;
    t.notifyPropImpact({ propA: bucket, surfaceMaterial: 'wood', impactSpeed: 3.2, localX: 0, localZ: 6, force: true });
    const cBktBig = t.getAudioState().impacts.counts.metalBig;
    t.notifyPropImpact({ propA: bucket, surfaceMaterial: 'wood', impactSpeed: 1.0, localX: 0, localZ: 6, force: true });
    const cBktSm = t.getAudioState().impacts.counts.metalSmall;
    t.notifyPropImpact({ propA: wrench, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: 0, localZ: 6, force: true });
    const cWrench = t.getAudioState().impacts.counts.wrench;
    t.notifyPropImpact({ propA: wrench, surfaceMaterial: 'metal', impactSpeed: 3.0, localX: 0, localZ: 6, force: true });
    const cWrenchMetal = t.getAudioState().impacts.counts.metalSmall;

    const beforePair = { ...t.getAudioState().impacts.counts };
    t.notifyPropImpact({ propA: wrench, propB: bucket, impactSpeed: 3.5, localX: 0, localZ: 6, force: true });
    const afterPair = { ...t.getAudioState().impacts.counts };

    return { c0, cCrate, cBktBig, cBktSm, cWrench, cWrenchMetal, beforePair, afterPair };
  });
  assert.equal(batchA.cCrate, batchA.c0.crate + 1, `${label}: crate on wood increments crate count`);
  assert.equal(batchA.cBktBig, batchA.c0.metalBig + 1, `${label}: hard bucket hit increments metalBig`);
  assert.equal(batchA.cBktSm, batchA.c0.metalSmall + 1, `${label}: light bucket tap increments metalSmall`);
  assert.equal(batchA.cWrench, batchA.c0.wrench + 1, `${label}: wrench on wood increments wrench count`);
  assert.equal(batchA.cWrenchMetal, batchA.cBktSm + 1, `${label}: wrench on metal increments metalSmall`);
  assert.equal(batchA.afterPair.metalSmall, batchA.beforePair.metalSmall + 1, `${label}: wrench+bucket pair triggers metalSmall`);
  assert.equal(batchA.afterPair.metalBig, batchA.beforePair.metalBig + 1, `${label}: wrench+bucket pair triggers metalBig`);

  await page.waitForFunction(() => window.__littleTugTest.getAudioState().impacts.activeVoices === 0, null, { timeout: 5000 });

  // --- Slice 3 Batch B: soft rope coil, held bumps, pan, rolloff, cross-door muffling ---
  const batchB = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const crate = t.props.find((p) => p.name === 'crate');
    const door = t.constrained.find((c) => c.name === 'cabin door');
    door.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    t.setSeaCalm(true);
    t.player.x = 0; t.player.z = 6; t.player.yaw = 0; t.player.pitch = 0;
    t.updateAudio(1 / 60);
    t.resetImpactState(0);

    // Held bump threshold (silent at 0.70 < 0.90, fires at 1.20 >= 0.90)
    const heldLow = t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 0.70, localX: 0, localZ: 6, isHeldA: true });
    const heldHigh = t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 1.20, localX: 0, localZ: 6, isHeldA: true });

    // Soft rope coil vs wood deck attenuation (same speed & distance, ignore random jitter margin)
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: 0, localZ: 6, force: true });
    const woodImp = t.getAudioState().impacts;
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'soft', impactSpeed: 3.0, localX: 0, localZ: 6, force: true });
    const softImp = t.getAudioState().impacts;

    // Spatial pan & distance rolloff
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: 3.0, localZ: 6, force: true });
    const nearStbd = t.getAudioState().impacts;
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: 0, localZ: -9.0, force: true });
    const farBow = t.getAudioState().impacts;

    // Cross-door muffling: player inside shut cabin
    t.player.x = -0.93; t.player.z = 3.1;
    t.updateAudio(1 / 60);
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: 0, localZ: 7.0, force: true });
    const crossDeck = t.getAudioState().impacts;
    t.notifyPropImpact({ propA: crate, surfaceMaterial: 'wood', impactSpeed: 3.0, localX: -0.93, localZ: 3.0, force: true });
    const insideSame = t.getAudioState().impacts;

    return { heldLow, heldHigh, woodImp, softImp, nearStbd, farBow, crossDeck, insideSame };
  });
  assert.equal(batchB.heldLow, false, `${label}: held bump below 0.90 m/s stays silent`);
  assert.equal(batchB.heldHigh, true, `${label}: held bump above 0.90 m/s triggers`);
  assert.ok(batchB.softImp.lastGain < batchB.woodImp.lastGain * 0.65, `${label}: soft rope coil attenuates impact gain`);
  assert.ok(batchB.softImp.lastCutoffHz > 0 && batchB.softImp.lastCutoffHz <= 2200, `${label}: soft rope coil softens lowpass`);
  assert.ok(batchB.nearStbd.lastPan > 0.25, `${label}: starboard impact pans positive (${batchB.nearStbd.lastPan})`);
  assert.ok(batchB.farBow.lastDistMul < batchB.nearStbd.lastDistMul * 0.75, `${label}: far bow impact rolls off distance (${batchB.farBow.lastDistMul} vs ${batchB.nearStbd.lastDistMul})`);
  assert.equal(batchB.crossDeck.lastMuffled, true, `${label}: deck impact from shut cabin is muffled`);
  assert.ok(batchB.crossDeck.lastCutoffHz <= 900, `${label}: cross-door shut cutoff <= 900Hz (${batchB.crossDeck.lastCutoffHz})`);
  // Each blow differs a little by chance; what is left once the distance is taken out.
  const loud = (q) => q.lastGain / q.lastDistMul;
  assert.ok(loud(batchB.crossDeck) < loud(batchB.insideSame) * 0.6, `${label}: and quieter through the shut door (${loud(batchB.crossDeck)} vs ${loud(batchB.insideSame)})`);
  assert.equal(batchB.insideSame.lastMuffled, false, `${label}: impact inside same cabin stays unmuffled`);

  await page.waitForFunction(() => window.__littleTugTest.getAudioState().impacts.activeVoices === 0, null, { timeout: 5000 });

  // --- Slice 3 Batch C: slams, splashes & real Rapier crate drop via EventQueue ---
  const batchC = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const door = t.constrained.find((c) => c.name === 'cabin door');
    const hatch = t.constrained.find((c) => c.name === 'fore hatch');
    const crate = t.props.find((p) => p.name === 'crate');
    const bucket = t.props.find((p) => p.name === 'bucket');
    const wrench = t.props.find((p) => p.name === 'wrench');

    door.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    t.setSeaCalm(true);
    t.player.x = -0.93; t.player.z = 3.1; t.player.yaw = 0; t.player.pitch = 0;
    t.updateAudio(1 / 60);
    t.resetImpactState(0);
    t.resetCreakCooldowns();

    // Cabin door closing slam stays unmuffled from inside cabin (door threshold).
    t.notifyJointSlam(door, 'close', 3.0, -0.93, 3.94, { force: true });
    const doorClose = t.getAudioState().impacts;
    t.notifyJointSlam(door, 'open', 3.0, -0.93, 3.94, { force: true });
    const doorOpen = t.getAudioState().impacts;

    // Hard fore hatch closing slam triggers hatchSlam + layered hull knock creak.
    const creakBefore = t.getAudioState().creaks.counts.impact;
    t.notifyJointSlam(hatch, 'close', 3.2, 0, -7.4, { force: true });
    const hatchClose = t.getAudioState().impacts;
    const creakAfter = t.getAudioState().creaks.counts.impact;

    // Water splashes (crate/bucket big, wrench small; muffled from shut cabin).
    const sp0 = { ...t.getAudioState().impacts.counts };
    t.notifyWaterSplash(crate, 4.0, 4.5, 0, { force: true });
    t.notifyWaterSplash(bucket, 3.5, -4.5, 0, { force: true });
    t.notifyWaterSplash(wrench, 3.0, 4.5, 0, { force: true });
    const wrenchSplash = t.getAudioState().impacts;

    // Real Rapier crate drop on wood deck (fires EventQueue -> notifyPropImpact!).
    t.player.x = 0; t.player.z = 5.0;
    t.updateAudio(1 / 60);
    const crateBeforeDrop = t.getAudioState().impacts.counts.crate;
    const deckY = 1.68;   // DECK_WORLD_Y: feet height follows the cabin floor
    crate.body.setTranslation({ x: 0.4, y: deckY + 1.25, z: 6.4 }, true);
    crate.body.setLinvel({ x: 0, y: -2.5, z: 0 }, true);
    crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    crate.body.wakeUp();
    for (let i = 0; i < 30; i++) {
      t.stepPhysics(1 / 60, t.player.x, t.player.z);
    }
    const crateAfterDrop = t.getAudioState().impacts.counts.crate;

    return { doorClose, doorOpen, hatchClose, creakBefore, creakAfter, sp0, wrenchSplash, crateBeforeDrop, crateAfterDrop };
  });
  assert.equal(batchC.doorClose.lastMuffled, false, `${label}: cabin door slam stays crisp from inside cabin`);
  assert.equal(batchC.doorOpen.counts.doorSlam, batchC.doorClose.counts.doorSlam + 1, `${label}: cabin door open stop increments doorSlam`);
  assert.ok(batchC.hatchClose.counts.hatchSlam >= 1, `${label}: hatch closing slam increments hatchSlam`);
  assert.equal(batchC.creakAfter, batchC.creakBefore + 1, `${label}: hard hatch slam layers a hull knock creak`);
  assert.equal(batchC.wrenchSplash.counts.splashBig, batchC.sp0.splashBig + 2, `${label}: crate & bucket water entry increment splashBig`);
  assert.equal(batchC.wrenchSplash.counts.splashSmall, batchC.sp0.splashSmall + 1, `${label}: wrench water entry increments splashSmall`);
  assert.equal(batchC.wrenchSplash.lastMuffled, true, `${label}: water splash is muffled from inside shut cabin`);
  assert.ok(batchC.wrenchSplash.lastCutoffHz <= 900, `${label}: water splash shut cutoff <= 900Hz (${batchC.wrenchSplash.lastCutoffHz})`);
  assert.ok(batchC.crateAfterDrop > batchC.crateBeforeDrop, `${label}: real Rapier crate drop triggers crate impact via EventQueue`);

  await page.waitForFunction(() => window.__littleTugTest.getAudioState().impacts.activeVoices === 0, null, { timeout: 6000 });

  // --- Drag beds: steady level in 50 ms blocks all the way round the loop (no pulse, no gaps) ---
  const beds = await page.evaluate(() => ['wood', 'metal', 'small'].map((name) => {
    const buf = window.__littleTugTest.getAudioBuffer(`cont_drag_${name}_bed`);
    if (!buf) return { name, missing: true };
    const d = buf.getChannelData(0);
    const n = Math.round(buf.sampleRate * 0.05);
    const db = [];
    for (let p = 0; p < d.length; p += n >> 1) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += d[(p + i) % d.length] ** 2;
      db.push(10 * Math.log10(sum / n + 1e-12));
    }
    db.sort((a, b) => a - b);
    const at = (q) => db[Math.floor(q * (db.length - 1))];
    return { name, sec: buf.duration, swing: at(0.95) - at(0.05), deepest: at(1) - at(0) };
  }));
  for (const bed of beds) {
    assert.ok(!bed.missing, `${label}: ${bed.name} drag bed built`);
    assert.ok(bed.sec > 4, `${label}: ${bed.name} drag bed is long enough not to repeat audibly (${bed.sec}s)`);
    assert.ok(bed.swing < 6, `${label}: ${bed.name} drag bed level swing < 6 dB (${bed.swing.toFixed(1)})`);
    assert.ok(bed.deepest < 12, `${label}: ${bed.name} drag bed never dips 12 dB below its peak (${bed.deepest.toFixed(1)})`);
  }

  // --- Slice 4 Batch D: continuous drag, tipped bucket roll+skid, fresh start points, held scrape, hinges & deadzone ---
  const batchD = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const crate = t.props.find((p) => p.name === 'crate');
    const bucket = t.props.find((p) => p.name === 'bucket');
    const wrench = t.props.find((p) => p.name === 'wrench');
    const door = t.constrained.find((c) => c.name === 'cabin door');
    const hatch = t.constrained.find((c) => c.name === 'fore hatch');

    t.stopAllContinuousVoices();
    t.setSeaCalm(true);
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, true);
    t.player.x = 0; t.player.z = 5.0; t.player.yaw = 0; t.player.pitch = 0;
    const deckY = 1.68;   // DECK_WORLD_Y: feet height follows the cabin floor
    door.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    hatch.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    hatch.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    hatch.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    t.updateAudio(1 / 60);

    // Park non-active props away from the aft deck sliding lane.
    bucket.body.setTranslation({ x: -1.6, y: deckY + 0.30, z: 7.4 }, true);
    bucket.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    bucket.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    wrench.body.setTranslation({ x: 1.6, y: deckY + 0.15, z: 7.4 }, true);
    wrench.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    wrench.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

    // 1. Real physics crate drag on deck.
    crate.body.setTranslation({ x: 0.0, y: deckY + 0.25, z: 6.2 }, true);
    crate.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    crate.body.setLinvel({ x: 1.5, y: 0, z: 0 }, true);
    crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    crate.body.wakeUp();
    for (let i = 0; i < 4; i++) {
      t.stepPhysics(1 / 60, t.player.x, t.player.z);
    }
    t.updateAudio(1 / 60);
    const crateDrag = {
      motion: { ...crate.audioMotion },
      voice: { ...t.getAudioState().continuous.voices['drag:crate'] },
    };

    // 2. Real physics tipped bucket pure roll vs skid blend.
    t.stopAllContinuousVoices();
    crate.body.setTranslation({ x: -1.6, y: deckY + 0.30, z: 7.4 }, true);
    crate.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const qSide = { x: Math.sin(Math.PI / 4), y: 0, z: 0, w: Math.cos(Math.PI / 4) };
    bucket.body.setTranslation({ x: -0.4, y: deckY + 0.27, z: 6.2 }, true);
    bucket.body.setRotation(qSide, true);
    bucket.body.setAngvel({ x: 0, y: 0, z: -4.0 }, true);
    bucket.body.setLinvel({ x: 0.97, y: 0, z: 0 }, true);
    bucket.body.wakeUp();
    for (let i = 0; i < 10; i++) {
      t.stepPhysics(1 / 60, t.player.x, t.player.z);
    }
    // Clear any initial settle skid voice so pure roll state reads cleanly.
    t.stopAllContinuousVoices();
    bucket.body.setAngvel({ x: 0, y: 0, z: -4.0 }, true);
    bucket.body.setLinvel({ x: 0.97, y: 0, z: 0 }, true);
    t.stepPhysics(1 / 60, t.player.x, t.player.z);
    t.updateAudio(1 / 60);
    const bucketPureRoll = {
      motion: { ...bucket.audioMotion },
      rollVoice: t.getAudioState().continuous.voices['roll:bucket'] || null,
      dragVoice: t.getAudioState().continuous.voices['drag:bucket'] || null,
    };

    // Now skid the rolling bucket sideways.
    bucket.body.setRotation(qSide, true);
    bucket.body.setAngvel({ x: 0, y: 0, z: -4.0 }, true);
    bucket.body.setLinvel({ x: 2.6, y: 0, z: 0 }, true);
    bucket.body.wakeUp();
    for (let i = 0; i < 3; i++) {
      t.stepPhysics(1 / 60, t.player.x, t.player.z);
    }
    t.updateAudio(1 / 60);
    const bucketSkid = {
      motion: { ...bucket.audioMotion },
      rollVoice: t.getAudioState().continuous.voices['roll:bucket'] || null,
      dragVoice: t.getAudioState().continuous.voices['drag:bucket'] || null,
    };

    // 3. Wrench drag (dragging_small) + brief hop keeps the voice, real rest releases it, next drag starts elsewhere.
    t.stopAllContinuousVoices();
    crate.audioMotion = { contactActive: false, slideSpeed: 0, rollSpeed: 0, localX: 0, localZ: 6, isHeld: false };
    bucket.audioMotion = { contactActive: false, slideSpeed: 0, rollSpeed: 0, localX: 0, localZ: 6, isHeld: false };
    door.audioMotion = { omegaAbs: 0, localX: -0.93, localZ: 3.94 };
    hatch.audioMotion = { omegaAbs: 0, localX: 0, localZ: -7.4 };
    wrench.audioMotion = { contactActive: true, slideSpeed: 1.0, rollSpeed: 0, localX: 0, localZ: 6, isHeld: false };
    t.updateAudio(1 / 60);
    const wFirst = { ...t.getAudioState().continuous.voices['drag:wrench'] };

    wrench.audioMotion.slideSpeed = 0;
    for (let i = 0; i < 2; i++) t.updateAudio(0.1);
    const wHop = { ...t.getAudioState().continuous.voices['drag:wrench'] };
    for (let i = 0; i < 5; i++) t.updateAudio(0.1);
    const wStopped = { ...t.getAudioState().continuous.voices['drag:wrench'] };

    wrench.audioMotion.slideSpeed = 1.0;
    t.updateAudio(1 / 60);
    const wSecond = { ...t.getAudioState().continuous.voices['drag:wrench'] };

    // 4. Held-prop scraping stays audible.
    wrench.audioMotion.slideSpeed = 0;
    crate.audioMotion = { contactActive: true, slideSpeed: 1.1, rollSpeed: 0, localX: 0, localZ: 6, isHeld: true };
    t.updateAudio(1 / 60);
    const heldCrate = { ...t.getAudioState().continuous.voices['drag:crate'] };

    // 4b. Bedding: cloth replaces the prop's own scrape, and every prop thumps; the chair knocks.
    crate.audioMotion.onBedding = true;
    for (let i = 0; i < 8; i++) t.updateAudio(0.1);
    const v4 = t.getAudioState().continuous.voices;
    const bedding = { fabric: { ...v4['fabric:crate'] }, wood: { ...v4['drag:crate'] }, thumps: [] };
    crate.audioMotion.onBedding = false;
    crate.audioMotion.slideSpeed = 0;
    const chair = t.props.find((p) => p.name === 'chair');
    chair.audioMotion = { contactActive: true, slideSpeed: 1.1, rollSpeed: 0, localX: 0, localZ: 6, isHeld: false };
    t.updateAudio(1 / 60);
    bedding.chairDrag = { ...t.getAudioState().continuous.voices['drag:chair'] };
    chair.audioMotion.slideSpeed = 0;
    [wrench, bucket, chair, crate].forEach((p) => {
      const before = t.getAudioState().impacts.counts;
      t.notifyPropImpact({ propA: p, surfaceMaterial: 'bedding', impactSpeed: 3, localX: 0, localZ: 6, force: true });
      const a = t.getAudioState().impacts;
      const other = Object.keys(before).filter((k) => k !== 'thump' && a.counts[k] !== before[k]);
      bedding.thumps.push({ n: a.counts.thump - before.thump, other, label: a.lastLabel });
    });
    t.notifyPropImpact({ propA: chair, surfaceMaterial: 'wood', impactSpeed: 3, localX: 0, localZ: 6, force: true });
    bedding.chairLabel = t.getAudioState().impacts.lastLabel;

    // 5. Door & fore hatch hinge creaks + cross-door muffling from shut cabin.
    crate.audioMotion.slideSpeed = 0;
    t.player.x = -0.93; t.player.z = 3.1; t.player.yaw = 0; t.player.pitch = 0;
    t.updateAudio(1 / 60);
    door.audioMotion = { omegaAbs: 1.2, localX: -0.93, localZ: 3.94 };
    hatch.audioMotion = { omegaAbs: 1.2, localX: 0, localZ: -7.4 };
    t.updateAudio(1 / 60);
    const contHinges = t.getAudioState().continuous;
    const doorHinge = contHinges.voices['hinge:cabin door'];
    const hatchHinge = contHinges.voices['hinge:fore hatch'];

    // 6. Resting stillness deadzone (< 0.12 slide, < 0.18 roll, < 0.08 omega) -> 0 active voices.
    crate.audioMotion = { contactActive: true, slideSpeed: 0.09, rollSpeed: 0, localX: 0, localZ: 6, isHeld: false };
    bucket.audioMotion = { contactActive: true, slideSpeed: 0.08, rollSpeed: 0.14, localX: 0, localZ: 6, isHeld: false };
    wrench.audioMotion = { contactActive: true, slideSpeed: 0.07, rollSpeed: 0, localX: 0, localZ: 6, isHeld: false };
    door.audioMotion = { omegaAbs: 0.05, localX: -0.93, localZ: 3.94 };
    hatch.audioMotion = { omegaAbs: 0.06, localX: 0, localZ: -7.4 };
    for (let i = 0; i < 7; i++) t.updateAudio(0.1);
    const afterDeadzone = t.getAudioState().continuous;

    t.stopAllContinuousVoices();
    t.setBoatPose(null);
    return { crateDrag, bucketPureRoll, bucketSkid, wFirst, wHop, wStopped, wSecond, heldCrate, bedding, doorHinge, hatchHinge, afterDeadzone };
  });

  // Let the forced impacts above finish: they count against the voice limit.
  await page.waitForFunction(() => window.__littleTugTest.getAudioState().impacts.activeVoices === 0, null, { timeout: 5000 });

  assert.equal(batchD.crateDrag.voice.active, true, `${label}: real physics crate drag activates drag:crate`);
  assert.ok(batchD.crateDrag.voice.currentGain > 0, `${label}: crate drag gain > 0 (${batchD.crateDrag.voice.currentGain})`);
  assert.ok(batchD.crateDrag.voice.currentRate > 0.8, `${label}: crate drag rate > 0.8 (${batchD.crateDrag.voice.currentRate})`);
  assert.equal(batchD.bucketPureRoll.rollVoice?.active, true, `${label}: pure rolling bucket activates roll:bucket`);
  assert.equal(batchD.bucketPureRoll.dragVoice?.active, false, `${label}: pure rolling bucket leaves drag:bucket inactive (slide=${batchD.bucketPureRoll.motion.slideSpeed})`);
  assert.equal(batchD.bucketSkid.rollVoice?.active, true, `${label}: skidding bucket keeps roll:bucket active`);
  assert.equal(batchD.bucketSkid.dragVoice?.active, true, `${label}: skidding bucket activates drag:bucket (slide=${batchD.bucketSkid.motion.slideSpeed})`);
  assert.equal(batchD.wFirst.active, true, `${label}: wrench drag activates drag:wrench`);
  assert.equal(batchD.wStopped.active, false, `${label}: wrench drag releases after >= 0.6 s stillness`);
  assert.equal(batchD.wHop.active, true, `${label}: 0.2 s hop keeps the drag:wrench voice alive`);
  assert.equal(batchD.wSecond.active, true, `${label}: wrench drag restarts after rest`);
  assert.notEqual(batchD.wSecond.startOffset, batchD.wFirst.startOffset, `${label}: each wrench drag starts at a new point in the bed (${batchD.wFirst.startOffset})`);
  assert.equal(batchD.heldCrate.active, true, `${label}: held prop scraping activates drag:crate`);
  assert.equal(batchD.bedding.fabric.active, true, `${label}: sliding on bedding plays the fabric bed`);
  assert.equal(batchD.bedding.wood.active, false, `${label}: ...and hushes the prop's own scrape`);
  assert.equal(batchD.bedding.chairDrag.active, true, `${label}: a sliding chair scrapes`);
  assert.deepEqual(batchD.bedding.thumps, Array(4).fill({ n: 1, other: [], label: 'thump' }), `${label}: every prop only thumps on bedding`);
  assert.equal(batchD.bedding.chairLabel, 'chair', `${label}: chair knocks on wood`);
  assert.equal(batchD.doorHinge?.active, true, `${label}: cabin door hinge creak activates`);
  assert.equal(batchD.doorHinge?.muffled, false, `${label}: cabin door hinge stays unmuffled at threshold`);
  assert.equal(batchD.hatchHinge?.active, true, `${label}: fore hatch hinge creak activates`);
  assert.equal(batchD.hatchHinge?.muffled, true, `${label}: fore hatch hinge muffled from shut cabin`);
  assert.ok(batchD.hatchHinge?.cutoffHz <= 900, `${label}: fore hatch cross-door cutoff <= 900Hz (${batchD.hatchHinge?.cutoffHz})`);
  assert.ok(batchD.hatchHinge?.currentRate < batchD.doorHinge?.currentRate, `${label}: fore hatch hinge pitched heavier than cabin door (${batchD.hatchHinge?.currentRate} vs ${batchD.doorHinge?.currentRate})`);
  assert.equal(batchD.afterDeadzone.activeCount, 0, `${label}: sub-threshold deadzone stops all continuous voices (got ${batchD.afterDeadzone.activeSummary})`);

  // --- Slice 5 Batch E: footsteps, pocket rustles & latch clicks, all through real movement and physics ---
  const batchE = await page.evaluate(async () => {
    const t = window.__littleTugTest;
    const dt = 1 / 60;
    const counts = () => t.getAudioState().player.counts;
    const key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, code: `Key${k.toUpperCase()}`, bubbles: true }));
    const frame = () => {
      const px = t.player.x, pz = t.player.z;
      t.updatePlayer(dt);
      t.updateHandDepth(dt);
      t.stepPhysics(dt, px, pz);
      t.updateAudio(dt);
    };
    const frames = (n) => { for (let i = 0; i < n; i++) frame(); };
    const delta = (fn) => {
      const a = counts();
      fn();
      const b = counts();
      return Object.fromEntries(Object.keys(a).map((k) => [k, b[k] - a[k]]));
    };
    const stand = (x, z, yaw = 0) => {
      Object.assign(t.player, { x, z, yaw, pitch: 0, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
      frames(2);
    };
    t.holdList().slice().forEach((h) => t.releaseGrab(false, h, true));
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, null, null, true);
    const door = t.constrained.find((c) => c.name === 'cabin door');
    const hatch = t.constrained.find((c) => c.name === 'fore hatch');
    const deckY = 1.68;   // DECK_WORLD_Y: feet height follows the cabin floor
    // Park the props out of the walking lane.
    t.props.forEach((p, i) => {
      p.body.setTranslation({ x: 1.5, y: deckY + 0.3, z: 7 + i * 0.7 }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    });
    frames(200);

    const out = {};
    stand(-0.9, 6.4);
    out.idle = delta(() => frames(120));
    stand(-1.4, 5.8);
    const x0 = t.player.x;
    out.deck = delta(() => { key('d', true); frames(75); key('d', false); });
    out.deckMetres = Math.abs(t.player.x - x0);
    frames(30);

    stand(-0.93, 2.6);
    const z0 = t.player.z;
    out.inside = delta(() => {
      for (let i = 0; i < 3; i++) {
        key('s', true); frames(20); key('s', false);
        key('w', true); frames(20); key('w', false);
      }
    });
    out.insideZ = [z0, t.player.z];

    // Latches: at rest, grabbed, then let go shut.
    stand(-0.93, 5.0);
    frames(60);
    out.latchIdle = delta(() => frames(60));
    const grab = (item) => {
      const c = item.body.translation();
      const e = t.eyePos();
      const point = e.clone().set(c.x, c.y, c.z);
      return t.grabProp({ prop: item, point, dist: 0.9 }, 'desktop', 1);
    };
    out.unlatch = delta(() => { out.doorHeld = !!grab(door); frame(); });
    out.relatch = delta(() => { t.releaseGrab(false, undefined, true); frames(60); });
    stand(0, -5.6);
    out.hatchUnlatch = delta(() => { out.hatchHeld = !!grab(hatch); frame(); });
    t.releaseGrab(false, undefined, true);
    frames(120);

    // Close the door from ajar: gently it latches, hard it only slams.
    const closeDoor = (omega) => {
      const ay = door.joint.axis.y;
      const start = 0.12;
      door.body.setRotation({ x: 0, y: Math.sin(start / 2) * ay, z: 0, w: Math.cos(start / 2) }, true);
      t.updateAudio(0.5);   // let the panel read as open, past the last click
      const slams = t.getAudioState().impacts.counts.doorSlam;
      t.resetImpactState(0);
      const d = delta(() => {
        for (let i = 0; i < 120; i++) {
          if (omega && t.jointAngle(door) > 0.012) door.body.setAngvel({ x: 0, y: -omega * ay, z: 0 }, true);
          frame();
        }
      });
      return { ...d, angle: t.jointAngle(door), slams: t.getAudioState().impacts.counts.doorSlam - slams };
    };
    // Simulated faster than sounds play, earlier hits still fill the voice limit: hear them out.
    for (let i = 0; i < 60 && t.getAudioState().impacts.activeVoices > 0; i++) await new Promise((r) => setTimeout(r, 50));
    stand(-0.93, 5.6);
    out.gentleClose = closeDoor(0);   // left ajar: the latch spring pulls it in
    out.hardClose = closeDoor(4);

    // Shoulder the shut door open from inside the cabin.
    stand(-0.93, 3.0, Math.PI);
    out.shoulder = delta(() => { key('w', true); frames(60); key('w', false); });
    out.shoulderAngle = t.jointAngle(door);
    frames(30);

    // Sliding on a tilted deck covers ground without footfalls.
    stand(-0.9, 6.0);
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 9 * Math.PI / 180 }, null, null, true);
    t.setSeaCalm(false);
    const sx = t.player.x;
    out.slide = delta(() => frames(240));
    out.slideMetres = Math.abs(t.player.x - sx);
    t.setSeaCalm(true);
    t.setBoatPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, null, null, true);

    // Rustles: only a tool really entering or leaving the pocket.
    stand(-0.9, 6.0);
    const wrench = t.props.find((p) => p.name === 'wrench');
    const e = t.eyePos();
    wrench.body.setTranslation({ x: e.x, y: e.y - 0.3, z: e.z - 0.7 }, true);
    wrench.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    out.grab = delta(() => {
      const c = wrench.body.translation();
      out.wrenchHeld = !!t.grabProp({ prop: wrench, point: e.clone().set(c.x, c.y, c.z), dist: 0.75 }, 'desktop', 1);
      frames(40);
      for (let i = 0; i < 20; i++) { t.player.yaw += 0.1; frame(); }
    });
    out.pocketIn = delta(() => { out.pocketed = t.pocketHeld(t.holdForProp(wrench)); frames(3); });
    out.clips = t.getAudioState().player.clips;
    return out;
  });
  // Settling animations run on the wall clock, so drawing the tool spans real time.
  await page.waitForTimeout(900);
  const draw = await page.evaluate(async () => {
    const t = window.__littleTugTest;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = { start: t.getAudioState().player.counts };
    // A cancelled draw: start pulling, then stop feeding the gesture.
    t.setActiveHand(1);
    out.began = !!t.tryPocketRetrieve(-t.pocketLimits.retrieveTravel * 0.4, 'desktop', performance.now(), {});
    out.anim = t.getPocketAnims();
    await wait(1200);
    out.cancelled = t.getAudioState().player.counts;
    out.stillIn = t.getPockets();
    out.drew = !!t.retrievePocket(1, 'touch');
    await wait(1200);
    out.end = t.getAudioState().player.counts;
    out.after = t.getPockets();
    t.setBoatPose(null);
    return out;
  });
  const E = JSON.stringify({ batchE, draw });
  assert.equal(batchE.idle.step, 0, `${label}: standing still is silent ${E}`);
  assert.ok(batchE.deckMetres > 1.5, `${label}: walked the deck lane ${E}`);
  assert.ok(Math.abs(batchE.deck.step - batchE.deckMetres) <= 1, `${label}: one step per metre ${E}`);
  assert.ok(batchE.inside.step >= 1, `${label}: steps in the cabin ${E}`);
  assert.ok(batchE.slideMetres > 0.2, `${label}: tilt slid the player ${E}`);
  assert.equal(batchE.slide.step, 0, `${label}: sliding takes no steps ${E}`);
  assert.equal(batchE.latchIdle.latch + batchE.latchIdle.unlatch, 0, `${label}: shut latches stay quiet ${E}`);
  assert.deepEqual([batchE.unlatch.unlatch, batchE.unlatch.latch], [1, 0], `${label}: grabbing the door unlatches ${E}`);
  assert.deepEqual([batchE.relatch.latch, batchE.relatch.unlatch], [1, 0], `${label}: releasing it shut latches ${E}`);
  assert.equal(batchE.hatchUnlatch.unlatch, 1, `${label}: grabbing the hatch unlatches ${E}`);
  assert.equal(batchE.gentleClose.latch, 1, `${label}: gentle close latches ${E}`);
  assert.deepEqual([batchE.hardClose.latch, batchE.hardClose.slams], [0, 1], `${label}: hard close only slams ${E}`);
  assert.equal(batchE.shoulder.unlatch, 1, `${label}: shouldering the door open unlatches ${E}`);
  assert.equal(batchE.grab.rustleIn + batchE.grab.rustleOut, 0, `${label}: grabbing and turning never rustle ${E}`);
  assert.deepEqual([batchE.pocketIn.rustleIn, batchE.pocketIn.rustleOut], [1, 0], `${label}: pocketing rustles once ${E}`);
  assert.ok(draw.began && draw.stillIn['1'] === 'wrench', `${label}: cancelled draw leaves the tool pocketed ${E}`);
  assert.deepEqual(draw.cancelled, draw.start, `${label}: cancelled draw is silent ${E}`);
  assert.ok(draw.drew && draw.after['1'] === null, `${label}: tool drawn ${E}`);
  assert.deepEqual([draw.end.rustleOut - draw.start.rustleOut, draw.end.rustleIn - draw.start.rustleIn], [1, 0], `${label}: drawing rustles once ${E}`);
  for (const n of [1, 2, 3]) {
    assert.ok(batchE.clips[`step_wood_${n}`].offset > 0.1, `${label}: wood step ${n} skips its leading silence ${E}`);
  }

  assert.deepEqual(pageErrors, [], `${label}: pageErrors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `${label}: consoleErrors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(badRequests, [], `${label}: unexpected external requests: ${badRequests.join('; ')}`);

  const errorBoxState = await page.evaluate(() => {
    const el = document.getElementById('errorBox');
    return el ? { hidden: el.hidden, text: el.textContent } : null;
  });
  assert.equal(errorBoxState?.hidden, true, `${label}: #errorBox visible: ${errorBoxState?.text}`);

  await context.close();
  console.log(`[PASS] ${label} (decoded=67, dropEvent=ok, contDragRollHinge=ok, stepsRustleLatch=ok, bedSwing=${beds.map((b) => b.swing.toFixed(1)).join('/')}dB, crossDoorLP=${Math.round(batchB.crossDeck.lastCutoffHz)}Hz, shutLP=${Math.round(res.cabinShut.outdoorCutoffHz)}Hz)`);
}

async function runDebugPanelTest(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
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

  const panelExists = await page.locator('#audioDebug').isVisible();
  assert.equal(panelExists, true, '?audioDebug=1 should render visible #audioDebug panel');

  await page.click('#startBtn');
  await page.waitForFunction(
    () => {
      const a = window.__littleTugTest.getAudioState();
      return a.buffersReady && a.boatBuffersReady && a.impactBuffersReady &&
        a.continuousBuffersReady && a.playerBuffersReady && a.gullBuffersReady && a.decodedCount === 67;
    },
    null,
    { timeout: 25000 }
  );
  // Headless desktop Chrome reports pointer:fine even with hasTouch:true, so release pointer lock like Esc.
  await page.evaluate(() => {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  });
  await page.waitForTimeout(50);

  const updated = await page.evaluate(() => {
    const lp = document.querySelector('#audioDebug input[data-key="masterCutoffHz"]');
    const ck = document.querySelector('#audioDebug input[data-key="boatCreaksGain"]');
    const im = document.querySelector('#audioDebug input[data-key="worldImpactsGain"]');
    const ct = document.querySelector('#audioDebug input[data-key="worldContinuousGain"]');
    if (!lp || !ck || !im || !ct) return null;
    lp.value = '4200';
    lp.dispatchEvent(new Event('input', { bubbles: true }));
    ck.value = '1.36';
    ck.dispatchEvent(new Event('input', { bubbles: true }));
    im.value = '1.42';
    im.dispatchEvent(new Event('input', { bubbles: true }));
    ct.value = '1.28';
    ct.dispatchEvent(new Event('input', { bubbles: true }));
    window.__littleTugTest.updateAudio(1 / 60);
    return window.__littleTugTest.getAudioState().tuning;
  });
  assert.equal(updated?.masterCutoffHz, 4200, 'adjusting masterCutoffHz slider should update live tuning');
  assert.equal(updated?.boatCreaksGain, 1.36, 'adjusting boatCreaksGain slider should update live tuning');
  assert.equal(updated?.worldImpactsGain, 1.42, 'adjusting worldImpactsGain slider should update live tuning');
  assert.equal(updated?.worldContinuousGain, 1.28, 'adjusting worldContinuousGain slider should update live tuning');

  await page.click('#audioDebug button[data-creak="weak"]');
  await page.click('#audioDebug button[data-creak="strong"]');
  await page.click('#audioDebug button[data-creak="impact"]');
  const creakCounts = await page.evaluate(() => window.__littleTugTest.getAudioState().creaks.counts);
  assert.ok(creakCounts.weak >= 1 && creakCounts.strong >= 1 && creakCounts.impact >= 1,
    `debug preview buttons should trigger all 3 creaks (${JSON.stringify(creakCounts)})`);

  const switched = await page.evaluate(() => {
    const amount = () => window.__littleTugTest.getAudioState().ambience.sounds.gulls.target;
    const b = document.querySelector('#audioDebug button[data-ambience="gulls"]');
    const seen = [amount()];
    for (let i = 0; i < 3; i++) { b.click(); seen.push(amount()); }
    document.querySelector('#audioDebug button[data-gull]').click();
    return { seen, calls: window.__littleTugTest.getAudioState().gulls.counts.call };
  });
  assert.deepEqual(switched.seen, [1, 0, 4, 1], 'the gulls switch goes normal, off, more, normal');
  assert.ok(switched.calls >= 1, 'GULL plays a call');

  assert.deepEqual(pageErrors, [], `audioDebug pageErrors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `audioDebug consoleErrors: ${consoleErrors.join('; ')}`);
  await context.close();
  console.log('[PASS] ?audioDebug=1 tuner panel (67/67 decoded, sliders incl. Impacts & Drag/Roll + WEAK/STRONG/KNOCK buttons, 0 errors)');
}

// Cues and gulls: what an event can do to the ambient sounds, and that it is heard at the speakers.
async function runAmbienceTest(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message || String(err)));
  await page.addInitScript(() => {
    // Listen to whatever the game sends to the speakers.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination) {
        const ear = this.context.createAnalyser();
        ear.fftSize = 32768;
        connect.call(this, ear);
        window.__loudness = () => {
          const d = new Float32Array(ear.fftSize);
          ear.getFloatTimeDomainData(d);
          return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
        };
      }
      return connect.call(this, to, ...rest);
    };
  });
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__littleTugTest?.physicsReady(), null, { timeout: 15000 });
  await page.click('#startBtn');
  await page.waitForFunction(() => {
    const a = window.__littleTugTest.getAudioState();
    return a.buffersReady && a.boatBuffersReady && a.gullBuffersReady && a.ctxState === 'running';
  }, null, { timeout: 25000 });

  const r = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const run = (sec, dt = 0.1) => { for (let i = 0; i < Math.round(sec / dt); i++) t.updateAudio(dt); };
    const at = (id) => t.getAudioState().ambience.sounds[id];
    const calls = () => t.getAudioState().gulls.counts.call;
    const out = { firstWait: t.getAudioState().gulls.wait };
    t.player.x = 0; t.player.z = 7; t.player.yaw = 0;
    run(1);
    const normal = t.getAudioState().metrics;

    // Two events at once: off wins until both are over, whichever ends first.
    t.startAmbienceCue('storm', { gulls: 0, water: 2, engine: 0 }, { fade: 10 });
    run(5);
    out.waterHalf = at('water').level;
    run(6);
    out.stormy = t.getAudioState().metrics;
    t.startAmbienceCue('night', { gulls: 0, water: 0.5 });
    run(4);
    out.waterBoth = at('water').level;
    t.endAmbienceCue('storm', { fade: 0 });
    run(0.1);
    out.engineBack = at('engine').level;
    let before = calls();
    run(600);
    out.callsAtNight = calls() - before;
    out.forcedAtNight = t.startGullCall();
    t.endAmbienceCue('night');
    run(0.1);
    out.backWait = t.getAudioState().gulls.wait;
    run(4);
    out.restored = t.getAudioState().metrics.waterLapGain / normal.waterLapGain;
    t.startAmbienceCue('a', { gulls: 3 }); t.startAmbienceCue('b', { gulls: 3 });
    out.capped = at('gulls').target;
    t.endAmbienceCue('b');
    before = calls(); run(3600); out.flockPerHour = calls() - before;
    t.endAmbienceCue('a');
    before = calls(); run(3600); out.perHour = calls() - before;

    // What calls are made of.
    out.shapes = [];
    for (let i = 0; i < 300; i++) { t.startGullCall(); out.shapes.push(t.getAudioState().gulls.queue); }

    // Silenced mid-call: the rest is dropped.
    while (t.getAudioState().gulls.queue.length < 4) t.startGullCall();
    t.updateAudio(0.01);
    out.leftBefore = t.getAudioState().gulls.queue.length;
    t.startAmbienceCue('hush', { gulls: 0 });
    t.updateAudio(0.01);
    out.leftAfter = t.getAudioState().gulls.queue.length;
    t.endAmbienceCue('hush');

    // Turning round swaps the ears.
    do { t.startGullCall(); } while (Math.abs(t.getAudioState().gulls.pan) < 0.4);
    out.pan = t.getAudioState().gulls.pan;
    out.gainOut = t.getAudioState().gulls.gain;
    t.player.yaw = Math.PI;
    t.updateAudio(0.01);
    out.panTurned = t.getAudioState().gulls.pan;
    t.player.x = -0.6; t.player.z = 1.5;   // in the cabin, door shut
    t.updateAudio(0.01); t.updateAudio(0.01);
    out.gainIn = t.getAudioState().gulls.gain;
    out.enclosure = t.getAudioState().metrics.enclosure;
    t.player.x = 0; t.player.z = 7; t.player.yaw = 0;

    // Knocks answer the player, so cues leave them alone; a wrong name does no harm.
    t.startAmbienceCue('all off', { harbour: 0, engine: 0, water: 0, creaks: 0, gulls: 0, wind: 2 }, { fade: 0 });
    run(0.2);
    const knocks = t.getAudioState().creaks.counts.impact;
    t.notifyDeckPropLanding({ mass: 10 }, 10, 0, 0, { force: true });
    out.knocked = t.getAudioState().creaks.counts.impact - knocks;
    t.resetCreakCooldowns();
    const rocked = t.getAudioState().creaks.counts;
    t.boatState.roll = 0.09;
    t.updateAudio(0.1);
    const rockedAfter = t.getAudioState().creaks.counts;
    out.rockedOff = rockedAfter.weak + rockedAfter.strong - rocked.weak - rocked.strong;
    return out;
  });

  assert.ok(r.firstWait > 5 && r.firstWait <= 40, `first call within 40 s (${r.firstWait})`);
  assert.ok(Math.abs(r.waterHalf - 1.5) < 0.05, `a 10 s fade is half way after 5 s (${r.waterHalf})`);
  assert.equal(r.stormy.engineGain, 0, 'engine off');
  assert.equal(r.waterBoth, 1, 'water x2 and x0.5 make normal');
  assert.equal(r.engineBack, 1, 'fade 0 is at once');
  assert.equal(r.callsAtNight, 0, 'no gulls while one event still has them off');
  assert.equal(r.forcedAtNight, false, 'nor on demand');
  assert.ok(r.backWait > 4 && r.backWait <= 20, `gulls back after 5 to 20 s (${r.backWait})`);
  assert.ok(Math.abs(r.restored - 1) < 0.35, `water back to normal (${r.restored})`);
  assert.equal(r.capped, 4, 'amounts stop at 4');
  assert.ok(r.perHour >= 24 && r.perHour <= 60, `45 to 150 s between calls (${r.perHour} an hour)`);
  assert.ok(r.flockPerHour > r.perHour * 2, `three times as often (${r.flockPerHour} against ${r.perHour})`);
  for (const s of r.shapes) {
    assert.ok(s.length >= 1 && s.length <= 4 && s[0] === 'full' && !s.join().includes('soft,soft'), `call: ${s}`);
  }
  assert.equal(new Set(r.shapes.map((s) => s.length)).size, 4, 'calls of one to four cries');
  assert.equal(r.leftBefore, 3, 'one cry of four heard');
  assert.equal(r.leftAfter, 0, 'the rest dropped');
  assert.ok(Math.abs(r.pan + r.panTurned) < 0.05, `turned round, the other ear (${r.pan}, ${r.panTurned})`);
  assert.ok(r.enclosure > 0.9 && r.gainIn < r.gainOut * 0.4, `muffled in the cabin (${r.gainIn} of ${r.gainOut})`);
  assert.equal(r.knocked, 1, 'knocks are not ambient sounds');
  assert.equal(r.rockedOff, 0, 'no rocking creak while off');

  // At the speakers: nothing with everything off, then a gull.
  await page.waitForTimeout(8000);
  const quiet = await page.evaluate(() => window.__loudness());
  await page.evaluate(() => {
    const t = window.__littleTugTest;
    t.startAmbienceCue('all off', { harbour: 0, engine: 0, water: 0, creaks: 0 }, { fade: 0 });
    t.updateAudio(0.01);
    t.startGullCall();
  });
  await page.waitForTimeout(500);
  const gull = await page.evaluate(() => window.__loudness());
  assert.ok(quiet < 1e-4, `silence with every ambient sound off (${quiet})`);
  assert.ok(gull > 1e-3, `a gull is heard (${gull})`);
  assert.deepEqual(errors, [], `ambience pageErrors: ${errors.join('; ')}`);
  await context.close();
  console.log(`[PASS] cues and gulls (${r.perHour} calls an hour, x3: ${r.flockPerHour}, gull ${(20 * Math.log10(gull)).toFixed(0)} dB)`);
}

async function main() {
  assert.ok(fs.existsSync(builtHtmlPath), 'index.html missing — run npm run build first');
  const browser = await launchBrowser();
  const { server, port } = await startStaticServer(repoRoot);
  const origin = `http://127.0.0.1:${port}`;
  let viteProc = null;

  try {
    await runAudioSuite(browser, `${origin}/index.html?test=1`, {
      allowOrigin: origin,
      label: 'built index.html (HTTP)',
    });

    const fileUrl = pathToFileURL(builtHtmlPath).href + '?test=1';
    await runAudioSuite(browser, fileUrl, {
      disallowAllNetwork: true,
      label: 'built index.html (file:// offline)',
    });

    const vitePort = await findFreePort();
    const viteBin = path.join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js');
    viteProc = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
      cwd: repoRoot,
      stdio: 'ignore',
    });
    const viteOrigin = `http://127.0.0.1:${vitePort}`;
    await waitForHttp(`${viteOrigin}/`);
    await runAudioSuite(browser, `${viteOrigin}/?test=1`, {
      allowOrigin: viteOrigin,
      label: 'Vite dev server',
    });

    await runDebugPanelTest(browser, `${origin}/index.html?test=1&audioDebug=1`);
    await runAmbienceTest(browser, `${origin}/index.html?test=1`);
    console.log('\nALL AUDIO SURROUNDINGS CHECKS PASSED!');
  } finally {
    if (viteProc && !viteProc.killed) {
      viteProc.kill('SIGTERM');
    }
    server.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
