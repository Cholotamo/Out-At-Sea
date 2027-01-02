/**
 * What the tests share: the built game, opened on a clock of the test's own, and run by its own main loop.
 *
 * A test never puts a frame together itself. `game.step()` lets the game run one, or many, with everything in them
 * and in the right order (`animate()` in src/main.js); only the drawing is left out, unless asked for with `draw`.
 * Timers and all that reads the time go by the same clock, so 60 frames are one second for them too, and every run
 * is the same. Only a test of physics alone may call `stepPhysics()` itself, and says why.
 *
 * Fingers on the screen and the watch for leaps are in tests/stressKit.js.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

// GAME=<index.html of another build> tries the tests on that one, to see whether a fault is new.
const built = pathToFileURL(process.env.GAME || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href;

export const launchBrowser = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu-sandbox',
  '--ignore-gpu-blocklist', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

/** Asked from here: the page's own timers, which Playwright's waiting goes by, only run with the game's frames. */
async function ready(page, test) {
  for (let i = 0; i < 600; i++) { if (await page.evaluate(test)) return; await new Promise((f) => setTimeout(f, 50)); }
  throw new Error('not ready after 30 s: ' + test);
}

/**
 * The game, started, on a calm sea and standing still until stepped. In the page `window.game` is what `installGame`
 * makes. `query`: more for the address; `calm`: false leaves the sea as the game starts it; `audio`: wait until every
 * sound is loaded; `mode`: how things are held, 'mouse' or 'touch'; `draw`: a frame is drawn too while `game.drawing`
 * is true; `from`: another address than the built game's. `errors` fills with whatever goes wrong on the page; several pages can share one.
 */
export async function openGame(browser, { viewport = { width: 1280, height: 720 }, query = '', draw = false, audio = false, calm = true, mode = 'mouse', errors = [], from = built, ...more } = {}) {
  const context = await browser.newContext({ viewport, ...more });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message || String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((d) => { window.testDraws = d; }, draw);
  await page.addInitScript(installClock);
  await page.addInitScript(() => { window.testClock.t = 1000; window.testClock.on = true; });
  await page.goto(from + '?test=1' + query);
  await ready(page, () => window.__littleTugTest && window.__littleTugTest.physicsReady());
  if (audio) {
    await page.click('#startBtn');
    await ready(page, () => { const a = window.__littleTugTest.getAudioState(); return a.impactBuffersReady && a.continuousBuffersReady && a.playerBuffersReady; });
  }
  await page.evaluate(installGame, { mode, calm });
  return { page, errors };
}

/**
 * For a test that opens the game its own way (over HTTP, from Vite) and lets it run in real time first: from here on
 * it stands still until stepped. The page must have had `installClock` as an init script.
 */
export async function takeOver(page, { mode = 'mouse', calm = true } = {}) {
  await page.evaluate(() => window.testClock.start());
  await page.evaluate(installGame, { mode, calm });
}

/* ---------- in the page ---------- */

/** Runs before the game and puts it on a clock of its own once asked, so that the real main loop, timers and
 * gestures run frame by frame, the same every time. */
export function installClock() {
  // Nearly all checks are about motion, not pictures. `window.testDraws`, set before this, keeps the drawing.
  if (!window.testDraws) for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) if (C.prototype[k]) C.prototype[k] = () => {};
  }
  const raf = window.requestAnimationFrame.bind(window), later = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window);
  const clock = window.testClock = { on: false, t: 0, ms: 1000 / 60, frames: [], timers: new Map(), next: 1e6 };
  const real = performance.now.bind(performance);
  clock.realNow = real;
  clock.real = (ms) => new Promise((done) => later(done, ms));   // for sound, which plays in real time
  performance.now = () => (clock.on ? clock.t : real());
  window.requestAnimationFrame = (f) => (clock.on ? clock.frames.push(f) : raf(() => (clock.on ? clock.frames.push(f) : f(performance.now()))));
  window.setTimeout = (f, ms = 0, ...a) => {
    if (!clock.on) return later(f, ms, ...a);
    clock.timers.set(++clock.next, { at: clock.t + ms, f: () => f(...a) });
    return clock.next;
  };
  window.clearTimeout = (id) => { if (!clock.timers.delete(id)) clear(id); };
  // Not before the game's loop has come over to this clock, however busy the machine: else no frame would ever run.
  clock.start = () => new Promise((done) => {
    clock.t = real(); clock.on = true;
    const wait = () => (clock.frames.length ? done() : later(wait, 20));
    later(wait, 200);
  });
  clock.frame = () => {
    clock.t += clock.ms;   // changed only for a test of slow or uneven frames
    [...clock.timers].sort((a, b) => a[1].at - b[1].at).forEach(([id, v]) => { if (v.at <= clock.t && clock.timers.delete(id)) v.f(); });
    clock.frames.splice(0).forEach((f) => f(clock.t));
    // The loop catches its own errors and only shows them on the screen.
    const box = document.getElementById('errorBox');
    if (box && !box.hidden) throw new Error('in the game\'s loop: ' + box.textContent);
  };
}

