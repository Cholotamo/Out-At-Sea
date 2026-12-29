/**
 * Every place an animation takes, in every posture of the body (docs/player-figure.md): pocketing and taking out, a compass,
 * book, pen or lighter held close, carrying everything aboard, and throwing, with either hand; standing, looking down and up, peeking into and holding each drawer, a low thing in the other
 * hand, seated, and over the rail. And the ways between them, and two things at once: wiping, hand to hand, lighting and filling a lantern. Against the built ./index.html?test=1, on a clock of its own.
 * `npm run test:postures`; `-- pocket` or `-- peek` for some of them, `-- motion` for the ways between, `-- table` for all numbers, `-- both` for everything in both hands.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { installClock } from './kit.js';
import { installKit } from './stressKit.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), table = args.includes('table'), every = args.includes('both'), only = args.filter((a) => a !== 'table' && a !== 'both');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

/** In the page: `postures` puts the body in one, `measure(posture, action)` tells how it went, in cm. */
function installPostures() {
  const k = window.kit, t = k.t, P = k.P, V = k.V, S = t.sceneState, L = P.figure.pose.limbs;
  const HANDS = P.figure.hands.all, SIDES = HANDS.map((h) => h.side), of = (s) => HANDS.find((h) => h.side === s), rows = ['top drawer', 'middle drawer', 'bottom drawer'];
  const feet = () => S.playerFigure.position, world = (v) => v.clone().add(feet());
  const local = (w, limb) => w.clone().sub(feet()).sub(limb.at).applyQuaternion(limb.turn.clone().invert());
  let side = 1, hand = of(1), now = '';   // the hand that is tried; what a posture holds is in the other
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
      if (!hit) throw new Error('no drawer to hold'); t.grabProp(hit, 'touch', -side); k.run(700);
    };
  }
  postures['a low bucket in the other hand'] = () => { k.stand(0.1, 2.4, 0, -0.95); k.give('bucket', -side, 1.2); k.run(500); };
  postures['seated'] = () => { k.takeChair(0.8, 1.3, Math.PI); k.seat(); k.drop(); P.pitch = 0; k.run(300); };
  postures['seated, looking down'] = () => { postures.seated(); nod(-1); };
  for (const [name, x, z, yaw] of [['amidships', 3.43, 1, k.S], ['at the stern', 0, 10.5, Math.PI], ['at the bow', 2.2, -9, k.S + 0.3]]) postures['over the rail ' + name] = () => { k.stand(x, z, yaw, -0.2); nod(-1.3, 700); };

  function clear() {
    k.drop(); for (const s of SIDES) if (t.getPockets()[s]) { t.setActiveHand(s); t.retrievePocket(s, 'touch'); k.run(700); k.drop(); }
    if (P.sit.phase) { k.stick(0, -1); k.run(1200); k.stick(0, 0); k.run(500); }
    t.props.forEach((p) => p.body && t.respawnProp(p)); shut(); t.setActiveHand(side);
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
  const onSide = (v) => [v.x * side, v.y, v.z];
  const anim = () => t.getPocketAnims()[side], grip = (h, n) => k.prop(n).group.localToWorld(h.local.clone());
  /** An upper arm from the chest: to its own side, up, and back, each -1..1; and how far to that side the hand itself is. */
  function upperArm(s) {
    const n = s > 0 ? 'right ' : 'left ', from = L[n + 'upper arm'].at, to = (at) => at.clone().sub(from).normalize().applyQuaternion(L.chest.turn.clone().invert());
    const u = to(L[n + 'forearm'].at); return [u.x * s, u.y, u.z, to(of(s).at).x * s];
  }
  /** Pulled right in, from close by, or it would be put inside a table. Then the head goes slowly down and up again, and back. */
  function close(name) {
    k.give(name, side, now === 'seated, looking down' ? 0.25 : 0.45); k.pinch(120, 300); k.run(900);
    const o = watchHand(200, () => true), g = k.prop(name).group, cam = S.camera; cam.updateMatrixWorld();
    const seen = g.position.clone().applyMatrix4(cam.matrixWorldInverse), arms = name === 'notebook' && t.getHands()[-side] && k.held('pen') ? [side, -side] : [side];
    Object.assign(o, { thing: t.heldPoint(k.prop(name), new V(), new V()).distanceTo(face()), lost: !k.held(name), gap: face().distanceTo(cam.position),
      far: seen.length(), aside: seen.angleTo(new V(0, 0, -1)) * 57.3, arms: arms.map(upperArm), near: name === 'notebook' ? t.notebook.reading : true });
    if (now === 'level') {   // through all of it, slowly
      const was = {}; o.nod = []; o.elbow = 0;
      const step = () => arms.forEach((s) => { const u = upperArm(s); o.nod.push(u); if (was[s]) o.elbow = Math.max(o.elbow, Math.hypot(...[0, 1, 2].map((i) => u[i] - was[s][i]))); was[s] = u; });
      for (const to of [-1.45, 1.2, 0]) { const from = P.pitch; k.run(1500, (u) => { P.pitch = from + (to - from) * u; step(); }); }
    }
    return o;
  }
  const actions = {
    pocket() {
      const h = k.give('wrench', side, 0.45); let last = null; k.run(300); t.pocketHeld(h);
      const o = watchHand(900, anim, () => { last = grip(h, 'wrench'); });
      if (!last || k.pocket('wrench') !== side) return { refused: true };
      return { ...o, hip: onSide(local(last, L.pelvis)) };
    },
    'take out'() {
      const h = k.give('wrench', side, 0.45); k.run(300); t.pocketHeld(h); k.run(900);
      if (k.pocket('wrench') !== side) return { refused: true };
      let first = null; const out = t.retrievePocket(side, 'touch');
      const o = watchHand(900, () => true, () => { first = first || onSide(local(grip(out, 'wrench'), L.pelvis)); });
      return { ...o, hip: first, lost: !k.held('wrench') };
    },
    compass: () => close('compass'), book: () => close('notebook'), lighter: () => close('lighter'),
    writing() { if (t.getHands()[-side]) return { skip: true }; k.give('pen', -side, 0.4); return close('notebook'); },
    throw() {
      k.give('mug', side, 0.62); k.run(300); k.pinch(110, 250, true); k.pinch(-190, 120); return { ...watchHand(700, () => true), lost: false };
    },
  };
  /** Everything aboard that can be carried about, as the game lists it, so that a new thing is tried without a word here. */
  const things = t.props.filter((p) => p.kind === 'free' && p.name !== 'chair').map((p) => p.name);
  /** In that hand, `depth` in front; the crate in both, and the pillow by the piece nearest the middle. */
  function take(name, s = side, depth = 0.6) {
    const p = k.prop(name), e = t.eyePos().clone(), at = e.clone().addScaledVector(t.lookDir(), depth);
    if (p.pieces) {
      p.pieces.forEach((q) => { q.body.setTranslation({ x: at.x + q.x, y: at.y, z: at.z }, true); q.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); q.body.setLinvel({ x: 0, y: 0, z: 0 }, true); q.body.setAngvel({ x: 0, y: 0, z: 0 }, true); });
      const h = t.grabProp({ prop: p, point: at.clone(), dist: depth }, 'touch', s); k.run(400); return h;
    }
    const h = k.give(name, s, name === 'crate' ? 0.8 : depth);
    if (name === 'crate' && !t.getHands()[-s]) { const q = p.group.localToWorld(new V(-0.27 * s, 0.1, 0)); t.grabProp({ prop: p, point: q, dist: q.distanceTo(t.eyePos()) }, 'touch', -s); k.run(400); }
    return h;
  }
  for (const n of things) actions['carry the ' + n] = () => {
    if (n === 'crate' && t.getHands()[-side]) return { skip: true };   // it takes both
    take(n); k.run(500); const o = watchHand(200, () => true);
    return { ...o, thing: t.heldPoint(k.prop(n), new V(), new V()).distanceTo(face()), arms: [upperArm(side)], carried: true, off: hand.at.distanceTo(hand.grip || hand.at), lost: !k.held(n) };
  };

  /* ----- On the way from one to the other, and two things at once. Seen from the chest, so that turning and walking do not count. ----- */
  const chest = (w, limb = L.chest) => w.clone().sub(limb.at).applyQuaternion(limb.turn.clone().invert());
  let m = null, was = null;
  function look() {
    const n = HANDS.map((h) => {
      const name = h.side > 0 ? 'right ' : 'left ', fore = L[name + 'forearm'].at.clone(), at = h.at.clone(), busy = !!h.hold;
      if (busy) {
        const u = upperArm(h.side); if (u[0] < -0.45) m.across = Math.min(m.across, u[0] - u[3]); if (u[1] > 0 && u[2] > 0.15) m.behind++;
        let trunk = 0; const mid = L.head.at.clone().add(new V(0, 0.12, 0).applyQuaternion(L.head.turn));
        for (let i = 0; i <= 6; i++) {
          const w = fore.clone().lerp(at, i / 6), q = chest(w), z = chest(w, L.pelvis); m.head = Math.min(m.head, w.distanceTo(mid));
          if (Math.abs(q.x) < 0.15 && Math.abs(q.z) < 0.09 && q.y > 0 && q.y < 0.38 || Math.abs(z.x) < 0.13 && Math.abs(z.z) < 0.09 && Math.abs(z.y) < 0.1) trunk = 1;
        }
        m.trunk += trunk; m.arm = Math.max(m.arm, at.distanceTo(h.shoulder)); m.face = Math.min(m.face, world(at).distanceTo(face()));
      }
      return { hold: h.hold, fore, at, elbow: chest(fore), hand: chest(at) };
    });
    if (n[0].hold && n[1].hold && !n[0].hold.pairPartner) {
      let d = 9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) d = Math.min(d, n[0].fore.clone().lerp(n[0].at, i / 8).distanceTo(n[1].fore.clone().lerp(n[1].at, j / 8)));
      m.apart = Math.min(m.apart, d); if (d < 0.06) m.cross++;
    }
    if (was) n.forEach((h, i) => { if (h.hold && h.hold === was[i].hold) { m.elbow = Math.max(m.elbow, h.elbow.distanceTo(was[i].elbow)); m.hand = Math.max(m.hand, h.hand.distanceTo(was[i].hand)); } });
    was = n; m.frames++;
  }
  const start = () => { m = { frames: 0, across: 0, behind: 0, trunk: 0, head: 9, arm: 0, face: 9, apart: 9, cross: 0, elbow: 0, hand: 0, ok: true }; was = null; };
  const go = (ms, each) => k.run(ms, (u, i) => { if (each) each(u, i); if (m.frames || i) look(); });
  const nodTo = (to, ms) => { const from = P.pitch; go(ms, (u) => { P.pitch = from + (to - from) * u; }); };
  const near = (h, d) => { h.depth = h.depthTarget = d; };
  /** One in each hand, from where they do not touch. */
  const both = (a, b, d) => { const yaw = P.yaw; P.yaw = yaw - side * 0.35; const x = take(a, side, d); P.yaw = yaw + side * 0.35; const z = take(b, -side, d); P.yaw = yaw; k.run(500); return [x, z]; };
  const wipe = (h, spots) => { for (const [x, y] of spots) { const a = h.offsetLat, b = h.offsetVert; go(500, (u) => { h.offsetLat = a + (x * side - a) * u; h.offsetVert = b + (y - b) * u; }); } };
  const spots = { 'on deck': () => k.stand(0, 7, 0, -0.2), 'looking down': () => { k.stand(0, 7, 0, -0.2); nod(-1); }, 'looking up': () => k.stand(0, 7, 0, 0.6), seated: () => { k.takeChair(0, 7, Math.PI, 1, k.DECK); k.seat(); k.drop(); P.pitch = -0.3; k.run(300); } };
  const motions = {};
  const LEAN = { compass: 0.2, notebook: 0.2, bucket: 0.6 };
  for (const n of Object.keys(LEAN)) {
    motions[`into a drawer and back with the ${n}`] = () => { const d = k.fixture('middle drawer'); k.stand(0.75, d.joint.anchor.z, k.S, -0.2); slide(d, 0.35); near(take(n, side, 0.45), LEAN[n]); k.run(500); start(); nodTo(-1.15, 500); go(500); nodTo(-0.1, 500); go(500); return k.held(n); };
    motions[`over the rail and back with the ${n}`] = () => { k.stand(3.43, 1, k.S, -0.2); near(take(n, side, 0.45), LEAN[n]); k.run(500); start(); nodTo(-1.3, 600); go(500); nodTo(0, 600); go(600); return k.held(n); };
  }
  motions['sitting down and up with the compass'] = () => {
    k.takeChair(0, 7, Math.PI, -side, k.DECK); near(take('compass', side, 0.45), 0.2); k.run(400); start(); const sat = k.use(k.prop('chair')); go(2200); const low = P.sit.phase; k.stick(0, -1); go(1100); k.stick(0, 0); go(600);
    return sat && low === 'seated' && !P.sit.phase && k.held('compass');
  };
  motions['turning on the spot with the bucket'] = () => { spots['on deck'](); take('bucket', side, 0.7); start(); go(900, () => { P.yaw += 0.07; }); return k.held('bucket'); };
  motions['turning on the spot with the crate'] = () => { spots['on deck'](); take('crate'); start(); go(900, () => { P.yaw += 0.05; }); return k.held('crate'); };
  motions['raising the crate overhead'] = () => { k.stand(0, 7, 0, -0.3); take('crate'); start(); nodTo(0.8, 700); go(300); return k.held('crate') && !!t.getHands()[-side]; };
  for (const [where, there] of Object.entries(spots)) {
    motions[`wiping the wrench about, ${where}`] = () => { there(); const h = take('wrench'); start(); wipe(h, [[-0.7, 0], [0.7, 0], [0, 0.5], [0, -0.5], [-0.6, 0.4], [-0.6, -0.4]]); return k.held('wrench'); };
    motions[`wiping the mug about up close, ${where}`] = () => { there(); const h = take('mug', side, 0.45); near(h, 0.3); k.run(400); start(); wipe(h, [[-0.5, 0], [0.5, 0], [0, 0.3], [-0.4, -0.3]]); return k.held('mug'); };
    motions[`from hand to hand, ${where}`] = () => { there(); take('wrench', side, 0.5); start(); t.setActiveHand(-side); go(900); return k.held('wrench'); };
    motions[`compass and mug both up close, ${where}`] = () => { there(); both('compass', 'mug', 0.5).forEach((h) => near(h, 0.2)); start(); go(1200); return k.held('compass') && k.held('mug'); };
    motions[`reading, the lantern beside it, ${where}`] = () => { there(); const [b, l] = both('notebook', 'lantern', 0.55); near(l, 0.4); t.setActiveHand(side); near(b, 0.2); start(); go(1200); return t.notebook.reading && k.held('lantern'); };
    motions[`lighting the lantern in the other hand, ${where}`] = () => { there(); const [f, l] = both('lighter', 'lantern', 0.6); t.lantern.lit = false; t.lantern.oil = 1; near(f, 0.6); near(l, 0.6); f.offsetLat = -side * 0.1; l.offsetLat = side * 0.1; f.offsetVert = -0.25; start(); go(4000); return t.lantern.lit; };
    motions[`filling the lantern in the other hand, ${where}`] = () => { there(); const [f, l] = both('oil bottle', 'lantern', 0.6); t.lantern.lit = false; t.lantern.oil = 0; near(f, 0.7); near(l, 0.7); f.offsetLat = side * 0.12; l.offsetLat = side * 0.06; f.offsetVert = -0.2; start(); go(4000); return t.lantern.oil > 0.1; };
  }

  window.tests = { postures: Object.keys(postures), actions: Object.keys(actions), motions: Object.keys(motions) };
  window.measure = (posture, action, s) => { try { side = s; hand = of(s); clear(); now = posture; postures[posture](); return actions[action](); } catch (e) { return { error: e.message }; } };
  window.move = (name, s) => { try { side = s; hand = of(s); clear(); now = name; m = null; const ok = motions[name](); return { ...m, ok }; } catch (e) { return { error: e.message }; } };
}

