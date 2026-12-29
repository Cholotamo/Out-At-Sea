/**
 * Writing in the notebook (docs/book-design.md), against the built ./index.html?test=1: pen and book out of the drawer,
 * scribbles in the writing pad and where they land, moving the pen, the end of a page, draw mode, interruptions, the
 * figure's hand on the pen, and mouse and keys. `SHOTS=<folder>` keeps pictures of both modes. `-v` prints what was found.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { installClock } from './kit.js';
import { installKit } from './stressKit.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let failed = 0;
function check(ok, what, r) { if (!ok) failed++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${what}${ok ? '' : ' ' + JSON.stringify(r)}`); }

async function boot(hasTouch = true, draws = false) {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 }, hasTouch });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((d) => { window.testDraws = d; }, draws);
  await page.addInitScript(installClock);
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  await page.evaluate(() => window.__littleTugTest.startPlay(false));
  await page.waitForFunction(() => window.__littleTugTest.getAudioState().continuousBuffersReady, null, { timeout: 25000 });
  await page.evaluate(() => window.testClock.start());
  await page.evaluate(installKit);
  await page.evaluate(() => {
    const k = window.kit, t = k.t, W = k.W, H = k.H, b = k.book = t.notebook, pen = k.pen = t.pen, L = k.P.figure.pose.limbs;
    k.off = 0;
    /** How far the hand that holds the pen is from it. */
    k.handOff = () => { const h = k.P.figure.hands.all.find((q) => q.side === pen.side), g = L[(h.side > 0 ? 'right' : 'left') + ' forearm'];
      return new k.V(0, -0.34, 0).applyQuaternion(g.turn).add(g.at).distanceTo(h.grip); };
    k.px = (x, y) => [((x + b.shift.x) / t.sceneState.rt.width + 0.5) * W, ((y - b.shift.y) / 240 + 0.5) * H];
    /** One stroke through these points, in screen px, over `ms`. */
    k.stroke = (pts, ms = 200, keep) => { k.down('pen', ...pts[0]); k.run(ms, (u) => {
      const at = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(at)), f = at - i;
      k.move('pen', ...[0, 1].map((j) => pts[i][j] + (pts[i + 1][j] - pts[i][j]) * f)); }); if (!keep) k.up('pen'); };
    k.pad = () => { const el = document.getElementById('writingPad'); return { on: el.classList.contains('on'), left: el.classList.contains('left'), r: el.getBoundingClientRect() }; };
    /** From shares of the pad to the screen. */
    k.on = (p) => { const r = k.pad().r; return [r.left + p[0] * r.width, r.top + p[1] * r.height]; };
    k.scribble = (strokes, wait = 660) => { strokes.forEach((s) => { k.stroke(s.map(k.on)); k.run(60); }); k.run(wait); k.off = Math.max(k.off, k.handOff()); };
    k.SLASH = [[[0.05, 0.95], [0.95, 0.05]]];
    /** Dots with ink on a page: how many, and the box round them. */
    k.ink = (page) => { const d = b.pages[page], o = { n: 0, x0: 999, y0: 999, x1: -1, y1: -1 }; if (!d) return o;
      for (let i = 0; i < 148 * 212; i++) if (d[i >> 3] >> (i & 7) & 1) { const x = i % 148, y = Math.floor(i / 148); o.n++; o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); }
      return o; };
    k.box = (page) => { const q = k.ink(page); return [q.x0, q.y0, q.x1, q.y1]; };
    k.cell = () => b.cells[b.spread];
    k.clear = (cell = 0) => { b.pages.fill(null); b.inked = b.inked.map((n) => n + 1); b.cells[b.spread] = cell; pen.rev++; k.run(50); };
    /** Two fingers dragged, begun round this place; on the pad unless given. */
    k.drag = (dx, dy, at = k.on([0.5, 0.5])) => { const [x, y] = at; k.down('a', x - 30, y); k.down('b', x + 30, y); k.run(300, (u) => { k.move('a', x - 30 + dx * u, y + dy * u); k.move('b', x + 30 + dx * u, y + dy * u); }); k.up('a'); k.up('b'); k.run(120); };
    /** Pen in the hand `side`, book in the other, open. */
    k.sitToWrite = (side = 1) => { k.drop(); k.give('pen', side); k.give('notebook', -side); k.pinch(120, 300); k.run(900); return b.reading; };
  });
  return page;
}

