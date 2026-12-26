/**
 * The body view (?body=1): absent without it; the picture on the canvas at the bottom right; swiped,
 * pinched, tapped small and back without touching the normal view; its camera keeps its direction over
 * the boat, sees the body from every side, whatever is in between; by captured mouse with V; against the built ./index.html?test=1.
 * `SHOTS=<folder>` also saves pictures there.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'index.html')).href;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
async function open(query, options) {
  const page = await browser.newPage(options);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { window.requestAnimationFrame = (f) => { window.__f = f; return 0; }; });   // stepped by hand
  await page.goto(pageUrl + query);
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { polling: 50 });
  await page.evaluate(() => {
    const t = window.__littleTugTest, l = t.player; let now = performance.now(); performance.now = () => now;
    t.setSeaCalm(true); t.startPlay(false);
    const R = t.sceneState.renderer, render = R.render.bind(R); let quiet = false; R.render = (s, c) => { if (!quiet) render(s, c); };
    const step = (n = 1) => { for (let i = 0; i < n; i++) { quiet = i < n - 1; now += 1000 / 60; window.__f(now); } quiet = false; };
    const stand = (x, z, yaw, pitch = 0) => { for (let i = 0; i < 30; i++) { Object.assign(l, { x, z, yaw, pitch, vx: 0, vz: 0 }); step(); if (i === 0) step(3); } };
    const wait = (ms) => { now += ms; };
    const pic = () => { step(); return R.domElement.toDataURL('image/png'); };
    window.kit = { t, l, step, stand, wait, pic, v: () => t.bodyView() };
  });
  return page;
}
const phone = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const S = process.env.SHOTS;
async function shot(page, name) { if (S) { const url = await page.evaluate(() => window.kit.pic()); (await import('node:fs')).writeFileSync(path.join(S, name + '.png'), Buffer.from(url.split(',')[1], 'base64')); } }

async function byTouch() {
  const page = await open('?test=1&body=1', phone), out = {};
  Object.assign(out, await page.evaluate(() => {
    const { t, l, step, stand, wait, v } = window.kit, o = {}, el = document.getElementById('bodyView');
    stand(1.5, 7.5, 0.4); step(30);
    const b = el.getBoundingClientRect(); o.box = { share: b.width / innerWidth, right: innerWidth - b.right, bottom: innerHeight - b.bottom, high: b.height / innerHeight };
    const say = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y }));
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const ahead = () => { const f = v().aim.clone().add(t.playerFeetWorld()).project(v().camera); return Math.hypot(f.x, f.y); };
    // Swiped, only the small camera turns.
    const was = { turn: v().turn, tilt: v().tilt, yaw: l.yaw, pitch: l.pitch };
    say('pointerdown', 5, cx, cy); for (let i = 1; i <= 10; i++) say('pointermove', 5, cx - 10 * i, cy + 3 * i); wait(500); say('pointerup', 5, cx - 100, cy + 30); step(20);
    o.swipe = { turn: v().turn - was.turn, tilt: v().tilt - was.tilt, yaw: l.yaw - was.yaw, pitch: l.pitch - was.pitch, small: v().small, off: ahead() };
    // Turning round leaves its direction; walking, it follows.
    const q = v().camera.quaternion.clone(); l.yaw += 2; step(60); o.turned = q.angleTo(v().camera.quaternion);
    stand(-1.5, 8.5, 0); step(60); o.follows = ahead();
    // Pinched open over a foot, it goes close to that foot; closed, back out.
    const foot = t.playerFeetWorld().add(l.figure.pose.limbs['left foot'].at).project(v().camera);
    const fx = b.left + (foot.x + 1) / 2 * b.width, fy = b.top + (1 - foot.y) / 2 * b.height, far = v().away;
    const pinch = (a, c) => { say('pointerdown', 7, fx - a, fy); say('pointerdown', 8, fx + a, fy); for (let i = 1; i <= 10; i++) { const d = a + (c - a) * i / 10; say('pointermove', 7, fx - d, fy); say('pointermove', 8, fx + d, fy); } say('pointerup', 7, fx - c, fy); say('pointerup', 8, fx + c, fy); step(90); };
    pinch(10, 60); const f2 = t.playerFeetWorld().add(l.figure.pose.limbs['left foot'].at).project(v().camera);
    o.close = { part: v().part, away: v().away, far, off: Math.hypot(f2.x, f2.y), fingers: Object.keys(v().fingers).length };
    pinch(60, 10); o.out = v().away;
    // A tap makes it a tab, another brings it back.
    const tap = (x, y) => { say('pointerdown', 9, x, y); wait(80); say('pointerup', 9, x, y); step(3); };
    tap(cx, cy); const s = el.getBoundingClientRect(); o.small = { on: v().small, w: s.width, h: s.height, camera: !!t.sceneState.bodyCamera };
    tap(s.left + 5, s.top + 5); o.back = !v().small && !!t.sceneState.bodyCamera && el.textContent === '';
    return o;
  }));
  // Is the body really drawn there, and only there?
  out.drawn = await page.evaluate(() => {
    const { t, l, step, stand, v } = window.kit, R = t.sceneState.renderer, gl = R.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    stand(0, 8, 0, -0.6); step(60);
    const grab = () => { step(); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const a = grab(); l.figure.seen.visible = false; const c = grab(); l.figure.seen.visible = true;
    const b = v().box, k = W / innerWidth; let inside = 0, outside = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 60) { const x = (i / 4 % W) / k, y = innerHeight - Math.floor(i / 4 / W) / k; x > b.left && y > b.top && y < b.bottom ? inside++ : outside++; }
    return { inside: inside / (b.width * b.height * k * k), outside: outside / (W * H) };
  });
  await shot(page, 'deck');
  // From every side, by walls, in the cabin and leaning over the rail: the camera stays as far off as it was, and its
  // near plane lies between it and the whole body, close to the body: that is what leaves walls in between out.
  out.walls = await page.evaluate(() => {
    const { t, l, step, stand, v } = window.kit, L = l.figure.pose.limbs, o = { moved: 0, cut: 9, left: 0, n: 0, front: 0 };
    for (const [x, z, yaw, down] of [[0, 1.2, 0, 0], [3.2, 1, 0, 0], [0.6, 3, 0, 0], [3.43, 1, -Math.PI / 2, 1.3], [0, 10.5, Math.PI, 1.3]]) {
      stand(x, z, yaw); for (let i = 0; i < 40; i++) { l.pitch = -down * i / 39; step(); } step(60);
      for (let a = 0; a < 12; a++) { v().turn = a * Math.PI / 6; v().tilt = [-0.25, 0.5, -1.2][a % 3]; const far = v().away; step(2); o.n++; o.moved = Math.max(o.moved, Math.abs(v().away - far));
        const c = v().camera, back = c.position.clone().set(0, 0, -1).applyQuaternion(c.quaternion), feet = t.playerFeetWorld();
        const deep = Object.values(L).map((q) => q.at).concat(l.figure.hands.all.map((h) => h.at), L.head.at.clone().add(c.position.clone().set(0, 0.3, 0).applyQuaternion(L.head.turn))).map((p) => p.clone().add(feet).sub(c.position).dot(back));
        o.cut = Math.min(o.cut, Math.min(...deep) - c.near); o.left = Math.max(o.left, Math.min(...deep) - c.near); }
    }
    // Leaning over the rail, seen from the sea: how much of the picture the body fills.
    stand(3.43, 1, -Math.PI / 2); for (let i = 0; i < 40; i++) { l.pitch = -1.3 * i / 39; step(); } v().turn = Math.PI / 2; v().tilt = 0; step(60);
    const R = t.sceneState.renderer, gl = R.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, grab = () => { step(); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const a = grab(); l.figure.seen.visible = false; const c = grab(); l.figure.seen.visible = true; const b = v().box, k = W / innerWidth;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 60) o.front++;
    o.front /= b.width * b.height * k * k; return o;
  });
  if (S) for (const [name, at, turn, tilt] of [['cabin', [0, 1.2, 0], 0.6, -0.25], ['rail', [3.43, 1, -Math.PI / 2], -0.9, -0.2]]) {
    await page.evaluate(([at, turn, tilt, rail]) => { const { step, stand, v, l } = window.kit; stand(...at); v().turn = at[2] + turn; v().tilt = tilt; if (rail) for (let i = 0; i < 40; i++) { l.pitch = -1.2 * i / 39; step(); } step(60); }, [at, turn, tilt, name === 'rail']);
    await shot(page, name);
  }
  return out;
}
async function byMouse() {
  const page = await open('?test=1&body=1', { viewport: { width: 1280, height: 720 } });
  return page.evaluate(() => {
    const { t, l, step, stand, wait, v } = window.kit, o = {}, key = (type) => window.dispatchEvent(new KeyboardEvent(type, { key: 'v' }));
    const move = () => document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 50, movementY: 10 }));
    stand(1.5, 7.5, 0.4); step(30); t.input.locked = true;
    const at = () => ({ yaw: l.yaw, turn: v().turn }), a = at(); move(); const b = at();
    key('keydown'); move(); document.body.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -150 })); const part = v().part;
    t.sceneState.stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1 })); wait(600); key('keyup'); const c = at();
    move(); const d = at();
    o.look = [b.yaw - a.yaw, b.turn - a.turn]; o.steer = [c.yaw - b.yaw, c.turn - b.turn]; o.after = [d.yaw - c.yaw, d.turn - c.turn];
    o.zoom = v().zoom; o.next = v().part !== part; o.held = t.holdList().length;
    key('keydown'); wait(80); key('keyup'); step(2); o.small = v().small; key('keydown'); wait(80); key('keyup'); step(2); o.back = !v().small;
    return o;
  });
}
async function without() {
  const page = await open('?test=1', phone);
  return page.evaluate(() => { window.kit.step(5); return { view: window.kit.v(), el: !!document.getElementById('bodyView'), seen: window.kit.l.figure.seen, cam: window.kit.t.sceneState.bodyCamera }; });
}
try {
  const [p, m, n] = await Promise.all([byTouch(), byMouse(), without()]), s = JSON.stringify;
  console.log(s(p), '\n' + s(m), s(n));
  assert.ok(p.box.share > 0.3 && p.box.share < 0.36 && p.box.right < 12 && p.box.bottom < 12 && p.box.high <= 0.51, `a third of the width, bottom right ${s(p.box)}`);
  assert.ok(Math.abs(p.swipe.turn - 0.42) < 0.06 && Math.abs(p.swipe.tilt + 0.126) < 0.03 && p.swipe.yaw === 0 && p.swipe.pitch === 0 && !p.swipe.small && p.swipe.off < 0.02, `a swipe turns only the small camera, still on the body ${s(p.swipe)}`);
  assert.ok(p.turned < 0.01 && p.follows < 0.02, `keeps its direction when you turn, follows when you walk ${s([p.turned, p.follows])}`);
  assert.ok(p.close.part === 'left foot' && p.close.away < 1 && p.close.far > 2 && p.close.off < 0.4 && p.close.fingers === 0 && p.out > 2, `pinched in on a foot and out ${s([p.close, p.out])}`);
  assert.ok(p.small.on && p.small.w < 60 && !p.small.camera && p.back, `tapped to a tab and back ${s([p.small, p.back])}`);
  assert.ok(p.drawn.inside > 0.03 && p.drawn.outside < 1e-3, `the body is drawn in the picture alone ${s(p.drawn)}`);
  assert.ok(p.walls.moved < 0.01 && p.walls.cut > 0.2 && p.walls.left < 0.3 && p.walls.front > 0.012, `walls never move it nor hide the body, also from the sea ${s(p.walls)}`);
  assert.ok(m.look[0] && !m.look[1] && !m.steer[0] && m.steer[1] && m.after[0] && !m.after[1], `V lends the mouse to it ${s(m)}`);
  assert.ok(m.zoom > 0.1 && m.next && !m.held && m.small && m.back, `wheel, click and a tap on V ${s(m)}`);
  assert.ok(!n.view && !n.el && !n.seen && !n.cam, `absent in normal play ${s(n)}`);
  assert.deepEqual(errors, []);
  console.log('Body view checks passed.');
} finally { await browser.close(); }
