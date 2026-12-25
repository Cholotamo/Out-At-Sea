/**
 * @module physics/figureMotion
 * The movement the braced figure's muscles aim for: recordings of a person standing,
 * walking and turning on the spot, blended by how fast it goes and turns, and getting up. It only
 * says how each limb should be turned; joints, balance and floor do the rest.
 * The recordings are baked by tools/figureMotion.mjs.
 */

import { THREE } from "../lib/three.js";
import LOOPS from "../assets/motion/figure.json";
import { FIGURE_MOTION, FIGURE_WALK } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatLocalToWorldDir, boatWorldToLocalDir } from "./boatPhysics.js";

// The order of limbs in the recordings; before them, how far the hips are to the side and how high.
var ORDER = ["pelvis", "chest", "head", "right upper arm", "left upper arm", "right forearm", "left forearm",
  "right thigh", "left thigh", "right shin", "left shin", "right foot", "left foot"];
// Left and right of each limb in that order, for a movement seen in a mirror.
var OTHER = [0, 1, 2, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11];
/** Getting up, by how it lies. Its frames start with where the hips are from where they end up. */
export var RISES = { front: LOOPS.front, back: LOOPS.back, side: LOOPS.side };
var UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
var DOWN = new THREE.Vector3(0, -1, 0), OUT = new THREE.Vector3(0, 0, 1);
var _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _v = new THREE.Vector3(), _hips = new THREE.Vector3();

/** A figure's own place in the recordings. `turns` are limb rotations facing -z; `face` is the way it means to face, boat-local. */
export function newMotion() {
  var turns = {};
  ORDER.forEach(function (name) { turns[name] = new THREE.Quaternion(); });
  return { turns: turns, facing: new THREE.Quaternion(), face: null, tall: 0, side: 0, sway: 0,
    // Middle of each foot from the middle of the hips, right and left, how far it is off the floor,
    // and how much it is in the air (0..1): in a walk it hardly clears the floor, so there by going forward.
    feet: [new THREE.Vector3(), new THREE.Vector3()], lift: [0, 0], swing: [0, 0],
    // How it was turned when it got up, and how much of that is left (1..0).
    from: ORDER.map(function () { return new THREE.Quaternion(); }), after: 0,
    // `arms`: how far they are thrown out to balance; `free`: s it stood steady since you last held it.
    stand: 0, phase: 0, walk: 0, turn: 0, legs: 0, lean: 0, look: 0, going: 0, arms: 0, free: 0 };
}

/** Add a loop at `phase` (0..1) with this much weight; quaternions are summed and normalised at the end. */
function add(motion, loop, phase, weight) {
  if (weight < 1e-3) return;
  var frames = loop.frames, at = (phase % 1) * frames.length, i = Math.floor(at), u = at - i;
  var a = frames[i], b = frames[(i + 1) % frames.length];
  motion.side += weight * (a[0] + (b[0] - a[0]) * u);
  motion.tall += weight * (a[1] + (b[1] - a[1]) * u);
  ORDER.forEach(function (name, k) {
    var sum = motion.turns[name], j = 2 + 4 * k;
    _q.set(a[j], a[j + 1], a[j + 2], a[j + 3]); _p.set(b[j], b[j + 1], b[j + 2], b[j + 3]);
    _q.slerp(_p, u);
    var w = _q.x * sum.x + _q.y * sum.y + _q.z * sum.z + _q.w * sum.w < 0 ? -weight : weight;
    sum.set(sum.x + _q.x * w, sum.y + _q.y * w, sum.z + _q.z * w, sum.w + _q.w * w);
  });
}

/** Take the pose of getting up at `clock` seconds. Returns where the hips are, facing -z. */
export function showRise(m, name, mirror, clock) {
  var clip = RISES[name], last = clip.frames.length - 1, at = Math.min(1, clock / clip.time) * last;
  var i = Math.min(last - 1, Math.floor(at)), u = at - i, a = clip.frames[i], b = clip.frames[i + 1], s = mirror ? -1 : 1;
  ORDER.forEach(function (limb, k) {
    var j = 3 + 4 * (mirror ? OTHER[k] : k);
    _q.set(a[j], a[j + 1] * s, a[j + 2] * s, a[j + 3]); _p.set(b[j], b[j + 1] * s, b[j + 2] * s, b[j + 3]);
    m.from[k].copy(m.turns[limb].copy(_q).slerp(_p, u));
  });
  return _hips.set((a[0] + (b[0] - a[0]) * u) * s, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
}

/** Which way it faces over the deck, as a yaw in the boat's own frame. */
export function facingOf(figure) {
  var r = figure.byName.pelvis.body.rotation();
  boatWorldToLocalDir(_v.set(0, 0, -1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)), _v);
  return Math.atan2(-_v.x, -_v.z);
}
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

