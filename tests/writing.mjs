/**
 * Writing in the notebook (docs/book-design.md), against the built ./index.html?test=1: pen and book out of the drawer,
 * letters drawn with a finger, the strokes that are no letters, moving the pen, full pages, interruptions, the figure's
 * hand on the pen, and typing on a keyboard. `-v` prints what was found.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { installClock } from './kit.js';
import { installKit } from './stressKit.js';
import { DRAWINGS, recognise } from '../src/interaction/letters.js';

// Written by hand, a little crooked, and not taken from the game's own shapes as `k.write` is: a shape under a wrong name shows here.
const BY_HAND = {
  A: [[[45, 3], [30, 50], [8, 96]], [[45, 3], [62, 48], [84, 99]], [[22, 63], [70, 60]]], C: [[[78, 18], [55, 4], [28, 12], [10, 38], [12, 68], [32, 92], [58, 96], [80, 82]]],
  E: [[[10, 2], [12, 97]], [[10, 3], [66, 1]], [[12, 50], [55, 47]], [[12, 97], [68, 95]]], F: [[[12, 4], [10, 99]], [[12, 4], [68, 2]], [[11, 46], [56, 45]]],
  H: [[[8, 3], [10, 97]], [[72, 1], [70, 98]], [[9, 52], [71, 48]]], K: [[[10, 2], [11, 98]], [[68, 4], [12, 52], [72, 97]]], L: [[[12, 2], [11, 96], [66, 98]]],
  M: [[[6, 97], [14, 3], [46, 58], [80, 2], [90, 98]]], N: [[[9, 98], [10, 3], [70, 96], [72, 2]]], O: [[[45, 3], [15, 18], [5, 50], [18, 85], [48, 98], [78, 80], [88, 48], [74, 14], [45, 3]]],
  S: [[[72, 14], [48, 2], [18, 14], [20, 38], [48, 50], [74, 64], [72, 88], [44, 98], [12, 86]]], T: [[[4, 3], [82, 5]], [[43, 4], [45, 98]]], U: [[[8, 2], [9, 66], [28, 94], [54, 94], [72, 68], [74, 3]]],
  V: [[[6, 3], [40, 97], [76, 2]]], W: [[[3, 3], [24, 96], [46, 34], [68, 97], [92, 2]]], X: [[[8, 3], [72, 97]], [[73, 2], [6, 98]]], Z: [[[8, 4], [74, 3], [7, 96], [77, 97]]],
};
/** As a finger draws it: points close together, on a screen 415 high. */
const drawn = (strokes) => strokes.map((s) => s.flatMap((p, i) => (i ? [1, 2, 3, 4, 5].map((k) => [s[i - 1][0] + (p[0] - s[i - 1][0]) * k / 5, s[i - 1][1] + (p[1] - s[i - 1][1]) * k / 5]) : [p])).map(([x, y]) => [300 + x * 1.6, 120 + y * 1.6]));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let failed = 0;
function check(ok, what, r) { if (!ok) failed++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${what}${ok ? '' : ' ' + JSON.stringify(r)}`); }

async function boot(hasTouch = true) {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 }, hasTouch });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(installClock);
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  await page.evaluate(() => window.__littleTugTest.startPlay(false));
  await page.waitForFunction(() => window.__littleTugTest.getAudioState().continuousBuffersReady, null, { timeout: 25000 });
  await page.evaluate(() => window.testClock.start());
  await page.evaluate(installKit);
  await page.evaluate((drawings) => {
    const k = window.kit, t = k.t, W = k.W, H = k.H;
    k.book = t.notebook; k.pen = t.pen; k.off = 0; k.words = 0;
    const L = k.P.figure.pose.limbs;
    /** How far the hand that holds the pen is from it. */
    k.handOff = () => { const h = k.P.figure.hands.all.find((q) => q.side === k.pen.side), g = L[(h.side > 0 ? 'right' : 'left') + ' forearm'];
      const tip = new k.V(0, -0.34, 0).applyQuaternion(g.turn).add(g.at); return tip.distanceTo(h.grip); };
    k.px = (x, y) => [(x / t.sceneState.rt.width + 0.5) * W, (y / 240 + 0.5) * H];
    /** One stroke through these points, in screen px, over `ms`. */
    k.stroke = (pts, ms = 120, keep) => { k.down('pen', ...pts[0]); k.run(ms, (u) => {
      const at = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(at)), f = at - i;
      k.move('pen', ...[0, 1].map((j) => pts[i][j] + (pts[i + 1][j] - pts[i][j]) * f)); }); if (!keep) k.up('pen'); };
    k.letter = (ch, wait = 560, x = 380, y = 110, h = 150) => { const d = drawings.find((q) => q[0] === (ch === '!' || ch === '?' ? ch + '_' : ch.toUpperCase()));
      d.slice(1).forEach((s) => { k.stroke(s.map((p) => [x + p[0] * h, y + p[1] * h]), 330); k.run(60); });
      if (d[0][1]) { k.stroke([[x + 0.35 * h, y + 1.25 * h], [x + 0.36 * h, y + 1.27 * h]], 30); }
      k.run(wait); k.off = Math.max(k.off, k.handOff()); };
    k.along = (by, ms = 150) => { k.stroke([[450 - by / 2, 200], [450 + by / 2, 196]], ms); k.run(380); };
    k.lineUp = () => { k.stroke([[450, 300], [455, 180]], 120); k.run(380); };
    k.enter = () => { k.stroke([[480, 120], [480, 230], [380, 232]], 200); k.run(100); };
    k.comma = () => { k.stroke([[450, 200], [442, 220]], 60); k.run(560); };
    k.write = (s) => { for (const c of s) c === ' ' ? k.along(200) : c === ',' ? k.comma() : k.letter(c); };
    k.text = () => k.book.pages.slice(2 * k.book.spread, 2 * k.book.spread + 2);
    k.clear = (a = '', b = '') => { k.book.pages[2 * k.book.spread] = a; k.book.pages[2 * k.book.spread + 1] = b; k.pen.page = 2 * k.book.spread; k.pen.at = a.length; k.pen.rev++; k.run(50); };
    k.drag = (dx, dy) => { k.down('a', 420, 200); k.down('b', 500, 200); k.run(300, (u) => { k.move('a', 420 + dx * u, 200 + dy * u); k.move('b', 500 + dx * u, 200 + dy * u); }); k.up('a'); k.up('b'); k.run(120); };
    /** Pen in the hand `side`, book in the other, open. */
    k.sitToWrite = (side = 1) => { k.drop(); k.give('pen', side); k.give('notebook', -side); k.pinch(120, 300); k.run(900); return k.book.reading; };
  }, DRAWINGS);
  return page;
}

try {
  const pages = await Promise.all([boot(), boot(), boot(), boot(false)]);
  const jobs = [
    /* ----- Out of the drawer, and a few words ----- */
    pages[0].evaluate(() => {
      const k = window.kit, t = k.t, o = {}, P = k.P;
      const d = k.fixture('middle drawer'), j = d.joint.anchor;
      const lookAt = (a) => { for (let i = 0; i < 3; i++) { const e = k.eyes(); k.look(Math.atan2(-(a.x - e.x), -(a.z - e.z)), Math.atan2(a.y - e.y, Math.hypot(a.x - e.x, a.z - e.z)), 300); k.run(450); } };
      // Pulled open, with what is in it.
      k.stand(0.6, j.z, -Math.PI / 2, -0.4); lookAt(new k.V(d.body.translation().x, j.y + 0.06, j.z)); k.doubleTap(d); k.run(300); o.took = !!t.holdForProp(d);
      t.setHeldDepthTarget(0.3); k.run(1300); o.open = t.jointAngle(d); k.drop(); k.run(300);
      const reach = (n) => { lookAt(k.at(n));
        const at = k.spot(k.prop(n)); const ok = k.doubleTap(k.prop(n)); k.run(700); return [ok, k.held(n), at]; };
      t.setActiveHand(1); o.pen = reach('pen'); k.look(P.yaw, -0.5, 200); k.hand(-1); k.run(200); o.book = reach('notebook');
      k.look(P.yaw, -0.2, 200); o.both = [k.held('pen'), k.held('notebook'), t.getActiveHand()];
      k.watch('pen', 'notebook'); k.pinch(200, 400); k.run(900); o.reading = k.book.reading; o.up = k.pen.up;
      k.write('the quick brown fox'); o.words = k.text(); o.off = k.off; Object.assign(o, k.report());
      k.pinch(-120, 250); k.run(700); o.after = [k.book.reading, k.pen.up, k.held('pen'), k.toEye('pen')];
      return o;
    }),
    /* ----- What is no letter; moving the pen; the other hand ----- */
    pages[1].evaluate(() => {
      const k = window.kit, t = k.t, b = k.book, pen = k.pen, o = {};
      k.stand(0.1, 2.4, 0, 0); o.reading = k.sitToWrite(-1);
      k.write('jumps over 42'); o.over = k.text()[0];
      k.along(-200); k.along(-160, 700); k.along(-500, 200); o.back = k.text()[0];
      k.clear('so'); k.along(200); k.along(200); o.stop = k.text()[0];
      k.clear('a'); k.enter(); o.enter = k.text()[0];
      k.clear(); k.lineUp(); o.roof = pen.capital; k.letter('B'); k.letter('E'); k.lineUp(); k.lineUp(); k.letter('S'); o.capital = k.text()[0];
      k.clear(); k.pairTap(450); k.run(100); o.locked = pen.caps; k.letter('H'); k.lineUp(); k.letter('O'); k.letter('Y'); k.pairTap(450); k.letter('K'); o.caps = [k.text()[0], pen.caps];
      k.clear('don'); k.comma(); k.letter('T'); k.comma(); k.along(200); o.tick = k.text()[0];
      k.clear('so'); k.letter('?'); k.letter('!'); o.marks = k.text()[0];
      // A swipe straight after a letter, and the next letter begun well away.
      k.clear(); k.letter('A', 80); k.stroke([[380, 200], [640, 200]]); k.run(600); k.letter('L', 60, 200); k.letter('O', 560, 560); o.quick = k.text()[0];
      // By two fingers and by a tap.
      k.clear('one two three', 'four'); k.drag(-13 * 5 - 3, 0); o.dragged = [pen.page, pen.at]; k.letter('X'); o.inserted = k.text()[0];
      k.drag(13 * 9 + 3, 0); o.over2 = [pen.page, pen.at];
      k.clear('ab\ncd\nef'); k.drag(0, -33); o.line = pen.at; o.pinched = b.reading;
      k.clear('ab', 'four five'); { const [x, y] = k.px(9 + 1, -106 + 9 + 4); k.tap({ x, y }); } k.run(50); o.tap = [pen.page, pen.at]; o.tapText = k.text();
      // Drawing on the corner turns the page; the pen gets out of the way, then goes to where the writing there ends.
      b.pages[2] = 'left'; b.pages[3] = 'right'; const was = k.text().join('|'); const [cx, cy] = k.px(130, 88);
      k.stroke([[cx, cy], [cx - 250, cy - 20]], 250); k.run(100); o.aside = pen.point.x; k.run(700); o.turned = [b.spread, pen.page, pen.at, b.pages[0] + '|' + b.pages[1] === was];
      o.off = k.off; return o;
    }),
    /* ----- Full pages, interruptions ----- */
    pages[2].evaluate(() => {
      const k = window.kit, t = k.t, b = k.book, pen = k.pen, o = {};
      k.stand(0.1, 2.4, 0, 0); k.drop(); k.give('notebook', 1); k.pinch(120, 300); k.run(900);
      k.letter('A'); k.pairTap(450); k.run(300); o.none = [b.reading, k.text().join('|'), pen.up]; k.pinch(-120, 250); k.run(500);
      k.sitToWrite();
      const lines = 'word\n'.repeat(18);
      k.clear(lines + 'the last line is all of b'); k.letter('U'); k.letter('T'); k.letter('T'); k.letter('T'); o.on = [...k.text(), pen.page]; for (let i = 0; i < 6; i++) k.along(-200); o.backOver = [pen.page, k.text()[0].slice(-14), k.text()[1]];
      k.clear(lines + 'end', 'taken'); k.enter(); o.enterFull = [k.text()[0].length, k.text()[1], pen.page];
      k.clear('x', lines + 'end'); pen.page = 1; pen.at = b.pages[1].length; k.enter(); o.stops = [k.text()[1].length, pen.page];
      k.clear(); b.pages[0] = 'w'.repeat(40); pen.at = 40; pen.rev++; k.run(50); k.letter('O'); o.unbroken = k.text()[0].length;
      // A second finger: what was being drawn is nothing, the letter before it is typed.
      k.clear(); k.letter('N', 60); k.stroke([[560, 120], [560, 200]], 80, true); k.down('two', 300, 200); k.run(100); k.up('two'); k.up('pen'); k.run(700); o.second = k.text()[0];
      k.clear(); k.letter('M', 60); k.pinch(-120, 250); k.run(700); o.shut = [b.reading, k.text()[0]];
      // A phone call half way through a letter.
      k.pinch(120, 300); k.run(900); k.clear('ok'); k.stroke([[400, 100], [400, 200]], 80, true); k.cancelAll(); k.run(700); o.call = [k.text()[0], pen.strokes.length, b.reading];
      // The pen gone from the hand; the book knocked away in the middle of a letter.
      k.watch('notebook'); t.releaseGrab(false, t.holdForProp(pen.prop)); k.run(600); o.penLost = [k.held('pen'), b.reading, pen.up]; k.stroke([[400, 100], [400, 260]]); k.run(500); o.penless = k.text()[0]; k.report();
      k.sitToWrite(); k.clear('ok'); k.stroke([[400, 100], [400, 200]], 80, true); t.releaseGrab(true, t.holdForProp(b.prop)); k.run(700); o.knocked = [b.reading, b.pages[0], pen.strokes.length, pen.up, k.held('pen')]; k.up('pen'); k.run(100);
      // In the swell, and heard only while it writes.
      t.setSeaCalm(false); k.drop(); t.respawnProp(b.prop); k.stand(0.1, 2.4, 0.7, -0.3); k.sitToWrite(); k.clear();
      const voice = () => (t.getAudioState().continuous.voices.write || {}).currentGain || 0; o.quiet = voice(); k.stroke([[400, 100], [400, 280]], 200, true); o.loud = voice(); k.up('pen'); k.run(900); o.hush = voice();
      k.clear(); k.watch('pen', 'notebook'); k.write('swell'); o.swell = k.text()[0]; o.leap = k.report(); o.off = k.off; return o;
    }),
    /* ----- A keyboard ----- */
    (async () => {
      const page = pages[3];
      await page.evaluate(() => { const k = window.kit; document.body.classList.remove('touch'); k.stand(0.1, 2.4, 0, 0); k.sitToWrite();
        k.key = (key, more) => { window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })); k.run(20); window.dispatchEvent(new KeyboardEvent('keyup', { key })); }; });
      return page.evaluate(() => {
        const k = window.kit, t = k.t, b = k.book, pen = k.pen, o = {}, P = k.P, z = P.z;
        o.reading = b.reading; const muted = JSON.stringify(t.getAudioState().muted);
        for (const c of "Am I? Yes, 'tis me!  Ok") k.key(c);
        o.typed = b.pages[0]; k.key('Enter'); k.key('w'); k.key('Backspace'); k.key('m'); k.key('Shift'); k.key('Tab'); k.key('F5'); k.key('#'); k.key('a', { ctrlKey: true }); o.more = b.pages[0];
        k.key('ArrowLeft'); k.key('ArrowUp'); k.key('X'); o.up = b.pages[0].slice(0, 3); k.key('ArrowDown'); k.key('ArrowDown'); k.key('ArrowDown'); o.at = pen.at === b.pages[0].length;
        o.still = [Math.abs(P.z - z) < 0.02, JSON.stringify(t.getAudioState().muted) === muted, b.reading];
        t.releaseGrab(false, t.holdForProp(pen.prop)); k.run(400); const was = b.pages[0]; k.key('q'); k.key('Backspace'); o.penless = b.pages[0] === was;
        return o;
      });
    })()
  ];
  const [a, b, c, d] = await Promise.all(jobs);
  if (process.argv.includes('-v')) console.log(JSON.stringify([a, b, c, d], (q, x) => (typeof x === 'number' ? +x.toFixed(3) : x), 1));
  const is = (got, want, what) => check(JSON.stringify(got) === JSON.stringify(want), what, { got, want });

  check(a.pen[1] && a.book[1] && a.both[0] && a.both[1], 'pen and notebook are taken out of the drawer by finger, one in each hand', a);
  check(a.reading && a.up === 1, 'pulled in, the book opens and the pen comes to the page', a);
  is(Object.values(BY_HAND).map((s) => String(recognise(drawn(s), 415).ch).toUpperCase()).join(''), Object.keys(BY_HAND).join(''), 'letters written by hand are read as what they are');
  is(a.words, ['the quick brown fox', ''], 'words are drawn letter by letter');
  check(a.off < 0.02 && b.off < 0.02 && c.off < 0.02, "the figure's hand is on the pen all along, either hand", [a.off, b.off, c.off]);
  check(!a.lost.length && a.leap < 0.12 && !a.bad, 'nothing leaps or is lost', a);
  check(!a.after[0] && a.after[1] === 0 && a.after[2] && a.after[3] > 0.3, 'shut, the pen is back in the hand', a.after);
  check(b.reading, 'the pen may be in the left hand', b.reading);
  is(b.over, 'jumps over 42', 'numbers too');
  is(b.back, 'jumps over', 'a line to the left takes one back, however slow or long');
  is(b.stop, 'so. ', 'two spaces make a full stop');
  is(b.enter, 'a\n', 'down and left is a new line');
  is([b.roof, b.capital], [true, 'Bes'], 'a line up makes the next one a capital; twice takes it back');
  is([b.locked, b.caps], [true, ['HoYk', false]], 'two fingers tapped twice lock capitals, a line up then makes a small one');
  is(b.tick, "don't, ", 'a comma becomes an apostrophe when a letter follows');
  is(b.marks, 'so?!', 'question and exclamation mark');
  is(b.quick, 'a lo', 'a swipe straight after a letter, and a letter begun beside the last');
  is([b.dragged, b.inserted], [[0, 8], 'one two xthree'], 'two fingers move the pen along; it writes there');
  is([b.over2, b.line, b.pinched], [[1, 3], 5, true], 'over the fold, and up a line');
  is([b.tap, b.tapText], [[1, 0], ['ab', 'four five']], 'a tap puts the pen there and draws nothing');
  check(b.aside < -150, 'the pen makes way for a turning page', b.aside);
  is(b.turned, [1, 3, 5, true], 'then goes to where the writing ends; the corner is no letter');
  is(c.none, [true, '|', 0], 'no pen, no writing');
  check(c.on[2] === 1 && /of $/.test(c.on[0]) && c.on[1] === 'butttt'.slice(0, c.on[1].length), 'a full left page goes on to the right, taking the unfinished word along', c.on);
  check(c.backOver[0] === 0 && c.backOver[2] === '', 'taken back, it returns to the left', c.backOver);
  is([c.enterFull, c.stops], [[93, 'taken', 0], [93, 1]], 'with no room left the pen stops');
  is(c.unbroken, 41, 'a word longer than a line is broken, not lost');
  is(c.second, 'n', 'a second finger: the stroke is nothing, the letter before it stays');
  is(c.shut, [false, 'm'], 'pinched shut, the letter just drawn is typed');
  is(c.call, ['ok', 0, true], 'a phone call loses only the unfinished letter');
  is([c.penLost, c.penless], [[false, true, 0], 'ok'], 'without the pen one goes on reading');
  is(c.knocked, [false, 'ok', 0, 0, true], 'the book knocked away in the middle of a letter');
  check(c.quiet === 0 && c.loud > 0.01 && c.hush === 0, 'heard only while it writes', [c.quiet, c.loud, c.hush]);
  check(c.swell === 'swell' && !c.leap.lost.length && c.leap.leap < 0.12, 'and all of it in the swell', [c.swell, c.leap]);
  is([d.typed, d.more], ["Am I? Yes, 'tis me!  Ok", "Am I? Yes, 'tis me!  Ok\nm"], 'PC: typed as it is pressed; other keys and shortcuts do nothing');
  check(d.up.includes('X') && d.at, 'PC: arrows move the pen', d);
  is([d.still, d.penless], [[true, true, true], true], 'PC: nobody walks or mutes; without the pen nothing is typed');
  check(!errors.length, 'no errors', errors);
} finally { await browser.close(); }
console.log(failed ? `\n${failed} WRITING CHECKS FAILED` : '\nALL WRITING CHECKS PASSED!');
process.exit(failed ? 1 : 0);
