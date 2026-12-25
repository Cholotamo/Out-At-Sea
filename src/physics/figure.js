/**
 * @module physics/figure
 * The figure's joints (soft towards their ends, easing to a resting pose), and what its limbs do as one: being held anywhere counts
 * as holding it, and it comes back aboard whole.
 */

import { THREE } from "../lib/three.js";
import {
  FIGURE_EASE_PULL,
  FIGURE_JOINT_DRAG,
  FIGURE_JOINTS,
  FIGURE_MOTION,
  FIGURE_NATURAL,
  FIGURE_NURSE,
  FIGURE_SOFT_STOP,
  FIGURE_SOFT_STOP_DRAG,
  FIGURE_SOFT_STOP_MAX,
  FIGURE_SOFT_STOP_PULL,
  FIGURE_SOLVER_ITERATIONS
} from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { stepBalance } from "./figureBalance.js";
import { firmness } from "./figureHits.js";
import { handFirm, soreness } from "./figurePain.js";
import { bodyTurn, wantedTurn } from "./figureMotion.js";

// Rapier's own number for turning about x; y and z follow. Its enum is not exported.
var ANG_X = 3;
var _turn = new THREE.Quaternion(), _child = new THREE.Quaternion(), _want = new THREE.Quaternion(), _along = new THREE.Vector3();
var _pull = new THREE.Vector3(), _down = new THREE.Vector3(), _v = new THREE.Vector3(), _arm = new THREE.Vector3();

/** Joint the limbs together, once their bodies stand in their starting pose. */
export function initFigure() {
  var figure = worldState.figure;
  if (!figure) return;
  figure.limbs.forEach(function (prop) {
    prop.body.setAdditionalSolverIterations(FIGURE_SOLVER_ITERATIONS);
  });
  FIGURE_JOINTS.forEach(function (spec) {
    (spec.sides ? [1, -1] : [0]).forEach(function (side) { joinLimbs(figure, spec, side); });
  });
  // Hauled up by its arms they can end up wrapped round its own body, where its muscles
  // cannot get them out. Braced, they pass through it and each other: joints that
  // hold nothing, only there because a joint can switch off contact between its two.
  var at = { x: 0, y: 0, z: 0 }, free = globalThis.RAPIER.JointData.generic(at, at, { x: 1, y: 0, z: 0 }, 0);
  function pass(a, b) {
    figure.passes.push(physicsState.world.createImpulseJoint(free, figure.byName[a].body, figure.byName[b].body, true));
  }
  ["upper arm", "forearm"].forEach(function (left) {
    ["left ", "right "].forEach(function (side) { pass(side + left, "head"); });
    ["upper arm", "forearm"].forEach(function (right) { pass("left " + left, "right " + right); });
  });
  ["left forearm", "right forearm"].forEach(function (arm) {
    ["chest", "pelvis", "left thigh", "right thigh"].forEach(function (other) { pass(arm, other); });
  });
}

function joinLimbs(figure, spec, side) {
  var RAPIER = globalThis.RAPIER, prefix = side > 0 ? "right " : "left ";
  function limb(name) { return figure.byName[name] || figure.byName[prefix + name]; }
  var a = limb(spec.a), b = limb(spec.b);
  function anchor(prop) {
    var c = prop.limb.rest;
    return new THREE.Vector3(side < 0 ? -spec.at[0] : spec.at[0], spec.at[1], spec.at[2])
      .sub(c).applyQuaternion(prop.limb.stand.clone().invert());
  }
  var data = spec.hinge ?
    RAPIER.JointData.revolute(anchor(a), anchor(b), { x: 1, y: 0, z: 0 }) :
    RAPIER.JointData.spherical(anchor(a), anchor(b));
  var joint = physicsState.world.createImpulseJoint(data, a.body, b.body, true);
  joint.setContactsEnabled(false);
  // Ball joints have limits and motors on each axis too, only not in the public
  // class, so these go straight to the joint set underneath. A hinge is its x.
  var axes = (spec.hinge ? [spec.hinge] : [spec.x, spec.y, spec.z]).map(function (range, i) {
    var lo = range[0], hi = range[1], ease = spec.ease[i];
    if (side < 0 && i > 0) { var t = lo; lo = -hi; hi = -t; ease = -ease; }
    joint.rawSet.jointSetLimits(joint.handle, ANG_X + i, lo, hi);
    // How near either stop the joint may come before it starts pushing back;
    // never so early that the resting pose is inside that part.
    var soft = Math.min(FIGURE_SOFT_STOP_MAX, (hi - lo) * FIGURE_SOFT_STOP);
    return { id: ANG_X + i, ease: ease, softLo: Math.min(lo + soft, ease), softHi: Math.max(hi - soft, ease),
      stand: side < 0 && i > 0 ? -spec.stand[i] : spec.stand[i], aim: 0, lo: lo, hi: hi, eased: false };
  });
  axes.forEach(function (axis) { axis.aim = axis.stand; });
  var made = { joint: joint, a: a, b: b, spec: spec, side: side, axes: axes, want: null, thin: 0, stiff: 1 };
  if (spec.reach) {
    var inertia = b.body.principalInertia();
    made.thin = Math.min(inertia.x, inertia.y, inertia.z);   // about its length
    made.stand = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(axes[0].stand, axes[1].stand, axes[2].stand, "YXZ"));
  }
  axes.forEach(function (axis) { driveAxis(made, axis, axis.ease, 0); });
  figure.joints.push(made);
}

