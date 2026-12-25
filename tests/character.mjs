/**
 * Automated Playwright suite for the character model and the Character screen, against the built
 * ./index.html?test=1 opened as a file: the model is complete and light, bad models are refused, textures
 * swap, its shadow is one draw, and the screen turns, zooms and closes by mouse, touch and keys.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const built = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href + '?test=1';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(options) {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(built);
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { timeout: 15000 });
  return page;
}
const view = (page) => page.evaluate(() => { const v = window.__littleTugTest.character.screen(); return v && { turn: v.turn, tilt: v.tilt, zoom: v.zoom }; });

async function model() {
  const page = await open({ viewport: { width: 640, height: 480 } });
  const r = await page.evaluate(async () => {
    const t = window.__littleTugTest, C = t.character, S = t.sceneState, out = {};
    const deckhand = C.build();
    out.fits = C.check(deckhand);
    out.triangles = Object.values(deckhand.limbs).flat().reduce((n, s) => n + s.points.length / 9, 0);
    const spoilt = (change) => { const m = C.build(); change(m.limbs); return C.check(m); };
    out.refused = [spoilt((l) => { delete l['left foot']; }), spoilt((l) => { l.head[0].slot = 'hat'; }),
      spoilt((l) => { l.chest[0].points[0] = 9; }), spoilt((l) => { l.chest[0].uvs.pop(); }), C.check(null)];
    // Its right and left mirror each other.
    const wide = (n) => { const x = deckhand.limbs[n].flatMap((s) => s.points.filter((v, i) => i % 3 === 0)); return [Math.min(...x), Math.max(...x)]; };
    out.mirror = [wide('right foot'), wide('left foot')];
    // One draw for its shadow.
    const count = (on) => {
      let n = 0; const mesh = S.playerFigure.children[0], was = mesh.onBeforeRender;
      mesh.onBeforeRender = () => { n++; }; S.playerFigure.children[0].visible = on;
      S.renderer.info.autoReset = true; t.renderShadowMap(); mesh.onBeforeRender = was; mesh.visible = true; return n;
    };
    out.shadowDraws = [count(true), count(false)];
    // Another texture in a slot shows at once.
    document.getElementById('characterBtn').click();
    const v = C.screen(), frame = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
    const jacketRed = () => {
      const w = S.rt.width, h = S.rt.height, px = new Uint8Array(w * h * 4); let red = 0;
      S.renderer.readRenderTargetPixels(S.rt, 0, 0, w, h, px);
      for (let i = 0; i < px.length; i += 4) if (px[i] > 120 && px[i + 1] < 60) red++;
      return red;
    };
    await frame(); out.redBefore = jacketRed();
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const g = c.getContext('2d'); g.fillStyle = '#e01010'; g.fillRect(0, 0, 8, 8);
    C.textures.jacket.red = c.toDataURL();
    out.wore = [C.wear('jacket', 'red'), C.wear('jacket', 'none such'), C.wearing().jacket];
    for (let i = 0; i < 40 && !out.redAfter; i++) { await frame(); out.redAfter = jacketRed(); }
    C.wear('jacket', 'charcoal'); await frame(); out.redBack = jacketRed();
    // Hands in the pockets: well inside the jacket.
    const L = v.idle.pose.limbs, V = L.head.at.constructor;
    out.hands = ['right ', 'left '].map((s) => { const f = L[s + 'forearm']; return new V(0, -0.34, 0).applyQuaternion(f.turn).add(f.at).sub(L.pelvis.at).toArray(); });
    out.stretch = Object.values(L).map((l) => l.long);
    return out;
  });
  assert.equal(r.fits, null);
  assert.ok(r.triangles >= 700 && r.triangles <= 1100, `${r.triangles} triangles`);
  assert.ok(r.refused.every((why) => typeof why === 'string'), JSON.stringify(r.refused));
  assert.ok(Math.abs(r.mirror[0][0] + r.mirror[1][1]) < 1e-6 && Math.abs(r.mirror[0][1] + r.mirror[1][0]) < 1e-6);
  assert.deepEqual(r.shadowDraws, [r.shadowDraws[0], 0]);
  assert.ok(r.shadowDraws[0] >= 1 && r.shadowDraws[0] <= 7, 'once for the sun, at most once per side of the lantern');
  assert.deepEqual(r.wore, [true, false, 'red']);
  assert.ok(!r.redBefore && r.redAfter > 200 && !r.redBack, JSON.stringify([r.redBefore, r.redAfter, r.redBack]));
  r.hands.forEach((h) => assert.ok(Math.abs(h[0]) < 0.15 && h[1] > -0.12 && h[1] < 0 && h[2] < 0, 'hand in its pocket ' + h));
  assert.ok(r.stretch.every((l) => l < 1.02), 'nothing stretched to stand there');
  console.log(`[PASS] Model: ${r.triangles} triangles, bad ones refused, textures swap, hands in pockets`);
}

async function mouse() {
  const page = await open({ viewport: { width: 1000, height: 700 } });
  await page.click('#characterBtn');
  await page.mouse.move(500, 300); await page.mouse.down(); await page.mouse.move(600, 300, { steps: 4 }); await page.mouse.up();
  let v = await view(page);
  assert.ok(v.turn > 0.5 && v.zoom === 0, JSON.stringify(v));
  // Up and down as far as straight above and below, and no further.
  const pull = async (dy) => { await page.mouse.move(500, 350); await page.mouse.down(); await page.mouse.move(500, 350 + dy, { steps: 4 }); await page.mouse.up(); };
  await pull(300);
  assert.ok(Math.abs((await view(page)).tilt - Math.PI / 2) < 1e-6, 'from right above');
  await pull(-300); await pull(-300);
  assert.ok(Math.abs((await view(page)).tilt + Math.PI / 2) < 1e-6, 'from right below');
  v = await view(page);
  await page.mouse.move(700, 300);
  assert.equal((await view(page)).turn, v.turn, 'only while dragging');
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -150);
  await page.waitForFunction(() => window.__littleTugTest.character.screen().zoom === 1);
  assert.ok((await view(page)).tilt > -1, 'near the face, not from inside the chest');
  await page.keyboard.press('-'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowDown');
  const w = await view(page);
  assert.ok(w.zoom < 1 && w.turn < v.turn && w.tilt > -0.95, 'keys ' + JSON.stringify(w));
  await page.keyboard.press('Escape');
  assert.equal(await view(page), null);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'characterBtn');
  await page.click('#startBtn');
  assert.ok(await page.evaluate(() => document.body.classList.contains('playing') && !document.getElementById('characterArea').checkVisibility()));
  console.log('[PASS] Character screen by mouse and keys, then into play');
}

async function touch() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.tap('#characterBtn');
  const cdp = await page.context().newCDPSession(page);
  const fingers = (type, ...xs) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: 400, id })) });
  await fingers('touchStart', 200);
  for (let i = 1; i <= 5; i++) await fingers('touchMove', 200 - 20 * i);
  await fingers('touchEnd');
  let v = await view(page);
  assert.ok(v.turn < -0.4 && v.zoom === 0, JSON.stringify(v));
  await fingers('touchStart', 180, 220);
  for (let i = 1; i <= 6; i++) await fingers('touchMove', 180 - 22 * i, 220 + 22 * i);
  const z = await view(page);
  assert.ok(z.zoom > 0.8 && z.turn === v.turn, 'spreading zooms, never turns ' + JSON.stringify(z));
  await fingers('touchEnd');
  await page.tap('#characterBack');
  assert.equal(await view(page), null);
  console.log('[PASS] Character screen by touch: drag turns, spread zooms, Back');
}

try {
  await Promise.all([model(), mouse(), touch()]);
  assert.deepEqual(errors, []);
  console.log('\nALL CHARACTER CHECKS PASSED!');
} catch (err) {
  console.error('\nCHARACTER CHECKS FAILED:', err, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