/** Makes `window.game`: the game's frames, and setting the scene for a test. */
export function installGame({ mode, calm }) {
  const t = window.__littleTugTest, P = t.player, clock = window.testClock, V = t.eyePos().constructor;
  const R = t.sceneState.renderer, paint = R.render;
  R.render = function (scene, camera) {
    if (window.game.drawing) return paint.call(R, scene, camera);
    // All that drawing does for the rest of the game: where everything is, which picking goes by.
    scene.updateMatrixWorld(); if (!camera.parent) camera.updateMatrixWorld();
  };
  const prop = (n) => t.props.find((p) => p.name === n), fixture = (n) => t.constrained.find((c) => c.name === n);
  /** `n` frames; `each(i)` after every one. */
  function step(n = 1, each) { for (let i = 0; i < n; i++) { clock.frame(); if (each) each(i); } }
  const key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k }));
  /** Keys held down for `n` frames. */
  function press(k, n, each) { key(k, true); step(n, each); key(k, false); }

  /* ----- Setting the scene: not part of what is tested ----- */
  function place(p, x, y, z, { yaw = 0, vel = { x: 0, y: 0, z: 0 } } = {}) {
    p.body.setTranslation({ x, y, z }, true);
    p.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    p.body.setLinvel(vel, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  /** Put the player there at rest. One frame goes by, so that the eyes are there too. */
  function stand(x, z, yaw = 0, pitch = 0) {
    Object.assign(P, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
    step();
  }
  /** Turn the look to a point in the world, and say how far off it is. */
  function lookAt(p) {
    const e = t.eyePos();
    P.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z)); P.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
    return Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z);
  }
  /** Look at that point of a thing and take hold of it there. */
  function take(p, { x, y, z }, side) {
    const point = new V(x, y, z);
    t.grabProp({ prop: p, point, dist: lookAt(point) }, mode, side);
    return t.holdForProp(p);
  }
  /** Put a thing `dist` in front of the eyes and take hold of it there. */
  function hand(p, dist = 0.6, side = 1) {
    const q = t.eyePos().addScaledVector(t.lookDir(), dist);
    p.body.setTranslation(q, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    t.grabProp({ prop: p, point: q, dist }, mode, side);
    return t.holdForProp(p);
  }
  /** What a tap on that point would take, once the view is there. A few looks: each moves the neck, or a lean. */
  function pickAt(p) { for (let i = 0; i < 3; i++) { lookAt(p); step(); } return t.pickProp(0, 0); }
  const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
  const holds = (p) => t.holdsForProp(p).length;

  // The rope starts coiled up. Most tests are of the loose one, and lay it out as it once did; that of the coil does not (`window.keepCoils`).
  if (t.ropes && !window.keepCoils) t.ropes.forEach((r) => { if (r.coil) { r.spec.startsCoiled = false; t.respawnProp(r.segments[0]); } });
  window.game = { drawing: false, t, P, V, FLOOR: 1.33, DECK: 1.68, clock, prop, fixture, step, key, press, place, stand, lookAt, take, hand, pickAt, drop, holds };
  // Half a frame ahead, or rounding would now and then give a frame no physics step and the next one two.
  clock.t += 1000 / 120;
  if (calm) t.setSeaCalm(true);
  t.startPlay(false); step();
}
