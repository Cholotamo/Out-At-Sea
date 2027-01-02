/**
 * The knot recorder (?knots=1): absent without it; says for each reason why the rope end in hand does not tie, marks the place on the screen with the dot in the ring only when
 * aimed there; MISSED gives the reason that lasted; COPY gives all of it; the game does the same with it as without; against the built ./index.html?test=1.
 * SHOTS=<folder> takes pictures too.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [], shots = process.env.SHOTS;
try {
  const open = async (query) => { const { page } = await openGame(browser, { viewport: { width: 956, height: 440 }, mode: 'touch', errors, query, draw: !!shots }); await page.evaluate(installKit); await page.evaluate(setUp);
    await page.evaluate(() => {
      const { t, P, segs, drop, look, frame } = window.haul, k = window.kit, places = t.tyingPlaces, post = places[3], V = k.V;
      const spot = (p) => (p.prop ? new V(0, 0.46, 0).applyQuaternion(p.prop.body.rotation()).add(p.prop.body.translation()) : new V().copy(p.at));
      const aim = (p) => { const at = spot(p), e = p.prop ? t.eyePos() : k.eyes(); return [Math.atan2(-(at.x - e.x), -(at.z - e.z)), Math.atan2(at.y - e.y, Math.hypot(at.x - e.x, at.z - e.z))]; };
      const at = (p, n = 90, aside = 0) => { const go = () => { const a = aim(p); return [a[0] + aside, a[1]]; }; look(...go(), 20); frame(n, () => { [P.yaw, P.pitch] = go(); }); };
      const pail = places.find((p) => p.prop).prop;
      const reset = (d = 0.9) => { k.cancelAll(); drop(); t.respawnProp(segs[0]); pail.body.setTranslation({ x: 0, y: 1.95, z: 0 }, true); frame(40); k.stand(post.at.x, post.at.z - Math.sign(post.at.z) * d, post.at.z > 0 ? Math.PI : 0, -0.2); };
      window.knots = { t, P, segs, drop, look, frame, k, places, post, at, reset, V };
    }); return page; };
  const [page, plain] = await Promise.all([open('&knots=1'), open('')]);
  const same = () => { const { k, segs, at, post, reset, frame, drop } = window.knots; reset(); k.give(segs[0], 1, 0.6); frame(20); at(post, 40); const tied = !!post.tied; drop(); frame(30); return tied + segs.map((s) => s.group.position.toArray().map((v) => v.toFixed(3))).join(' '); };
  const [a, b] = await Promise.all([page.evaluate(same), plain.evaluate(same)]);
  assert.equal(a, b, 'the game does the same with it'); assert.match(a, /^true/);
  assert.equal(await plain.evaluate(() => document.querySelectorAll('#recorders, .knotMark').length), 0, 'absent in normal play');

  const out = await page.evaluate(() => {
    const { t, P, segs, drop, look, frame, k, places, post, at, reset, V } = window.knots, out = {}, line = document.querySelector('#knotRecorder p'), ring = document.getElementById('knotRing'), dot = document.getElementById('knotDot');
    const button = (n) => [...document.querySelectorAll('#knotRecorder button')].find((b) => b.textContent === n).click();
    const marked = () => (ring.hidden ? 'none' : (Math.hypot(parseFloat(dot.style.left) - parseFloat(ring.style.left), parseFloat(dot.style.top) - parseFloat(ring.style.top)) < parseFloat(ring.style.width) / 2 ? 'in' : 'out') + ' ' + ring.className.replace('knotMark', '').trim());
    const say = (name) => { out[name] = line.textContent + ' | ' + marked(); };
    reset(); say('nothing'); k.give(segs[3], 1, 0.6); frame(20); at(post, 20); say('middle');
    reset(); k.give(segs[0], 1, 0.6); frame(20); at(post, 30, 0.7); say('aside'); button('MISSED'); out.missedOff = line.textContent; k.run(5500);
    at(post); say('tied'); k.pinch(20, 200); say('pulled'); k.run(1500);
    drop(); frame(30); k.give(segs[9], 1, 0.6); frame(10); at(post, 30); say('full');
    reset(2.4); k.give(segs[0], 1, 0.6); frame(20); at(post, 30); say('far');
    // Taken up with the place before it.
    reset(); at(post, 5); k.give(segs[0], 1, 0.6); at(post, 30); say('picked');
    reset(); k.give(segs[0], 1, 0.6); k.pinch(160, 400); frame(40); at(post, 30); say('leads');
    reset(); k.give(segs[0], 1, 0.35); frame(20); at(post, 30); say('close');
    // Something in the way: the end is held back.
    reset(); k.give(segs[0], 1, 0.6); frame(20); const crate = k.prop('crate') || t.props.find((p) => /crate/.test(p.name)), c = new V().copy(post.at); c.z -= Math.sign(post.at.z) * 0.15; c.y += 0.15;
    const stay = () => { crate.body.setTranslation(c, true); crate.body.setLinvel({ x: 0, y: 0, z: 0 }, true); crate.body.setAngvel({ x: 0, y: 0, z: 0 }, true); };
    at(post, 5); for (let i = 0; i < 90 && !post.tied; i++) { stay(); at(post, 1); } say('stuck'); button('MISSED'); out.missedStuck = line.textContent; t.respawnProp(crate);
    let all = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (s) => { all = s; return Promise.resolve(); } }, configurable: true }); button('COPY'); out.all = all; void places; void P; void look; return out;
  });
  const { all, ...says } = out; console.log(says); console.log(all.slice(0, 2600));
  if (shots) for (const [n, d] of [['aside', 0.7], ['edge', 0.3], ['picked', 0], ['tied', 0]]) { await page.evaluate(([n, d]) => { const { k, segs, at, post, reset, frame } = window.knots; k.run(5500); reset(); if (n === 'picked') at(post, 5); k.give(segs[0], 1, 0.6); if (n !== 'picked') frame(20); at(post, 60, d); window.game.drawing = true; window.testClock.frame(); }, [n, d]); await page.screenshot({ path: `${shots}/knots ${n}.png` }); await page.evaluate(() => { window.game.drawing = false; }); }
  const is = { nothing: /^No rope in hand \| none/, middle: /^only an end ties, and this is piece 4 from the end/, aside: /past it; it takes less than .* \| out $/, missedOff: /^MISSED 1\. .*never aimed there/, tied: /: tied \| /, pulled: /has undone \d+%/, full: /a knot on it already/,
    far: /too far away, \d/, picked: /right beside it: aim away.* \| in no/, leads: /goes along with the rope/, close: /right in at your body/, stuck: /(on its way.*no nearer|only just).*touches .*crate/, missedStuck: /^MISSED 2\. .*crate/ };
  for (const [n, r] of Object.entries(is)) assert.match(says[n], r, n);
  assert.match(all, /^KNOTS v\d/); assert.ok(/\[MISSED 1\]/.test(all) && /\[MISSED 2\]/.test(all) && /bucket handle -?\d/.test(all) && /eyes \d/.test(all), 'all of it in the text');
  assert.deepEqual(errors, []); console.log('knots: PASS');
} finally { await browser.close(); }
