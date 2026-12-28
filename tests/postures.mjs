/**
 * Every place an animation takes, in every posture of the body (docs/figure-design.md): pocketing and taking out, holding
 * close, carrying and throwing; standing, looking down and up, peeking into and holding each drawer, a low thing in the other
 * hand, seated, and over the rail. Against the built ./index.html?test=1, on a clock of its own.
 * `npm run test:postures`; `-- pocket` or `-- peek` for some of them, `-- table` for all numbers.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { installClock, installKit } from './stressKit.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), table = args.includes('table'), only = args.filter((a) => a !== 'table');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

/** In the page: `postures` puts the body in one, `measure(posture, action)` tells how it went, in cm. */
function installPostures() {
  const k = window.kit, t = k.t, P = k.P, V = k.V, S = t.sceneState, L = P.figure.pose.limbs;
  const hand = P.figure.hands.all.find((h) => h.side === 1), rows = ['top drawer', 'middle drawer', 'bottom drawer'];
  const feet = () => S.playerFigure.position, world = (v) => v.clone().add(feet());
  const local = (w, limb) => w.clone().sub(feet()).sub(limb.at).applyQuaternion(limb.turn.clone().invert());
  const face = () => world(new V(0, 0.14, -0.09).applyQuaternion(L.head.turn).add(L.head.at));
  const slide = (d, out) => { const a = d.joint.anchor; d.latchEngaged = !out; d.body.setTranslation({ x: a.x - out, y: a.y, z: a.z }, true); d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); };
  const shut = () => rows.forEach((n) => slide(k.fixture(n), 0));
  const nod = (to, ms = 500) => { const from = P.pitch; k.run(ms, (u) => { P.pitch = from + (to - from) * u; }); k.run(400); };

  const postures = { level() { k.stand(0.1, 2.4, 0, 0); } };
  for (const [name, a] of [['down', -0.7], ['at the floor', -1.2], ['at its feet', -1.45], ['up', 0.9]]) postures['looking ' + name] = () => { k.stand(0.1, 2.4, 0, 0); nod(a); };
  for (const r of rows) {
    postures['peeking, ' + r] = () => { const d = k.fixture(r); k.stand(0.75, d.joint.anchor.z, k.S, -0.2); slide(d, 0.35); k.run(100); nod(-1.15); };
    postures['holding, ' + r] = () => {
      const d = k.fixture(r); let hit = null; k.stand(0.62, d.joint.anchor.z, k.S, -0.75);
      for (const a of [-0.75, -1.1]) { P.pitch = a; k.run(30); for (let y = -0.95; y < 0.95 && !hit; y += 0.03) for (let x = -0.3; x < 0.3 && !hit; x += 0.1) { const q = t.pickProp(x, y); if (q && q.prop === d) hit = q; } if (hit) break; }
      if (!hit) throw new Error('no drawer to hold'); t.grabProp(hit, 'touch', -1); k.run(700);
    };
  }
  postures['a low bucket in the other hand'] = () => { k.stand(0.1, 2.4, 0, -0.95); k.give('bucket', -1, 1.2); k.run(500); };
  postures['seated'] = () => { k.takeChair(0.8, 1.3, Math.PI); k.seat(); k.drop(); P.pitch = 0; k.run(300); };
  postures['seated, looking down'] = () => { postures.seated(); nod(-1); };
  for (const [name, x, z, yaw] of [['amidships', 3.43, 1, k.S], ['at the stern', 0, 10.5, Math.PI], ['at the bow', 2.2, -9, k.S + 0.3]]) postures['over the rail ' + name] = () => { k.stand(x, z, yaw, -0.2); nod(-1.3, 700); };

  function clear() {
    k.drop(); if (t.getPockets()[1]) { t.retrievePocket(1, 'touch'); k.run(700); k.drop(); }
    if (P.sit.phase) { k.stick(0, -1); k.run(1200); k.stick(0, 0); k.run(500); }
    ['wrench', 'compass', 'mug', 'bucket', 'chair'].forEach((n) => t.respawnProp(k.prop(n))); shut();
  }
  /** Watches the hand for `ms`: nearest the face, frames in the trunk, longest move in a frame, longest arm, and the thing in its hand. */
  function watchHand(ms, on, each) {
    const o = { face: 9, trunk: 0, leap: 0, arm: 0, off: 0 }; let was = null;
    k.run(ms, () => {
      if (!on()) return;
      const at = world(hand.at), q = local(at, L.chest), hip = local(at, L.pelvis);
      o.face = Math.min(o.face, at.distanceTo(face())); o.arm = Math.max(o.arm, hand.at.distanceTo(hand.shoulder));
      if (Math.abs(q.x) < 0.16 && Math.abs(q.z) < 0.09 && q.y > 0 && q.y < 0.4 || Math.abs(hip.x) < 0.13 && Math.abs(hip.z) < 0.09 && Math.abs(hip.y) < 0.1) o.trunk++;
      if (was) o.leap = Math.max(o.leap, at.distanceTo(was)); was = at; if (each) each(o);
    });
    return o;
  }
  const anim = () => t.getPocketAnims()['1'], grip = (h, n) => k.prop(n).group.localToWorld(h.local.clone());
  const actions = {
    pocket() {
      const h = k.give('wrench', 1, 0.45); let last = null; k.run(300); t.pocketHeld(h);
      const o = watchHand(900, anim, () => { last = grip(h, 'wrench'); });
      if (!last || k.pocket('wrench') !== 1) return { refused: true };
      return { ...o, hip: local(last, L.pelvis).toArray() };
    },
    'take out'() {
      const h = k.give('wrench', 1, 0.45); k.run(300); t.pocketHeld(h); k.run(900);
      if (k.pocket('wrench') !== 1) return { refused: true };
      let first = null; const out = t.retrievePocket(1, 'touch');
      const o = watchHand(900, () => true, () => { first = first || local(grip(out, 'wrench'), L.pelvis).toArray(); });
      return { ...o, hip: first, lost: !k.held('wrench') };
    },
    'hold close'() {
      k.give('compass', 1); k.pinch(120, 300); k.run(900);
      const o = watchHand(200, () => true); return { ...o, thing: t.heldPoint(k.prop('compass'), new V(), new V()).distanceTo(face()), lost: !k.held('compass') };
    },
    carry() {
      const h = k.give('mug', 1, 0.62); k.run(600); const o = watchHand(200, () => true);
      return { ...o, thing: t.heldPoint(k.prop('mug'), new V(), new V()).distanceTo(face()), off: hand.at.distanceTo(hand.grip || hand.at), lost: !k.held('mug') };
    },
    throw() {
      k.give('mug', 1, 0.62); k.run(300); k.pinch(110, 250, true); k.pinch(-190, 120); return { ...watchHand(700, () => true), lost: false };
    },
  };
  window.postures = Object.keys(postures); window.actions = Object.keys(actions);
  window.measure = (posture, action) => { try { clear(); postures[posture](); return actions[action](); } catch (e) { return { error: e.message }; } };
}

