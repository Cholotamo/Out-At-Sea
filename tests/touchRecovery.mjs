/**
 * Lost-touch recovery: a swallowed pointerup must not leave the joystick
 * walking or a ghost finger blocking look/pinch. Uses real browser touches
 * (CDP) against ./index.html.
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
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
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
    // Swallow lifts on demand, before the game can see them.
    await page.addInitScript(() => {
      window.__lose = false;
      for (const type of ['pointerup', 'pointercancel']) {
        window.addEventListener(type, (e) => {
          if (window.__lose) e.stopImmediatePropagation();
        }, true);
      }
      window.addEventListener('touchend', (e) => {
        if (window.__lose === 'all') e.stopImmediatePropagation();
      }, true);
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?test=1`);
    await page.waitForFunction(() => window.__littleTugTest?.physicsReady(), null, { timeout: 15000 });
    await page.evaluate(() => document.getElementById('startBtn').click());
    const cdp = await context.newCDPSession(page);
    // Points are the full set of fingers still down after the event.
    const touch = async (type, ...points) => {
      await cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })),
      });
      // Browsers deliver moves on frame boundaries, so wait for frames.
      await page.evaluate(() => new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 30)));
      }));
    };
    const lose = (mode) => page.evaluate((m) => { window.__lose = m; }, mode);
    const state = () => page.evaluate(() => window.__littleTugTest.getTouchState());
    const yaw = () => page.evaluate(() => window.__littleTugTest.player.yaw);
    const walk = async () => {
      await touch('touchStart', [1, 80, 760]);
      await touch('touchMove', [1, 80, 710]);
      assert.ok((await state()).joyMag > 0.9, 'thumb should be walking');
    };
    const assertIdle = async (label) => {
      const s = await state();
      assert.deepEqual([s.joyPointer, s.joyMag, s.joyTouches, s.stageTouches, s.lookPointer],
        [null, 0, 0, 0, null], label);
      console.log(`PASS: ${label}`);
    };

    await walk();
    await touch('touchEnd');
    await assertIdle('ordinary lift stops walking');

    await walk();
    await lose('pointer');
    await touch('touchEnd');
    await lose(false);
    await assertIdle('lost pointerup recovers from touchend');

    await walk();
    await lose('all');
    await touch('touchEnd');
    await lose(false);
    assert.ok((await state()).joyMag > 0.9, 'setup: stick should be a ghost');
    await touch('touchStart', [2, 80, 760]);
    await touch('touchMove', [2, 120, 760]);
    let s = await state();
    assert.equal(s.joyTouches, 1);
    assert.ok(s.joyX > 0.8, `new thumb should drive right: ${JSON.stringify(s)}`);
    await touch('touchEnd');
    await assertIdle('new thumb takes over a ghost stick, then releases');

    await walk();
    const driver = (await state()).joyPointer;
    await touch('touchStart', [1, 80, 710], [2, 130, 780]);
    s = await state();
    assert.equal(s.joyPointer, driver, 'live second finger must not steal the stick');
    assert.ok(s.joyMag > 0.9);
    await touch('touchMove', [1, 80, 710]);   // CDP lifts whichever finger is left out
    s = await state();
    assert.equal(s.joyPointer, driver);
    assert.ok(s.joyMag > 0.9, 'walking continues after second finger lifts');
    await touch('touchEnd');
    await assertIdle('real second finger never steals the stick');

    for (const [label, fire] of [
      ['blur', () => window.dispatchEvent(new Event('blur'))],
      ['visibilitychange', () => document.dispatchEvent(new Event('visibilitychange'))],
      ['pagehide', () => window.dispatchEvent(new Event('pagehide'))],
    ]) {
      await walk();
      await page.evaluate(fire);
      await assertIdle(`${label} stops walking`);
      await touch('touchMove', [1, 80, 700]);
      assert.equal((await state()).joyMag, 0, 'thumb left down must not resume walking');
      await touch('touchEnd');
    }

    // Stage: a ghost look finger must not turn the next one into a pinch.
    await touch('touchStart', [1, 200, 300]);
    await lose('all');
    await touch('touchEnd');
    await lose(false);
    assert.equal((await state()).stageTouches, 1, 'setup: stage should hold a ghost');
    await touch('touchStart', [2, 250, 400]);
    const before = await yaw();
    await touch('touchMove', [2, 300, 400]);
    assert.ok(Math.abs(await yaw() - before) > 0.05, 'look should work past a ghost finger');
    assert.equal(await page.evaluate(() => window.__littleTugTest.getTwoTouch()), null);
    await touch('touchEnd');
    await assertIdle('ghost stage finger is cleared by the next touch');

    // Interrupted clutch lets go of the gesture but not of the prop.
    await page.evaluate(() => {
      const t = window.__littleTugTest;
      const prop = t.props.find((p) => p.name === 'wrench');
      const point = t.eyePos().clone().copy(prop.group.position);
      t.grabProp({ prop, point, distance: 0.85 }, 'touch', 1);
      const hold = t.getHeld();
      hold.depth = hold.depthTarget = 0.85;
      hold.offsetLat = hold.offsetVert = 0;
      const target = t.computeHandTarget(hold);
      prop.body.setTranslation({ x: target.x, y: target.y, z: target.z }, true);
      prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      prop.group.position.copy(target);
    });
    assert.ok(await page.evaluate(() => !!window.__littleTugTest.getHeld()), 'setup: wrench held');
    await touch('touchStart', [1, 200, 300], [2, 290, 300]);
    for (let i = 1; i <= 4; i++) {
      await touch('touchMove', [1, 200 + i * 10, 300], [2, 290 + i * 10, 300]);
    }
    assert.equal(await page.evaluate(() => window.__littleTugTest.getTwoTouch()?.mode), 'clutch');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.deepEqual(await page.evaluate(() => {
      const t = window.__littleTugTest;
      return [t.getTwoTouch(), t.getHeld()?.prop.name, !!t.getHeld()?.clutchEngaged];
    }), [null, 'wrench', false]);
    await touch('touchEnd');
    await assertIdle('interrupted clutch ends, prop stays in hand');

    assert.deepEqual(pageErrors, []);
    console.log('ALL TOUCH RECOVERY TESTS PASSED');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