/** Move on by one step. `busy` when its feet are catching it. */
export function stepMotion(figure, busy) {
  var M = FIGURE_MOTION, m = figure.motion, W = LOOPS.walk;
  var now = facingOf(figure);
  if (m.face === null) m.face = now;
  // It means to keep facing its way; shoved round, it settles for where it ended up.
  m.face += figure.spin * PHYS_DT;
  var off = wrap(now - m.face);
  if (Math.abs(off) > M.turned) m.face += off - Math.sign(off) * M.turned;

  // Slower than recorded, it takes shorter steps as well as fewer.
  var ratio = Math.min(1.2, figure.pace / W.speed), want = busy ? 0 : (Math.sqrt(0.5625 + ratio) - 0.75) / 0.5;
  var ease = PHYS_DT / M.blend;
  m.walk += Math.max(-ease, Math.min(ease, want - m.walk));
  var round = LOOPS[figure.spin > 0 ? "turn left" : "turn right"];
  var spin = busy ? 0 : Math.min(1, Math.abs(figure.spin / round.spin)) * Math.max(0, 1 - 2 * m.walk);
  m.turn += Math.max(-ease, Math.min(ease, spin - m.turn));
  m.legs = Math.min(1, (m.walk + m.turn) * M.legs);

  // The foot it stands on keeps the time: further behind than recorded, it steps sooner.
  // Held back, its feet slow down with it but never stop trying.
  var keep = m.walk > 0.05 ? Math.max(M.strain, Math.min(1.7, 1 + M.keep * trailing(figure, m))) : 1;
  m.going += (keep - m.going) * PHYS_DT / 0.08;
  if (m.walk + m.turn > 0.01) {
    var walkRate = (0.75 + 0.25 * m.walk) * m.going / W.time;
    var turnRate = Math.max(0.7, Math.abs(figure.spin / round.spin)) / round.time;
    m.phase = (m.phase + PHYS_DT * (m.walk * walkRate + m.turn * turnRate) / (m.walk + m.turn)) % 1;
  } else m.phase = figure.lastFoot ? 0.57 : 0.07;   // set off with the foot that did not step last
  m.stand = (m.stand + PHYS_DT / LOOPS.stand.time) % 1;

  var before = m.side; m.side = m.tall = 0;
  ORDER.forEach(function (name) { m.turns[name].set(0, 0, 0, 0); });
  var moving = Math.min(1, m.walk + m.turn), part = m.walk + m.turn || 1;
  add(m, LOOPS.stand, m.stand, 1 - moving);
  add(m, W, m.phase, moving * m.walk / part);
  add(m, round, m.phase, moving * m.turn / part);
  ORDER.forEach(function (name) { m.turns[name].normalize(); });
  m.sway = Math.max(-0.5, Math.min(0.5, (m.side - before) / PHYS_DT));

  if (m.after > 0) {   // just up: from there into standing
    m.after = Math.max(0, m.after - PHYS_DT / M.settle);
    var left = m.after * m.after * (3 - 2 * m.after);
    ORDER.forEach(function (name, k) { m.turns[name].slerp(m.from[k], left); });
  }
  placeFeet(m);

  // It leans into setting off and back into stopping, and looks where it is about to go.
  var push = (figure.pace - m.pace) / PHYS_DT || 0; m.pace = figure.pace;
  m.lean += (Math.max(-1, Math.min(1, push / FIGURE_WALK.quicken)) * M.lean - m.lean) * PHYS_DT / 0.15;
  m.look += (Math.max(-M.look, Math.min(M.look, figure.lookOff || 0)) - m.look) * PHYS_DT / 0.2;
  _q.setFromAxisAngle(RIGHT, -m.lean);
  ["chest", "head", "right upper arm", "left upper arm", "right forearm", "left forearm"].forEach(function (name) { m.turns[name].premultiply(_q); });
  // Catching itself, its arms go out; not just after you hauled it up by them, still twisted.
  var out = busy && m.free > M.untwist;
  m.arms += ((out ? 1 : 0) - m.arms) * PHYS_DT / (out ? 0.12 : 0.4);
  if (m.arms > 0.01) [["right ", 1], ["left ", -1]].forEach(function (arm) {
    _q.setFromAxisAngle(OUT, arm[1] * M.armsOut * m.arms);
    m.turns[arm[0] + "upper arm"].premultiply(_q);
    m.turns[arm[0] + "forearm"].premultiply(_q);
  });
  // The people recorded watched the floor; it keeps its head up.
  m.turns.head.slerp(_q.identity(), M.headUp).premultiply(_q.setFromAxisAngle(UP, m.look));
  m.turns.chest.premultiply(_q.setFromAxisAngle(UP, m.look * 0.3));

  // Its facing in the world: upright, whatever the deck does.
  boatLocalToWorldDir(_v.set(-Math.sin(m.face), 0, -Math.cos(m.face)), _v);
  m.facing.setFromAxisAngle(UP, Math.atan2(-_v.x, -_v.z));
}