try {
  const pages = await Promise.all([boot(), boot(), boot(), boot(false)]);
  const jobs = [
    /* ----- Out of the drawer; scribbles and where they land ----- */
    pages[0].evaluate(() => {
      const k = window.kit, t = k.t, o = {}, P = k.P;
      const d = k.fixture('middle drawer'), j = d.joint.anchor;
      const lookAt = (a) => { for (let i = 0; i < 3; i++) { const e = k.eyes(); k.look(Math.atan2(-(a.x - e.x), -(a.z - e.z)), Math.atan2(a.y - e.y, Math.hypot(a.x - e.x, a.z - e.z)), 300); k.run(450); } };
      k.stand(0.6, j.z, -Math.PI / 2, -0.4); lookAt(new k.V(d.body.translation().x, j.y + 0.06, j.z)); k.doubleTap(d); k.run(300);
      t.setHeldDepthTarget(0.3); k.run(1300); k.drop(); k.run(300);
      const reach = (n) => { lookAt(k.at(n)); const ok = k.doubleTap(k.prop(n)); k.run(700); return [ok, k.held(n)]; };
      t.setActiveHand(1); o.pen = reach('pen'); k.look(P.yaw, -0.5, 200); k.hand(-1); k.run(200); o.book = reach('notebook');
      k.look(P.yaw, -0.2, 200); o.none = k.pad().on;
      k.watch('pen', 'notebook'); k.pinch(200, 400); k.run(900); o.reading = k.book.reading; o.up = k.pen.up; o.pad = [k.pad().on, k.pad().left === (k.pen.side < 0), k.pen.side];
      // One slanting stroke: corner to corner of the cell, a single dot thick.
      k.stroke(k.SLASH[0].map(k.on)); k.run(60); o.waits = k.cell(); k.run(400); o.waits2 = k.cell(); k.run(200); o.goes = k.cell(); o.slash = [k.ink(0).n, k.box(0)];
      // Several strokes to one scribble; a tap is a dot; then the next cell.
      k.scribble([[[0.5, 0.3], [0.5, 0.95]], [[0.5, 0.05], [0.5, 0.05]]]); o.i = [k.cell(), k.box(0)];
      k.off = 0; for (let i = 0; i < 12; i++) k.scribble([[[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]]); o.wrapped = [k.cell(), k.box(0)]; o.off = k.off; Object.assign(o, k.report());
      k.pinch(-120, 250); k.run(700); o.after = [k.book.reading, k.pen.up, k.held('pen'), k.toEye('pen'), k.pad().on];
      k.pinch(120, 300); k.run(900); o.again = [k.book.reading, k.cell(), k.ink(0).n > 100];
      return o;
    }),
    /* ----- Only the pad; moving the pen; the end of the pages; turning ----- */
    pages[1].evaluate(() => {
      const k = window.kit, b = k.book, pen = k.pen, o = {};
      k.stand(0.1, 2.4, 0, 0); o.reading = k.sitToWrite(-1); o.left = k.pad().left;
      // Off the pad's edge and back on it: cut there, and only what is inside.
      k.scribble([[[0.5, 0.5], [1.6, 0.5], [1.6, 0.9], [0.5, 0.9]]]); o.cut = [k.box(0), k.ink(0).n];
      k.clear(); k.stroke([k.px(-60, -40), k.px(-20, 30)]); k.tap({ x: k.px(60, 0)[0], y: k.px(60, 0)[1] }); k.run(700); o.page = [k.ink(0).n + k.ink(1).n, k.cell(), b.spread];
      k.clear(20); k.drag(-22 * 3 - 4, 0); o.back = k.cell(); k.drag(0, 34); o.down = k.cell(); k.drag(0, -200); o.top = k.cell(); k.drag(26, 0); o.on = k.cell(); k.drag(-120, 0, [450, 100]); o.elsewhere = k.cell();
      k.clear(12); k.drag(26, 0); o.line = k.cell(); k.clear(168); k.drag(26, 0); o.fold = k.cell(); k.drag(-26, 0); o.foldBack = k.cell(); o.clean = k.ink(0).n;
      // Over what stands there.
      k.clear(5); k.scribble(k.SLASH); const one = k.ink(0).n; k.drag(-26, 0); o.over = [k.cell()]; k.scribble([[[0.05, 0.05], [0.95, 0.95]]]); o.over.push(k.ink(0).n > one + 4, k.box(0)[0], k.cell());
      // Moved before it was done: first the next cell, then one further.
      k.clear(); k.stroke(k.SLASH[0].map(k.on)); k.drag(26, 0); o.space = k.cell();
      k.clear(168); k.scribble(k.SLASH); o.right = k.cell(); k.clear(337); k.scribble(k.SLASH); const full = k.ink(1).n; k.scribble([[[0.05, 0.05], [0.95, 0.95]]]); o.end = [k.cell(), k.ink(1).n > full, k.pad().on, k.box(1)];
      // Each pair of pages has its own cell.
      const [x, y] = k.px(-190, 0); k.clear(30); k.stroke([[x, y], [x - 80, y]], 80); k.run(50); o.aside = pen.point.x; k.run(700); o.turned = [b.spread, k.cell()]; k.scribble(k.SLASH); o.wrote = [k.cell(), k.ink(2).n > 5];
      k.stroke([[x, y], [x + 80, y]], 80); k.run(700); o.returned = [b.spread, k.cell()];
      o.off = k.off; return o;
    }),
    /* ----- Draw mode, interruptions ----- */
    pages[2].evaluate(() => {
      const k = window.kit, t = k.t, b = k.book, pen = k.pen, o = {};
      k.stand(0.1, 2.4, 0, 0); k.drop(); k.give('notebook', 1); k.pinch(120, 300); k.run(900);
      k.pairTap(450); k.stroke([k.px(-60, 0), k.px(60, 0)]); k.run(300); o.none = [b.reading, k.pad().on, k.ink(0).n, b.drawing, pen.up]; k.pinch(-120, 250); k.run(500);
      k.sitToWrite(); k.clear(7); k.pairTap(450); k.run(300); o.mode = [b.drawing, k.pad().on, k.ink(0).n + k.ink(1).n];
      k.stroke([k.px(-60, 0), k.px(60, 0)], 400, true); k.run(150); o.tip = Math.abs(pen.point.x - 60) < 8; k.up('pen'); k.run(100); o.across = [k.ink(0).n, k.ink(1).n, k.box(0)[2], k.box(1)[0]];
      k.clear(7); k.stroke([k.px(100, 0), k.px(170, 0), k.px(170, 20), k.px(100, 20)], 500); o.clip = [k.box(1), k.ink(1).n]; k.clear(7); k.stroke([k.px(120, 90), k.px(145, 104)]); k.run(700); o.corner = [b.spread, k.ink(1).n > 10, k.box(1)[2] > 143];
      k.clear(7); k.tap({ x: k.px(30, 0)[0], y: k.px(30, 0)[1] }); o.dot = k.ink(1).n; k.run(700);
      { const [x, y] = k.px(190, 0); k.stroke([[x, y], [x - 80, y]], 80); k.run(700); o.turn = [b.spread, k.ink(1).n]; k.stroke([[x, y], [x + 60, y]], 80); k.run(700); }
      k.drag(-100, 0, [450, 200]); o.pair = k.ink(0).n + k.ink(1).n;
      // Shut and open again: still drawing. Tapped twice: the pad is back, at the same cell.
      k.pinch(-120, 250); k.run(700); k.pinch(120, 300); k.run(900); o.kept = [b.reading, b.drawing, k.pad().on]; k.pairTap(450); k.run(100); o.back = [b.drawing, k.pad().on, k.cell(), k.ink(0).n + k.ink(1).n];
      // Twice on the pad itself, and it leaves nothing there.
      { const [x, y] = k.on([0.5, 0.5]); k.clear(3); k.pairTap(x, y); k.run(700); o.onPad = [b.drawing, k.ink(0).n, b.cells[0]]; k.pairTap(450); k.run(100); }
      // A second finger: a stroke well begun stays, one just begun is none.
      k.clear(); k.stroke([[0.5, 0.1], [0.5, 0.9]].map(k.on), 300, true); k.down('two', 300, 200); k.run(100); k.up('two'); k.up('pen'); k.run(700); o.second = [k.ink(0).n, k.cell()];
      k.clear(); k.stroke([[0.5, 0.1], [0.5, 0.9]].map(k.on), 100, true); k.down('two', 300, 200); k.run(100); k.up('two'); k.up('pen'); k.run(700); o.early = [k.ink(0).n, k.cell()];
      k.clear(); k.stroke(k.SLASH[0].map(k.on), 300, true); k.cancelAll(); k.run(700); o.call = [k.ink(0).n > 5, k.cell(), b.reading, pen.stroke];
      k.clear(); k.stroke(k.SLASH[0].map(k.on)); k.pinch(-120, 250); k.run(700); o.shut = [b.reading, k.ink(0).n > 5, b.cells[0], k.pad().on];
      k.pinch(120, 300); k.run(900); k.clear(); t.releaseGrab(false, t.holdForProp(pen.prop)); k.run(600); o.penLost = [k.held('pen'), b.reading, pen.up, k.pad().on];
      k.sitToWrite(); k.clear(); k.stroke(k.SLASH[0].map(k.on), 300, true); t.releaseGrab(true, t.holdForProp(b.prop)); k.run(700); o.knocked = [b.reading, k.ink(0).n > 5, pen.stroke, pen.up, k.held('pen'), k.pad().on]; k.up('pen'); k.run(100);
      // In the swell, and heard only while it writes.
      t.setSeaCalm(false); k.drop(); t.respawnProp(b.prop); k.stand(0.1, 2.4, 0.7, -0.3); k.sitToWrite(); k.clear();
      const voice = () => (t.getAudioState().continuous.voices.write || {}).currentGain || 0; o.quiet = voice(); k.stroke(k.SLASH[0].map(k.on), 200, true); o.loud = voice(); k.up('pen'); k.run(900); o.hush = voice();
      k.off = 0; k.watch('pen', 'notebook'); k.clear(); for (let i = 0; i < 5; i++) k.scribble(k.SLASH); o.swell = [k.cell(), k.box(0)]; o.leap = k.report(); o.off = k.off; return o;
    }),
    /* ----- A mouse and keys ----- */
    pages[3].evaluate(() => {
      const k = window.kit, t = k.t, b = k.book, pen = k.pen, o = {}, P = k.P, stage = document.getElementById('stage');
      document.body.classList.remove('touch'); k.stand(0.1, 2.4, 0, 0); k.sitToWrite(); const z = P.z, muted = JSON.stringify(t.getAudioState().muted);
      const key = (c, more) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: c, bubbles: true, cancelable: true, ...more })); k.run(20); window.dispatchEvent(new KeyboardEvent('keyup', { key: c })); };
      const mouse = (type, [x, y]) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y }));
      const line = (p, q) => { mouse('pointerdown', p); k.run(200, (u) => mouse('pointermove', [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u])); mouse('pointerup', q); k.run(700); };
      line(k.on([0.1, 0.1]), k.on([0.9, 0.9])); o.scribbled = [k.ink(0).n > 5, k.cell()];
      key(' '); o.space = k.cell(); key('ArrowDown'); key('ArrowRight'); key('ArrowLeft'); key('ArrowLeft'); o.arrows = k.cell(); key('ArrowUp'); o.up = k.cell();
      const n = k.ink(0).n; for (const c of ['w', 'm', 'A', 'Backspace', 'Enter']) key(c); key('Tab', { ctrlKey: true }); o.nothing = [k.ink(0).n === n, k.cell(), b.drawing];
      key('Tab'); o.drawing = [b.drawing, k.pad().on]; line(k.px(20, 0), k.px(90, 40)); o.drew = k.ink(1).n > 30; key('Tab'); o.back = [b.drawing, k.cell()];
      o.still = [Math.abs(P.z - z) < 0.02, JSON.stringify(t.getAudioState().muted) === muted, b.reading];
      t.releaseGrab(false, t.holdForProp(pen.prop)); k.run(400); key('Tab'); key(' '); o.penless = [b.drawing, k.cell()];
      return o;
    })
  ];
  const [a, b, c, d] = await Promise.all(jobs);
  if (process.argv.includes('-v')) console.log(JSON.stringify([a, b, c, d], (q, x) => (typeof x === 'number' ? +x.toFixed(3) : x), 1));
  const is = (got, want, what) => check(JSON.stringify(got) === JSON.stringify(want), what, { got, want });

  check(a.pen[1] && a.book[1], 'pen and notebook are taken out of the drawer by finger, one in each hand', a);
  check(a.reading && a.up === 1 && a.pad[0] && a.pad[1] && !a.none, 'pulled in, the book opens, the pen comes to the page and the pad to its side', a);
  is([a.waits, a.waits2, a.goes], [0, 0, 1], 'the pen goes on 0.6 s after the last stroke');
  check(a.slash[0] >= 10 && a.slash[0] <= 13 && a.slash[1].every((v, i) => Math.abs(v - [9, 9, 17, 21][i]) <= 1), 'a slanting stroke lands in its cell, one dot thick', a.slash);
  check(a.i[0] === 2 && a.i[1][2] === 23, 'several strokes make one scribble', a.i);
  check(a.wrapped[0] === 14 && a.wrapped[1][2] <= 138 && a.wrapped[1][3] > 23 && a.wrapped[1][3] <= 35, 'at the end of a line it goes on to the next', a.wrapped);
  check(a.off < 0.02 && b.off < 0.02 && c.off < 0.02, "the figure's hand is on the pen all along, either hand", [a.off, b.off, c.off]);
  check(!a.lost.length && a.leap < 0.12 && !a.bad, 'nothing leaps or is lost', a);
  check(!a.after[0] && a.after[1] === 0 && a.after[2] && a.after[3] > 0.3 && !a.after[4], 'shut, the pen is back in the hand and the pad gone', a.after);
  is(a.again, [true, 14, true], 'opened again, all is as it was');
  is([b.reading, b.left], [true, true], 'the pen in the left hand, the pad on the left');
  check(b.cut[0][0] >= 12 && b.cut[0][2] === 17 && b.cut[1] < 14, 'a stroke is cut at the edge of the pad', b.cut);
  is(b.page, [0, 0, 0], 'the page itself takes nothing in write mode');
  is([b.back, b.down, b.top, b.on, b.elsewhere], [17, 30, 4, 5, 5], 'two fingers on the pad move the pen any way, and only there');
  is([b.line, b.fold, b.foldBack, b.clean], [13, 169, 168, 0], 'on over the end of a line and the fold, leaving nothing');
  is(b.over, [5, true, 59, 6], 'moved back, it writes over what is there');
  is(b.space, 2, 'moved on at once after a scribble, it leaves one cell free');
  check(b.right === 169 && b.end[0] === 337 && b.end[1] && b.end[2] && b.end[3][0] >= 129, 'left page to right; in the last cell the pen stays and still writes', [b.right, b.end]);
  check(b.aside > -200 && Math.abs(b.aside) > 150, 'the pen makes way for a turning page', b.aside);
  is([b.turned, b.wrote, b.returned], [[1, 0], [1, true], [0, 30]], 'every pair of pages has its own cell');
  is(c.none, [true, false, 0, false, 0], 'no pen, no writing');
  is(c.mode, [true, false, 0], 'two fingers tapped twice: draw mode, no pad, and no ink from the fingers');
  check(c.tip && Math.abs(c.across[0] - 60) < 3 && Math.abs(c.across[1] - 60) < 3 && c.across[2] === 147 && c.across[3] === 0, 'the pen follows the finger, also across the fold', [c.tip, c.across]);
  check(c.clip[0][2] === 147 && Math.abs(c.clip[1] - 96) < 6, 'cut at the edge of the paper, and on when it comes back', c.clip);
  is([c.corner, c.dot, c.turn, c.pair], [[0, true, true], 1, [1, 1], 1], 'right into the corners; a tap is a dot; pages still turn; two fingers draw nothing');
  is([c.kept, c.back], [[true, true, false], [false, true, 7, 1]], 'the mode is kept while shut; tapped twice again the pad is back at its cell');
  is(c.onPad, [true, 0, 3], 'tapped on the pad it leaves nothing');
  check(c.second[0] > 8 && c.second[1] === 1, 'a second finger: a stroke well begun stays', c.second);
  is(c.early, [0, 0], 'one just begun is none');
  is([c.call, c.shut], [[true, 1, true, null], [false, true, 1, false]], 'a phone call, or pinched shut: what was put there stays');
  is(c.penLost, [false, true, 0, false], 'without the pen one goes on reading');
  is(c.knocked, [false, true, null, 0, true, false], 'the book knocked away in the middle of a stroke');
  check(c.quiet === 0 && c.loud > 0.01 && c.hush === 0, 'heard only while it writes', [c.quiet, c.loud, c.hush]);
  check(c.swell[0] === 5 && c.swell[1][3] <= 21 && !c.leap.lost.length && c.leap.leap < 0.12, 'and all of it in the swell', [c.swell, c.leap]);
  is([d.scribbled, d.space, d.arrows, d.up], [[true, 1], 2, 14, 1], 'PC: the mouse scribbles in the pad, Space and arrows move the pen');
  is([d.nothing, d.drawing, d.drew, d.back], [[true, 1, false], [true, false], true, [false, 1]], 'PC: other keys do nothing, Tab switches modes');
  is([d.still, d.penless], [[true, true, true], [false, 1]], 'PC: nobody walks or mutes; without the pen the keys do nothing');
  if (process.env.SHOTS) await pictures(process.env.SHOTS);
  check(!errors.length, 'no errors', errors);
} finally { await browser.close(); }

