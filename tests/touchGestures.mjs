/**
 * Automated Playwright mobile touch-gesture test suite verifying the 2-finger
 * parallel-drag clutch vs pinch/spread overhaul, breakout rules, pocket-scrub
 * guards, pair double-taps, and exact #joystickZone boundaries against ./index.html.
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
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    // These checks are about touch timing, not pictures. Without a graphics card
    // drawing slows the page enough to read as pauses between finger moves.
    await page.addInitScript(() => {
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
        for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          if (C.prototype[k]) C.prototype[k] = () => {};
        }
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const url = `http://127.0.0.1:${port}/index.html?test=1`;
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(
      () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
      null,
      { timeout: 15000 }
    );
    await page.waitForTimeout(80);

    // Helper library installed in page context for clean pointer dispatching.
    await page.evaluate(() => {
      const stage = document.getElementById('stage');
      const joyZone = document.getElementById('joystickZone');
      let nextId = 100;

      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const emit = (el, type, pointerId, x, y) => {
        el.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId,
          pointerType: 'touch',
          clientX: x,
          clientY: y,
          isPrimary: false,
        }));
      };

      const startTouchPair = (a, b, elA = stage, elB = stage) => {
        const idA = nextId++;
        const idB = nextId++;
        emit(elA, 'pointerdown', idA, a[0], a[1]);
        emit(elB, 'pointerdown', idB, b[0], b[1]);
        return { idA, idB, elA, elB, ax: a[0], ay: a[1], bx: b[0], by: b[1] };
      };

      const movePairTo = (p, ax, ay, bx, by) => {
        p.ax = ax; p.ay = ay; p.bx = bx; p.by = by;
        emit(p.elA, 'pointermove', p.idA, ax, ay);
        emit(p.elB, 'pointermove', p.idB, bx, by);
      };

      const movePairSteps = async (p, ax1, ay1, bx1, by1, steps, stepMs) => {
        const ax0 = p.ax, ay0 = p.ay, bx0 = p.bx, by0 = p.by;
        for (let i = 1; i <= steps; i++) {
          const f = i / steps;
          movePairTo(p, ax0 + (ax1 - ax0) * f, ay0 + (ay1 - ay0) * f, bx0 + (bx1 - bx0) * f, by0 + (by1 - by0) * f);
          if (stepMs > 0) await sleep(stepMs);
        }
      };

      const endPair = (p) => {
        emit(p.elA, 'pointerup', p.idA, p.ax, p.ay);
        emit(p.elB, 'pointerup', p.idB, p.bx, p.by);
      };

      const resetSceneHold = (propName = 'wrench', mode = 'rotate', depth = 0.85) => {
        const t = window.__littleTugTest;
        t.startPlay(false);
        document.body.classList.add('touch');
        const activeAnims = t.getPocketAnims();
        for (const s of [-1, 1]) {
          const pa = activeAnims[String(s)];
          if (pa) t.updatePocketAnims(pa.startT + pa.dur + 500);
        }
        t.releaseGrab(true);
        // Clear any leftover pockets
        const pockets = t.getPockets();
        for (const s of [-1, 1]) {
          if (pockets[String(s)]) {
            t.setActiveHand(s);
            t.retrievePocket(s, 'touch');
            const pa = t.getPocketAnims()[String(s)];
            if (pa) t.updatePocketAnims(pa.startT + pa.dur + 50);
            t.releaseGrab(true);
          }
        }
        t.setActiveHand(1);
        const prop = t.props.find((pr) => pr.name === propName);
        assertProp(prop, `missing prop ${propName}`);
        const eye = t.eyePos();
        const pt = eye.clone().set(prop.body.translation().x, prop.body.translation().y, prop.body.translation().z);
        const grabbed = t.grabProp({ prop, point: pt, distance: depth }, 'touch', 1);
        if (!grabbed) throw new Error(`failed to grab ${propName}`);
        const hold = t.getHeld();
        hold.depth = depth;
        hold.depthTarget = depth;
        hold.offsetLat = 0;
        hold.offsetVert = 0;
        const target = t.computeHandTarget(hold);
        prop.body.setTranslation({ x: target.x, y: target.y, z: target.z }, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.group.position.copy(target);
        hold.pocketGuardUntil = 0;
        while (hold.clutchMode !== mode) t.cycleClutchMode(hold);
        return hold;
      };

      const assertProp = (cond, msg) => {
        if (!cond) throw new Error(msg);
      };

      const projectWorld = (v) => {
        const p = v.clone().project(window.__littleTugTest.camera);
        return [
          (p.x * 0.5 + 0.5) * window.innerWidth,
          (-p.y * 0.5 + 0.5) * window.innerHeight,
        ];
      };

      const settleHoldToHip = (hold) => {
        const t = window.__littleTugTest;
        hold.depth = t.reachLimits.depthMin;
        hold.depthTarget = t.reachLimits.depthMin;
        hold.offsetLat = 0;
        hold.offsetVert = 0;
        // Bring prop right to the hand target so pocketReadyAtHip() is true.
        for (let i = 0; i < 40; i++) {
          const px = t.player.x, pz = t.player.z;
          t.stepPhysics(1 / 60, px, pz);
        }
        if (!t.pocketReadyAtHip(hold)) {
          const target = t.computeHandTarget(hold);
          hold.prop.body.setTranslation({ x: target.x, y: target.y, z: target.z }, true);
          hold.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          hold.prop.group.position.copy(target);
        }
        // Wait past any pocket guard window just in case
        hold.pocketGuardUntil = 0;
      };

      window.__touchTestHelpers = {
        stage, joyZone, sleep, emit, startTouchPair, movePairTo, movePairSteps,
        endPair, resetSceneHold, projectWorld, settleHoldToHip,
      };
    });

    const pass = (name) => console.log(`[PASS] ${name}`);

    // 1. Symmetric pinch/spread classifies immediately (< 50ms) as "pinch"
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'rotate', 0.85);
      const d0 = hold.depthTarget;
      const t0 = performance.now();
      const pair = h.startTouchPair([150, 320], [240, 320]);
      // Spread apart by 24px (12px each) immediately
      h.movePairTo(pair, 138, 320, 252, 320);
      const dt = performance.now() - t0;
      const tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'pinch') throw new Error(`expected pinch immediately, got ${JSON.stringify(tt)}`);
      if (dt >= 50) throw new Error(`expected <50ms classification, took ${dt}ms`);
      if (!(hold.depthTarget < d0)) throw new Error(`expected spread to pull depth closer: ${d0} -> ${hold.depthTarget}`);
      h.endPair(pair);
    });
    pass('1. Symmetric pinch/spread classifies immediately (<50ms)');

    // 2. Asymmetric 1-finger-planted axial pinch/spread classifies as "pinch"
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'rotate', 0.85);
      const pair = h.startTouchPair([150, 320], [230, 320]);
      await h.movePairSteps(pair, 150, 320, 254, 320, 4, 8);
      const tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'pinch') throw new Error(`expected axial 1-finger move to read pinch, got ${JSON.stringify(tt)}`);
      if (hold.clutchEngaged) throw new Error('clutch should not engage on asymmetric axial pinch');
      h.endPair(pair);
    });
    pass('2. Asymmetric 1-finger-planted axial motion reads as pinch');

    // 3. 1-finger-planted perpendicular drag stays undecided
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'window', 0.85);
      const d0 = hold.depthTarget;
      const pair = h.startTouchPair([150, 320], [250, 320]);
      // Move B straight down by 60px (distance grows ~16.6px, < 18px; minFinger = 0)
      await h.movePairSteps(pair, 150, 320, 250, 370, 5, 10);
      const tt = t.getTwoTouch();
      if (!tt || tt.mode !== null) throw new Error(`expected undecided (null), got ${JSON.stringify(tt)}`);
      if (hold.clutchEngaged) throw new Error('clutch must not engage with one finger planted');
      if (Math.abs(hold.depthTarget - d0) > 1e-6) throw new Error('depth must not change while undecided');
      h.endPair(pair);
    });
    pass('3. 1-finger-planted perpendicular drag stays undecided');

    // 4. 2-finger parallel drag classifies immediately as "clutch" across rotate/window/table
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      // Rotate mode
      const holdR = h.resetSceneHold('wrench', 'rotate', 0.85);
      const dR0 = holdR.depthTarget;
      const t0 = performance.now();
      let pair = h.startTouchPair([150, 300], [230, 300]);
      await h.movePairSteps(pair, 174, 300, 254, 300, 4, 4);
      const dt = performance.now() - t0;
      let tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'clutch') throw new Error(`expected clutch in rotate, got ${JSON.stringify(tt)}`);
      if (dt >= 50) throw new Error(`expected <50ms clutch entry, took ${dt}ms`);
      if (!holdR.clutchEngaged || !holdR.rotating) throw new Error('expected clutchEngaged & rotating');
      if (Math.abs(holdR.depthTarget - dR0) > 1e-6) throw new Error('rotate clutch must not change depth');
      h.endPair(pair);
      // Window mode
      const holdW = h.resetSceneHold('wrench', 'window', 0.85);
      const dW0 = holdW.depthTarget;
      pair = h.startTouchPair([150, 300], [230, 300]);
      await h.movePairSteps(pair, 180, 280, 260, 280, 4, 6);
      tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'clutch') throw new Error(`expected clutch in window, got ${JSON.stringify(tt)}`);
      if (!(holdW.offsetLat > 0 && holdW.offsetVert > 0)) throw new Error(`expected window offset change: (${holdW.offsetLat}, ${holdW.offsetVert})`);
      if (Math.abs(holdW.depthTarget - dW0) > 1e-6) throw new Error('window clutch must not change depth');
      h.endPair(pair);
      // Table mode (start at 0.75m so pushing out has room toward 0.95m)
      const holdT = h.resetSceneHold('wrench', 'table', 0.75);
      const dT0 = holdT.depthTarget;
      pair = h.startTouchPair([150, 300], [230, 300]);
      await h.movePairSteps(pair, 175, 265, 255, 265, 4, 6);
      tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'clutch') throw new Error(`expected clutch in table, got ${JSON.stringify(tt)}`);
      if (!(holdT.offsetLat > 0 && holdT.depthTarget > dT0)) throw new Error(`expected table lat/depth change: lat=${holdT.offsetLat} d=${holdT.depthTarget}`);
      h.endPair(pair);
    });
    pass('4. 2-finger parallel drag drives rotate/window/table immediately');

    // 5. 2-finger twist in place stays undecided and adds no roll
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'rotate', 0.85);
      const pair = h.startTouchPair([140, 320], [240, 320]);
      // Rotate 90 degrees about midpoint (190, 320) keeping distance = 100
      for (let i = 1; i <= 10; i++) {
        const ang = (Math.PI / 2) * (i / 10);
        const r = 50;
        h.movePairTo(
          pair,
          190 - Math.cos(ang) * r,
          320 - Math.sin(ang) * r,
          190 + Math.cos(ang) * r,
          320 + Math.sin(ang) * r
        );
        await h.sleep(10);
      }
      const tt = t.getTwoTouch();
      if (!tt || tt.mode !== null) throw new Error(`expected twist to stay undecided, got ${JSON.stringify(tt)}`);
      if (hold.rotating || hold.clutchEngaged) throw new Error('twist must not engage rotate/clutch');
      h.endPair(pair);
    });
    pass('5. 2-finger twist in place stays undecided with no roll');

    // 6. Long sloppy parallel drag (200px with 25px gradual splay over ~350ms) stays locked in clutch
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'window', 0.85);
      const d0 = hold.depthTarget;
      const pair = h.startTouchPair([100, 320], [180, 320]);
      const steps = 28;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const shift = 200 * f;
        const splay = 25 * f;
        h.movePairTo(pair, 100 + shift, 320, 180 + shift + splay, 320);
        const tt = t.getTwoTouch();
        if (i >= 4 && (!tt || tt.mode !== 'clutch')) {
          throw new Error(`step ${i}: expected clutch locked during sloppy drag, got ${JSON.stringify(tt)}`);
        }
        await h.sleep(12);
      }
      if (Math.abs(hold.depthTarget - d0) > 1e-6) throw new Error('sloppy parallel drag must not leak into depth');
      h.endPair(pair);
    });
    pass('6. Long sloppy parallel drag stays locked in clutch');

    // 7. Fast pull-close + full-range flick-push throw stays in pinch and throws prop
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'rotate', 0.92);
      const pair = h.startTouchPair([160, 320], [230, 320]);
      // Pull close (spread ~120px: 0.92 -> 0.36m) smoothly with slight rightward drift
      for (let i = 1; i <= 8; i++) {
        const f = i / 8;
        h.movePairTo(pair, 160 - 60 * f + 6 * f, 320, 230 + 60 * f + 6 * f, 320);
        await h.sleep(14);
      }
      // Flick push far (pinch fast ~130px across full 0.59m range in ~72ms -> >6.5 m/s)
      for (let i = 1; i <= 6; i++) {
        const f = i / 6;
        h.movePairTo(pair, 106 + 65 * f, 320, 296 - 65 * f, 320);
        if (t.getHeld() === null) break;
        await h.sleep(12);
      }
      if (t.getHeld() !== null) throw new Error(`expected fast pull-push to throw prop (still held, mode=${JSON.stringify(t.getTwoTouch())})`);
      if (hold.clutchEngaged) throw new Error('throw must never engage clutch');
      h.endPair(pair);
    });
    pass('7. Fast pull-close + flick-push throw stays in pinch and launches prop');

    // 8. Pause breakout pinch -> 180ms pause -> parallel drag -> clutch (re-anchors throw samples)
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'window', 0.90);
      const pair = h.startTouchPair([150, 320], [230, 320]);
      await h.movePairSteps(pair, 120, 320, 260, 320, 5, 10);
      let tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'pinch') throw new Error(`expected initial pinch, got ${JSON.stringify(tt)}`);
      const samplesBefore = hold.depthSamples.length;
      if (samplesBefore < 2) throw new Error('expected depth samples from pinch');
      await h.sleep(190);
      await h.movePairSteps(pair, 145, 320, 285, 320, 4, 8);
      tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'clutch') throw new Error(`expected pause breakout to clutch, got ${JSON.stringify(tt)}`);
      if (!hold.clutchEngaged) throw new Error('expected clutchEngaged after breakout');
      if (hold.depthSamples.length !== 1 || hold.depthSamples[0].src !== 'clutch') {
        throw new Error(`expected re-anchored throw samples, got ${JSON.stringify(hold.depthSamples)}`);
      }
      h.endPair(pair);
    });
    pass('8. Pause breakout pinch -> 180ms -> parallel drag -> clutch');

    // 9. Pause breakout clutch -> 180ms pause -> pinch (ends clutch, changes depth, no throw)
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'rotate', 0.85);
      const pair = h.startTouchPair([140, 320], [220, 320]);
      await h.movePairSteps(pair, 175, 320, 255, 320, 5, 10);
      let tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'clutch') throw new Error(`expected initial clutch, got ${JSON.stringify(tt)}`);
      const d0 = hold.depthTarget;
      await h.sleep(190);
      await h.movePairSteps(pair, 145, 320, 285, 320, 5, 12);
      tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'pinch') throw new Error(`expected pause breakout to pinch, got ${JSON.stringify(tt)}`);
      if (hold.clutchEngaged) throw new Error('expected clutch released on breakout to pinch');
      if (t.getHeld() !== hold) throw new Error('expected prop to remain held (no throw)');
      if (!(hold.depthTarget < d0)) throw new Error(`expected depth change after breakout: ${d0} -> ${hold.depthTarget}`);
      h.endPair(pair);
    });
    pass('9. Pause breakout clutch -> 180ms -> pinch');

    // 10. Live strong-motion breakout without pause (both directions)
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      // 10a: clutch -> sustained drag -> sharp 45px pinch without pause
      const holdA = h.resetSceneHold('wrench', 'window', 0.85);
      let pair = h.startTouchPair([100, 320], [180, 320]);
      await h.movePairSteps(pair, 160, 320, 240, 320, 6, 12);
      if (t.getTwoTouch()?.mode !== 'clutch') throw new Error('10a: expected clutch');
      const d0 = holdA.depthTarget;
      await h.movePairSteps(pair, 136, 320, 264, 320, 4, 12);
      if (t.getTwoTouch()?.mode !== 'pinch') {
        throw new Error(`10a: expected live breakout to pinch, got ${JSON.stringify(t.getTwoTouch())}`);
      }
      if (holdA.clutchEngaged) throw new Error('10a: clutch should be ended after breakout');
      if (holdA.depthSamples[0]?.src !== 'breakout' && holdA.depthSamples.every((s) => s.src !== 'breakout')) {
        throw new Error(`10a: expected breakout re-anchor sample, got ${JSON.stringify(holdA.depthSamples)}`);
      }
      // Subsequent move actually updates depth
      await h.movePairSteps(pair, 128, 320, 272, 320, 2, 10);
      if (!(holdA.depthTarget < d0)) throw new Error('10a: expected depth to move after breakout');
      h.endPair(pair);

      // 10b: pinch -> sustained spread -> sharp 42px parallel drag without pause
      const holdB = h.resetSceneHold('wrench', 'window', 0.85);
      pair = h.startTouchPair([160, 320], [220, 320]);
      await h.movePairSteps(pair, 120, 320, 260, 320, 6, 12);
      if (t.getTwoTouch()?.mode !== 'pinch') throw new Error('10b: expected pinch');
      const lat0 = holdB.offsetLat;
      await h.movePairSteps(pair, 166, 320, 306, 320, 4, 12);
      if (t.getTwoTouch()?.mode !== 'clutch') {
        throw new Error(`10b: expected live breakout to clutch, got ${JSON.stringify(t.getTwoTouch())}`);
      }
      if (!holdB.clutchEngaged) throw new Error('10b: expected clutchEngaged');
      await h.movePairSteps(pair, 182, 320, 322, 320, 2, 10);
      if (!(holdB.offsetLat > lat0)) throw new Error('10b: expected window offsetLat change after breakout');
      h.endPair(pair);
    });
    pass('10. Live strong-motion breakout works in both directions without pause');

    // 11. Pocket-scrub guard: pause + parallel drift during pocket scrub does not break out
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'window', t.reachLimits.depthMin);
      h.settleHoldToHip(hold);
      if (!t.pocketReadyAtHip(hold)) throw new Error('wrench must be ready at hip for scrub test');
      const pair = h.startTouchPair([160, 320], [220, 320]);
      // Spread far enough past hip to initiate pocket-in scrub (but not commit)
      await h.movePairSteps(pair, 130, 320, 250, 320, 6, 10);
      const animStart = t.getPocketAnims()['1'];
      if (!animStart || animStart.phase !== 'scrub') {
        throw new Error(`expected active pocket scrub, got ${JSON.stringify(animStart)}`);
      }
      await h.sleep(190);
      // Sharp parallel drag while still scrubbing
      await h.movePairSteps(pair, 180, 320, 300, 320, 4, 10);
      const tt = t.getTwoTouch();
      const animAfter = t.getPocketAnims()['1'];
      if (!tt || tt.mode !== 'pinch') throw new Error(`scrub must suppress breakout to clutch, got ${JSON.stringify(tt)}`);
      if (!animAfter || animAfter.phase !== 'scrub') throw new Error(`scrub must stay active, got ${JSON.stringify(animAfter)}`);
      if (hold.clutchEngaged) throw new Error('clutch must not engage during pocket scrub');
      h.endPair(pair);
    });
    pass('11. Pocket-scrub guard blocks pause-reopen and breakout');

    // 12. Pair double-tap: held item cycles mode; empty & bridged joystick switch hand; pause-reopened never taps
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;

      // 12a: pair double-tap on held item cycles clutch mode
      const hold = h.resetSceneHold('wrench', 'rotate', 0.85);
      for (let i = 0; i < 12; i++) t.stepPhysics(1 / 60, t.player.x, t.player.z);
      const pos = hold.prop.body.translation();
      const targetPt = t.eyePos().clone().set(pos.x, pos.y, pos.z);
      const [sx, sy] = h.projectWorld(targetPt);
      const tapPair = async (cx, cy, elA = h.stage, elB = h.stage, off = 22) => {
        const p = h.startTouchPair([cx - off, cy], [cx + off, cy], elA, elB);
        await h.sleep(30);
        h.endPair(p);
      };
      await tapPair(sx, sy);
      await h.sleep(120);
      await tapPair(sx, sy);
      if (hold.clutchMode !== 'window') {
        throw new Error(`12a: expected clutchMode cycle rotate -> window, got ${hold.clutchMode}`);
      }

      // 12b: pair double-tap on empty left switches active hand to -1 (passes wrench across)
      await tapPair(70, 260);
      await h.sleep(120);
      await tapPair(70, 260);
      if (t.getActiveHand() !== -1) throw new Error(`12b: expected active hand -1, got ${t.getActiveHand()}`);

      // 12c: bridged pair double-tap over #joystickZone switches hand to -1 when starting from 1
      t.setActiveHand(1);
      const jr = h.joyZone.getBoundingClientRect();
      if (jr.width === 0 || jr.height === 0) throw new Error('12c: joystickZone rect must be non-zero');
      const jx = jr.left + jr.width * 0.5;
      const jy = jr.top + jr.height * 0.5;
      await tapPair(jx, jy, h.joyZone, h.joyZone, 18);
      await h.sleep(120);
      await tapPair(jx, jy, h.joyZone, h.joyZone, 18);
      if (t.getActiveHand() !== -1) throw new Error(`12c: expected bridged joystick double-tap to select hand -1, got ${t.getActiveHand()}`);

      // 12d: gesture that classified then pause-reopened (mode === null) must NEVER trigger pair tap on lift
      const holdD = h.resetSceneHold('wrench', 'rotate', 0.85);
      const posD = holdD.prop.body.translation();
      const [dx, dy] = h.projectWorld(t.eyePos().clone().set(posD.x, posD.y, posD.z));
      const p1 = h.startTouchPair([dx - 20, dy], [dx + 20, dy]);
      await h.movePairSteps(p1, dx, dy, dx + 40, dy, 3, 8); // classifies as clutch
      await h.sleep(180);
      h.movePairTo(p1, dx + 5, dy, dx + 45, dy); // pause-reopens to mode: null (5px < 10px)
      if (t.getTwoTouch()?.mode !== null) throw new Error(`12d: expected reopened mode null, got ${JSON.stringify(t.getTwoTouch())}`);
      h.endPair(p1);
      await h.sleep(100);
      await tapPair(dx, dy);
      if (holdD.clutchMode !== 'rotate') {
        throw new Error(`12d: pause-reopened gesture must not seed pair-tap sequence (mode changed to ${holdD.clutchMode})`);
      }
    });
    pass('12. Pair double-tap (held, empty, bridged joystick, reopened guard)');

    // 13. Exact joystick-zone boundary: 2px outside #joystickZone forms twoTouch cleanly
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      h.resetSceneHold('wrench', 'rotate', 0.85);
      const jr = h.joyZone.getBoundingClientRect();
      if (jr.width === 0 || jr.height === 0) throw new Error('joystickZone must be laid out');
      // Two touches on #stage just 2px right of joystickZone right edge (old 8px halo blocked these!)
      const xEdge = jr.right + 2;
      const yMid = jr.top + jr.height * 0.6;
      const pair = h.startTouchPair([xEdge, yMid], [xEdge + 50, yMid]);
      await h.movePairSteps(pair, xEdge, yMid - 24, xEdge + 50, yMid - 24, 4, 6);
      const tt = t.getTwoTouch();
      if (!tt || tt.mode !== 'clutch') {
        throw new Error(`expected twoTouch clutch 2px outside joystickZone, got ${JSON.stringify(tt)}`);
      }
      h.endPair(pair);
    });
    pass('13. Exact joystick-zone boundary (2px outside works for twoTouch)');

    // 14. Empty-hand pocket retrieval: parallel drag inert; pinch or breakout retrieves
    await page.evaluate(async () => {
      const h = window.__touchTestHelpers;
      const t = window.__littleTugTest;
      const hold = h.resetSceneHold('wrench', 'rotate', 0.85);
      if (!t.pocketHeld(hold)) throw new Error('failed to pocket wrench');
      const pa = t.getPocketAnims()['1'];
      if (pa) t.updatePocketAnims(pa.startT + pa.dur + 50);
      await h.sleep(720);
      if (t.getPockets()['1'] !== 'wrench' || t.getHeld() !== null) {
        throw new Error('expected empty active hand with wrench in pocket');
      }
      // 14a: parallel drag stays inert (does not retrieve)
      let pair = h.startTouchPair([150, 320], [240, 320]);
      await h.movePairSteps(pair, 190, 320, 280, 320, 5, 10);
      if (t.getTwoTouch()?.mode !== 'clutch') throw new Error(`14a: expected clutch, got ${JSON.stringify(t.getTwoTouch())}`);
      if (t.getPocketAnims()['1'] || t.getHeld()) throw new Error('14a: parallel drag must not unpocket');
      // 14b: break out from parallel drag into pinch -> retrieves from pocket
      await h.movePairSteps(pair, 218, 320, 252, 320, 4, 10); // pinch delta ~56px > 40px breakout
      if (t.getTwoTouch()?.mode !== 'pinch') throw new Error(`14b: expected breakout to pinch, got ${JSON.stringify(t.getTwoTouch())}`);
      await h.movePairSteps(pair, 232, 320, 238, 320, 3, 10);
      if (!t.getPocketAnims()['1'] && !t.getHeld()) {
        throw new Error('14b: pinching after breakout should start pocket retrieval');
      }
      h.endPair(pair);

      // 14c: direct pinch on empty hand with full pocket retrieves immediately
      const hold2 = h.resetSceneHold('wrench', 'rotate', 0.85);
      t.pocketHeld(hold2);
      const pa2 = t.getPocketAnims()['1'];
      if (pa2) t.updatePocketAnims(pa2.startT + pa2.dur + 50);
      await h.sleep(720);
      pair = h.startTouchPair([120, 320], [270, 320]);
      await h.movePairSteps(pair, 155, 320, 235, 320, 4, 10);
      if (!t.getPocketAnims()['1'] && !t.getHeld()) {
        throw new Error('14c: direct pinch should start pocket retrieval');
      }
      h.endPair(pair);
    });
    pass('14. Empty-hand pocket retrieval (parallel drag inert; pinch & breakout retrieve)');

    await context.close();
  } finally {
    server.close();
    await browser.close();
  }

  assert.deepEqual(pageErrors, [], `pageErrors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `consoleErrors: ${consoleErrors.join('; ')}`);
  console.log('\nALL 14 TOUCH GESTURE SCENARIOS PASSED!');
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
