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
      for (let i = 0; i < 148 * 212; i++) { const x = i % 148, y = Math.floor(i / 148); if (!t.hasInk(d, x, y)) continue; o.n++; o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); }
      return o; };
    k.box = (page) => { const q = k.ink(page); return [q.x0, q.y0, q.x1, q.y1]; };
    /** Where the pen is: page, line, and dots along. */
    k.cell = (n = b.spread) => { const q = b.places[n]; return [q.side, q.line, q.x]; };
    k.widths = () => b.scribbles[b.spread].map((q) => [q.x, q.w]);
    k.clear = (side = 0, line = 0, x = 9) => { Object.assign(b, t.emptyNotebook(), { drawing: b.drawing }); b.places[b.spread] = { side, line, x, wish: null }; pen.rev++; k.run(50); };
    /** One finger swiped over the book, by so many px. */
    k.swipe = (dx, dy, ms = 150) => { const [x, y] = k.px(0, 0); k.stroke([[x, y], [x + dx, y + dy]], ms); k.run(50); };
    k.I = [[[0.5, 0.05], [0.5, 0.95]]];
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
      k.stroke(k.SLASH[0].map(k.on)); k.run(60); o.waits = k.cell(); k.run(400); o.waits2 = k.cell(); k.run(200); o.goes = k.cell(); o.slash = [k.ink(0).n, k.box(0), k.widths()];
      // Several strokes to one scribble; a tap is a dot; then the next cell.
      k.scribble([[[0.5, 0.3], [0.5, 0.95]], [[0.5, 0.05], [0.5, 0.05]]]); o.i = [k.cell(), k.box(0), k.widths()[1]];
      k.off = 0; for (let i = 0; i < 16; i++) k.scribble([[[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]]); o.wrapped = [k.cell(), k.box(0)]; o.off = k.off; Object.assign(o, k.report());
      k.pinch(-120, 250); k.run(700); o.after = [k.book.reading, k.pen.up, k.held('pen'), k.toEye('pen'), k.pad().on];
      k.pinch(120, 300); k.run(900); o.again = [k.book.reading, k.cell()[1], k.ink(0).n > 100];
      return o;
    }),
    /* ----- Only the pad; moving the pen; the end of the pages; turning ----- */
    pages[1].evaluate(() => {
      const k = window.kit, b = k.book, pen = k.pen, o = {};
      k.stand(0.1, 2.4, 0, 0); o.reading = k.sitToWrite(-1); o.left = k.pad().left;
      // Off the pad's edge and back on it: cut there, and only what is inside.
      k.scribble([[[0.5, 0.5], [1.6, 0.5], [1.6, 0.9], [0.5, 0.9]]]); o.cut = [k.box(0), k.ink(0).n];
      k.clear(); k.tap({ x: k.px(60, 0)[0], y: k.px(60, 0)[1] }); k.run(700); o.page = [k.ink(0).n + k.ink(1).n, k.cell(), b.spread];
      // Swiped over the book: a short one is one place, a longer one goes on, and may turn.
      k.clear(); k.swipe(30, 0); o.one = [k.cell()]; k.swipe(55, 3, 60); o.one.push(k.cell()); k.swipe(60 + 22 * 2 + 4, 0, 300); o.far = k.cell(); k.swipe(-40, 0); o.back = k.cell(); k.swipe(0, 40); o.down = k.cell(); k.swipe(0, -40); k.swipe(0, -40); o.top = k.cell();
      { const [x, y] = k.px(0, 0); k.clear(); k.stroke([[x, y], [x + 64, y], [x + 64, y + 36]], 400); k.run(50); o.turns = k.cell(); }
      // On over the end of a line and over the fold, and back to just after what is written.
      k.clear(0, 0, 132); k.swipe(30, 0); o.line = k.cell(); k.clear(0, 16, 132); k.swipe(30, 0); o.fold = k.cell(); k.swipe(-30, 0); o.foldBack = k.cell(); o.clean = k.ink(0).n;
      // As wide as they are: a slash, a thin one, a slash; a blank between two; back onto each.
      k.clear(); k.scribble(k.SLASH); k.scribble(k.I); k.scribble(k.SLASH); o.fitted = [k.widths(), k.cell(), k.ink(0).n]; k.swipe(30, 0); k.scribble(k.I); o.blank = [k.widths()[3], k.cell()];
      o.steps = []; for (let i = 0; i < 6; i++) { k.swipe(-30, 0); o.steps.push(k.cell()[2]); }
      // On top of the thin one: it stays right there, no wider, and the pen goes on to the next.
      k.swipe(30, 0); { const before = b.pages[0].slice(); k.scribble([[[0.05, 0.5], [0.95, 0.5]]]); let x0 = 999, x1 = -1; for (let i = 0; i < 148 * 212; i++) { const x = i % 148, y = Math.floor(i / 148); if (k.t.hasInk(b.pages[0], x, y) !== k.t.hasInk(before, x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } } o.over = [x0, x1, k.widths().length, k.cell()]; }
      // Up and down to the nearest, keeping to where it was along.
      k.clear(0, 1, 9); k.scribble(k.SLASH); k.swipe(0, -40); k.swipe(0, 40); o.nearest = k.cell();
      // Moved before it was done: first to after it, then one further.
      k.clear(); k.stroke(k.SLASH[0].map(k.on)); k.swipe(30, 0); o.space = k.cell();
      k.clear(0, 16, 132); k.scribble(k.SLASH); o.right = k.cell(); k.clear(1, 16, 132); k.scribble(k.SLASH); const full = k.ink(1).n; k.scribble([[[0.05, 0.05], [0.95, 0.95]]]); o.end = [k.cell(), k.ink(1).n > full, k.pad().on, k.box(1)];
      // Each pair of pages has its own cell.
      const [x, y] = k.px(-190, 0); k.clear(0, 3, 21); k.stroke([[x, y], [x - 80, y]], 80); k.run(50); o.aside = pen.point.x; k.run(700); o.turned = [b.spread, k.cell()]; k.scribble(k.SLASH); o.wrote = [k.cell()[2] > 9, k.ink(2).n > 5];
      k.stroke([[x, y], [x + 80, y]], 80); k.run(700); o.returned = [b.spread, k.cell()];
      // A page turned before a scribble is done: its ink stays on the page it was made on. And up and down starts afresh on the new one.
      k.clear(0, 0, 21); k.swipe(0, 40); k.stroke(k.SLASH[0].map(k.on)); k.stroke([[x, y], [x - 80, y]], 80); k.run(700);
      o.early = [b.spread, k.ink(0).n > 5, k.ink(2).n]; k.swipe(0, 40); o.afresh = k.cell(); k.stroke([[x, y], [x + 80, y]], 80); k.run(700);
      // All that is written, taken out for an empty notebook and put back: what is seen goes with it.
      k.clear(); k.scribble(k.SLASH); k.scribble(k.I); { const fields = Object.keys(k.t.emptyNotebook()), kept = structuredClone(Object.fromEntries(fields.map((f) => [f, b[f]])));
        const all = () => [k.ink(0).n, k.widths(), k.cell()], shown = () => { k.run(50); const c = b.left.children.concat(b.prop.group.children).filter((m) => m.visible && m.material && m.material.uniforms && m.material.uniforms.uMap && m.material.uniforms.uMap.value && m.material.uniforms.uMap.value.image && m.material.uniforms.uMap.value.image.width === 148)
          .map((m) => m.material.uniforms.uMap.value.image); return c.map((i) => { const d = i.getContext('2d').getImageData(9, 9, 20, 10).data; let h = 0; for (const v of d) h = (h * 31 + v) | 0; return h; }); };
        const before = [all(), shown()]; Object.assign(b, k.t.emptyNotebook()); const empty = [all(), shown()]; Object.assign(b, kept); o.swap = [before, empty, [all(), shown()]]; k.clear(); }
      o.off = k.off; return o;
    }),
    /* ----- Draw mode, interruptions ----- */
    pages[2].evaluate(() => {
      const k = window.kit, t = k.t, b = k.book, pen = k.pen, o = {};
      k.stand(0.1, 2.4, 0, 0); k.drop(); k.give('notebook', 1); k.pinch(120, 300); k.run(900);
      k.pairTap(450); k.stroke([k.px(-60, 0), k.px(60, 0)]); k.run(300); o.none = [b.reading, k.pad().on, k.ink(0).n, b.drawing, pen.up]; k.pinch(-120, 250); k.run(500);
      k.sitToWrite(); k.clear(0, 0, 25); k.pairTap(450); k.run(300); o.mode = [b.drawing, k.pad().on, k.ink(0).n + k.ink(1).n];
      k.stroke([k.px(-60, 0), k.px(60, 0)], 400, true); k.run(150); o.tip = Math.abs(pen.point.x - 60) < 8; k.up('pen'); k.run(100); o.across = [k.ink(0).n, k.ink(1).n, k.box(0)[2], k.box(1)[0]];
      k.clear(0, 0, 25); k.stroke([k.px(100, 0), k.px(170, 0), k.px(170, 20), k.px(100, 20)], 500); o.clip = [k.box(1), k.ink(1).n]; k.clear(0, 0, 25); k.stroke([k.px(120, 90), k.px(145, 104)]); k.run(700); o.corner = [b.spread, k.ink(1).n > 10, k.box(1)[2] > 143];
      k.clear(0, 0, 25); k.tap({ x: k.px(30, 0)[0], y: k.px(30, 0)[1] }); o.dot = k.ink(1).n; k.run(700);
      { const [x, y] = k.px(190, 0); k.stroke([[x, y], [x - 80, y]], 80); k.run(700); o.turn = [b.spread, k.ink(1).n]; k.stroke([[x, y], [x + 60, y]], 80); k.run(700); }
      k.down('a', 420, 200); k.down('b', 480, 200); k.run(300, (u) => { k.move('a', 420 - 100 * u, 200); k.move('b', 480 - 100 * u, 200); }); k.up('a'); k.up('b'); k.run(100); o.pair = k.ink(0).n + k.ink(1).n;
      // Shut and open again: still drawing. Tapped twice: the pad is back, at the same cell.
      k.pinch(-120, 250); k.run(700); k.pinch(120, 300); k.run(900); o.kept = [b.reading, b.drawing, k.pad().on]; k.pairTap(450); k.run(100); o.back = [b.drawing, k.pad().on, k.cell(), k.ink(0).n + k.ink(1).n];
      // Twice on the pad itself, and it leaves nothing there.
      { const [x, y] = k.on([0.5, 0.5]); k.clear(0, 0, 13); k.pairTap(x, y); k.run(700); o.onPad = [b.drawing, k.ink(0).n, k.cell(0)]; k.pairTap(450); k.run(100); }
      // A second finger: a stroke well begun stays, one just begun is none.
      k.clear(); k.stroke([[0.5, 0.1], [0.5, 0.9]].map(k.on), 300, true); k.down('two', 300, 200); k.run(100); k.up('two'); k.up('pen'); k.run(700); o.second = [k.ink(0).n, k.cell()];
      k.clear(); k.stroke([[0.5, 0.1], [0.5, 0.9]].map(k.on), 100, true); k.down('two', 300, 200); k.run(100); k.up('two'); k.up('pen'); k.run(700); o.early = [k.ink(0).n, k.cell()];
      k.clear(); k.stroke(k.SLASH[0].map(k.on), 300, true); k.cancelAll(); k.run(700); o.call = [k.ink(0).n > 5, k.cell()[2], b.reading, pen.stroke];
      k.clear(); k.stroke(k.SLASH[0].map(k.on)); k.pinch(-120, 250); k.run(700); o.shut = [b.reading, k.ink(0).n > 5, k.cell(0)[2], k.pad().on];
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
      line(k.on([0.1, 0.1]), k.on([0.9, 0.9])); o.scribbled = [k.ink(0).n > 5, k.widths().length];
      o.first = k.cell()[2]; key(' '); o.space = k.cell(); key('ArrowDown'); key('ArrowRight'); key('ArrowLeft'); key('ArrowLeft'); o.arrows = k.cell(); key('ArrowUp'); o.up = k.cell();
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
  is([a.waits, a.waits2, a.goes], [[0, 0, 9], [0, 0, 9], [0, 0, 17]], 'the pen goes on 0.6 s after the last stroke');
  check(a.slash[0] >= 9 && a.slash[0] <= 11 && a.slash[1].every((v, i) => Math.abs(v - [9, 9, 15, 18][i]) <= 1), 'a slanting stroke lands in its cell, one dot thick', a.slash);
  is([a.i[0], a.i[1][2], a.i[2]], [[0, 0, 19], 17, [17, 1]], 'several strokes make one scribble, moved up to the one before, as wide as it is');
  check(a.wrapped[0][1] === 1 && a.wrapped[1][2] <= 138 && a.wrapped[1][3] > 20 && a.wrapped[1][3] <= 29, 'at the end of a line it goes on to the next', a.wrapped);
  check(a.off < 0.02 && b.off < 0.02 && c.off < 0.02, "the figure's hand is on the pen all along, either hand", [a.off, b.off, c.off]);
  check(!a.lost.length && a.leap < 0.12 && !a.bad, 'nothing leaps or is lost', a);
  check(!a.after[0] && a.after[1] === 0 && a.after[2] && a.after[3] > 0.3 && !a.after[4], 'shut, the pen is back in the hand and the pad gone', a.after);
  is(a.again, [true, 1, true], 'opened again, all is as it was');
  is([b.reading, b.left], [true, true], 'the pen in the left hand, the pad on the left');
  check(b.cut[0][0] === 9 && b.cut[0][2] <= 12 && b.cut[1] < 12, 'a stroke is cut at the edge of the pad', b.cut);
  is(b.page, [0, [0, 0, 9], 0], 'the page itself takes nothing in write mode');
  is([b.one, b.far, b.back], [[[0, 0, 13], [0, 0, 17]], [0, 0, 33], [0, 0, 29]], 'a short swipe over the book is one blank, a long one goes on');
  is([b.down, b.top, b.turns], [[0, 1, 29], [0, 0, 29], [0, 1, 17]], 'up and down by a line, and round a corner in one swipe');
  is([b.line, b.fold, b.foldBack, b.clean], [[0, 1, 9], [1, 0, 9], [0, 16, 9], 0], 'on over the end of a line and the fold, leaving nothing');
  is([b.fitted.slice(0, 2), b.blank], [[[[9, 7], [17, 1], [19, 7]], [0, 0, 27]], [[31, 1], [0, 0, 33]]], 'each as wide as it is, a dot apart; a swipe to the right leaves a blank');
  is(b.steps, [31, 27, 19, 17, 9, 9], 'back over them it stops at each');
  check(b.over[0] <= 15 && b.over[1] >= 19 && b.over[2] === 4 && b.over[3][2] === 19, 'on top of an old one it stays where it is put, round its middle, and goes on to the next', b.over);
  is(b.nearest, [0, 1, 17], 'down again it is back where it was along the line');
  is(b.space, [0, 0, 21], 'moved on at once after a scribble, it leaves one blank');
  is(b.right, [1, 0, 9], 'the left page goes on to the right one');
  check(b.end[0][0] === 1 && b.end[0][1] === 16 && b.end[0][2] === 132 && b.end[1] && b.end[2] && b.end[3][0] >= 130, 'at the very end the pen stays and still writes', b.end);
  check(b.aside > -200 && Math.abs(b.aside) > 150, 'the pen makes way for a turning page', b.aside);
  is([b.turned, b.wrote, b.returned], [[1, [0, 0, 9]], [true, true], [0, [0, 3, 21]]], 'every pair of pages has its own place for the pen');
  check(b.swap[0][1].length > 0 && JSON.stringify(b.swap[0]) === JSON.stringify(b.swap[2]) && b.swap[1][0][0] === 0 && JSON.stringify(b.swap[0][1]) !== JSON.stringify(b.swap[1][1]), 'all that is written, taken out and put back: the same ink, scribbles, pen and picture', b.swap);
  is([b.early, b.afresh], [[1, true, 0], [0, 1, 9]], 'a page turned before a scribble is done: the ink stays on its page, and the pen keeps to its own column on the next');
  is(c.none, [true, false, 0, false, 0], 'no pen, no writing');
  is(c.mode, [true, false, 0], 'two fingers tapped twice: draw mode, no pad, and no ink from the fingers');
  check(c.tip && Math.abs(c.across[0] - 60) < 3 && Math.abs(c.across[1] - 60) < 3 && c.across[2] === 147 && c.across[3] === 0, 'the pen follows the finger, also across the fold', [c.tip, c.across]);
  check(c.clip[0][2] === 147 && Math.abs(c.clip[1] - 96) < 6, 'cut at the edge of the paper, and on when it comes back', c.clip);
  is([c.corner, c.dot, c.turn, c.pair], [[0, true, true], 1, [1, 1], 1], 'right into the corners; a tap is a dot; pages still turn; two fingers draw nothing');
  is([c.kept, c.back], [[true, true, false], [false, true, [0, 0, 25], 1]], 'the mode is kept while shut; tapped twice again the pad is back at its cell');
  is(c.onPad, [true, 0, [0, 0, 13]], 'tapped on the pad it leaves nothing');
  check(c.second[0] > 5 && c.second[1][2] === 11, 'a second finger: a stroke well begun stays', c.second);
  is(c.early, [0, [0, 0, 9]], 'one just begun is none');
  is([c.call, c.shut], [[true, 17, true, null], [false, true, 17, false]], 'a phone call, or pinched shut: what was put there stays');
  is(c.penLost, [false, true, 0, false], 'without the pen one goes on reading');
  is(c.knocked, [false, true, null, 0, true, false], 'the book knocked away in the middle of a stroke');
  check(c.quiet === 0 && c.loud > 0.01 && c.hush === 0, 'heard only while it writes', [c.quiet, c.loud, c.hush]);
  check(c.swell[0][2] === 49 && c.swell[1][3] <= 18 && !c.leap.lost.length && c.leap.leap < 0.12, 'and all of it in the swell', [c.swell, c.leap]);
  is([d.scribbled, d.space, d.arrows, d.up], [[true, 1], [0, 0, d.first + 4], [0, 1, 17], [0, 0, 17]], 'PC: the mouse scribbles in the pad, Space and arrows move the pen');
  is([d.nothing, d.drawing, d.drew, d.back], [[true, [0, 0, 17], false], [true, false], true, [false, [0, 0, 17]]], 'PC: other keys do nothing, Tab switches modes');
  is([d.still, d.penless], [[true, true, true], [false, [0, 0, 17]]], 'PC: nobody walks or mutes; without the pen the keys do nothing');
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
    for (const ch of 'Hello sea hello seashell') ch === ' ' ? k.swipe(30, 0) : k.scribble(G[ch]);
    k.stroke(G.h[1].map(k.on), 200, true);
  });
  await page.evaluate(() => window.paint(true)); await page.screenshot({ path: path.join(folder, 'write.png') });
  await page.evaluate(() => { const k = window.kit; window.paint(false); k.up('pen'); k.run(700); k.pairTap(450); k.run(100);
    k.stroke(Array.from({ length: 40 }, (q, i) => k.px(75 + 40 * Math.cos(i / 6.2), -20 + 40 * Math.sin(i / 6.2))), 900); k.stroke(Array.from({ length: 60 }, (q, i) => k.px(-120 + i * 4, 60 + 10 * Math.sin(i / 3))), 900); k.run(200); window.paint(true); });
  await page.screenshot({ path: path.join(folder, 'draw.png') });
}
console.log(failed ? `\n${failed} WRITING CHECKS FAILED` : '\nALL WRITING CHECKS PASSED!');
process.exit(failed ? 1 : 0);
