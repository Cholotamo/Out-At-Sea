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

// Rapier's own number for turning about x; y and z follow. Its enum is not exported.
var ANG_X = 3;
var _turn = new THREE.Quaternion(), _child = new THREE.Quaternion(), _sway = new THREE.Quaternion();
var X = new THREE.Vector3(1, 0, 0);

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
  var made = { joint: joint, a: a, b: b, spec: spec, side: side, axes: axes, swing: 0 };
  if (spec.reach) {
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
  var loose = 1 - brace, ease = FIGURE_EASE_PULL * loose, hold = made.spec.reach ? 0 : made.spec.hold * brace, soft = 0;
  var drag = FIGURE_JOINT_DRAG * loose + 2 * Math.sqrt(made.spec.hold) * brace;   // no overshoot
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
  _turn.set(p.x, p.y, p.z, p.w).multiply(made.stand).multiply(_sway.setFromAxisAngle(X, made.swing)).multiply(_child.set(-q.x, -q.y, -q.z, q.w));
  var half = Math.acos(Math.min(1, Math.abs(_turn.w))), sin = Math.sin(half);
  if (sin < 1e-4) return;
  var k = (_turn.w < 0 ? -1 : 1) * Math.min(1, 2 * half) / sin * made.spec.reach * brace * PHYS_DT;
  made.b.body.applyTorqueImpulse({ x: _turn.x * k, y: _turn.y * k, z: _turn.z * k }, true);
  made.a.body.applyTorqueImpulse({ x: -_turn.x * k, y: -_turn.y * k, z: -_turn.z * k }, true);
}

/** Before each physics step: balance, and set what every joint pulls towards. */
export function stepFigure() {
  var figure = worldState.figure;
  if (!figure) return;
  stepBalance(figure);
  var active = figure.braced || !!figure.rise;
  if (figure.passing !== active) {
    figure.passing = active;
    figure.passes.forEach(function (pass) { pass.setContactsEnabled(!figure.passing); });
  }
  figure.joints.forEach(function (made) {
    if (made.spec.reach) reachPose(made, figure.brace);
    if (made.a.body.isSleeping() && made.b.body.isSleeping()) return;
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
      driveAxis(made, axis, angle, figure.brace);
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
