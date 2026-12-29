/**
 * The worst of the stress cases (docs/stress-cases.md, same numbers): several systems at once or interrupting each
 * other, done with fingers on the screen against the built ./index.html?test=1. Every case runs and is reported, also
 * after one has failed; any failure makes the exit code 1. Not part of test:parity.
 * One or more numbers run only those: `npm run test:stress -- S3 S6`.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { installClock } from './kit.js';
import { installKit } from './stressKit.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EYE_STEP = 0.075;   // m a frame: the quickest the eyes go in a plain sit or peek is about 0.05
const THING_STEP = 0.13;  // m a frame, for what is held

const say = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' ? +x.toFixed(3) : x));
/** The view and the things in the hand went without a leap, and none was lost. */
const fluid = (r, eye = EYE_STEP, thing = THING_STEP) => [
  [!r.bad && r.eye < eye, `the view never leaps: ${r.eye.toFixed(3)} m in a frame at ${r.eyeAt}`],
  [r.leap < thing, `nothing held leaps: ${r.leap.toFixed(3)} m in a frame, ${r.leapAt}`],
  [!r.lost.length, `nothing leaves the hand by itself: ${r.lost.join(', ')}`],
  [r.arm < 0.1, `the arms bend like arms: not for ${r.arm.toFixed(2)} s, ${r.armAt}`],
  [r.elbow < 0.25, `no elbow leaps: ${r.elbow.toFixed(3)} m in a frame, ${r.elbowAt}`]
];

