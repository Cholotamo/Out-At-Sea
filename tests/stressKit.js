/**
 * For stress.mjs and others. In the page, `installKit` makes `window.kit`: fingers on the screen, setting the scene, the one
 * measure of an arm, and a watch on every frame for leaps and lost holds. The clock it all runs on is `installClock` in tests/kit.js.
 */

/** An upper arm further across the chest than its hand has to be, or up and behind: by the `aim` of `kit.arm()`. */
export const ACROSS = 0.2;
export const armBad = ([out, up, back, hand], across = ACROSS) => out < Math.min(-0.45, hand - across) || up > 0 && back > 0.15;

export function installKit() {
  const t = window.__littleTugTest, P = t.player, clock = window.testClock;
  const V = t.eyePos().constructor, W = innerWidth, H = innerHeight;
  const stage = document.getElementById('stage'), zone = document.getElementById('joystickZone');
  const prop = (n) => t.props.find((p) => p.name === n), fixture = (n) => t.constrained.find((c) => c.name === n);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const S = -Math.PI / 2, FLOOR = 1.33, DECK = 1.68;   // S: looking to starboard
  const rel = (p) => t.sceneState.boatRoot.worldToLocal(p.clone()).multiplyScalar(t.sceneState.boatRoot.getWorldScale(new V()).x);

  /* ----- The watch: once per frame ----- */
  let w = null;
  /** Start watching. `keep`: things that must stay in the hand until `letGo(name)`. */
  function watch(...keep) {
    return w = { keep: new Set(keep), lost: [], eye: 0, eyeAt: '', leap: 0, leapAt: '', arm: 0, armAt: '', bent: [0, 0], elbow: 0, elbowAt: '', bad: '', t0: clock.t, was: null };
  }
  const letGo = (n) => w && w.keep.delete(n);
  const phase = () => `${((clock.t - (w ? w.t0 : 0)) / 1000).toFixed(2)}s sit:${P.sit.phase || '-'} peek:${P.peek.by.toFixed(2)}/${P.peek.drawer.by.toFixed(2)}`;
  const L = P.figure.pose.limbs, Q = L.chest.turn.constructor, DOWN = new V(0, -1, 0);
  /**
   * An arm of the player's figure as it is posed, from the chest: `shoulder`, `elbow`, `hand`; `roll`, degrees its upper arm is rolled
   * about its length, and `over`, how far that is beyond what a shoulder does (100 inwards, 70 outwards, `more` allowed); `aim`: its upper arm
   * to its own side, up and back, each -1..1, and how far to that side the hand is. The only measure of an arm in the tests, and from its limbs alone,
   * on purpose apart from what posed them (src/player/figure/joints.js): a fault there does not hide itself here.
   */
  function arm(side, limbs = L, more = 0) {
    const s = side > 0 ? 'right ' : 'left ', up = limbs[s + 'upper arm'], fore = limbs[s + 'forearm'], back = limbs.chest.turn.clone().invert();
    const local = (at) => at.clone().sub(limbs.chest.at).applyQuaternion(back);
    const shoulder = local(up.at), elbow = local(fore.at), hand = local(new V(0, -0.34 * fore.long, 0).applyQuaternion(fore.turn).add(fore.at));
    const u = elbow.clone().sub(shoulder).normalize(), f = hand.clone().sub(elbow).normalize(), to = hand.clone().sub(shoulder).normalize();
    const aim = [u.x * side, u.y, u.z, to.x * side], straight = u.angleTo(f) < 0.5;   // its elbow hardly shows then
    f.applyQuaternion(new Q().setFromUnitVectors(DOWN, u).invert());
    const roll = Math.atan2(-f.x * side, -f.z) * 180 / Math.PI;
    return { shoulder, elbow, hand, aim, roll, over: straight ? 0 : Math.max(0, roll - 100 - more, -70 - more - roll) };
  }
  /** How deep in the trunk a place from the chest is, m; as wide and deep as its jacket is drawn. */
  const inChest = (q) => (q.y < -0.075 || q.y > 0.33 ? 0 : Math.max(0, 1 - Math.hypot(q.x / 0.2, q.z / 0.132)) * 0.132);
  /** Leaning on the rail a shoulder does 23 degrees more. */
  const armNow = (side) => arm(side, L, P.figure.hands.all.find((h) => h.side === side).cap ? 23 : 0);
  function see() {
    if (!w) return;
    const e = rel(t.eyePos()), now = { e, yaw: P.yaw, pitch: P.pitch, things: {}, arms: [armNow(1), armNow(-1)] }, was = w.was;
    if (!isFinite(e.x + e.y + e.z + P.yaw + P.pitch)) w.bad = 'eyes not a number at ' + phase();
    t.holdList().forEach((h) => { now.things[h.prop.name] = rel(h.prop.group.position); });
    if (was) {
      const d = e.distanceTo(was.e);
      if (d > w.eye) { w.eye = d; w.eyeAt = phase(); }
      for (const n in now.things) if (was.things[n]) {   // as seen: next to the eyes
        const s = now.things[n].distanceTo(was.things[n]);
        if (s > w.leap) { w.leap = s; w.leapAt = n + ' ' + phase(); }
      }
    }
    if (w.settle > 0) { w.settle--; w.bent = [0, 0]; } else now.arms.forEach((a, i) => {
      const at = () => `${i ? 'left' : 'right'}, rolled ${a.roll.toFixed(0)} deg, ${phase()}`;
      // Swinging round through there for a moment is not being bent like that.
      w.bent[i] = a.over > 3 ? w.bent[i] + 1 / 60 : 0;
      if (w.bent[i] > w.arm) { w.arm = w.bent[i]; w.armAt = at(); }
      const d = was ? a.elbow.distanceTo(was.arms[i].elbow) : 0;
      if (d > w.elbow) { w.elbow = d; w.elbowAt = at(); }
    });
    for (const n of w.keep) if (!t.holdForProp(prop(n) || fixture(n))) { w.lost.push(n + ' ' + phase()); w.keep.delete(n); }
    w.was = now;
  }
  function run(ms, each) {
    const n = Math.max(1, Math.round(ms * 60 / 1000));
    for (let i = 0; i < n; i++) { if (each) each((i + 1) / n, i); clock.frame(); see(); }
  }

  /* ----- Fingers ----- */
  let id = 100;
  const on = {};
  const emit = (f, type) => f.el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: f.id, pointerType: 'touch', clientX: f.x, clientY: f.y }));
  function down(name, x, y) {
    const r = zone.getBoundingClientRect(), inZone = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    const f = on[name] = { id: ++id, x, y, el: inZone ? zone : stage };
    emit(f, 'pointerdown'); return f;
  }
  const move = (name, x, y) => { const f = on[name]; f.x = x; f.y = y; emit(f, 'pointermove'); };
  const up = (name) => { const f = on[name]; if (f) { delete on[name]; emit(f, 'pointerup'); } };
  const cancelAll = () => { window.dispatchEvent(new Event('blur')); Object.keys(on).forEach((k) => delete on[k]); };
  function tap(at) { down('tap', at.x, at.y); run(60); up('tap'); }
  /** Both fingers of a pair tap, or of a pinch, a little above the middle. */
  const pairTap = (x, y = 0.3 * H) => { for (let i = 0; i < 2; i++) { down('a', x - 35, y); down('b', x + 35, y); run(70); up('a'); up('b'); run(110); } };
  const hand = (side) => pairTap(side < 0 ? 0.2 * W : 0.8 * W, 0.12 * H);
  /** Two fingers, `px` further apart (pulls in) or closer (pushes off) over `ms`; `keep` leaves them down, `each` sees every frame. */
  function pinch(px, ms, keep, each) {
    const y = 0.22 * H, m = W / 2, from = on.a ? on.b.x - on.a.x : px > 0 ? 60 : 60 - px;
    if (!on.a) { down('a', m - from / 2, y); down('b', m + from / 2, y); }
    run(ms, (u) => { const g = from + px * u; move('a', m - g / 2, y); move('b', m + g / 2, y); if (each) each(); });
    if (!keep) { up('a'); up('b'); }
  }
  /** One finger drags the view to `yaw`, `pitch` over `ms`. */
  function look(yaw, pitch, ms = 500) {
    let x = W / 2, y = 0.3 * H; down('look', x, y);
    run(ms, (u) => { const left = 1 - u, k = 1 / Math.max(1, Math.round(left * ms * 0.06) + 1);
      x -= wrap(yaw - P.yaw) * k / 0.0042; y -= (pitch - P.pitch) * k / 0.0042; move('look', x, y); });
    run(20); up('look');
  }
  /** The thumb on the stick, `x` right and `y` ahead; it stays until `stick(0, 0)`. */
  function stick(x, y) {
    if (!x && !y) { up('stick'); return; }
    const r = zone.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (!on.stick) down('stick', cx, cy);
    move('stick', cx + 60 * x, cy - 60 * y);
  }
  /** Where on the screen a finger touches it, nearest its middle; null when it cannot. */
  function spot(p) {
    t.camera.updateMatrixWorld();
    const hits = [];
    for (let nx = -0.95; nx < 1; nx += 0.06) for (let ny = -0.95; ny < 1; ny += 0.04) { const k = t.pickProp(nx, ny); if (k && k.prop === p) hits.push([nx, ny]); }
    if (!hits.length) return null;
    const m = [0, 1].map((i) => hits.reduce((a, q) => a + q[i], 0) / hits.length);
    const best = hits.sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0];
    return { x: (best[0] + 1) / 2 * W, y: (1 - best[1]) / 2 * H };
  }
  /** A tap on it, waited out until it counts as a lone one. */
  function use(p) { const at = spot(p); if (!at) return false; tap(at); run(320); return true; }
  function doubleTap(p) { const at = spot(p); if (!at) return false; tap(at); run(100); tap(at); run(40); return true; }

  /* ----- Setting the scene: not part of what is tested ----- */
  function place(p, x, y, z, yaw = 0) {
    p.body.setTranslation({ x, y, z }, true);
    p.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  function stand(x, z, yaw = 0, pitch = 0) {
    Object.assign(P, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
    if (w) { w.was = null; w.settle = 12; }   // put there, not gone there; its arms take some frames to follow
    run(400);
  }
  /** Put it in that hand, `depth` in front. */
  function give(p, side, depth = 0.6) {
    if (typeof p === 'string') p = prop(p);
    const e = t.eyePos(), at = e.clone().addScaledVector(t.lookDir(), depth);
    if (p.kind === 'free') place(p, at.x, at.y, at.z, P.yaw);
    // All of a rope comes along, folded up on the spot; one segment put there alone would be torn away again.
    if (p.tuning.hauled) p.whole.forEach((s, i) => { place(s, at.x, at.y, at.z, P.yaw); if ((i - p.whole.indexOf(p)) % 2) s.body.setRotation({ x: Math.sin(P.yaw / 2), y: 0, z: Math.cos(P.yaw / 2), w: 0 }, true); });
    p.group.position.copy(at); if (p.kind === 'free') p.group.quaternion.setFromAxisAngle(new V(0, 1, 0), P.yaw);
    const h = t.grabProp({ prop: p, point: at.clone(), dist: depth }, 'touch', side);
    run(400); return h;
  }
  /** Both hands empty; what is just coming out of a pocket cannot be let go of until it has. */
  function drop() { for (let i = 0; i < 60 && t.getHeld(); i++) { t.releaseGrab(false); if (t.getHeld()) run(16); } }
  const HALF = 0.525;
  /** The chair at x, z facing `yaw`, dragged in that hand by its back rail, from behind. */
  function takeChair(x, z, yaw, side = 1, floor = FLOOR, d = 0.75) {
    const c = prop('chair');
    place(c, x, floor + HALF, z, yaw);
    stand(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, yaw + Math.PI, -0.5);
    const b = c.body.translation(), g = new V(b.x - Math.sin(yaw) * 0.2, b.y + 0.45, b.z - Math.cos(yaw) * 0.2);
    t.grabProp({ prop: c, point: g, dist: g.distanceTo(t.eyePos()) }, 'touch', side); run(400);
    return c;
  }
  const seat = () => { const r = use(prop('chair')); run(2300); return r; };
  const held = (n) => !!t.holdForProp(prop(n));
  const pocket = (n) => { const q = t.getPockets(); return q[1] === n ? 1 : q[-1] === n ? -1 : 0; };
  const at = (n) => rel((prop(n) || fixture(n)).group.position);
  const eyes = () => rel(t.eyePos());
  /** The figure's face, in the world. */
  const face = () => new V(0, 0.14, -0.09).applyQuaternion(L.head.turn).add(L.head.at).add(t.sceneState.playerFigure.position);
  /** A drawer pulled out by `out` m, or shut. */
  const slide = (d, out) => { const a = d.joint.anchor; d.latchEngaged = !out; d.body.setTranslation({ x: a.x - out, y: a.y, z: a.z }, true); d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); };
  const toEye = (n) => prop(n).group.position.distanceTo(t.eyePos());
  /** What the watch saw; it ends. */
  const report = () => { const o = { lost: w.lost, eye: w.eye, eyeAt: w.eyeAt, leap: w.leap, leapAt: w.leapAt, arm: w.arm, armAt: w.armAt, elbow: w.elbow, elbowAt: w.elbowAt, bad: w.bad }; w = null; return o; };

  document.body.classList.add('touch');
  // The loose rope, as in `kit.js`, for the pages that are not opened by it.
  if (t.ropes && !window.keepCoils) t.ropes.forEach((r) => { if (r.spec.startsCoiled) { r.spec.startsCoiled = false; t.respawnProp(r.segments[0]); } });
  t.setSeaCalm(true); t.startPlay(true); run(500);
  window.kit = { t, P, V, S, arm, inChest, W, H, FLOOR, DECK, HALF, clock, prop, fixture, wrap, rel, watch, letGo, phase, run, on, down, move, up, cancelAll, tap, pairTap,
    hand, pinch, look, stick, spot, use, doubleTap, place, stand, give, drop, takeChair, seat, held, pocket, at, eyes, toEye, face, slide, report };
}