async function boot() {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 }, hasTouch: true });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(installClock);
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady());
  await page.evaluate(() => window.__littleTugTest.startPlay(false));
  await page.evaluate(() => window.testClock.start());
  await page.evaluate(installKit); await page.evaluate(installPostures);
  return page;
}

/** In cm; `LEAP` times what it is standing level. */
const LIMITS = { hip: 6, face: 15, trunk: 2, leap: 1.6 };
let failed = 0;
try {
  const pages = await Promise.all([boot(), boot(), boot()]);
  const { postures, actions } = await pages[0].evaluate(() => ({ postures: window.postures, actions: window.actions }));
  const jobs = actions.flatMap((a) => postures.map((p) => [p, a])).filter(([p, a]) => p === 'level' || !only.length || only.some((o) => p.includes(o) || a === o));
  const found = {}; let next = 0;
  await Promise.all(pages.map(async (page) => { while (next < jobs.length) { const [p, a] = jobs[next++]; found[a + '/' + p] = await page.evaluate(([x, y]) => window.measure(x, y), [p, a]); } }));
  for (const [p, a] of jobs) {
    const r = found[a + '/' + p], ref = found[a + '/level'], cm = (v) => Math.round(v * 100), bad = [];
    if (r.error) bad.push(r.error); else if (r.refused) bad.push('it did not go in'); else {
      if (r.lost) bad.push('lost from the hand');
      const off = r.hip && ref.hip ? Math.hypot(...r.hip.map((v, i) => v - ref.hip[i])) : 0;
      if (cm(off) > LIMITS.hip) bad.push(`pocket ${cm(off)} cm off the hip (${r.hip.map((v, i) => cm(v - ref.hip[i]))})`);
      if (cm(Math.min(r.face, r.thing || 9)) < LIMITS.face) bad.push(`${cm(Math.min(r.face, r.thing || 9))} cm from the face`);
      if (r.trunk > LIMITS.trunk) bad.push(`hand in the trunk for ${r.trunk} frames`);
      if (r.leap > Math.max(0.05, ref.leap * LIMITS.leap)) bad.push(`hand leaps ${cm(r.leap)} cm in a frame, ${cm(ref.leap)} standing`);
      if (table) console.log(`       hip ${cm(off)} face ${cm(r.face)} thing ${cm(r.thing || 0)} trunk ${r.trunk} leap ${cm(r.leap)} arm ${cm(r.arm)} off ${cm(r.off)}`);
    }
    if (bad.length) failed++;
    console.log(`[${bad.length ? 'FAIL' : 'PASS'}] ${a}: ${p}${bad.length ? ': ' + bad.join('; ') : ''}`);
  }
  if (errors.length) { failed++; console.log('[FAIL] errors: ' + errors.slice(0, 3)); }
} finally { await browser.close(); }
console.log(failed ? `${failed} FAILED` : 'ALL POSTURE CHECKS PASSED');
process.exit(failed ? 1 : 0);
