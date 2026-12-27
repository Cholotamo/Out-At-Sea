/**
 * Peeking over the rail: the gaze alone brings it on and ends it, a gaze already down on the deck
 * does not, the hull comes into view, high rails give less, at the bow and the stern, right over the stem nothing; walking right up to both ends; walking along, held
 * things out and back, resting hands, the figure's pose, and grabbing; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'index.html')).href;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
async function open(options) {
  const page = await browser.newPage({ viewport: { width: 900, height: 415 }, ...options });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });   // stepped by hand
  await page.goto(pageUrl + '?test=1');
  await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { polling: 50 });
  await page.click('#startBtn');
  await page.evaluate(() => {
    const t = window.__littleTugTest, l = t.player, k = l.peek, F = l.figure, dt = 1 / 60;
    let now = performance.now(); performance.now = () => now;
    t.setSeaCalm(true);
    const V = t.eyePos().constructor;
    const step = (n, each) => {
      for (let i = 0; i < n; i++) {
        if (each) each(i, (i + 1) / n);
        const x = l.x, z = l.z; now += 1000 * dt;
        t.updatePlayer(dt); t.updateHandDepth(dt); t.updatePocketAnims(now); t.updateHeldTargetVelocity(dt); t.stepPhysics(dt, x, z);
        t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updatePlayerFigure(dt);
      }
    };
    const joy = (x, z) => Object.assign(t.input.joyVec, { x, z, mag: Math.hypot(x, z) });
    const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
    const stand = (x, z, yaw, pitch = 0) => { drop(); joy(0, 0); Object.assign(l, { x, z, yaw, pitch, vx: 0, vz: 0 }); step(30); };
    const look = (pitch, n = 30, rest = 60) => { const p = l.pitch; step(n, (i, u) => { l.pitch = p + (pitch - p) * u; }); step(rest); };
    const prop = (name) => t.props.find((p) => p.name === name);
    const take = (name, d = 0.7, side = 1) => {
      const p = prop(name), q = t.eyePos().addScaledVector(t.lookDir(), d);
      p.body.setTranslation(q, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      t.grabProp({ prop: p, point: q.clone(), dist: d }, 'touch', side); step(60); return p;
    };
    const S = -Math.PI / 2;   // looking to starboard
    window.kit = { t, l, k, F, V, step, joy, drop, stand, look, prop, take, S };
  });
  return page;
}
try {
  const views = async () => {
    const page = await open();
    return page.evaluate(() => {
      const { l, k, F, step, stand, look, joy, S, t } = window.kit, out = {};
      const now = () => ({ by: k.by, out: Math.hypot(k.x, k.z), y: k.y });
      // Down across the sea it goes out, a little at a time; up again, back.
      stand(3.43, 1, S); look(-0.5); out.sea = now(); look(-0.9); out.half = now(); look(-1.35); out.full = now();
      const eye = t.eyePos(), dir = t.lookDir(), n = (eye.x - 1.5 * 2.63) / -dir.x;   // where the gaze meets the hull's side
      out.view = { eye: eye.x, water: eye.x + dir.x * eye.y / -dir.y, hull: n };
      out.cam = l.figure && t.camera.position.distanceTo(eye);
      const L = F.pose.limbs; out.pose = { legs: Math.max(L['left shin'].long, L['right shin'].long), head: L.head.at.x, hips: L.pelvis.at.x,
        hands: F.hands.all.map((h) => ({ rests: !!h.cap, x: h.at.x, y: h.at.y })) };
      let last = k.x, jump = 0; l.pitch = 0; step(70, () => { jump = Math.max(jump, Math.abs(k.x - last)); last = k.x; }); out.up = { ...now(), jump };
      // Port as well; turned away it comes back; a flick of the gaze does it too.
      stand(-3.43, 1, -S); l.pitch = -1.35; step(70); out.port = { ...now(), x: k.x }; l.yaw = S; step(70); out.turned = now();
      // The gaze down on the deck first: walking up to the rail, or turning to it, it stays up. Then up and down again.
      stand(1.9, 5.5, S, -1.2); joy(0, 1); step(90); joy(0, 0); step(30); out.walkedUp = { ...now(), x: l.x };
      look(0); look(-1.3); out.again = now();
      stand(3.3, 1, 0, -1.2); step(30, (i, u) => { l.yaw = S * u; }); step(40); out.turnedTo = now();
      stand(2.4, 5.5, S); look(-1.3); out.far = now();
      // Up to the wall at both ends, and along it. High rails; right over the stem nothing.
      stand(2.2, -9, S + 0.3); look(-1.3); { const L = F.pose.limbs, legs = ['left ', 'right ']; out.bow = { ...now(), top: k.rail.top, long: Math.max(...legs.map((s) => L[s + 'shin'].long)), ankle: Math.min(...legs.map((s) => L[s + 'foot'].at.y)), sole: k.toes }; }
      const walk = (x, z, yaw, n = 150) => { stand(x, z, yaw); joy(0, 1); step(n); joy(0, 0); step(20); return { x: l.x, z: l.z }; };
      out.ends = { stern: walk(0, 8.6, Math.PI), quarter: walk(0.5, 8.8, Math.PI + 0.9), bow: walk(0.8, -8.9, 0.35) };
      stand(0, 10.5, Math.PI); look(-1.3); out.stern = { ...now(), z: k.z }; stand(0, -9.7, 0); look(-1.3); out.stem = now();
      // Along the rail at half speed, still out; away from it, up and off as usual.
      const pace = () => { const x = l.x, z = l.z; step(30); return Math.hypot(l.x - x, l.z - z) * 2; };
      stand(3.43, 2, S); look(-1.3); joy(-1, 0); step(30);
      { const L = F.pose.limbs, H = F.hands.all, c = out.crawl = { both: 0, moves: [0, 0], still: [0, 0], arm: 0, elbow: -9, jump: 0 }; let was = null;
        step(80, () => { const m = H.map((h) => h.cap.t >= 0), z = H.map((h) => h.at.z + l.z);
          if (m[0] && m[1]) c.both++;
          if (was) m.forEach((on, i) => { if (on && !was.m[i]) c.moves[i]++; if (!on && Math.abs(z[i] - was.z[i]) < 0.002) c.still[i]++; });
          was = { m, z };
          for (const side of ['left ', 'right ']) { c.arm = Math.max(c.arm, L[side + 'forearm'].long); const e = L[side + 'forearm'].at; c.elbow = Math.max(c.elbow, e.y - k.rail.top); c.jump = Math.max(c.jump, e.distanceTo(c[side] || e)); c[side] = e.clone(); } }); }
      out.along = { pace: pace(), ...now() };
      joy(0, -1); step(40); out.away = { ...now(), x: l.x }; joy(0, 0);
      return out;
    });
  };
  const hands = async () => {
    const page = await open();
    return page.evaluate(() => {
      const { t, l, k, F, step, stand, look, prop, take, drop, S } = window.kit, out = {};
      const at = (p) => { const b = p.body.translation(); return { x: b.x, y: b.y, held: !!t.holdForProp(p) }; };
      const rests = () => F.hands.all.map((h) => !!h.cap);
      // Out with it and back, by looking up and by turning away.
      for (const [name, back] of [['lantern', 'up'], ['lantern', 'turn'], ['bucket', 'up'], ['wrench', 'turn'], ['mug', 'turn'], ['crate', 'up']]) {
        stand(3.43, 1, S); const p = take(name); let high = 0;
        look(-1.35, 40, 90); const o = { out: at(p), rests: rests(), by: k.by };
        if (back === 'up') look(-0.1, 30, 90); else step(120, (i) => { l.yaw = S + Math.min(1, i / 40) * 2.6; l.pitch = -0.3; });
        out[name + ' ' + back] = { ...o, back: at(p), after: k.by };
        drop(); t.respawnProp(p);
      }
      // Let go out there, it goes in the sea, clear of the hull.
      stand(3.43, 1, S); let m = take('mug'); look(-1.35); drop(); step(70); out.sunk = at(m); t.respawnProp(m);
      // The dragged chair and a grabbed hatch keep you upright.
      stand(3.0, 3, S); const c = prop('chair') || t.props.find((p) => /chair/.test(p.name));
      { const q = t.eyePos().addScaledVector(t.lookDir(), 0.6); q.y = l.feetY + 0.02; c.body.setTranslation(q, true); step(20);
        const b = c.body.translation(); const g = q.clone().set(b.x, b.y + 0.9, b.z); t.grabProp({ prop: c, point: g, dist: 0.8 }, 'touch', 1); step(20);
        const held = !!t.holdForProp(c); look(-1.2, 20, 20); out.chair = { held, still: !!t.holdForProp(c), by: k.by }; }
      // Lifted out over the rail it is carried like the rest: looking down does not set it down on a floor that is not there.
      { drop(); stand(3.43, 1, S); const c = prop('chair'); c.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); take('chair', 0.8); const H = t.holdForProp(c); H.lifted = true; step(40);
        let low = 9; l.pitch = 0; step(60, (i, u) => { l.pitch = -1.35 * u; }); step(180, () => { low = Math.min(low, c.body.translation().y - l.feetY); });
        const o = out.lifted = { out: at(c), low, by: k.by, carried: !!t.holdForProp(c) && H.lifted }; look(0); step(60, (i, u) => { l.yaw = S + 3 * u; }); step(40); look(-0.9); step(60);
        o.back = at(c); o.down = o.back.y - l.feetY; o.set = !H.lifted; drop(); t.respawnProp(c); }
      // Out there only what is within reach of the eyes: not what lies on the deck behind the rail.
      drop(); stand(3.43, 1, S); m = prop('wrench'); m.body.setTranslation({ x: 3.2, y: l.feetY + 0.05, z: 1 }, true); step(60); look(-1.35);
      const cam = t.camera; cam.updateMatrixWorld(); const v = m.group.position.clone().project(cam); out.deck = { by: k.by, pick: !!t.pickProp(v.x, v.y) && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
      return out;
    });
  };
  const swell = async () => {
    const page = await open();
    return page.evaluate(() => {
      const { t, l, k, F, step, stand, look, S } = window.kit; let far = 0, leg = 0, fast = 0, was = null;
      t.setSeaCalm(false); stand(3.43, 1, S); look(-1.35);
      step(900, () => { l.x = 3.43; far = Math.max(far, Math.abs(k.by - 1)); const L = F.pose.limbs; leg = Math.max(leg, L['left shin'].long, L['right shin'].long);
        if (was) fast = Math.max(fast, Math.hypot(k.x - was[0], k.y - was[1], k.z - was[2]) * 60); was = [k.x, k.y, k.z]; });
      return { far, leg, fast };
    });
  };
  // The trunk lies on the rail or against it, never in it, whatever the hands hold; nor does anything jump.
  const trunk = async () => {
    const page = await open();
    return page.evaluate(() => {
      const { t, l, k, F, V, step, stand, look, take, prop, S } = window.kit, out = {}, L = F.pose.limbs, skin = [];
      F.character.parts.forEach((part) => { if (/chest|pelvis/.test(part.name)) for (let i = 0, a = part.points; i < a.length; i += 9) {
        const [p, q, r] = [0, 3, 6].map((j) => new V(a[i + j], a[i + j + 1], a[i + j + 2]));
        skin.push([part.name, p], [part.name, p.clone().lerp(q, 0.5)], [part.name, p.clone().add(q).add(r).divideScalar(3)]);
      } });
      const deep = () => {
        const r = k.rail; if (!r || !k.by) return 0;
        const mid = (r.inner + r.outer) / 2, half = (r.outer - r.inner) / 2; let most = 0;
        for (const [name, p] of skin) { const e = p.clone().applyQuaternion(L[name].turn).add(L[name].at), up = r.top - e.y;
          most = Math.max(most, Math.min((up < half * 0.5 ? half : half * 0.65) - Math.abs(e.x * r.x + e.z * r.z - mid), up)); }
        return most;
      };
      for (const [name, x, z, yaw] of [['side', 3.43, 1, S], ['stern', 0, 10.5, Math.PI]]) for (const held of [[], ['lantern'], ['crate'], ['lantern', 'mug']]) {
        stand(x, z, yaw); held.forEach((h, i) => take(h, 0.7, i ? -1 : 1));
        const o = out[name + ' ' + (held.join('+') || 'empty')] = { deep: 0, jump: 0, elbow: 0, arm: 0, uneven: 0, fold: 180, held: true }, was = {};
        const each = () => { o.deep = Math.max(o.deep, deep());
          for (const [limb, key] of [['chest', 'jump'], ['left forearm', 'elbow'], ['right forearm', 'elbow']]) {
            const e = L[limb].at.clone(); if (was[limb]) o[key] = Math.max(o[key], e.distanceTo(was[limb])); was[limb] = e; } };
        step(40, (i, u) => { l.pitch = -1.35 * u; each(); }); step(40, each);
        // Arms that hold something keep to about their own length, evenly, and hang on to it.
        const arms = () => { each(); F.hands.all.forEach((h) => { if (!h.hold) return;
          const side = h.side > 0 ? 'right ' : 'left ', U = L[side + 'upper arm'], E = L[side + 'forearm'];
          o.arm = Math.max(o.arm, U.long, E.long); o.uneven = Math.max(o.uneven, Math.abs(U.long - E.long));
          o.fold = Math.min(o.fold, U.at.clone().sub(E.at).angleTo(h.at.clone().sub(E.at)) * 57.3); }); };
        step(80, (i, u) => { l.yaw = yaw + 0.7 * Math.sin(u * 6.28); arms(); }); o.held = held.every((h) => !!t.holdForProp(prop(h))); step(40, (i, u) => { l.pitch = -1.35 * (1 - u); each(); }); step(30, each);
      }
      return out;
    });
  };
  // Looking from side to side while leaning, on both sides of the boat and at the high rail.
  const aside = async () => {
    const page = await open();
    return page.evaluate(() => {
      const { t, l, F, step, stand, look, take, V, S } = window.kit, out = {}, L = F.pose.limbs, H = F.hands.all;
      // Out of the back of the hand.
      const back = (i) => new V(i ? 1 : -1, 0, 0).applyQuaternion(L[(i ? 'right ' : 'left ') + 'forearm'].turn);
      const thumb = (side) => new V(0, 0, -1).applyQuaternion(L[side + 'forearm'].turn);
      for (const [name, x, z, yaw] of [['starboard', 3.43, 1, S], ['port', -3.43, 1, -S], ['stern', 0, 10.5, Math.PI]]) {
        stand(x, z, yaw); look(-1.3); const o = out[name] = { jump: 0, arm: 0, above: -9, thumbs: 9, palm: 9, past: 9, below: -9, body: 9, fold: 9, grab: 9, over: [], along: [] }, was = {};
        const n = new V(l.peek.rail.x, 0, l.peek.rail.z), right = new V(-n.z, 0, n.x);
        const see = () => ['left ', 'right '].forEach((side, i) => { const e = L[side + 'forearm'].at, h = H.find((q) => q.side === (i ? 1 : -1));
          o.jump = Math.max(o.jump, was[side] ? e.distanceTo(was[side]) : 0); was[side] = e.clone(); o.arm = Math.max(o.arm, L[side + 'forearm'].long);
          { const a = L[side + 'upper arm'].at; { const c = e.clone().sub(L.chest.at).applyQuaternion(L.chest.turn.clone().invert()); if (c.y > -0.05 && c.y < 0.42) o.body = Math.min(o.body, Math.max(Math.abs(c.x) - 0.17, Math.abs(c.z) - 0.11)); } o.fold = Math.min(o.fold, a.clone().sub(e).angleTo(h.at.clone().sub(e))); }
          o.above = Math.max(o.above, e.y - l.peek.rail.top); if (!h.cap.hang) o.palm = Math.min(o.palm, back(i).y); });
        const rest = () => { step(40, see); let over = ''; ['left ', 'right '].forEach((side, i) => { const e = L[side + 'forearm'].at, h = H.find((q) => q.side === (i ? 1 : -1)); if (h.cap.over) { over += side[0]; o.past = Math.min(o.past, e.dot(n) - l.peek.rail.outer); o.below = Math.max(o.below, e.y - l.peek.rail.top); o.grab = Math.min(o.grab, back(i).dot(n), thumb(side).y); } if (!at) o.thumbs = Math.min(o.thumbs, thumb(side).dot(right) * (i ? -1 : 1)); });
          o.over.push(over); o.along.push(H.map((h) => +h.at.dot(right).toFixed(2))); };
        let at = 0; for (const to of [0, 0.7, -0.7, 1, 0]) { const from = at; step(30, (i, u) => { l.yaw = yaw + from + (to - from) * u; see(); }); at = to; rest(); }
      }
      // Holding something in front of it, the thumb is up, not down.
      stand(1.5, 7, 0); take('lantern'); out.held = thumb('right ').y;
      return out;
    });
  };
  const gentle = async () => {
    const page = await open({ reducedMotion: 'reduce' });
    return page.evaluate(() => { const { l, k, step, stand, S } = window.kit; stand(3.43, 1, S); l.pitch = -1.35; step(20); const early = k.by; step(100); return { early, by: k.by }; });
  };
  const [v, h, w, g, a, b] = await Promise.all([views(), hands(), swell(), gentle(), aside(), trunk()]);
  const s = JSON.stringify; console.log(s(v), '\n' + s(h), '\n' + s(w), s(g), '\n' + s(a));
  assert.ok(v.sea.by === 0 && v.half.by > 0.3 && v.half.by < 0.7 && v.full.by > 0.99 && v.full.y < -0.3, `further down, further out ${s(v)}`);
  assert.ok(v.view.eye > 4.15 && v.cam < 0.02, `the eyes are out beyond the cap and the hull ${s(v.view)}`);
  assert.ok(v.up.by < 0.01 && v.up.jump < 0.08, `up again, smoothly back ${s(v.up)}`);
  assert.ok(v.port.by > 0.99 && v.port.x < -0.7 && v.turned.by < 0.01, `to port; back when turned away ${s([v.port, v.turned])}`);
  assert.ok(v.walkedUp.x > 3.2 && v.walkedUp.by === 0 && v.turnedTo.by === 0, `a gaze already on the deck stays there ${s([v.walkedUp, v.turnedTo])}`);
  assert.ok(v.again.by > 0.99 && v.far.by === 0, `up and down again goes over; from afar nothing ${s([v.again, v.far])}`);
  assert.ok(v.bow.out > 0.25 && v.bow.out < 0.4 && v.bow.y > 0.05 && v.bow.top > 1.4 && v.stern.by > 0.95 && v.stern.z > 0.25 && v.stem.by === 0, `on its toes at the bow and the stern, not over the stem ${s([v.bow, v.stern, v.stem])}`);
  assert.ok(v.ends.stern.z > 10.5 && v.ends.stern.z < 10.6 && v.ends.quarter.z > 9.8 && v.ends.quarter.x > 1.3 && v.ends.bow.z < -9.6, `right up to the wall at both ends ${s(v.ends)}`);
  assert.ok(v.bow.sole > 0.8 && v.bow.ankle > 0.12 && v.bow.long < 1.06, `its heels up, legs not stretched ${s(v.bow)}`);
  assert.ok(v.along.by > 0.95 && v.along.pace > 0.8 && v.along.pace < 1.2 && v.away.by < 0.05 && v.away.x < 2.7, `half speed along, free to leave ${s([v.along, v.away])}`);
  assert.ok(v.pose.legs < 1.2 && v.pose.head > 0.5 && v.pose.hips < 0.3, `the figure bends at the hips ${s(v.pose)}`);
  assert.ok(v.pose.hands.every((q) => q.rests && q.x > 0.5 && q.x < 0.65 && Math.abs(q.y - 1.03) < 0.06), `both empty hands on the cap ${s(v.pose.hands)}`);
  assert.ok(v.crawl.both === 0 && v.crawl.moves.every((n) => n >= 2) && v.crawl.still.every((n) => n > 25) && v.crawl.arm < 1.3 && v.crawl.elbow < 0.18 && v.crawl.jump < 0.12,
    `hands go one after the other, elbows low over the cap, nothing jumps ${s(v.crawl)}`);
  for (const [name, q] of Object.entries(h).filter(([n]) => / /.test(n))) {
    assert.ok(q.out.held && q.by > 0.95, `${name}: peeks holding it ${s(q)}`);
    if (!/crate/.test(name)) assert.ok(q.out.x > 3.95, `${name}: goes out along ${s(q)}`);
    assert.ok(q.back.held && q.back.y > 1.7 && q.after < 0.05 && (/up/.test(name) || q.back.x < 3.6), `${name}: comes back over the rail ${s(q)}`);
    assert.deepEqual(q.rests, /crate/.test(name) ? [false, false] : [false, true], `${name}: only an empty hand rests`);
  }
  assert.ok(h.sunk.x > 3.95 && h.sunk.y < 1, `dropped into the sea ${s(h.sunk)}`);
  assert.ok(h.lifted.carried && h.lifted.by > 0.98 && h.lifted.out.x > 3.9 && h.lifted.low > 0 && h.lifted.back.held && h.lifted.back.x < 3.4,
    `a lifted chair stays in the hand out there, and comes back ${s(h.lifted)}`);
  assert.ok(h.chair.held && h.chair.still && h.chair.by === 0, `not while dragging the chair ${s(h.chair)}`);
  assert.ok(h.deck.by > 0.95 && !h.deck.pick, `no grabbing back through the rail ${s(h.deck)}`);
  assert.ok(w.far < 0.05 && w.leg < 1.2 && w.fast < 0.3, `steady in the swell ${s(w)}`);
  assert.ok(g.by > 0.95 && g.early < 0.75, `gentler with reduced motion ${s(g)}`);
  for (const name of ['starboard', 'port', 'stern']) {
    const q = a[name], [ahead, left, right] = q.along;
    assert.ok(q.jump < 0.12 && q.arm < 1.4 && q.fold > 0.3 && q.palm > 0.5 && q.body > 0.02, `${name}: looking aside, arms smooth, never folded flat, clear of the body, palms down ${s(q)}`);
    assert.ok(q.thumbs > 0.4, `${name}: looking straight out, thumbs towards each other ${s(q)}`);
    if (name === 'stern') assert.ok(q.above < 0.1 && q.over.join() === ',,,,', `${name}: elbows on the high rail ${s(q)}`);
    else {
      assert.equal(q.over.join(), ',r,l,r,', `${name}: only looking aside, the other arm goes over the edge`);
      assert.ok(q.past > 0.03 && q.below < -0.1 && q.grab > 0.5, `${name}: it hangs outside, palm to the ship, thumb up ${s(q)}`);
      assert.ok(left[0] < 0 && right[1] > 0, `${name}: its hand grabs along towards the look ${s(q.along)}`);
    }
    assert.ok(left[1] < ahead[1] - 0.05 && right[0] > ahead[0] + 0.05, `${name}: the hand on that side reaches along with the look ${s(q.along)}`);
  }
for (const [name, q] of Object.entries(b)) assert.ok(q.deep < 0.03 && q.jump < 0.12 && q.elbow < 0.25, `${name}: the body stays out of the rail, smoothly ${s(q)}`);
  for (const [name, q] of Object.entries(b)) assert.ok(q.arm < (/crate/.test(name) ? 1.5 : 1.3) && q.uneven < 0.2 && q.fold > 45 && q.held, `${name}: arms hold on, neither stretched nor folded ${s(q)}`);
  assert.ok(a.held > 0.2, `thumb up holding something ${a.held}`);
  assert.deepEqual(errors, []);
  console.log('Peek checks passed.');
} finally { await browser.close(); }
