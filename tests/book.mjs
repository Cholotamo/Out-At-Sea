/**
 * Reading the notebook (docs/book-design.md), done with fingers on the screen, and then with a mouse, against the
 * built ./index.html?test=1: opening and its stop, pages turned by swipes from beside it, the rest of the game's gestures
 * off, shut, pocketed, knocked away, and the page lying dot for dot on the picture.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { installClock } from './kit.js';
import { installKit } from './stressKit.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'index.html')).href;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const say = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' ? +x.toFixed(3) : x));
const errors = [];
let failed = 0;
function check(ok, what, r) { if (!ok) failed++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${what}${ok ? '' : ' ' + say(r)}`); }

async function boot(viewport, hasTouch = true) {
  const page = await browser.newPage({ viewport, hasTouch });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(installClock);
  await page.goto(pageUrl + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  await page.waitForFunction(() => window.__littleTugTest.getAudioState);
  await page.evaluate(() => window.__littleTugTest.startPlay(false));
  await page.waitForFunction(() => { const a = window.__littleTugTest.getAudioState(); return a.playerBuffersReady && a.impactBuffersReady; }, null, { timeout: 25000 });
  await page.evaluate(() => window.testClock.start());
  await page.evaluate(installKit);
  await page.evaluate(() => {
    const k = window.kit, t = k.t, b = t.notebook, W = k.W, H = k.H;
    k.book = b;
    k.state = () => ({ reading: b.reading, up: b.up, lid: b.lid, spread: b.spread, air: b.turning.length, held: k.held('notebook'), pocket: k.pocket('notebook'), away: k.toEye('notebook') });
    /** Pulled right in, by one spread of the fingers. */
    k.open = (side = 1) => { k.drop(); k.give('notebook', side); k.pinch(120, 300); k.run(900); return k.state(); };
    // From lines on the open book to the screen.
    k.px = (x, y) => [(x / t.sceneState.rt.width + 0.5) * W, (y / 240 + 0.5) * H];
    /** A finger beside the book, right (1) or left (-1), dragged `by` lines over `ms`, and lifted. */
    k.swipe = (side, by, ms, wait = 700) => {
      const [x, y] = k.px(side * 190, -40); k.down('page', x, y); k.run(30);
      k.run(ms, (u) => k.move('page', x + by * u * W / t.sceneState.rt.width, y - 20 * Math.sin(Math.PI * u)));
      const mid = b.turning.map((s) => s.t); k.up('page'); if (wait) k.run(wait); return { mid, spread: b.spread, air: b.turning.length };
    };
  });
  return page;
}