/**
 * Pull one axis towards its resting angle, and harder back from a stop it nears.
 * `brace` (0..1) hands it over to the muscles, which aim for the standing pose.
 */
function driveAxis(made, axis, angle, brace) {
  var edge = Math.max(axis.softLo, Math.min(axis.softHi, angle)), over = angle - edge;
  if (!over && !brace && axis.eased) return;   // nothing changed since last time
  axis.eased = !over && !brace;
  var loose = 1 - brace, ease = FIGURE_EASE_PULL * loose, hold = made.spec.reach ? 0 : made.spec.hold * brace * made.stiff, soft = 0;
  var drag = FIGURE_JOINT_DRAG * loose + 2 * Math.sqrt(made.spec.hold * made.stiff) * brace;   // no overshoot
  if (over) {
    var room = over < 0 ? axis.softLo - axis.lo : axis.hi - axis.softHi;
    soft = FIGURE_SOFT_STOP_PULL * loose;
    drag += FIGURE_SOFT_STOP_DRAG * loose * Math.min(1, Math.abs(over) / Math.max(room, 1e-3));
  }
  var pull = Math.max(ease + hold + soft, 1e-6);
  made.joint.rawSet.jointConfigureMotor(made.joint.handle, axis.id,
    (ease * axis.ease + hold * axis.aim + soft * edge) / pull, 0, pull, drag);
}

/** Turn a braced shoulder or neck towards its standing pose by the shortest way, its limits out of the way. */
function reachPose(made, brace) {
  if (!brace) return;
  made.axes.forEach(function (axis) {
    if (axis.wide) return;
    axis.wide = true;
    made.joint.rawSet.jointSetLimits(made.joint.handle, axis.id, -4, 4);
  });
  var p = made.a.body.rotation(), q = made.b.body.rotation();
  _turn.set(p.x, p.y, p.z, p.w).multiply(made.want || made.stand).multiply(_child.set(-q.x, -q.y, -q.z, q.w));
  var half = Math.acos(Math.min(1, Math.abs(_turn.w))), sin = Math.sin(half);
  if (sin < 1e-4) return;
  // Upset, or held by you, its arms are no stronger than they need to be.
  var firm = made.want && !heldAsWhole(made.b) ? Math.max(worldState.figure.sure, worldState.figure.motion.arms * FIGURE_MOTION.armsFirm,
    made.side ? handFirm(worldState.figure, made.side) : 0) : 0;
  var pull = made.spec.reach + ((made.b.limb.kind === "head" ? FIGURE_MOTION.neck : FIGURE_MOTION.arms) - made.spec.reach) * firm;
  if (made.side) pull *= 1 - handFirm(worldState.figure, made.side);   // holdArm does the rest
  var k = (_turn.w < 0 ? -1 : 1) * Math.min(1, 2 * half) / sin * pull * brace * PHYS_DT;
  // A limb weighs next to nothing about its own length: pulled as hard that way, it shakes.
  _along.set(0, 1, 0).applyQuaternion(_child.copy(made.b.limb.stand).invert()).applyQuaternion(_child.set(q.x, q.y, q.z, q.w));
  var twist = _turn.x * _along.x + _turn.y * _along.y + _turn.z * _along.z;
  // Hauled up by them, though, only that strength untwists its arms.
  twist *= firm * (Math.min(1, FIGURE_MOTION.twist * made.thin / (PHYS_DT * PHYS_DT) / pull) - 1);
  _turn.x += _along.x * twist; _turn.y += _along.y * twist; _turn.z += _along.z * twist;
  made.b.body.applyTorqueImpulse({ x: _turn.x * k, y: _turn.y * k, z: _turn.z * k }, true);
  made.a.body.applyTorqueImpulse({ x: -_turn.x * k, y: -_turn.y * k, z: -_turn.z * k }, true);
}

/**
 * Hold an arm where it is aimed so that the hand gets there: its shoulder carries its weight and
 * swings it, and rolls it by the forearm, which sticks out. By the shortest way both at once it wobbles.
 */