async function boot() {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 }, hasTouch: true });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(installClock);
  // On the test's clock from the very start: a few real frames first, never the same number, and it stands and sways a little differently.
  await page.addInitScript(() => { window.testClock.t = 1000; window.testClock.on = true; });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { polling: 50 });
  await page.evaluate(() => window.__littleTugTest.startPlay(false));
  await page.evaluate(installKit); await page.evaluate(installPostures);
  return page;
}

/** In cm; `leap` times what it is standing level. */
const LIMITS = { hip: 6, face: 15, trunk: 2, leap: 1.8, gap: 20, far: 5, aside: 12, elbow: 0.2, across: 0.2 };
/** Further across the chest than its hand has to be, or up and behind. */
const armBad = ([out, up, back, hand], across = LIMITS.across) => out < Math.min(-0.45, hand - across) || up > 0 && back > 0.15;
/** On the way, in m; `across`: an upper arm further across the chest than its hand. */
const MOVING = { across: -0.2, behind: 3, trunk: 5, head: 0.13, arm: 1, face: 0.08, cross: 3, elbow: 0.2, hand: 0.2 };
/**
 * Known and left as they are (docs/player-figure.md): only seen in the shadow. `but` is how far each may go: clearly worse, it fails.
 */
const KNOWN = [
  { what: /lighting the lantern in the other hand|filling the lantern in the other hand/, but: { cross: 260 }, why: 'the arms may pass through each other', is: (r) => r.cross > MOVING.cross },
  { what: /raising the crate overhead/, but: { arm: 1.2 }, why: 'one arm is stretched', is: (r) => r.arm > MOVING.arm },
  // Found by this test, v0.37.2; not decided yet.
  { what: /over the rail and back with the bucket/, but: { face: 0.06, head: 0.09 }, why: 'the hand comes back close by the face', is: (r) => r.face < 0.1 },
  { what: /(wiping the .*|compass and mug both up close), looking up/, but: { across: -0.5, behind: 20 }, why: 'an arm goes across the chest, or behind', is: (r) => r.across < MOVING.across || r.behind > MOVING.behind },
  { what: /(book|writing): (level|peeking).*left hand/, but: { across: 0.35 }, why: 'book left, pen right: looking up or bent over a drawer an arm crosses the chest', is: (r) => [...r.arms, ...(r.nod || [])].some((u) => armBad(u)) },
  { what: /(take out|carry the lantern): holding, (middle|bottom) drawer, left hand/, but: { face: 9, trunk: 6 }, why: 'the hand comes close by the face', is: (r) => r.face < 0.15 },
];
const label = (j) => (j.n || `${j.a}: ${j.p}`) + (j.s < 0 ? ', left hand' : '');
let failed = 0, known = 0;