try {
  const pages = await Promise.all([boot({ width: 900, height: 415 }), boot({ width: 901, height: 417 }), boot({ width: 1000, height: 700 }, false), boot({ width: 900, height: 415 })]);

  /* ----- With fingers ----- */
  const jobs = [pages[0].evaluate(() => {
    const k = window.kit, t = k.t, b = k.book, P = k.P, H = k.H, W = k.W, o = {};
    k.stand(0.1, 2.4, 0, 0);
    // One long pull, much further than it takes: it stops at reading.
    k.give('notebook', 1); o.carried = k.state(); k.watch('notebook');
    k.pinch(100, 300, true); k.run(500); k.pinch(350, 700, true); k.run(600); o.open = k.state(); o.leap = k.report().leap;
    o.zone = getComputedStyle(document.getElementById('joystickZone')).display;
    k.up('a'); k.up('b'); k.run(300); o.lifted = k.state();

    // Nothing else listens.
    const was = { x: P.x, z: P.z, yaw: P.yaw, pitch: P.pitch, spread: b.spread };
    k.down('f', W / 2, H * 0.3); k.run(300, (u) => k.move('f', W / 2 + 250 * u, H * 0.3 + 60 * u)); k.up('f'); k.run(50);
    k.down('f', 70, H - 80); k.run(500, (u) => k.move('f', 70, H - 80 - 70 * u)); k.up('f'); k.run(50);
    for (let i = 0; i < 2; i++) { k.tap({ x: W / 2, y: H / 2 }); k.run(80); }
    k.pairTap(W * 0.2); k.pairTap(W * 0.8);
    k.down('a', 300, 150); k.down('b', 380, 150); k.run(300, (u) => { k.move('a', 300 + 200 * u, 150); k.move('b', 380 + 200 * u, 150); }); k.up('a'); k.up('b'); k.run(300);
    o.quiet = { ...k.state(), moved: Math.hypot(P.x - was.x, P.z - was.z), looked: Math.abs(P.yaw - was.yaw) + Math.abs(P.pitch - was.pitch), hand: t.getActiveHand() };

    // Pages.
    const heard = () => t.getAudioState().player.counts.page, s0 = heard();
    o.none = k.swipe(-1, 120, 200); o.quietly = heard() - s0;
    o.over = k.swipe(1, -130, 500); o.back = k.swipe(1, -60, 600); o.flick = k.swipe(1, -45, 70);
    o.sounds = heard() - s0; o.left = k.swipe(-1, 45, 70); o.leftSlow = k.swipe(-1, 60, 600); o.across = k.swipe(-1, -45, 70); o.across2 = k.swipe(1, 45, 70);
    { const [x, y] = k.px(130, 88); k.down('f', x, y); k.run(80, (u) => k.move('f', x - 90 * u, y)); k.up('f'); k.run(500); o.corner = b.spread; }
    const [mx, my] = k.px(70, 0); k.down('f', mx, my); k.run(80, (u) => k.move('f', mx - 200 * u, my)); k.up('f'); k.run(500); o.middle = b.spread;
    for (let i = 0; i < 3; i++) k.swipe(1, -45, 60, 30);
    o.many = b.turning.length; k.run(700); o.riffled = k.state();
    k.swipe(1, -45, 60, 60); o.caught = k.swipe(-1, 45, 60);
    b.spread = 19; o.last = k.swipe(1, -130, 200); b.spread = 4;
    // A second finger puts a page down that was being turned.
    { const [x, y] = k.px(190, 0); k.down('a', x, y); k.run(200, (u) => k.move('a', x - 60 * u, y)); k.down('b', x - 300, y - 200); k.run(400); o.second = { air: b.turning.length, spread: b.spread }; k.up('a'); k.up('b'); k.run(50); }

    // Shut by one clear pinch, however quick, and never thrown.
    b.pages[8] = new Uint8Array(3922).fill(5); k.watch('notebook');
    k.pinch(-20, 200); k.run(300); o.little = k.state();
    k.pinch(-200, 90); k.run(900); o.shut = k.state(); Object.assign(o.shut, k.report());
    const yaw = P.yaw; k.look(yaw + 0.4, 0, 300); o.looks = P.yaw - yaw; const z = P.z; k.stick(0, 1); k.run(500); o.walks = Math.abs(P.z - z); k.stick(0, 0); k.run(300);
    k.pinch(120, 300); k.run(800); o.again = { ...k.state(), text: !!b.pages[8] && b.pages[8][7] === 5 };
    // The same fingers that opened it can shut it too.
    k.pinch(-120, 300); k.run(600); k.pinch(120, 300, true); k.run(700); const up = b.reading; k.pinch(-80, 200); k.run(500); o.same = { opened: up, ...k.state() };
    return o;
  }),

  /* ----- Pocket, interruptions, and the picture ----- */
  pages[1].evaluate(() => {
    const k = window.kit, t = k.t, b = k.book, P = k.P, o = {}, S = t.sceneState;
    k.stand(0.1, 2.4, 0, 0);
    o.left = k.open(-1);
    // Half way into the pocket and let go: open again. All the way: in the pocket. Out again: open.
    b.spread = 3; k.watch('notebook'); k.pinch(60, 250, true); k.run(250); o.half = k.state(); k.up('a'); k.up('b'); k.run(900); o.undone = k.state();
    k.pinch(180, 400, true); k.run(500); k.up('a'); k.up('b'); k.run(600); o.leap = k.report().leap; o.pocketed = k.state(); o.zone = getComputedStyle(document.getElementById('joystickZone')).display;
    k.pinch(-110, 400); k.run(1200); o.out = k.state();
    // With that pocket full it just stays open.
    k.drop(); k.give('mug', 1); t.pocketHeld(t.holdForProp(k.prop('mug'))); k.run(600);
    k.open(1); k.pinch(200, 400); k.run(600); o.full = { mug: k.pocket('mug'), ...k.state() };
    // The other hand keeps what it holds.
    k.drop(); k.give('lantern', -1); k.give('notebook', 1); k.pinch(120, 300); k.run(900); o.both = { ...k.state(), lantern: k.held('lantern') };
    k.drop(); t.respawnProp(k.prop('lantern'));

    // On whole lines and dots of the picture, square to the eye, in the swell and at any size.
    t.setSeaCalm(false); k.stand(0.1, 2.4, 0.7, -0.4); k.open(); o.dots = { off: 0, shifts: 0, even: S.rt.width % 2 === 0, tall: 0, up: 1 };
    const seen = new Set(), v = new k.V();
    k.run(6000, () => {
      seen.add(b.shift.x + ',' + b.shift.y); o.dots.up = Math.min(o.dots.up, b.up);
      const mesh = b.flat[1], pos = mesh.geometry.attributes.position; mesh.updateWorldMatrix(true, false); S.camera.updateMatrixWorld();
      const at = (i) => { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(S.camera); return [v.x * S.rt.width / 2, v.y * 120]; };
      const low = at(0), high = at(pos.count - 1);
      for (const q of [...low, ...high]) o.dots.off = Math.max(o.dots.off, Math.abs(q - Math.round(q)));
      o.dots.tall = high[1] - low[1]; o.dots.wide = high[0] - low[0];
    });
    o.dots.shifts = seen.size; t.setSeaCalm(true); k.run(1500);

    // Knocked out of the hand: over, and the stick is back. Lost overboard it comes home as it was.
    b.pages[0] = new Uint8Array(3922).fill(5); b.prop.body.setTranslation({ x: 0, y: 5, z: -3 }, true); k.run(700); o.knocked = { ...k.state(), zone: getComputedStyle(document.getElementById('joystickZone')).display };
    t.respawnProp(b.prop); k.run(300); o.home = { text: b.pages[0][7], spread: b.spread, y: k.at('notebook').y };
    // Pulled in and at once pushed off hard, it is thrown like anything, and never opens.
    k.give('notebook', 1); let opened = false; k.pinch(110, 120, true); opened = b.reading; k.pinch(-140, 80); k.run(200); o.thrown = { opened: opened || b.reading, held: k.held('notebook') };
    k.run(500); t.respawnProp(b.prop); k.run(200);

    // Seated at the table, and tipped off the chair.
    k.takeChair(0.8, 1.3, Math.PI); k.stick(0.0001, 0.3); k.run(700); k.stick(0, 0); k.run(500); k.seat(); k.drop(); k.look(P.yaw, 0, 300);
    o.seated = { phase: P.sit.phase, ...k.open() };
    k.down('f', 70, k.H - 80); k.run(500, (u) => k.move('f', 70, k.H - 80 + 70 * u)); k.up('f'); k.run(300); o.stays = P.sit.phase;
    const c = k.prop('chair'); c.body.setAngvel({ x: 0, y: 0, z: 14 }, true); c.body.setLinvel({ x: -3, y: 2, z: 0 }, true); k.run(150); o.tipping = P.sit.phase + P.sit.fast; k.run(700); o.tipped = k.state();
    return o;
  }),

  /* ----- With a mouse ----- */
  pages[2].evaluate(() => {
    const k = window.kit, t = k.t, b = k.book, P = k.P, o = {}, stage = document.getElementById('stage');
    const mouse = (type, x, y, more) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y, ...more }));
    const wheel = (dy, n) => { for (let i = 0; i < n; i++) { stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: dy })); k.run(50); } };
    const key = (c, ms = 200) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: c, bubbles: true, cancelable: true })); k.run(ms); window.dispatchEvent(new KeyboardEvent('keyup', { key: c, bubbles: true })); };
    k.stand(0.1, 2.4, 0, 0); k.give('notebook', 1); k.drop();
    const at = t.eyePos().addScaledVector(t.lookDir(), 0.6); k.place(b.prop, at.x, at.y, at.z); k.run(17);
    mouse('pointerdown', 500, 350); k.run(300); o.taken = k.state();
    wheel(100, 9); k.run(500); o.open = k.state();                 // on and on, and no further than reading
    mouse('pointerup', 500, 350); k.run(300); o.released = k.state();
    const z = P.z, yaw = P.yaw, muted = t.getAudioState().muted; for (const c of ['w', 'm', 'q', 'f', 'r']) key(c); mouse('pointermove', 700, 300);
    o.keys = { z: Math.abs(P.z - z), yaw: P.yaw - yaw, muted: t.getAudioState().muted === muted, hand: t.getActiveHand(), ...k.state() };
    const [x, y] = k.px(170, 0); mouse('pointerdown', x, y); k.run(300, (u) => mouse('pointermove', x - 400 * u, y)); mouse('pointerup', x - 400, y); k.run(700); o.turned = b.spread;
    wheel(-100, 2); k.run(700); o.shut = k.state(); key('w', 400); o.walks = Math.abs(P.z - z);
    wheel(100, 5); k.run(900); o.again = k.state(); wheel(100, 8); k.run(700); o.pocketed = k.state();
    return o;
  }),

  /* ----- The view closes in on it, and the body holds it ----- */
  pages[3].evaluate(() => {
    const k = window.kit, t = k.t, b = k.book, P = k.P, S = t.sceneState, o = {}, O = new k.V(), g = b.prop.group;
    const L = P.figure.pose.limbs, face = () => new k.V(0, 0.14, -0.09).applyQuaternion(L.head.turn).add(L.head.at).add(S.playerFigure.position);
    const now = () => {
      const f = face(), at = t.heldPoint(b.prop, O, new k.V()), look = new k.V(0, 0, -1).applyQuaternion(L.head.turn), h = P.figure.hands.all.find((q) => q.hold && q.hold.prop === b.prop);
      return { ...k.state(), fov: S.camera.fov, far: g.position.distanceTo(S.camera.position), apart: f.distanceTo(S.camera.position), face: f.distanceTo(at), ahead: at.clone().sub(f).normalize().dot(look),
        arm: h && h.at.distanceTo(h.shoulder), moved: at.distanceTo(g.position) };
    };
    k.stand(0.1, 2.4, 0, -0.25); k.give('notebook', 1); k.pinch(120, 300);
    let was = S.camera.fov; o.jump = 0; k.run(900, () => { o.jump = Math.max(o.jump, Math.abs(S.camera.fov - was)); was = S.camera.fov; });
    o.plain = now(); k.pinch(-200, 90); k.run(900); o.shut = now();
    // Each hand on its own side of the book: how far along it across, from its middle as it is seen, and off it.
    o.sides = {}; for (const side of [1, -1]) {
      const see = () => { const h = P.figure.hands.all.find((q) => q.side === side), fore = L[(side > 0 ? 'right' : 'left') + ' forearm']; return [h.spot.z, new k.V(0, -0.34 * fore.long, 0).applyQuaternion(fore.turn).add(fore.at).distanceTo(h.grip)]; };
      k.drop(); k.give('notebook', side, 0.5); k.run(500); const shut = see(); k.pinch(120, 300); k.run(1000); o.sides[side] = [shut, see()]; k.pinch(-200, 90); k.run(600);
    }
    // Right in front of a wall there is less room. Between two portholes: their brass rings stand out further than the wall.
    k.drop(); k.stand(1.0, 1.4, k.S, 0); k.give('notebook', 1, 0.3); k.stick(0, 1); k.run(1200); k.stick(0, 0); k.run(200); k.pinch(120, 300); k.run(900); o.wall = now();
    { S.scene.updateMatrixWorld(true); const ray = new THREE.Raycaster(); ray.layers.mask = S.camera.layers.mask; const from = S.camera.position, mine = (q) => { for (; q; q = q.parent) if (!q.visible || q === g || q === S.playerFigure) return true; return false; };   // nothing drawn before it
      o.hidden = []; for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
        const p = g.localToWorld(new k.V(x * 0.1, 0, z * 0.14)), d = p.clone().sub(from), far = d.length(); ray.set(from, d.normalize());
        const hit = ray.intersectObjects(S.scene.children, true).find((h) => h.object.isMesh && !h.object.material.transparent && !mine(h.object)); o.hidden.push([hit && hit.distance, far]); } }
    // Bent down to a drawer, its own face is far below the camera.
    const d = k.fixture('middle drawer'); k.drop(); k.stand(0.62, d.joint.anchor.z, k.S, -0.75); k.run(200);
    { let hit = null; for (let y = -0.95; y < 0.95 && !hit; y += 0.02) for (let x = -0.3; x < 0.3 && !hit; x += 0.05) { const q = t.pickProp(x, y); if (q && q.prop === d) hit = q; } t.grabProp(hit, 'touch', -1); }
    k.run(500); k.give('notebook', 1); k.pinch(120, 300); k.run(1000); o.drawer = { ...now(), both: t.holdList().length };
    // Peeking into it, the camera nods along with the head.
    o.peek = {}; for (const n of ['notebook', 'compass']) {
      k.drop(); ['notebook', 'compass'].forEach((q) => t.respawnProp(k.prop(q))); k.stand(0.75, d.joint.anchor.z, k.S, -0.2);
      const a = d.joint.anchor; d.latchEngaged = false; d.body.setTranslation({ x: a.x - 0.35, y: a.y, z: a.z }, true); d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); k.run(200);
      k.give(n, 1); k.run(700, (u) => { P.pitch = -0.2 - 0.95 * u; }); k.pinch(120, 300); k.run(1000);
      const f = face(); o.peek[n] = { by: P.peek.drawer.by, apart: f.distanceTo(S.camera.position), face: f.distanceTo(t.heldPoint(k.prop(n), O, new k.V())) };
    }
    k.drop(); k.stand(0.62, d.joint.anchor.z, k.S, -0.75); k.run(200);
    { let hit = null; for (let y = -0.95; y < 0.95 && !hit; y += 0.02) for (let x = -0.3; x < 0.3 && !hit; x += 0.05) { const q = t.pickProp(x, y); if (q && q.prop === d) hit = q; } t.grabProp(hit, 'touch', -1); }
    k.run(500); k.give('notebook', 1); k.pinch(120, 300); k.run(1000);
    const p0 = g.position.clone(); let mid = null; t.drawAsHeld(() => { mid = g.position.clone(); }); o.drawn = { by: mid.distanceTo(p0), back: g.position.distanceTo(p0) };
    return o;
  })];
  const [a, b, c, d] = await Promise.all(jobs);
  if (process.argv.includes('-v')) console.log(say(a), '\n', say(b), '\n', say(c), '\n', say(d));
  const open = (s) => s.reading && s.held && s.up === 1 && s.lid === 1 && !s.pocket;
  check(a.carried.lid === 0 && !a.carried.reading && open(a.open) && open(a.lifted), 'one long pull opens it and stops there', a);
  check(a.leap < 0.06, `it comes up without a leap (${a.leap.toFixed(3)} m in a frame)`, a.leap);
  check(a.zone === 'none' && open(a.quiet) && a.quiet.moved < 0.02 && a.quiet.looked < 0.001 && a.quiet.hand === 1, 'no walking, looking, letting go or swapping hands while reading', [a.zone, a.quiet]);
  check(a.none.spread === 0 && a.none.air === 0 && a.over.spread === 1 && a.over.mid[0] > 0.5 && a.back.spread === 1 && a.back.mid[0] > 0.1 && a.back.mid[0] < 0.5 && a.flick.spread === 2 && a.left.spread === 1 && a.leftSlow.spread === 1 && a.across.spread === 2 && a.across2.spread === 1 && a.corner === 1, 'a swipe from beside the book, past halfway or flicked, turns the page, else it falls back; to the left the next one, from either side', [a.none, a.over, a.back, a.flick, a.left, a.leftSlow, a.across, a.across2, a.corner]);
  check(a.quietly === 0 && a.sounds === 3, 'each page turned or dropped is heard', [a.quietly, a.sounds]);
  check(a.middle === 1 && a.many >= 2 && a.riffled.spread === 4 && a.riffled.air === 0 && a.caught.spread === 4 && a.last.spread === 19 && a.second.air === 0 && a.second.spread === 4, 'several pages in a row, one caught again, none past the last, none from the middle', [a.middle, a.many, a.riffled, a.caught, a.last, a.second]);
  check(open(a.little) && !a.shut.reading && a.shut.held && a.shut.lid === 0 && Math.abs(a.shut.away - 0.55) < 0.1 && a.shut.leap < 0.06, 'one clear pinch shuts and lowers it, never throws it', [a.little, a.shut]);
  check(a.looks > 0.3 && a.walks > 0.3, 'then looking and walking are back', [a.looks, a.walks]);
  check(open(a.again) && a.again.spread === 4 && a.again.text && a.same.opened && !a.same.reading && a.same.held, 'it opens where it was left; the fingers that opened it can shut it', [a.again, a.same]);
  check(open(b.left) && !b.half.reading && open(b.undone) && b.undone.spread === 3 && b.pocketed.pocket === -1 && b.zone !== 'none' && open(b.out) && b.leap < 0.1, 'a second pull pockets it, undone it opens again, and out of the pocket too', [b.left, b.half, b.undone, b.pocketed, b.out, b.leap]);
  check(b.full.mug === 1 && open(b.full) && open(b.both) && b.both.lantern, 'a full pocket leaves it open; the other hand keeps what it holds', [b.full, b.both]);
  check(b.dots.even && b.dots.off < 0.3 && Math.abs(b.dots.tall - 212) < 0.02 && Math.abs(b.dots.wide - 148) < 0.3 && b.dots.shifts > 2 && b.dots.up === 1, 'dot for dot on the picture, while the boat rocks it', b.dots);
  check(!b.knocked.reading && !b.knocked.held && b.knocked.zone !== 'none' && b.home.text === 5 && b.home.y > 1.3, 'knocked away, reading is over; the writing stays', [b.knocked, b.home]);
  check(!b.thrown.opened && !b.thrown.held, 'pulled in and flung off at once, it is thrown', b.thrown);
  check(b.seated.phase === 'seated' && open(b.seated) && b.stays === 'seated' && b.tipping === 'uptrue' && !b.tipped.reading, 'reads seated; a chair tipping over ends it', [b.seated, b.stays, b.tipping, b.tipped]);
  check(c.taken.held && open(c.open) && open(c.released), 'PC: scrolling opens it, and the button can be let go', [c.taken, c.open, c.released]);
  check(open(c.keys) && c.keys.z < 0.02 && c.keys.yaw === 0 && c.keys.muted && c.keys.hand === 1 && c.turned === 1, 'PC: the keys are off, the mouse turns pages', [c.keys, c.turned]);
  check(!c.shut.reading && c.shut.held && c.walks > 0.2 && open(c.again) && c.pocketed.pocket === 1, 'PC: scrolling back shuts it, a second scroll in pockets it', [c.shut, c.walks, c.again, c.pocketed]);
  check(open(d.plain) && Math.abs(d.plain.far - 0.35) < 0.02 && d.plain.fov < 40 && d.jump < 6 && Math.abs(d.shut.fov - 72) < 1e-6 && d.plain.face > 0.3 && d.plain.face < 0.42 && d.plain.arm < 0.65, 'the view closes in, so that it is held a natural way off; and opens again', [d.plain, d.jump, d.shut]);
  check([[1, 0, 0.056], [1, 1, 0.056], [-1, 0, -0.056], [-1, 1, -0.196]].every(([s, i, z]) => Math.abs(d.sides[s][i][0] - z) < 0.002 && d.sides[s][i][1] < 0.02), 'each hand has it by its own side, shut and open', d.sides);
  check(open(d.wall) && d.wall.far < 0.33 && d.wall.far > 0.13 && d.hidden.every(([wall, page]) => wall > page) && d.hidden.some(([wall]) => wall < 0.6), 'at a wall it is held nearer, never in the wall', [d.wall, d.hidden]);
  check(open(d.drawer) && d.drawer.both === 2 && d.drawer.apart > 0.3 && Math.abs(d.drawer.face - 0.36) < 0.05 && d.drawer.ahead > 0.9 && d.drawer.arm < 0.75 && d.drawn.by > 0.3 && d.drawn.back === 0, 'bent down to a drawer, the body has it before its own face, and only the body', [d.drawer, d.drawn]);
  check(Object.values(d.peek).every((q) => q.by > 0.95 && q.apart < 0.08) && d.peek.notebook.face > 0.27 && d.peek.compass.face > 0.17, 'peeking into a drawer, the camera is at its face, and what it holds is well before it', d.peek);
  check(!errors.length, 'no errors', errors);
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nALL BOOK CHECKS PASSED!');
process.exitCode = failed ? 1 : 0;