function holdArm(figure, made, part) {
  if (!part || !made.want) return;
  var N = FIGURE_NURSE, arm = made.b, fore = figure.byName[(made.side > 0 ? "right " : "left ") + "forearm"], k = part * figure.brace * PHYS_DT;
  var p = made.a.body.rotation(), q = arm.body.rotation(), r = fore.body.rotation(), s = made.joint.anchor1(), c = made.a.body.translation();
  _child.set(q.x, q.y, q.z, q.w);
  _want.set(p.x, p.y, p.z, p.w);
  _pull.set(s.x, s.y, s.z).applyQuaternion(_want);
  var x = 0, z = 0;
  [arm, fore].forEach(function (limb) {
    var at = limb.body.translation(), force = limb.mass * 9.81;
    x += (at.x - c.x - _pull.x) * force; z += (at.z - c.z - _pull.z) * force;
  });
  _want.multiply(made.want);
  _down.set(0, -1, 0).applyQuaternion(_turn.copy(arm.limb.stand).invert());   // along the arm, in its own frame
  _along.copy(_down).applyQuaternion(_child);
  _down.applyQuaternion(_want);
  _turn.setFromUnitVectors(_along, _down);
  var v = arm.body.angvel(), w = made.a.body.angvel(), swing = 2 * Math.acos(Math.min(1, _turn.w)), sin = Math.sqrt(1 - _turn.w * _turn.w) || 1;
  _pull.set(_turn.x, _turn.y, _turn.z).multiplyScalar(Math.min(1, swing) * N.arms / sin);
  _v.set(v.x - w.x, v.y - w.y, v.z - w.z);
  var spin = _v.dot(_along);
  _pull.addScaledVector(_v.addScaledVector(_along, -spin), -N.armDrag);
  _pull.x -= z; _pull.z += x;   // its weight out there, times straight up
  arm.body.applyTorqueImpulse({ x: _pull.x * k, y: _pull.y * k, z: _pull.z * k }, true);
  made.a.body.applyTorqueImpulse({ x: -_pull.x * k, y: -_pull.y * k, z: -_pull.z * k }, true);
  // What is left is roll, about where the arm should point.
  _child.premultiply(_turn).invert().premultiply(_want);
  var roll = 2 * Math.atan2(_child.x * _down.x + _child.y * _down.y + _child.z * _down.z, _child.w);
  roll = Math.atan2(Math.sin(roll), Math.cos(roll));
  // Only a bent elbow gives it something to turn by.
  var out = _v.set(0, -1, 0).applyQuaternion(_turn.copy(fore.limb.stand).invert()).applyQuaternion(_turn.set(r.x, r.y, r.z, r.w)).cross(_along).lengthSq();
  v = fore.body.angvel();
  spin = (v.x - w.x) * _along.x + (v.y - w.y) * _along.y + (v.z - w.z) * _along.z;
  var turn = (Math.max(-1, Math.min(1, roll)) * N.twist - spin * N.twistDrag) * out * k;
  fore.body.applyTorqueImpulse({ x: _along.x * turn, y: _along.y * turn, z: _along.z * turn }, true);
  made.a.body.applyTorqueImpulse({ x: -_along.x * turn, y: -_along.y * turn, z: -_along.z * turn }, true);
}

/**
 * Its shoulders turn about three axes, each with its own stops, and all three together would still let
 * an arm go where nobody's does. So elbow and hand are pushed back out from behind it, limp or not.
 */
function keepNatural(figure, made) {
  var chest = made.a, side = made.side, fore = figure.byName[(side > 0 ? "right " : "left ") + "forearm"];
  var c = chest.body.translation(), a = made.b.body.translation(), f = fore.body.translation();
  bodyTurn(chest, _want);
  bodyTurn(made.b, _child);
  pushBack(chest, made.b, _v.set(0, -0.145, 0).applyQuaternion(_child).add(a), c, side, FIGURE_NATURAL.elbow);
  bodyTurn(fore, _child);
  pushBack(chest, fore, _v.set(0, -0.16, 0).applyQuaternion(_child).add(f), c, side, FIGURE_NATURAL.hand);
}
/** How far behind it that point may be, and how far across there, seen from its chest. */
function pushBack(chest, limb, at, c, side, L) {
  var K = FIGURE_NATURAL;
  _along.copy(at).sub(c).applyQuaternion(_turn.copy(_want).invert());
  // Up over its head they have more room.
  var low = Math.max(0, Math.min(1, (K.top - _along.y) / K.over));
  if (!low) return;
  var behind = _along.z - L.back, past = (L.across - _along.x * side) * Math.max(0, Math.min(1, (_along.z - L.free) / K.over));
  if (behind <= 0 && past <= 0) return;
  _pull.set(past > 0 ? side * past : 0, 0, behind > 0 ? -behind : past > 0 ? -past * 0.5 : 0).applyQuaternion(_want).multiplyScalar(K.push * low);
  var v = limb.body.linvel(), w = limb.body.angvel(), p = limb.body.translation(), u = chest.body.linvel(), o = chest.body.angvel();
  _down.set(w.x, w.y, w.z).cross(_along.copy(at).sub(p));
  _down.x += v.x - u.x; _down.y += v.y - u.y; _down.z += v.z - u.z;
  _down.sub(_along.set(o.x, o.y, o.z).cross(_arm.copy(at).sub(c)));
  // It never pulls, and lets go gently.
  var way = _along.copy(_pull).normalize(), firm = Math.max(0, Math.min(K.most, _pull.length() - _down.dot(way) * K.drag));
  _pull.copy(way).multiplyScalar(firm * PHYS_DT);
  limb.body.applyImpulseAtPoint({ x: _pull.x, y: _pull.y, z: _pull.z }, at, true);
  chest.body.applyImpulseAtPoint({ x: -_pull.x, y: -_pull.y, z: -_pull.z }, at, true);
}

