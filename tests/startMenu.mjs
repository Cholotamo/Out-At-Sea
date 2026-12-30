/**
 * Automated Playwright suite for the start menu against the built ./index.html?test=1:
 * its screens by mouse, keyboard and touch, on small phones both ways up, and every
 * PC line of the Controls screen tried with a real mouse and keyboard. The phone
 * lines are tried by test:touch and test:joystick.
 * `SHOTS=<folder>` also saves a picture of each screen there.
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

const shown = (page) => page.evaluate(() => ['menuHome', 'menuCharacter', 'menuControls'].filter((id) => document.getElementById(id).checkVisibility()).join());
const started = (page) => page.evaluate(() => document.body.classList.contains('playing'));

async function run() {
  assert.ok(fs.existsSync(builtHtmlPath), 'index.html missing — run npm run build first');
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();
  const errors = [];
  const pass = (name) => console.log(`[PASS] ${name}`);
  async function open(options) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(err.message || String(err)));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(`http://127.0.0.1:${port}/index.html?test=1`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { timeout: 15000 });
    return page;
  }
  const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) });

  try {
    // 1. By keyboard: nothing but the start button or a bare Enter steps inside.
    const page = await open({ viewport: { width: 1280, height: 720 } });
    assert.equal(await shown(page), 'menuHome');
    await shot(page, 'pc-home');
    await page.focus('#controlsBtn');
    await page.keyboard.press('Enter');
    assert.equal(await shown(page), 'menuControls', 'Enter on Controls opens it');
    assert.equal(await started(page), false);
    await shot(page, 'pc-controls');
    await page.keyboard.press('Escape');
    assert.equal(await shown(page), 'menuHome', 'Escape goes back');
    await page.keyboard.press('Space');
    assert.equal(await shown(page), 'menuControls', 'focus was back on Controls');
    await page.keyboard.press('Enter');
    assert.equal(await shown(page), 'menuHome', 'Enter on Back goes back');
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Enter');
    assert.equal(await started(page), true, 'a bare Enter steps inside');
    assert.equal(await shown(page), '');
    pass('Menu by keyboard: open, back, step inside');

    // 2. The PC controls, one line after another.
    /** Two frames, for the eyes to be where the player was put. */
    const settle = () => page.evaluate(() => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))));
    const look = async () => { await page.evaluate(() => {
      const t = window.__littleTugTest;
      t.setSeaCalm(true);
      Object.assign(t.player, { x: -1.05, z: -1.42, vx: 0, vz: 0 });
    }); await settle(); await page.evaluate(() => {
      const t = window.__littleTugTest, mug = t.props.find((p) => p.name === 'mug');
      const e = t.eyePos(), q = mug.body.translation(), dx = q.x - e.x, dz = q.z - e.z;
      t.player.yaw = Math.atan2(-dx, -dz);
      t.player.pitch = Math.atan2(q.y - e.y, Math.hypot(dx, dz));
    }); };
    const state = () => page.evaluate(() => {
      const t = window.__littleTugTest, h = t.getHeld(), p = t.getPockets();
      return { held: h && h.prop.name, depth: h && h.depthTarget, mode: h && h.clutchMode, hand: t.getActiveHand(),
        off: h && [h.offsetLat, h.offsetVert], pockets: JSON.stringify(p), x: t.player.x, z: t.player.z, yaw: t.player.yaw, muted: t.getAudioState().muted };
    });
    const until = async (what, ok) => {
      let s;
      for (let i = 0; i < 100; i++) { s = await state(); if (ok(s)) return s; await page.waitForTimeout(50); }
      assert.fail(`${what}: ${JSON.stringify(s)}`);
    };
    // Each key its own way, on the open deck: ahead is -z, starboard +x.
    for (const [key, dx, dz] of [['w', 0, -1], ['s', 0, 1], ['a', -1, 0], ['d', 1, 0], ['ArrowUp', 0, -1], ['ArrowDown', 0, 1], ['ArrowLeft', -1, 0], ['ArrowRight', 1, 0]]) {
      await page.evaluate(() => { const t = window.__littleTugTest; Object.assign(t.player, { x: 0, z: 7, vx: 0, vz: 0, yaw: 0 }); });
      await settle();
      const s0 = await state();
      await page.keyboard.down(key);
      const s = await until(`${key} walks`, (q) => Math.hypot(q.x - s0.x, q.z - s0.z) > 0.15);
      await page.keyboard.up(key);
      assert.ok((s.x - s0.x) * dx + (s.z - s0.z) * dz > 0.13, `${key} walks its own way ${JSON.stringify([s.x - s0.x, s.z - s0.z])}`);
    }

    await look(); await page.waitForTimeout(150);
    await page.mouse.move(640, 360);
    await page.mouse.down();
    const got = await until('hold click grabs', (s) => s.held === 'mug');
    assert.equal(got.mode, 'window', 'a new hold starts in window-wipe');
    await page.mouse.move(700, 360, { steps: 4 });
    await until('mouse looks', (s) => Math.abs(s.yaw - got.yaw) > 0.05);
    await page.mouse.move(640, 360, { steps: 4 });
    const d0 = (await state()).depth;
    await page.mouse.wheel(0, 100);
    const near = await until('scroll down pulls in', (s) => s.depth < d0 - 0.05);
    await page.waitForTimeout(600);
    await page.mouse.wheel(0, -60);
    await until('scroll up pushes out', (s) => s.depth > near.depth + 0.05);
    await page.keyboard.press('t');
    await until('T changes what R does', (s) => s.mode !== got.mode);
    await page.keyboard.down('r');
    await page.mouse.move(680, 340, { steps: 5 });
    await until('R + mouse moves what is held', (s) => Math.hypot(s.off[0], s.off[1]) > 0.02);
    await page.keyboard.up('r');
    const was = (await state()).hand;
    await page.keyboard.press(was > 0 ? 'q' : 'e');
    await until('Q / E passes it across', (s) => s.hand === -was && s.held === 'mug');
    await page.mouse.up();
    await until('releasing the click lets go', (s) => !s.held);
    pass('PC controls: walk, look, grab, pull, push, turn modes, wipe, switch hand, let go');

    await page.evaluate(() => { const t = window.__littleTugTest; t.respawnProp(t.props.find((p) => p.name === 'mug')); });
    await page.waitForTimeout(800); await look(); await page.waitForTimeout(150);
    await page.mouse.move(640, 360); await page.mouse.down();
    await until('grabs again', (s) => s.held === 'mug');
    const empty = (await state()).pockets;
    for (let i = 0; i < 40 && (await state()).held; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(40); }
    const kept = await until('scrolling on past the hip pockets it', (s) => !s.held && s.pockets !== empty);
    await page.mouse.up();
    await page.waitForTimeout(700);
    for (let i = 0; i < 40 && !(await state()).held; i++) { await page.mouse.wheel(0, -60); await page.waitForTimeout(40); }
    for (let i = 0; i < 12 && (await state()).pockets === kept.pockets; i++) { await page.mouse.wheel(0, -60); await page.waitForTimeout(40); }
    await until('scrolling up takes it out', (s) => s.held === 'mug' && s.pockets === empty);
    await page.waitForTimeout(700);
    for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -40); await page.waitForTimeout(60); }   // out in front
    await page.waitForTimeout(500);
    await page.mouse.click(640, 360);
    await until('a click lets go of what came from a pocket', (s) => !s.held);
    pass('PC controls: pocket, take out, click to let go');
    const m = (await state()).muted;
    await page.keyboard.press('m');
    await until('M mutes', (s) => s.muted === !m);
    pass('PC controls: mute');

    // Throwing: pull in, then scroll up fast. Drawing off: scrolling is merged once a frame, too slow here to be a flick.
    await page.evaluate(() => { const t = window.__littleTugTest; t.sceneState.renderer.render = (scene, camera) => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); }; t.respawnProp(t.props.find((p) => p.name === 'mug')); });
    await page.waitForTimeout(800); await look(); await page.waitForTimeout(150);
    await page.mouse.move(640, 360); await page.mouse.down();
    await until('grabs to throw', (s) => s.held === 'mug');
    // A flick is quick: a busy machine may spoil one, so it gets three tries.
    for (let tries = 0; tries < 3 && (await state()).held; tries++) {
      for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(30); }
      await page.waitForTimeout(150);
      await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(() => page.mouse.wheel(0, -120)));
      await page.waitForTimeout(600);
    }
    await until('scrolling up fast throws', (s) => !s.held);
    assert.equal((await state()).pockets, empty, 'thrown, not pocketed');
    await page.mouse.up();
    pass('PC controls: throw');
    await page.context().close();

    // 3. On phones: the list scrolls, everything fits, and only phone wording shows.
    await Promise.all([['phone', 390, 844], ['small phone', 320, 568], ['phone on its side', 667, 331]].map(async ([name, width, height]) => {
      const page = await open({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const file = name.replace(/ /g, '-');
      await shot(page, `${file}-home`);
      await page.tap('#controlsBtn');
      assert.equal(await shown(page), 'menuControls');
      await shot(page, `${file}-controls`);
      const r = await page.evaluate(() => {
        const list = document.getElementById('controlsList'), box = (id) => document.getElementById(id).getBoundingClientRect();
        const card = box('menuControls'), back = box('controlsBack');
        const wide = [...list.querySelectorAll('dt, dd, li, h3')].filter((el) => el.scrollWidth > el.clientWidth + 1).length;
        return { top: card.top, bottom: innerHeight - card.bottom, back: innerHeight - back.bottom, wide, side: list.scrollWidth - list.clientWidth,
          pc: list.querySelector('.desktop-only').checkVisibility(), phone: list.querySelector('.touch-only').checkVisibility(), hides: list.scrollHeight - list.clientHeight };
      });
      assert.ok(r.top >= 0 && r.bottom >= 0 && r.back >= 0, `${name}: the card fits ${JSON.stringify(r)}`);
      assert.ok(!r.wide && r.side <= 0, `${name}: no line is cut off ${JSON.stringify(r)}`);
      assert.ok(r.phone && !r.pc, `${name}: phone wording`);
      if (r.hides > 0) {
        const cdp = await page.context().newCDPSession(page);
        let left = r.hides;
        for (let i = 0; i < 8 && left >= 2; i++) {
          const finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: width / 2, y }] : [] });
          await finger('touchStart', height * 0.6);
          for (let k = 1; k <= 10; k++) await finger('touchMove', height * (0.6 - 0.04 * k));
          await finger('touchEnd');
          await page.waitForTimeout(300);
          left = await page.evaluate(() => { const l = document.getElementById('controlsList'); return l.scrollHeight - l.clientHeight - l.scrollTop; });
        }
        assert.ok(left < 2, `${name}: a thumb scrolls to the end (${left}px left)`);
        await shot(page, `${file}-controls-end`);
      }
      await page.tap('#controlsBack');
      assert.equal(await shown(page), 'menuHome');
      await page.tap('#startBtn');
      assert.equal(await started(page), true);
      await page.context().close();
    }));
    pass('Menu by touch: fits and scrolls on three phone sizes');

    assert.deepEqual(errors, []);
    console.log('\nALL START MENU CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('\nSTART MENU CHECKS FAILED:', err);
  process.exit(1);
});