function judge(a, p, r, ref, but) {
  const cm = (v) => Math.round(v * 100), bad = [], M = { ...LIMITS, ...but };
  if (r.error) return [r.error]; if (r.refused) return ['it did not go in'];
  if (r.carried) { if (armBad(r.arms[0], M.across)) bad.push(`upper arm ${r.arms[0].slice(0, 3).map((v) => v.toFixed(1))} (out, up, back)`); if (cm(r.off) > 4) bad.push(`its hand is ${cm(r.off)} cm off it`); }
  else if (r.arms) {
    if (!r.near) bad.push('not open');
    if (cm(r.gap) > LIMITS.gap && !/holding|bucket/.test(p)) bad.push(`the camera is ${cm(r.gap)} cm from its face`);
    // A page is held nearer where a table or drawer is in the way (`roomAhead()`); a lighter is carried, not held up.
    const roomy = !(['book', 'writing'].includes(a) && /drawer|seated, looking down/.test(p) && r.far < ref.far && r.far > 0.2);
    if (roomy && p !== 'looking up' && a !== 'lighter' && (Math.abs(cm(r.far - ref.far)) > LIMITS.far || Math.abs(r.aside - ref.aside) > LIMITS.aside)) bad.push(`in view ${cm(r.far)} cm off, ${r.aside.toFixed()} degrees; standing ${cm(ref.far)}, ${ref.aside.toFixed()}`);
    for (const u of r.arms) if (armBad(u, M.across)) bad.push(`upper arm ${u.slice(0, 3).map((v) => v.toFixed(1))} (out, up, back)`);
    const nod = (r.nod || []).filter((u) => armBad(u, M.across)); if (nod.length) bad.push(`looking up and down, the arm is bent badly in ${nod.length} of ${r.nod.length} frames, as ${nod[nod.length >> 1].map((v) => v.toFixed(1))}`);
    if (r.elbow > LIMITS.elbow) bad.push(`its elbow leaps (${r.elbow.toFixed(2)})`);
  }
  if (r.lost) bad.push('lost from the hand');
  const off = r.hip && ref.hip ? Math.hypot(...r.hip.map((v, i) => v - ref.hip[i])) : 0;
  if (cm(off) > LIMITS.hip) bad.push(`pocket ${cm(off)} cm off the hip (${r.hip.map((v, i) => cm(v - ref.hip[i]))})`);
  if (cm(Math.min(r.face, r.thing || 9)) < M.face) bad.push(`${cm(Math.min(r.face, r.thing || 9))} cm from the face`);
  if (r.trunk > M.trunk) bad.push(`hand in the trunk for ${r.trunk} frames`);
  if (r.leap > Math.max(0.05, ref.leap * LIMITS.leap)) bad.push(`hand leaps ${cm(r.leap)} cm in a frame, ${cm(ref.leap)} standing`);
  if (table) console.log(`       hip ${cm(off)} face ${cm(r.face)} thing ${cm(r.thing || 0)} trunk ${r.trunk} leap ${cm(r.leap)} arm ${cm(r.arm)} off ${cm(r.off)}${r.gap ? ` gap ${cm(r.gap)} seen ${cm(r.far)}/${r.aside.toFixed()} elbow ${(r.elbow || 0).toFixed(2)}` : ''}${r.arms ? ` arms ${r.arms.map((u) => u.map((v) => v.toFixed(1))).join(' ')}` : ''}`);
  return bad;
}
function judgeMove(r, but) {
  if (r.error) return [r.error];
  const cm = (v) => Math.round(v * 100), M = { ...MOVING, ...but }, bad = [];
  if (!r.ok) bad.push('it did not come to pass');
  if (r.across < M.across) bad.push(`upper arm across the chest (${r.across.toFixed(2)})`);
  if (r.behind > M.behind) bad.push(`upper arm up and behind for ${r.behind} frames`);
  if (r.trunk > M.trunk) bad.push(`an arm in the trunk for ${r.trunk} frames`);
  if (r.head < M.head) bad.push(`an arm ${cm(r.head)} cm from the middle of the head`);
  if (r.cross > M.cross) bad.push(`arms through each other for ${r.cross} frames`);
  for (const [k, what] of [['arm', 'an arm of'], ['elbow', 'an elbow leaps'], ['hand', 'a hand leaps']]) if (r[k] > M[k]) bad.push(`${what} ${cm(r[k])} cm`);
  if (r.face < M.face) bad.push(`a hand ${cm(r.face)} cm from the face`);
  if (table) console.log(`       across ${r.across.toFixed(2)} behind ${r.behind} trunk ${r.trunk} head ${cm(r.head)} face ${cm(r.face)} arm ${cm(r.arm)} apart ${cm(r.apart)} cross ${r.cross} elbow ${cm(r.elbow)} hand ${cm(r.hand)}`);
  return bad;
}

