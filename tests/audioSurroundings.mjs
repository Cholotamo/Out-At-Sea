/**
 * Automated Playwright verification suite for Slice 1 audio surroundings:
 * offline base64 MP3 decoding (HTTP, file://, Vite dev), start-card silence
 * & unlock, rail proximity/panning, yaw inversion, look-down boost, cabin
 * vestibule & hinged door muffling, engine door-leak, seaCalm softening,
 * M mute toggle, and the opt-in ?audioDebug=1 tuner panel.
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

  // 2. Start via real #startBtn click and wait for all 3 MP3 buffers to decode.
  await page.click('#startBtn');
  await page.waitForFunction(
    () => {
      const a = window.__littleTugTest.getAudioState();
      return a.buffersReady && a.decodedCount === 3;
    },
    null,
    { timeout: 20000 }
  );

  const afterStart = await page.evaluate(() => window.__littleTugTest.getAudioState());
  assert.equal(afterStart.started, true, `${label}: audio started after #startBtn`);
  assert.equal(afterStart.decodedCount, 3, `${label}: expected 3 decoded buffers`);
  assert.equal(afterStart.decodeErrors, 0, `${label}: expected 0 decode errors`);

  // 3. Evaluate spatial acoustics, vestibule/door muffling, seaCalm, mute.
  const res = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const door = t.constrained.find((c) => c.name === 'cabin door');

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

    const centerDeck = sample(0, 0, 0, 0, 0, false);
    const stbdRail = sample(3.2, 0, 0, 0, 0, false);
    const portRail = sample(-3.2, 0, 0, 0, 0, false);
    const stbdTurned = sample(3.2, 0, Math.PI, 0, 0, false);
    const stbdLookDown = sample(3.2, 0, 0, -0.8, 0, false);
    const stbdCalm = sample(3.2, 0, 0, 0, 0, true);

    const vestOpen = sample(-0.93, 3.1, 0, 0, 1.3, false);
    const vestShut = sample(-0.93, 3.1, 0, 0, 0, false);
    const doorOutOpen = sample(-0.93, 4.6, 0, 0, 1.3, false);
    const doorOutShut = sample(-0.93, 4.6, 0, 0, 0, false);

    // M hotkey mute toggle.
    const muted0 = t.getAudioState().muted;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
    const muted1 = t.getAudioState().muted;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
    const muted2 = t.getAudioState().muted;

    return {
      centerDeck: centerDeck.metrics,
      stbdRail: stbdRail.metrics,
      portRail: portRail.metrics,
      stbdTurned: stbdTurned.metrics,
      stbdLookDown: stbdLookDown.metrics,
      stbdCalm: stbdCalm.metrics,
      vestOpen: vestOpen.metrics,
      vestShut: vestShut.metrics,
      doorOutOpen: doorOutOpen.metrics,
      doorOutShut: doorOutShut.metrics,
      muteCycle: [muted0, muted1, muted2],
    };
  });

  // Rail proximity & stereo panning
  assert.ok(res.stbdRail.waterLapGain > res.centerDeck.waterLapGain * 1.8, `${label}: starboard rail should boost water lap`);
  assert.ok(res.stbdRail.railFactor > res.centerDeck.railFactor + 0.5, `${label}: starboard railFactor should increase`);
  assert.ok(res.stbdRail.waterLapPan > 0.25, `${label}: starboard rail pan should be > 0.25 (got ${res.stbdRail.waterLapPan})`);
  assert.ok(res.portRail.waterLapPan < -0.25, `${label}: port rail pan should be < -0.25 (got ${res.portRail.waterLapPan})`);
  assert.ok(res.stbdTurned.waterLapPan < -0.25, `${label}: turned 180 at starboard rail pan should flip < -0.25 (got ${res.stbdTurned.waterLapPan})`);

  // Look-down boost
  assert.ok(res.stbdLookDown.waterLapGain > res.stbdRail.waterLapGain, `${label}: looking down should boost water lap`);

  // Vestibule & door muffling
  assert.ok(res.vestOpen.enclosure >= 0.40 && res.vestOpen.enclosure <= 0.55, `${label}: vestibule open enclosure (${res.vestOpen.enclosure})`);
  assert.ok(res.vestOpen.outdoorCutoffHz >= 2000 && res.vestOpen.outdoorCutoffHz <= 3200, `${label}: vestibule open cutoff (${res.vestOpen.outdoorCutoffHz})`);
  assert.ok(res.vestShut.enclosure > 0.90, `${label}: vestibule shut enclosure (${res.vestShut.enclosure})`);
  assert.ok(res.vestShut.outdoorCutoffHz <= 900, `${label}: vestibule shut cutoff (${res.vestShut.outdoorCutoffHz})`);
  assert.ok(res.vestShut.mainGain < res.vestOpen.mainGain * 0.6, `${label}: shutting door should muffle harbour main bed`);
  assert.ok(res.vestShut.waterLapGain < res.vestOpen.waterLapGain * 0.6, `${label}: shutting door should muffle water lap`);
  assert.ok(res.vestShut.engineGain > res.centerDeck.engineGain * 0.95, `${label}: engine should feel warmer/closer in vestibule`);
  assert.ok(res.doorOutOpen.doorLeak > 0.5, `${label}: open door leak should be active outside doorway`);
  assert.ok(res.doorOutOpen.engineGain > res.doorOutShut.engineGain, `${label}: open doorway should leak engine warmth outside`);

  // seaCalm softening
  assert.ok(res.stbdCalm.waterLapGain < res.stbdRail.waterLapGain, `${label}: seaCalm should soften water lap`);
  assert.ok(res.stbdCalm.mainGain > 0 && res.stbdCalm.engineGain > 0, `${label}: seaCalm keeps harbour & engine running`);

  // Mute toggle
  assert.deepEqual(res.muteCycle, [false, true, false], `${label}: M key should toggle mute false -> true -> false`);

  assert.deepEqual(pageErrors, [], `${label}: pageErrors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `${label}: consoleErrors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(badRequests, [], `${label}: unexpected external requests: ${badRequests.join('; ')}`);

  const errorBoxState = await page.evaluate(() => {
    const el = document.getElementById('errorBox');
    return el ? { hidden: el.hidden, text: el.textContent } : null;
  });
  assert.equal(errorBoxState?.hidden, true, `${label}: #errorBox visible: ${errorBoxState?.text}`);

  await context.close();
  console.log(`[PASS] ${label} (decoded=3, pan=${res.stbdRail.waterLapPan.toFixed(2)}/${res.portRail.waterLapPan.toFixed(2)}, shutLP=${Math.round(res.vestShut.outdoorCutoffHz)}Hz)`);
}

async function runDebugPanelTest(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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

  const updated = await page.evaluate(() => {
    const slider = document.querySelector('#audioDebug input[data-key="masterCutoffHz"]');
    if (!slider) return null;
    slider.value = '4200';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    window.__littleTugTest.updateAudio(1 / 60);
    return window.__littleTugTest.getAudioState().tuning.masterCutoffHz;
  });
  assert.equal(updated, 4200, 'adjusting masterCutoffHz slider should update live tuning');

  assert.deepEqual(pageErrors, [], `audioDebug pageErrors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `audioDebug consoleErrors: ${consoleErrors.join('; ')}`);
  await context.close();
  console.log('[PASS] ?audioDebug=1 tuner panel (visible, slider live-updates masterCutoffHz, 0 errors)');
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
