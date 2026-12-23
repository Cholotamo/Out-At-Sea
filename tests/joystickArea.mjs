/**
 * Joystick touch area and follow zone: the area stays snug in the corner, the
 * stick never leaves it, and a thumb dragged beyond it keeps walking.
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

async function checkViewport(browser, port, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  await page.goto(`http://127.0.0.1:${port}/index.html?test=1`);
  await page.waitForFunction(() => window.__littleTugTest?.physicsReady(), null, { timeout: 40000 });
  const r = await page.evaluate(() => {
    document.getElementById('startBtn').click();
    const t = window.__littleTugTest;
    const zoneEl = document.getElementById('joystickZone');
    const stickEl = document.getElementById('joystick');
    const { left, top, right, bottom } = zoneEl.getBoundingClientRect();
    const emit = (type, x, y) => zoneEl.dispatchEvent(new PointerEvent(type, {
      pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true,
    }));
    const centre = () => {
      const q = stickEl.getBoundingClientRect();
      return { x: q.left + q.width / 2, y: q.top + q.height / 2 };
    };
    const x = (left + right) / 2, y = (top + bottom) / 2;
    const drags = {};
    for (const [name, tx, ty] of [
      ['right', innerWidth - 1, y], ['up', x, 1],
      ['diagonal', innerWidth - 1, 1], ['corner', 1, innerHeight - 1],
    ]) {
      emit('pointerdown', x, y);
      emit('pointermove', tx, ty);
      drags[name] = { centre: centre(), mag: t.getTouchState().joyMag, joyX: t.getTouchState().joyX };
      if (name === 'right') {
        // Reversing from the far side turns round as soon as the thumb crosses the stick.
        emit('pointermove', drags.right.centre.x - 30, y);
        drags.right.reversedX = t.getTouchState().joyX;
      }
      emit('pointerup', tx, ty);
      drags[name].after = t.getTouchState().joyMag;
    }
    const hits = {
      inside: document.elementFromPoint(right - 3, top + 3) === zoneEl,
      rightOf: document.elementFromPoint(right + 3, bottom - 20) === zoneEl,
      above: document.elementFromPoint(left + 20, top - 3) === zoneEl,
    };
    return { zone: { left, top, right, bottom }, drags, hits };
  });
  const label = `${width}x${height}`;
  const zw = r.zone.right - r.zone.left, zh = r.zone.bottom - r.zone.top;
  assert.ok(zw <= 150.5 && zh <= 170.5, `${label}: touch area too big: ${zw}x${zh}`);
  assert.deepEqual(r.hits, { inside: true, rightOf: false, above: false }, `${label}: hit area`);
  for (const [name, d] of Object.entries(r.drags)) {
    assert.ok(d.centre.x >= r.zone.left && d.centre.x <= r.zone.right + 1 &&
      d.centre.y >= r.zone.top - 1 && d.centre.y <= r.zone.bottom,
      `${label} ${name}: stick left the follow zone: ${JSON.stringify([d.centre, r.zone])}`);
    assert.ok(d.mag > 0.99, `${label} ${name}: should keep walking at full speed, got ${d.mag}`);
    assert.equal(d.after, 0, `${label} ${name}: lifting should stop`);
  }
  assert.ok(r.drags.right.centre.x > r.zone.right - 2, `${label}: stick should still follow to the edge`);
  assert.ok(r.drags.right.joyX > 0.99 && r.drags.right.reversedX < 0, `${label}: reversal`);
  assert.deepEqual(pageErrors, []);
  console.log(`PASS: ${label} (touch area ${Math.round(zw)}x${Math.round(zh)})`);
  await context.close();
}

async function run() {
  assert.ok(fs.existsSync(builtHtmlPath), 'index.html missing — run npm run build first');
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();
  try {
    for (const [w, h] of [[390, 844], [844, 390], [320, 568], [820, 1180]]) {
      await checkViewport(browser, port, w, h);
    }
    console.log('ALL JOYSTICK AREA TESTS PASSED');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