try {
  const pages = await Promise.all([boot(), boot(), boot(), boot()]);
  const all = await pages[0].evaluate(() => window.tests), jobs = [];
  const wants = (...names) => !only.length || only.some((o) => names.some((n) => n.includes(o)));
  for (const s of [1, -1]) {
    // Carrying takes turns, each thing in every other posture and the next in the other hand. `-- both` tries all of it in both.
    const turn = (a, p) => every || p === 'level' || !a.startsWith('carry') || (all.actions.indexOf(a) + all.postures.indexOf(p)) % 4 === (s > 0 ? 0 : 1);
    for (const a of all.actions) for (const p of all.postures) if (turn(a, p)) if (p === 'level' ? all.postures.some((q) => wants(a, q)) : wants(a, p)) jobs.push({ a, p, s });
    for (const n of all.motions) if (wants(n, 'motion')) jobs.push({ n, s });
  }
  const found = new Map();
  // Each page always has the same cases in the same order: what came before still tells a little, as in how it stands.
  await Promise.all(pages.map(async (page, i) => { for (const j of jobs.filter((_, n) => n % pages.length === i)) { found.set(j, await page.evaluate((q) => (q.n ? window.move(q.n, q.s) : window.measure(q.p, q.a, q.s)), j)); } }));
  for (const j of jobs) {
    const r = found.get(j); if (r.skip) continue;
    const k = KNOWN.find((q) => q.what.test(label(j))), but = k ? k.but : {};
    const bad = j.n ? judgeMove(r, but) : judge(j.a, j.p, r, found.get(jobs.find((q) => q.a === j.a && q.s === j.s && q.p === 'level')), but);
    const there = !bad.length && k && k.is(r); if (there) known++;
    if (bad.length) failed++;
    console.log(`[${bad.length ? 'FAIL' : there ? 'KNOWN' : 'PASS'}] ${label(j)}${bad.length ? ': ' + bad.join('; ') : there ? ': ' + k.why : ''}`);
  }
  if (errors.length) { failed++; console.log('[FAIL] errors: ' + errors.slice(0, 3)); }
} finally { await browser.close(); }
console.log(failed ? `${failed} FAILED` : `ALL POSTURE CHECKS PASSED${known ? `, ${known} known` : ''}`);
process.exit(failed ? 1 : 0);