/** How much further behind its hips the foot it stands on is than the recording has it, in metres. */
function trailing(figure, m) {
  var i = m.swing[0] < m.swing[1] ? 0 : 1, foot = figure.byName[i ? "left foot" : "right foot"].body.translation();
  _v.copy(foot).sub(figure.byName.pelvis.body.translation()).applyQuaternion(_q.copy(m.facing).invert());
  return _v.z - m.feet[i].z;
}

/** Where the recording has the feet, from the legs' joints in config/figure.js. */
export function placeFeet(m) {
  var low = [0, 0];
  [["right ", 1], ["left ", -1]].forEach(function (leg, i) {
    var was = m.feet[i].z, foot = m.feet[i].set(0.09 * leg[1], -0.08, 0).applyQuaternion(m.turns.pelvis), turn = m.turns[leg[0] + "foot"];
    foot.add(_v.set(0, -0.42, 0).applyQuaternion(m.turns[leg[0] + "thigh"]));
    foot.add(_v.set(0, -0.415, 0).applyQuaternion(m.turns[leg[0] + "shin"]));
    foot.add(_v.set(0, -0.043, -0.05).applyQuaternion(turn));
    m.swing[i] = m.walk < 0.05 ? 0 : Math.max(0, Math.min(1, ((was - foot.z) / PHYS_DT / m.walk - 0.15) / 0.4));
    low[i] = foot.y - 0.04 - 0.125 * Math.abs(_v.set(0, 0, 1).applyQuaternion(turn).y);
  });
  var floor = Math.min(low[0], low[1]);
  [0, 1].forEach(function (i) {
    m.lift[i] = low[i] - floor;
    if (m.turn > m.walk) m.swing[i] = Math.min(1, m.lift[i] / 0.03);
  });
}

/** How a limb is turned from how it hangs standing up, facing -z. */
export function bodyTurn(prop, out) {
  var r = prop.body.rotation();
  return out.set(r.x, r.y, r.z, r.w).multiply(_q.copy(prop.limb.stand).invert());
}
/** Point a limb and the one it carries along a world direction, `bend` the joint between them, seen from `body`. */
export function pointLimb(turns, upper, lower, dir, bend, body) {
  _v.copy(dir).applyQuaternion(_q.copy(body).invert()).normalize();
  turns[upper].copy(body).multiply(_q.setFromUnitVectors(DOWN, _v));
  turns[lower].copy(turns[upper]).multiply(_q.setFromAxisAngle(RIGHT, bend));
}

/** How limb `b` should be turned within limb `a`, in their bodies' own frames. */
export function wantedTurn(figure, a, b, out) {
  var t = figure.motion.turns;
  out.copy(a.limb.stand).invert().multiply(_q.copy(t[a.limb.name]).invert()).multiply(t[b.limb.name]).multiply(b.limb.stand);
  return out;
}
/** How a limb should be turned in the world. */
export function wantedInWorld(figure, limb, out) {
  return out.copy(figure.motion.facing).multiply(figure.motion.turns[limb.limb.name]);
}