/** Both modes, as a hand would fill them. */
async function pictures(folder) {
  const page = await boot(true, true);
  await page.evaluate(() => {
    const k = window.kit, R = k.t.sceneState.renderer, paint = R.render;
    window.paint = (on) => { R.render = on ? paint : (scene, camera) => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); }; if (on) window.testClock.frame(); };
    window.paint(false); k.stand(0.1, 2.4, 0, 0); k.sitToWrite();
    const G = { h: [[[0.15, 0.05], [0.15, 0.95]], [[0.15, 0.6], [0.5, 0.42], [0.8, 0.6], [0.8, 0.95]]], e: [[[0.12, 0.65], [0.85, 0.62], [0.7, 0.42], [0.3, 0.42], [0.1, 0.65], [0.3, 0.92], [0.8, 0.88]]], l: [[[0.45, 0.05], [0.45, 0.85], [0.7, 0.95]]],
      o: [[[0.5, 0.4], [0.15, 0.55], [0.2, 0.88], [0.6, 0.94], [0.88, 0.7], [0.5, 0.4]]], s: [[[0.8, 0.45], [0.35, 0.42], [0.2, 0.6], [0.75, 0.72], [0.7, 0.93], [0.15, 0.92]]], a: [[[0.8, 0.45], [0.3, 0.42], [0.1, 0.7], [0.35, 0.94], [0.8, 0.7]], [[0.8, 0.42], [0.8, 0.95]]],
      H: [[[0.1, 0.05], [0.1, 0.95]], [[0.9, 0.05], [0.9, 0.95]], [[0.1, 0.5], [0.9, 0.5]]] };
    for (const ch of 'Hello sea hello seashell') ch === ' ' ? k.drag(26, 0) : k.scribble(G[ch]);
    k.stroke(G.h[1].map(k.on), 200, true);
  });
  await page.evaluate(() => window.paint(true)); await page.screenshot({ path: path.join(folder, 'write.png') });
  await page.evaluate(() => { const k = window.kit; window.paint(false); k.up('pen'); k.run(700); k.pairTap(450); k.run(100);
    k.stroke(Array.from({ length: 40 }, (q, i) => k.px(75 + 40 * Math.cos(i / 6.2), -20 + 40 * Math.sin(i / 6.2))), 900); k.stroke(Array.from({ length: 60 }, (q, i) => k.px(-120 + i * 4, 60 + 10 * Math.sin(i / 3))), 900); k.run(200); window.paint(true); });
  await page.screenshot({ path: path.join(folder, 'draw.png') });
}
console.log(failed ? `\n${failed} WRITING CHECKS FAILED` : '\nALL WRITING CHECKS PASSED!');
process.exit(failed ? 1 : 0);
