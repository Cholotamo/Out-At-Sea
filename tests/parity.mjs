/**
 * Automated parity & smoke test suite comparing `checkpoint/index.html?test=1`
 * against the refactored single-file `./index.html?test=1` (over HTTP and
 * `file://`), plus a Vite dev server smoke check.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builtHtmlPath = path.join(repoRoot, 'index.html');
const checkpointHtmlPath = path.join(repoRoot, 'checkpoint', 'index.html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};

function auditBuiltHtml() {
  const html = fs.readFileSync(builtHtmlPath, 'utf8');
  assert.equal(/<script[^>]+type\s*=\s*["']module["']/i.test(html), false, 'built index.html must not contain <script type="module">');
  assert.equal(/<link[^>]+rel\s*=\s*["']stylesheet["']/i.test(html), false, 'built index.html must not contain <link rel="stylesheet">');
  assert.equal(/<script[^>]+src\s*=/i.test(html), false, 'built index.html must not contain external <script src=...>');
  assert.equal(/\b(?:src|href)\s*=\s*["']https?:\/\//i.test(html), false, 'built index.html must not contain http(s) src/href attributes');
  const openScripts = (html.match(/<script>/g) || []).length;
  const closeScripts = (html.match(/<\/script>/g) || []).length;
  assert.equal(openScripts, 3, 'expected exactly 3 inline <script> tags (three, rapier, app)');
  assert.equal(closeScripts, 3, 'expected exactly 3 closing </script> tags');
  assert.equal(fs.existsSync(path.join(repoRoot, '.vite-tmp')), false, '.vite-tmp should be deleted after build');
  console.log(`[PASS] Static HTML audit (${Buffer.byteLength(html, 'utf8')} bytes, 3 inline classic scripts)`);
}

// The version on the start screen goes up whenever the built game changes.
// Compared with the last commit or, just after committing, the one before.
function auditVersion() {
  const read = (html) => {
    const m = html.match(/id="version">v(\d+)\.(\d+)\.(\d+)</);
    return m && { text: m.slice(1).join('.'), parts: m.slice(1).map(Number), game: html.replace(m[0], '') };
  };
  const committed = (rev) => {
    try {
      return execFileSync('git', ['show', `${rev}:index.html`],
        { cwd: repoRoot, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { return null; }
  };
  const html = fs.readFileSync(builtHtmlPath, 'utf8');
  const now = read(html);
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version;
  assert.ok(now, 'the start screen shows no version');
  assert.equal(now.text, pkg, 'built version differs from package.json: run npm run build');
  let before = committed('HEAD');
  if (before === html) before = committed('HEAD~1');
  const old = before && read(before);
  if (old && old.game !== now.game) {
    const step = now.parts.map((n, i) => n - old.parts[i]).find((d) => d !== 0) || 0;
    assert.ok(step > 0, `the game changed but its version is still v${old.text}: see Versioning in AGENTS.md`);
  }
  console.log(`[PASS] Version v${now.text}${old ? ` (before: v${old.text})` : ''}`);
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(rootDir, safePath === '/' ? 'index.html' : safePath);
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
      const addr = server.address();
      resolve({ server, port: addr.port });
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

async function launchBrowser() {
  const args = [
    '--disable-gpu-sandbox',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ];
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args,
  });
}

async function runScenarioSuite(browser, url, { allowOrigin = null, disallowAllNetwork = false } = {}) {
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
  try {
    await page.waitForFunction(
      () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
      null,
      { timeout: 15000 }
    );
  } catch (err) {
    const eb = await page.evaluate(() => {
      const el = document.getElementById('errorBox');
      return el ? { hidden: el.hidden, text: el.textContent } : null;
    }).catch(() => null);
    throw new Error(
      `Failed waiting for physicsReady on ${url}: ${err.message}` +
      `\n  pageErrors: ${JSON.stringify(pageErrors)}` +
      `\n  consoleErrors: ${JSON.stringify(consoleErrors)}` +
      `\n  errorBox: ${JSON.stringify(eb)}`
    );
  }

  // Give the loop a moment to run a couple frames
  await page.waitForTimeout(100);

  const errorBoxState = await page.evaluate(() => {
    const el = document.getElementById('errorBox');
    return el ? { hidden: el.hidden, text: el.textContent } : null;
  });

  const result = await page.evaluate(() => {
    const t = window.__littleTugTest;
    const round = (n) => (typeof n === 'number' ? Number(n.toFixed(5)) : n);
    const vec = (v) => v ? { x: round(v.x), y: round(v.y), z: round(v.z) } : null;
    const quat = (q) => q ? { x: round(q.x), y: round(q.y), z: round(q.z), w: round(q.w) } : null;
    const findProp = (name) => t.props.find((p) => p.name === name);
    const findCon = (name) => t.constrained.find((c) => c.name === name);

    const apiKeys = Object.keys(t).sort();
    const initial = {
      player: {
        x: round(t.player.x),
        z: round(t.player.z),
        yaw: round(t.player.yaw),
        pitch: round(t.player.pitch),
        feetY: round(t.playerFeetY()),
      },
      grabOccluderCount: t.grabOccluderCount,
      reachLimits: t.reachLimits,
      pocketLimits: t.pocketLimits,
      props: t.props.map((p) => ({
        name: p.name,
        pos: vec(p.body.translation()),
        rot: quat(p.body.rotation()),
        twoHanded: !!p.twoHanded,
        pocketable: !!p.pocketable,
      })),
      constrained: t.constrained.map((c) => ({
        name: c.name,
        angle: round(t.jointAngle(c)),
        omega: round(t.jointOmega(c)),
        latched: !!c.latched,
        twoHanded: !!c.twoHanded,
      })),
    };

    // --- Scenario 1: startPlay + movePlayerBy + bulwark clamp ---
    t.startPlay(false);
    t.movePlayerBy(0, -0.5);
    const afterMove = { x: round(t.player.x), z: round(t.player.z), feetY: round(t.playerFeetY()) };
    t.movePlayerBy(100, 0);
    const afterClamp = { x: round(t.player.x), z: round(t.player.z) };
    // Reset to near start
    t.player.x = initial.player.x;
    t.player.z = initial.player.z;

    // --- Scenario 2: one-handed grab, physics step, release (wrench) ---
    const wrench = findProp('wrench');
    const wrenchPos = wrench.body.translation();
    t.player.x = -1.75; t.player.z = 7.1; t.player.yaw = 0.68; t.player.pitch = -0.6;
    t.updatePlayer(1 / 60);
    t.setActiveHand(1);
    const hitPt = t.eyePos().clone().set(wrenchPos.x, wrenchPos.y, wrenchPos.z);
    const g1 = t.grabProp({ prop: wrench, point: hitPt, dist: 0.9 }, 'hold', 1);
    const wrenchHoldState = {
      ok: !!g1,
      activeHand: t.getActiveHand(),
      heldName: t.getHeld() ? t.getHeld().prop.name : null,
      holdCount: t.holdList().length,
      walkFactor: round(t.heldWalkFactor()),
    };
    const px = t.player.x, pz = t.player.z;
    t.stepPhysics(1 / 60, px, pz);
    t.stepPhysics(1 / 60, px, pz);
    const wrenchAfterStep = vec(wrench.body.translation());

    // --- Scenario 3: clutch mode cycle & drag ---
    const heldW = t.getHeld();
    // New holds start in another mode than the baseline's; compare from the same one.
    while (heldW && heldW.clutchMode !== 'rotate') t.cycleClutchMode(heldW);
    const m0 = heldW ? heldW.clutchMode : null;
    t.cycleClutchMode(heldW);
    const m1 = heldW ? heldW.clutchMode : null;
    t.beginClutch(heldW);
    t.applyClutchDrag(18, -12, 'desktop', heldW);
    const clutchState = {
      m0, m1,
      offLat: heldW ? round(heldW.offsetLat) : null,
      offVert: heldW ? round(heldW.offsetVert) : null,
    };
    t.endClutch(heldW);

    // --- Scenario 4: pocket & retrieve wrench ---
    const pOk = t.pocketHeld(t.getHeld());
    const pAnimsAfterIn = t.getPocketAnims();
    if (pAnimsAfterIn['1']) {
      t.updatePocketAnims(pAnimsAfterIn['1'].startT + pAnimsAfterIn['1'].dur + 50);
    }
    const pocketsIn = t.getPockets();
    const rOk = t.retrievePocket(1, 'hold');
    const pAnimsAfterOut = t.getPocketAnims();
    if (pAnimsAfterOut['1']) {
      t.updatePocketAnims(pAnimsAfterOut['1'].startT + pAnimsAfterOut['1'].dur + 50);
    }
    const pocketsOut = t.getPockets();
    const afterRetrieve = {
      pOk: !!pOk,
      rOk: !!rOk,
      pocketsIn,
      pocketsOut,
      heldAfter: t.getHeld() ? t.getHeld().prop.name : null,
    };

    // --- Scenario 5: throw wrench ---
    const throwOk = t.throwHeld({ strength: 0.5 }, t.getHeld());
    t.stepPhysics(1 / 60, px, pz);
    const wrenchAfterThrow = {
      ok: !!throwOk,
      heldAfter: t.getHeld() ? t.getHeld().prop.name : null,
      linvel: vec(wrench.body.linvel()),
    };

    // --- Scenario 6: two-handed grab (crate) ---
    const crate = findProp('crate');
    const cratePos = crate.body.translation();
    t.player.x = -0.9; t.player.z = 8.1; t.player.yaw = 0.45; t.player.pitch = -0.7;
    t.updatePlayer(1 / 60);
    const crateHit = t.eyePos().clone().set(cratePos.x, cratePos.y, cratePos.z);
    const gCrate = t.grabProp({ prop: crate, point: crateHit, dist: 1.0 }, 'hold', 1);
    const handsCrate = t.getHands();
    const crateState = {
      ok: !!gCrate,
      left: handsCrate['-1'] ? handsCrate['-1'].prop.name : null,
      right: handsCrate['1'] ? handsCrate['1'].prop.name : null,
      walkFactor: round(t.heldWalkFactor()),
    };
    t.releaseGrab(true);

    // --- Scenario 7: constrained hatch grab + physics step ---
    const hatch = findCon('fore hatch') || t.constrained[0];
    t.player.x = 0; t.player.z = -5.8; t.player.yaw = 0; t.player.pitch = -0.75;
    t.updatePlayer(1 / 60);
    const hatchCenter = hatch.group.position;
    const hatchHit = t.eyePos().clone().set(hatchCenter.x, hatchCenter.y, hatchCenter.z);
    const gHatch = t.grabProp({ prop: hatch, point: hatchHit, dist: 1.0 }, 'hold', 1);
    const handsHatch = t.getHands();
    t.stepPhysics(1 / 60, px, pz);
    t.stepPhysics(1 / 60, px, pz);
    const hatchState = {
      name: hatch.name,
      ok: !!gHatch,
      left: handsHatch['-1'] ? handsHatch['-1'].prop.name : null,
      right: handsHatch['1'] ? handsHatch['1'].prop.name : null,
      angle: round(t.jointAngle(hatch)),
      omega: round(t.jointOmega(hatch)),
      latched: !!hatch.latched,
    };
    t.releaseGrab(true);

    return {
      apiKeys,
      initial,
      afterMove,
      afterClamp,
      wrenchHoldState,
      wrenchAfterStep,
      clutchState,
      afterRetrieve,
      wrenchAfterThrow,
      crateState,
      hatchState,
    };
  });

  await context.close();
  return { result, pageErrors, consoleErrors, badRequests, errorBoxState };
}

function compareApprox(a, b, label, tol = 1e-4) {
  if (typeof a === 'number' && typeof b === 'number') {
    const diff = Math.abs(a - b);
    assert.ok(diff <= tol, `${label}: expected ${a} ~= ${b} (diff=${diff}, tol=${tol})`);
    return;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    assert.deepEqual(a, b, `${label}: mismatch`);
    return;
  }
  if (Array.isArray(a)) {
    assert.equal(a.length, b.length, `${label}: array length mismatch`);
    for (let i = 0; i < a.length; i++) compareApprox(a[i], b[i], `${label}[${i}]`, tol);
    return;
  }
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  assert.deepEqual(ka, kb, `${label}: object keys mismatch`);
  for (const k of ka) compareApprox(a[k], b[k], `${label}.${k}`, tol);
}

function assertCleanRun(run, label) {
  assert.deepEqual(run.pageErrors, [], `${label}: pageErrors: ${run.pageErrors.join('; ')}`);
  assert.deepEqual(run.consoleErrors, [], `${label}: consoleErrors: ${run.consoleErrors.join('; ')}`);
  assert.deepEqual(run.badRequests, [], `${label}: unexpected external requests: ${run.badRequests.join('; ')}`);
  assert.equal(run.errorBoxState?.hidden, true, `${label}: #errorBox visible: ${run.errorBoxState?.text}`);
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

async function main() {
  assert.ok(fs.existsSync(checkpointHtmlPath), 'checkpoint/index.html missing');
  assert.ok(fs.existsSync(builtHtmlPath), 'built index.html missing');

  auditBuiltHtml();
  auditVersion();

  const browser = await launchBrowser();
  const { server, port } = await startStaticServer(repoRoot);
  const origin = `http://127.0.0.1:${port}`;
  let viteProc = null;

  try {
    // 1. HTTP parity: checkpoint vs built index.html
    const cpRun = await runScenarioSuite(browser, `${origin}/checkpoint/index.html?test=1`, { allowOrigin: origin });
    assertCleanRun(cpRun, 'checkpoint (HTTP)');
    const builtRun = await runScenarioSuite(browser, `${origin}/index.html?test=1`, { allowOrigin: origin });
    assertCleanRun(builtRun, 'built index.html (HTTP)');

    const assertApiSuperset = (actualKeys, expectedKeys, label) => {
      const actualSet = new Set(actualKeys);
      const missing = expectedKeys.filter((k) => !actualSet.has(k));
      assert.deepEqual(missing, [], `${label}: missing checkpoint API keys: ${missing.join(', ')}`);
    };
    const assertBehavioralRun = (res, label) => {
      assert.ok(Number.isFinite(res.initial.player.x) && Number.isFinite(res.initial.player.z), `${label}: invalid initial player`);
      assert.ok(res.initial.grabOccluderCount >= cpRun.result.initial.grabOccluderCount, `${label}: grabOccluderCount regressed (${res.initial.grabOccluderCount} < ${cpRun.result.initial.grabOccluderCount})`);
      assert.equal(res.afterMove.z < res.initial.player.z, true, `${label}: movePlayerBy did not advance fore`);
      assert.ok(res.afterClamp.x > res.initial.player.x && res.afterClamp.x < 4.0, `${label}: bulwark clamp failed (x=${res.afterClamp.x})`);
      assert.equal(res.wrenchHoldState.ok, true, `${label}: wrench grab failed`);
      assert.equal(res.wrenchHoldState.heldName, 'wrench', `${label}: wrench not held`);
      assert.equal(res.clutchState.m0, 'rotate', `${label}: initial clutch mode`);
      assert.equal(res.clutchState.m1, 'window', `${label}: cycled clutch mode`);
      assert.equal(res.afterRetrieve.pOk, true, `${label}: pocket failed`);
      assert.equal(res.afterRetrieve.rOk, true, `${label}: retrieve failed`);
      assert.equal(res.afterRetrieve.pocketsIn['1'], 'wrench', `${label}: pocketed wrench missing`);
      assert.equal(res.afterRetrieve.pocketsOut['1'], null, `${label}: retrieved wrench still pocketed`);
      assert.equal(res.afterRetrieve.heldAfter, 'wrench', `${label}: wrench not held after retrieve`);
      assert.equal(res.wrenchAfterThrow.ok, true, `${label}: throw failed`);
      assert.equal(res.wrenchAfterThrow.heldAfter, null, `${label}: wrench still held after throw`);
      assert.ok(Math.hypot(res.wrenchAfterThrow.linvel.x, res.wrenchAfterThrow.linvel.y, res.wrenchAfterThrow.linvel.z) > 1, `${label}: throw velocity too low`);
      assert.equal(res.crateState.ok, true, `${label}: crate 2H grab failed`);
      assert.equal(res.crateState.left, 'crate', `${label}: crate left hand missing`);
      assert.equal(res.crateState.right, 'crate', `${label}: crate right hand missing`);
      assert.equal(res.hatchState.ok, true, `${label}: hatch 2H grab failed`);
      assert.equal(res.hatchState.left, 'fore hatch', `${label}: hatch left hand missing`);
      assert.equal(res.hatchState.right, 'fore hatch', `${label}: hatch right hand missing`);
      assert.ok(Number.isFinite(res.hatchState.angle) && Number.isFinite(res.hatchState.omega), `${label}: hatch joint NaN`);
    };

    const expectedReachLimits = {
      grab: 1.4,
      floor: 2.1,
      floorPointMaxH: 0.45,
      floorPointMinH: -0.55,
      floorPropTopMaxH: 0.4,
      floorHoriz: 1.35,
      depthMin: 0.36,
      depthMax: 0.95,
    };

    assertApiSuperset(builtRun.result.apiKeys, cpRun.result.apiKeys, 'built index.html (HTTP)');
    console.log(`[PASS] API key superset (${builtRun.result.apiKeys.length} keys >= ${cpRun.result.apiKeys.length} checkpoint keys)`);
    assertBehavioralRun(builtRun.result, 'built index.html (HTTP)');
    compareApprox(builtRun.result.initial.reachLimits, expectedReachLimits, 'built reachLimits', 1e-4);
    console.log('[PASS] HTTP behavioral smoke (move/clamp, 1H grab/step, clutch, pocket/retrieve, throw, 2H crate, fore hatch)');

    // 2. file:// boot & behavioral smoke (zero external network requests)
    const fileUrl = pathToFileURL(builtHtmlPath).href + '?test=1';
    const fileRun = await runScenarioSuite(browser, fileUrl, { disallowAllNetwork: true });
    assertCleanRun(fileRun, 'built index.html (file://)');
    assertApiSuperset(fileRun.result.apiKeys, cpRun.result.apiKeys, 'built index.html (file://)');
    assertBehavioralRun(fileRun.result, 'built index.html (file://)');
    compareApprox(fileRun.result.initial.reachLimits, expectedReachLimits, 'file:// reachLimits', 1e-4);
    console.log('[PASS] file:// offline boot & smoke (0 network requests, 0 errors)');

    // 3. Vite dev server smoke check
    const vitePort = await findFreePort();
    const viteBin = path.join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js');
    viteProc = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
      cwd: repoRoot,
      stdio: 'ignore',
    });
    const viteOrigin = `http://127.0.0.1:${vitePort}`;
    await waitForHttp(`${viteOrigin}/`);
    const devRun = await runScenarioSuite(browser, `${viteOrigin}/?test=1`, { allowOrigin: viteOrigin });
    assertCleanRun(devRun, 'Vite dev server');
    assertApiSuperset(devRun.result.apiKeys, cpRun.result.apiKeys, 'Vite dev server');
    assertBehavioralRun(devRun.result, 'Vite dev server');
    compareApprox(devRun.result.initial.reachLimits, expectedReachLimits, 'Vite dev reachLimits', 1e-4);
    console.log(`[PASS] Vite dev server smoke (${viteOrigin}/?test=1)`);

    console.log('\nALL PARITY & SMOKE CHECKS PASSED!');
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
