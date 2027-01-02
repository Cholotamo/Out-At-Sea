/**
 * The pinch recorder (?pinches=1): absent without it; says of each pinch whether it paid the rope out and, if not, the reason, for every reason a finger can
 * bring about; MISSED marks the last one, also when none was seen; COPY gives all of it, with the touches; the game does the same with it as without;
 * against the built ./index.html?test=1. `SHOTS=<folder>` also saves a picture there.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [], phone = { viewport: { width: 415, height: 800 }, mode: 'touch', errors };
try {
  const open = async (query) => { const { page } = await openGame(browser, { ...phone, query, draw: !!process.env.SHOTS }); await page.evaluate(installKit); await page.evaluate(setUp); return page; };
  const [page, plain] = await Promise.all([open('&pinches=1'), open('')]);
  /** Four pushes and a pull, and where that leaves the rope. */
  const same = () => { const k = window.kit, h = window.haul; h.deck(); for (let i = 0; i < 4; i++) { k.pinch(-120, 350); k.run(900); } k.pinch(150, 400); k.run(900); return h.who() + h.segs.map((s) => s.group.position.toArray().map((v) => v.toFixed(3))).join(' '); };
  const [a, b] = await Promise.all([page.evaluate(same), plain.evaluate(same)]);
  assert.equal(a, b, 'the game does the same with it');
  assert.equal(await plain.evaluate(() => document.querySelectorAll('#pinchRecorder').length + String(window.__littleTugTest.getHands?.()?.payOut?.notes ?? '')), '0', 'absent in normal play');

  const out = await page.evaluate(() => {
    const k = window.kit, { t, P, segs, frame, drop, deck, look, take, put, who } = window.haul, out = {}, line = document.querySelector('#pinchRecorder p'), q = Math.SQRT1_2, H = innerHeight, W = innerWidth;
    const button = (n) => [...document.querySelectorAll('#pinchRecorder button')].find((b) => b.textContent === n).click();
    const say = (name, f) => { line.textContent = '-'; f(); k.run(900); out[name] = line.textContent.replace(/^#\d+ /, '') + ' | ' + who(); };
    const two = (from, to, ms = 300) => { k.down('a', ...from[0]); k.down('b', ...from[1]); k.run(ms, (u) => { ['a', 'b'].forEach((n, i) => k.move(n, from[i][0] + (to[i][0] - from[i][0]) * u, from[i][1] + (to[i][1] - from[i][1]) * u)); }); k.up('a'); k.up('b'); };
    const pinch = (px = 120) => k.pinch(-px, 300);
    deck(); say('took', pinch); say('push', pinch); say('partly', () => pinch(40));
    deck(); pinch(); k.run(700); pinch(); k.run(150); say('early', () => k.pinch(-60, 60));
    deck(); pinch(); k.run(900); say('few', () => pinch(14)); say('drag', () => two([[150, 200], [250, 200]], [[160, 320], [230, 320]]));
    const r = document.getElementById('joystickZone').getBoundingClientRect(); say('stick', () => two([[r.left + r.width / 2, r.top + 20], [300, 200]], [[r.left + r.width / 2 + 40, r.top - 20], [220, 300]]));
    say('spread', () => k.pinch(40, 300)); say('walking', () => { k.stick(0, 1); k.run(600); k.down('look', 300, 200); k.run(300, (u) => k.move('look', 300 - 60 * u, 200 + 100 * u)); k.up('look'); k.stick(0, 0); });
    deck(); const w = k.prop('wrench'), p = t.eyePos().addScaledVector(t.lookDir(), 0.5); w.body.setTranslation(p, true); t.grabProp({ prop: w, point: p, dist: 0.5 }, 'touch', -1); frame(20); say('the other', pinch); t.setActiveHand(1); frame(20); say('busy', pinch); t.releaseGrab(false, t.holdForProp(w));
    deck(); for (let i = 0; i < 4; i++) { pinch(); k.run(900); } say('end', pinch);
    deck(); drop(); segs.forEach((s, j) => put(j, 0, 1.76, 9.4 - 0.58 * j, { x: q, y: 0, z: 0, w: q })); Object.assign(P, { x: 0, z: 8.8, yaw: Math.PI, pitch: -0.5 }); frame(3); look(Math.PI, -0.9, 20); take(0, 1); look(Math.PI * 1.5, -0.3, 30); frame(40); say('across', pinch);
    deck(); look(Math.PI, 0.2); say('thrown', () => { k.pinch(150, 300, true); k.pinch(-140, 90); });
    button('MISSED'); out.marked = line.textContent; k.run(9000); button('MISSED'); out.none = line.textContent;
    let all = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (s) => { all = s; return Promise.resolve(); } }, configurable: true }); button('COPY'); out.all = all;
    return out;
  });
  const { all, ...says } = out; console.log(says); console.log(all.split('\n\n').slice(0, 3).join('\n\n'), '\n', all.length, 'characters');
  const is = { took: /^YES the arm was straight already/, push: /^YES the next hand pushed, arm straight, free hand/, partly: /^YES .*not all the way: \d\d%/, early: /^NO too early/, few: /^NO the fingers came only 14 px/, drag: /^NO taken for dragging/,
    stick: /^NO one finger came down on the joystick/, spread: /^- /, walking: /^- /, 'the other': /^NO it went to your left hand, which holds wrench; the rope is in the other/,
    busy: /^NO your other hand is not free/, end: /^NO that was the end/, across: /^NO the rope lies across/, thrown: /^NO taken for a throw/, marked: /MISSED/, none: /no pinch seen.*MISSED/ };
  for (const [n, r] of Object.entries(is)) assert.match(says[n], r, n);
  assert.match(all, /^PINCHES v\d/); assert.ok(/marked missed 2/.test(all) && /raw \+0/.test(all) && /paying out: .*changes/.test(all), 'all of it in the text');
  if (process.env.SHOTS) { await page.evaluate(() => { window.haul.deck(); window.kit.pinch(-120, 300); window.kit.run(1000); window.game.drawing = true; window.testClock.frame(); }); await page.screenshot({ path: path.join(process.env.SHOTS, 'recorder.png') }); }
  assert.deepEqual(errors, []);
  console.log('recorder: PASS');
} finally { await browser.close(); }