/** On its feet or getting up, aim a joint where the recording has it. Its legs share that with where its feet stand (figureSteps.js). */
function follow(figure, made) {
  if (!figure.braced && !figure.rise && !figure.wriggle && !figure.fall && !figure.pain.down) { made.want = null; return; }
  wantedTurn(figure, made.a, made.b, _want);
  if (made.spec.reach) { made.want = (made.want || new THREE.Quaternion()).copy(_want); return; }
  var kind = made.b.limb.kind, legs = kind === "thigh" || kind === "shin" || kind === "foot";
  // A foot in the air is aimed at its place instead; its ankle still follows the recording.
  var part = legs && figure.braced ? figure.motion.legs * (kind === "foot" ? 1 : 1 - figure.carry[made.side > 0 ? 1 : 0]) : 1, flip = _want.w < 0 ? -2 : 2;
  made.axes.forEach(function (axis, i) {
    var angle = flip * Math.asin(Math.max(-1, Math.min(1, i === 0 ? _want.x : i === 1 ? _want.y : _want.z)));
    axis.aim += (Math.max(axis.lo, Math.min(axis.hi, angle)) - axis.aim) * part;
  });
}

/** Before each physics step: balance, and set what every joint pulls towards. */
export function stepFigure() {
  var figure = worldState.figure;
  if (!figure) return;
  stepBalance(figure);
  var active = figure.braced || !!figure.rise || !!figure.wriggle || !!figure.fall || !!figure.pain.down;
  if (figure.passing !== active) {
    figure.passing = active;
    figure.passes.forEach(function (pass) { pass.setContactsEnabled(!figure.passing); });
  }
  figure.joints.forEach(function (made) {
    follow(figure, made);
    // Bent over or curled up in pain, its joints carry the weight of more than the limb they turn.
    var kind = made.b.limb.kind;
    if (kind === "forearm") made.stiff = 1 + FIGURE_NURSE.elbow * handFirm(figure, made.side);
    else if (kind === "chest" || figure.pain.down && kind === "thigh") made.stiff = 1 + FIGURE_NURSE.back * soreness(figure);
    else made.stiff = 1;
    if (kind === "upper arm") holdArm(figure, made, handFirm(figure, made.side));
    var brace = figure.brace * firmness(figure, made.b.limb.name);
    if (made.spec.reach) reachPose(made, brace);
    if (made.a.body.isSleeping() && made.b.body.isSleeping()) return;
    if (kind === "upper arm") keepNatural(figure, made);
    var p = made.a.body.rotation(), q = made.b.body.rotation();
    _turn.set(-p.x, -p.y, -p.z, p.w).multiply(_child.set(q.x, q.y, q.z, q.w));
    var flip = _turn.w < 0 ? -2 : 2;
    made.axes.forEach(function (axis, i) {
      var part = i === 0 ? _turn.x : i === 1 ? _turn.y : _turn.z;
      var angle = flip * Math.asin(Math.max(-1, Math.min(1, part)));
      // Limp again: a limit comes back only once the limb is inside it, or it would
      // wrench the joint apart. Until then the soft stop pushes it there.
      if (axis.wide && !figure.brace && angle > axis.lo && angle < axis.hi) {
        axis.wide = false;
        made.joint.rawSet.jointSetLimits(made.joint.handle, axis.id, axis.lo, axis.hi);
      }
      driveAxis(made, axis, angle, brace);
    });
  });
}

/** Is this prop held, or for a limb, any part of its figure? */
export function heldAsWhole(prop) {
  return prop.figure ? prop.figure.limbs.some(function (limb) { return !!holdForProp(limb); }) :
    !!holdForProp(prop);
}
/** Two limbs of one figure (or the same prop) touching each other is not a hit. */
export function sameThing(a, b) {
  return a === b || !!(a.figure && a.figure === b.figure);
}