const CASES = [
  { id: 'S1', name: 'Up from the chair at the rail, then look over',
    play: () => {
      const k = window.kit, o = {};
      const over = () => { k.look(k.S, 0, 300); k.look(k.S, -1.3, 700); k.run(800); const by = k.P.peek.by; k.look(k.S, 0, 500); k.run(400); return by; };
      k.stand(3.41, 1, k.S, 0); o.control = over();
      k.takeChair(3.0, 1, Math.PI / 2, 1, k.DECK); k.seat(); o.sat = k.P.sit.phase;
      k.stick(0, 1); k.run(500); k.stick(0, 0); k.run(1500);
      o.x = k.P.x; o.by = over(); o.phase = k.P.sit.phase;
      k.run(5000); o.later = over();
      return o;
    },
    judge: (r) => [
      [r.control > 0.98 && r.sat === 'seated' && r.x > 3.35, `set-up: peeks there without a chair, and sat ${say(r)}`],
      [r.by > 0.98, `standing at the rail, looking down over it leans out: ${r.by.toFixed(2)} of a peek, sit phase "${r.phase}"`],
      [r.later > 0.98, `and still not 5 s later: ${r.later.toFixed(2)}`]
    ] },

  { id: 'S2', name: 'Pocket something while leaning out',
    play: () => {
      const k = window.kit, o = {};
      const PLACES = { deck: [0, 7, 0, 0], amidships: [3.43, 1, k.S, -1.3], stern: [0, 10.5, Math.PI, -1.3], bow: [2.2, -9, k.S + 0.3, -1.3] };
      for (const place in PLACES) for (const n of ['wrench', 'mug', 'compass']) {
        const [x, z, yaw, down] = PLACES[place];
        k.stand(x, z, yaw, 0); k.give(n, 1); k.look(yaw, down, 700); k.run(700);
        const by = k.P.peek.by; k.watch();
        k.pinch(140, 400, true); k.run(500); k.pinch(120, 400); k.run(600);
        o[`${place} ${n}`] = { by, in: k.pocket(n), ...k.report() };
        k.drop();
        k.t.respawnProp(k.prop(n));
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [/deck/.test(n) || o.by > 0.95, `set-up: ${n} peeks ${say(o.by)}`],
      [o.in === 1, `${n}: goes into the pocket`], ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S3', name: 'Lean out with something held close, and come back',
    play: () => {
      const k = window.kit, o = {};
      for (const n of ['mug', 'wrench', 'bucket', 'lantern', 'notebook']) {
        const at = [];
        for (const peek of [false, true]) {
          k.stand(3.43, 1, k.S, 0); k.give(n, 1, 0.6); k.pinch(100, 400); k.run(600);
          if (peek) { k.look(k.S, -1.3, 700); k.run(700); k.look(k.S, 0, 600); }
          k.run(3000); at.push(k.toEye(n));
          if (!peek) { const h = k.at(n); o[n] = { x0: h.x }; k.drop(); k.t.respawnProp(k.prop(n)); }
        }
        const x = k.at(n).x;
        k.pinch(140, 400, true); k.run(500); k.pinch(120, 400); k.run(600);
        Object.assign(o[n], { before: at[0], after: at[1], x, held: k.held(n), pocketable: k.prop(n).pocketable, in: k.pocket(n) });
        k.drop();
        k.t.respawnProp(k.prop(n));
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [Math.abs(o.after - o.before) < 0.05, `${n}: 3 s after, as near the eyes as before (${o.before.toFixed(2)} m): ${o.after.toFixed(2)} m, at x ${o.x.toFixed(2)} instead of ${o.x0.toFixed(2)}`],
      [!o.pocketable || o.in === 1, `${n}: and goes into the pocket`]]) },

  { id: 'S4', name: 'Push the chair right in under the table, then sit',
    play: () => {
      const k = window.kit, o = {};
      for (const [name, push] of [['as it stands', 0], ['pushed a little', 700], ['pushed right in', 1500]]) {
        k.takeChair(0.8, 1.3, Math.PI);
        if (push) { k.stick(0.0001, 0.3); k.run(push); k.stick(0, 0); k.run(500); }
        const z = k.at('chair').z; k.watch();
        const tapped = k.seat();
        o[name] = { z, tapped, phase: k.P.sit.phase, still: k.held('chair'), ...k.report() };
        k.stick(0, -1); k.run(900); k.stick(0, 0); k.run(600);
        k.drop();
        k.stand(-0.5, 3, 0);
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [o.phase === 'seated', `${n}: one tap sits down (its middle at z ${o.z.toFixed(2)}, the table's edge at 0.95): "${o.phase}"`],
      ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S5', name: 'Tap a held thing and go straight on with the next',
    play: () => {
      const k = window.kit, o = {}, lamp = k.t.lantern;
      const NEXT = { nothing: () => {}, look: () => k.look(k.P.yaw + 0.3, k.P.pitch, 250), chair: () => k.tap(k.spot(k.prop('chair'))), pinch: () => k.pinch(-60, 300) };
      for (const next in NEXT) {
        k.takeChair(0, 0.4, Math.PI / 2, 1); k.give('lantern', -1, 0.7); lamp.lit = true;
        k.tap(k.spot(k.prop('lantern'))); k.run(120); NEXT[next](); k.run(2500);
        o['lantern, ' + next] = { done: !lamp.lit, phase: k.P.sit.phase };
        k.stick(0, -1); k.run(900); k.stick(0, 0); k.run(600);
        k.drop();
        k.t.respawnProp(k.prop('lantern')); k.stand(-0.5, 3, 0);
      }
      k.takeChair(0, 0.4, Math.PI / 2, 1); k.give('wrench', -1, 0.7); k.t.setActiveHand(-1);
      k.tap(k.spot(k.prop('chair'))); k.run(120); k.pinch(-40, 300); k.run(2500);
      o['chair, pinch'] = { done: k.P.sit.phase === 'seated', phase: k.P.sit.phase };
      return o;
    },
    judge: (r) => Object.entries(r).map(([n, o]) => [o.done, `tap the ${n.replace(', ', ', 0.12 s later ')}: the first tap still counts`]) },

  { id: 'S6', name: 'The compass before the eyes, whatever the body does',
    play: () => {
      const k = window.kit, o = {};
      const up = (side = 1) => { k.give('compass', side, 0.5); k.t.setActiveHand(side); k.pinch(160, 500); k.run(700); };
      const away = () => { k.drop(); k.t.respawnProp(k.prop('compass')); };
      // Look up again over 0.6 s; the control does the same on the open deck.
      for (const [name, x, z, yaw] of [['open deck', 0, 7, 0], ['amidships', 3.43, 1, k.S], ['stern', 0, 10.5, Math.PI]]) {
        k.stand(x, z, yaw, 0); up(); k.look(yaw, -1.3, 700); k.run(900);
        const c = { far: 0, off: 0 }, by = k.P.peek.by, near = k.toEye('compass'); k.watch('compass');
        let y = 500; k.down('look', 195, y);
        const see = () => { const d = k.toEye('compass'); c.far = Math.max(c.far, d); if (d > 0.3) c.off += 1 / 60; };
        k.run(600, () => { y -= 1.3 / 36 / 0.0042; k.move('look', 195, y); see(); });
        k.up('look'); k.run(1500, see);
        o[name] = { by, near, ...c, end: k.toEye('compass'), ...k.report() }; away();
      }
      const s = { far: 0, off: 0 }, see = () => { const d = k.toEye('compass'); s.far = Math.max(s.far, d); if (d > 0.3) s.off += 1 / 60; };
      k.takeChair(0.8, 1.3, Math.PI); up(-1); const near = k.toEye('compass'); k.watch('compass');
      k.use(k.prop('chair')); k.run(2300, see); const sat = k.P.sit.phase;
      k.look(k.P.yaw, -0.9, 500); k.run(300, see); k.stick(-1, 0); k.run(900, see); k.stick(0, 0); k.run(500, see);
      o.sitting = { sat, near, ...s, end: k.toEye('compass'), ...k.report() };
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      // Swinging out a little on the way back from the rail is accepted.
      [o.off < 0.7 && o.far < 0.7, `${n}: strays from the eyes (${o.near.toFixed(2)} m at rest) only briefly: out to ${o.far.toFixed(2)} m, over 0.3 m for ${o.off.toFixed(2)} s`],
      [o.end < 0.25, `${n}: is back before them (${o.end.toFixed(2)} m)`], ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S7', name: 'Sit down and get up with the other hand full',
    play: () => {
      const k = window.kit, o = {};
      const SIDES = { aft: [0.8, 1.3, Math.PI], port: [0, 0.4, Math.PI / 2], open: [-0.3, -0.6, Math.PI] };
      for (const side in SIDES) for (const n of ['lantern', 'mug', 'wrench', 'oil bottle']) {
        k.takeChair(...SIDES[side]); k.give(n, -1); k.watch(n);
        const tapped = k.seat(), phase = k.P.sit.phase;
        k.stick(0, -1); k.run(900); k.stick(0, 0); k.run(600);
        k.P.pitch = 0;   // looking down lowers the eyes too
        o[`${side}, ${n}`] = { tapped, phase, up: k.eyes().y - k.P.feetY, ...k.report() };
        k.drop();
        k.t.respawnProp(k.prop(n)); k.stand(-0.5, 3, 0);
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [o.phase === 'seated' && Math.abs(o.up - 1.65) < 0.02, `${n}: sits, and stands again ${say([o.tapped, o.phase, o.up])}`],
      ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S8', name: 'A phone call halfway: pocketing while sitting down',
    play: () => {
      const k = window.kit, o = {};
      // All fingers go at once, at each stage of sitting down with something half in the pocket; and half out of it.
      for (const wait of [330, 600, 1000]) for (const way of ['in', 'out']) {
        k.takeChair(0, 0.4, Math.PI / 2, 1); const h = k.give('wrench', -1, 0.5);
        if (way === 'out') { k.t.pocketHeld(h); k.run(900); } else { k.t.setActiveHand(-1); k.pinch(60, 300); k.run(400); }
        k.watch(); k.t.setActiveHand(1); k.tap(k.spot(k.prop('chair'))); k.run(wait);
        k.t.setActiveHand(-1);
        // It goes in once it has caught up with the moving hip: until then, pull on.
        if (way === 'in') for (let i = 0; i < 40 && !k.t.getPocketAnims()['-1']; i++) k.pinch(12, 50, true); else k.pinch(-35, 200, true);
        k.run(30);
        const mid = { phase: k.P.sit.phase, anim: !!k.t.getPocketAnims()['-1'] };
        k.cancelAll(); k.run(2500);
        const p = k.prop('wrench');
        o[`${way} at ${wait}`] = { mid, phase: k.P.sit.phase, held: k.held('wrench'), pocket: k.pocket('wrench'), whole: p.group.scale.x, real: p.body.isEnabled(), stick: k.t.getTouchState(), ...k.report() };
        k.stick(0, -1); k.run(900); k.stick(0, 0); k.run(600);
        if (k.pocket('wrench')) k.t.respawnProp(p);
        k.drop();
        k.t.respawnProp(p); k.stand(-0.5, 3, 0);
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [o.mid.phase === 'down' && o.mid.anim, `set-up: ${n}: both under way ${say(o.mid)}`],
      [o.phase === 'seated', `${n}: the sit goes on "${o.phase}"`],
      [/in/.test(n) ? o.held && o.whole === 1 && o.real : o.pocket === -1 && !o.held, `${n}: the wrench is back where it came from ${say([o.held, o.pocket, o.whole, o.real])}`],
      [o.stick.stageTouches === 0 && o.stick.joyMag === 0, `${n}: no ghost finger ${say(o.stick)}`],
      ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S9', name: 'Out of the pocket and across to the other hand, over the sea',
    play: () => {
      const k = window.kit, o = {};
      for (const [place, x, z, yaw] of [['amidships', 3.43, 1, k.S], ['stern', 0, 10.5, Math.PI]]) for (const n of ['wrench', 'mug', 'compass']) {
        k.stand(x, z, yaw, 0); k.t.pocketHeld(k.give(n, 1)); k.run(900); const was = k.pocket(n);
        k.look(yaw, -1.3, 700); k.run(700); k.watch();
        k.pinch(-100, 400); k.run(900); const out = k.held(n), by = k.P.peek.by;
        k.hand(-1); k.run(900); const h = k.t.holdForProp(k.prop(n)), side = h ? h.handSide : 0;
        k.look(yaw + 2.5, -0.2, 600); k.run(1200);
        const p = k.at(n), e = k.eyes();
        o[`${place}, ${n}`] = { was, by, out, side, held: k.held(n), y: p.y - k.P.feetY, far: p.distanceTo(e), ...k.report() };
        k.drop();
        k.run(4000); o[`${place}, ${n}`].rest = k.at(n).y - k.P.feetY;
        k.t.respawnProp(k.prop(n));
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [o.was === 1 && o.by > 0.95, `set-up: ${n}: pocketed and peeking ${say([o.was, o.by])}`],
      [o.out && o.side === -1, `${n}: comes out, and crosses over ${say([o.out, o.side])}`],
      [o.held && o.far < 1 && o.y > 0.8, `${n}: comes back aboard in the hand ${say([o.held, o.far, o.y])}`],
      [o.rest < 0.3, `${n}: let go, it falls to the deck: 4 s later ${o.rest.toFixed(2)} m above it`],
      ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S11', name: 'Pocket something while seated',
    play: () => {
      const k = window.kit, o = {};
      for (const [place, chair] of [['table', [0.8, 1.3, Math.PI]], ['open', [-0.3, -0.6, Math.PI]]]) for (const side of [1, -1]) for (const turn of [0, 1.2]) {
        k.takeChair(...chair, side); k.seat(); k.give('wrench', side, 0.5); k.t.setActiveHand(side);
        k.look(k.P.yaw + turn, -0.1, 400); k.pinch(100, 300); k.run(400);
        const p = k.prop('wrench'), hips = k.P.figure.pose.limbs.pelvis.at.y; let last = null;
        const see = () => { if (p.group.visible) last = k.at('wrench'); };
        k.watch(); k.pinch(160, 500, true); k.run(700, see); k.up('a'); k.up('b'); k.run(600, see);
        const into = k.pocket('wrench'), aside = last.x - k.P.x; k.pinch(-120, 400); k.run(900);
        o[`${place}, hand ${side}, turned ${turn}`] = { side, hips, y: last.y - k.P.feetY, aside, into, out: k.held('wrench'), phase: k.P.sit.phase, ...k.report() };
        k.stick(0, -1); k.run(900); k.stick(0, 0); k.run(500); k.drop(); k.t.respawnProp(p); k.stand(-0.5, 3, 0);
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [o.into === o.side && o.out && o.phase === 'seated', `${n}: goes in, comes out again, still seated ${say([o.into, o.out, o.phase])}`],
      [Math.abs(o.y - o.hips) < 0.12 && o.aside * o.side > 0.1, `${n}: at the hip (${o.hips.toFixed(2)} m up), on its own side: ${say([o.y, o.aside])}`],
      ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  { id: 'S12', name: 'Pocket something at full walk',
    play: () => {
      const k = window.kit, o = {};
      for (const n of ['wrench', 'mug', 'compass']) for (const [way, x, z] of [['ahead', 0, 1], ['aside', 1, 0]]) {
        k.stand(-3, 7.3, 0, 0); k.give(n, 1, 0.5); k.pinch(80, 400); k.run(500);
        k.stick(x || 0.0001, z || 0.0001); k.run(400); k.watch(); const from = [k.P.x, k.P.z];
        k.pinch(240, 900); k.run(100); const far = Math.hypot(k.P.x - from[0], k.P.z - from[1]); k.run(500); k.stick(0, 0);
        o[`${n}, ${way}`] = { far, into: k.pocket(n), ...k.report() };
        k.run(300); k.drop(); k.t.respawnProp(k.prop(n));
      }
      return o;
    },
    judge: (r) => Object.entries(r).flatMap(([n, o]) => [
      [o.far > 1.2, `set-up: ${n}: walks (${o.far.toFixed(2)} m)`], [o.into === 1, `${n}: goes into the pocket`],
      ...fluid(o).map(([ok, why]) => [ok, `${n}: ${why}`])]) },

  ...[1, 2, 3, 4].map((seed) => ({ id: 'S10', name: `Anything at any moment, in the swell (run ${seed})`, seed,
    play: (seed) => {
      const k = window.kit, { P, t } = k; let r = seed * 7919;
      const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; }, pick = (a) => a[Math.floor(rnd() * a.length)];
      const o = { sat: 0, peeked: 0, pocketed: 0 }, count = () => { if (P.sit.phase) o.sat++; if (P.peek.by > 0.1) o.peeked++; if (t.getPocketAnims()[1] || t.getPocketAnims()[-1]) o.pocketed++; };
      t.setSeaCalm(false);
      const START = { cabin: () => k.takeChair(0.8, 1.3, Math.PI), rail: () => k.takeChair(2.9, 1, Math.PI / 2, 1, k.DECK) };
      START[seed % 2 ? 'cabin' : 'rail'](); k.give(pick(['wrench', 'compass', 'mug']), -1);
      k.watch();
      const DO = {
        look: () => k.look(P.yaw + (rnd() - 0.5) * 3, (rnd() - 0.65) * 2, 250 + rnd() * 600),
        over: () => { k.look(k.S, 0, 300); k.look(k.S, -1.3, 500); },
        walk: () => k.stick(rnd() * 2 - 1, rnd() * 2 - 1), stop: () => k.stick(0, 0),
        push: () => k.pinch(-40 - rnd() * 80, 150 + rnd() * 400), pull: () => k.pinch(60 + rnd() * 200, 200 + rnd() * 500),
        sit: () => { const c = k.prop('chair'), s = k.spot(c); if (s && k.held('chair')) k.tap(s); else if (s) k.doubleTap(c); }, hand: () => k.hand(pick([-1, 1])),
        grab: () => { const x = (0.2 + rnd() * 0.6) * k.W, y = (0.3 + rnd() * 0.3) * k.H; k.tap({ x, y }); k.run(90); k.tap({ x, y }); },
        call: () => k.cancelAll()
      };
      const names = [...Object.keys(DO), 'sit', 'sit', 'pull', 'pull', 'pull'];
      for (let i = 0; i < 90; i++) {
        // Now and then the chair is brought back, or it would soon lie out of reach.
        if (i % 30 === 29 && !P.sit.phase) { k.cancelAll(); k.run(600); k.drop(); START[seed % 2 ? 'cabin' : 'rail'](); }
        DO[pick(names)](); k.run(rnd() * 500, count);
      }
      Object.assign(o, k.report(), { lost: [] });   // what is let go is chance too
      // And after all that, everything must still work.
      k.cancelAll(); t.setSeaCalm(true); k.run(600);
      k.drop();
      [-1, 1].forEach((s) => { const n = t.getPockets()[s]; if (n) t.respawnProp(k.prop(n)); });
      k.stand(-0.5, 3, 0); k.run(1500);
      o.phase = P.sit.phase; o.up = k.eyes().y - P.feetY; o.peek = P.peek.by + P.peek.drawer.by;
      o.odd = t.props.filter((p) => !p.body.isEnabled() || p.group.scale.x !== 1 || !p.group.visible).map((p) => p.name);
      k.takeChair(0.8, 1.3, Math.PI); k.seat(); o.sits = P.sit.phase;
      return o;
    },
    // A quick pull, a turn and a peek on the walk add up.
    judge: (r) => [...fluid(r, 0.09, 0.18), [r.sat > 20 && r.pocketed > 0, `set-up: it did a bit of everything ${say([r.sat, r.peeked, r.pocketed])}`],
      [!r.phase && !r.peek && Math.abs(r.up - 1.65) < 0.01 && !r.odd.length, `afterwards nothing is left over ${say([r.phase, r.peek, r.up, r.odd])}`],
      [r.sits === 'seated', `and one can sit again "${r.sits}"`]] }))
];

async function run() {
  const only = process.argv.slice(2), cases = CASES.filter((c) => !only.length || only.includes(c.id));
  if (!cases.length) throw new Error(`no such case: ${only.join(' ')}`);
  const html = fs.readFileSync(path.join(root, 'index.html'));
  const server = http.createServer((req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu-sandbox', '--ignore-gpu-blocklist',
    '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  try {
    const results = await Promise.all(cases.map(async (c) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.addInitScript(installClock);
      await page.goto(`http://127.0.0.1:${server.address().port}/index.html?test=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { timeout: 30000 });
      await page.evaluate(() => window.testClock.start());
      await page.evaluate(installKit);
      try {
        const checks = c.judge(await page.evaluate(c.play, c.seed));
        return [...checks, [!errors.length, `no errors on the page: ${errors[0]}`]];
      } catch (e) { return [[false, `it broke down: ${e.message}`]]; } finally { await context.close(); }
    }));
    results.forEach((checks, i) => {
      const bad = checks.filter(([ok]) => !ok);
      if (bad.length) failed++;
      console.log(`[${bad.length ? 'FAIL' : 'PASS'}] ${cases[i].id} ${cases[i].name} (${checks.length - bad.length} of ${checks.length} checks)`);
      bad.forEach(([, why]) => console.log(`       - NOT: ${why}`));
    });
  } finally {
    await browser.close();
    server.close();
  }
  console.log(failed ? `\n${failed} of ${cases.length} stress cases failed.` : '\nALL STRESS CASES PASSED!');
  process.exitCode = failed ? 1 : 0;
}

run().catch((e) => { console.error(e); process.exitCode = 1; });
