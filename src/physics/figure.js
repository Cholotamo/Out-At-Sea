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
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";

// Rapier's own number for turning about x; y and z follow. Its enum is not exported.
var ANG_X = 3;
var _turn = new THREE.Quaternion(), _child = new THREE.Quaternion();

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
      lo: lo, hi: hi, eased: false };
  });
  var made = { joint: joint, a: a, b: b, spec: spec, side: side, axes: axes };
  axes.forEach(function (axis) { driveAxis(made, axis, axis.ease); });
  figure.joints.push(made);
}

/** Pull one axis towards its resting angle, and harder back from a stop it nears. */
function driveAxis(made, axis, angle) {
  var edge = Math.max(axis.softLo, Math.min(axis.softHi, angle)), over = angle - edge;
  if (!over && axis.eased) return;   // nothing changed since last time
  axis.eased = !over;
  var pull = FIGURE_EASE_PULL, target = axis.ease, drag = FIGURE_JOINT_DRAG;
  if (over) {
    var room = over < 0 ? axis.softLo - axis.lo : axis.hi - axis.softHi;
    pull += FIGURE_SOFT_STOP_PULL;
    target = (FIGURE_EASE_PULL * axis.ease + FIGURE_SOFT_STOP_PULL * edge) / pull;
    drag += FIGURE_SOFT_STOP_DRAG * Math.min(1, Math.abs(over) / Math.max(room, 1e-3));
  }
  made.joint.rawSet.jointConfigureMotor(made.joint.handle, axis.id, target, 0, pull, drag);
}

/** Before each physics step: soften the joints that are near the end of their range. */
export function stepFigure() {
  var figure = worldState.figure;
  if (!figure) return;
  figure.joints.forEach(function (made) {
    if (made.a.body.isSleeping() && made.b.body.isSleeping()) return;
    var p = made.a.body.rotation(), q = made.b.body.rotation();
    _turn.set(-p.x, -p.y, -p.z, p.w).multiply(_child.set(q.x, q.y, q.z, q.w));
    var flip = _turn.w < 0 ? -2 : 2;
    made.axes.forEach(function (axis, i) {
      var part = i === 0 ? _turn.x : i === 1 ? _turn.y : _turn.z;
      driveAxis(made, axis, flip * Math.asin(Math.max(-1, Math.min(1, part))));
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
