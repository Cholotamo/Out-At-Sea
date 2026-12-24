/**
 * @module physics/figure
 * The figure's joints, and what its limbs do as one: being held anywhere counts
 * as holding it, and it comes back aboard whole.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_JOINT_DRAG, FIGURE_JOINTS, FIGURE_SOLVER_ITERATIONS } from "../config/figure.js";
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";

// Rapier's own number for turning about x; y and z follow. Its enum is not exported.
var ANG_X = 3;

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
  if (spec.hinge) {
    joint.setLimits(spec.hinge[0], spec.hinge[1]);
    joint.configureMotorVelocity(0, FIGURE_JOINT_DRAG);
  } else {
    // Ball joints have limits and motors on each axis too, only not in the
    // public class, so these go straight to the joint set underneath.
    ["x", "y", "z"].forEach(function (axis, i) {
      var lo = spec[axis][0], hi = spec[axis][1], id = ANG_X + i;
      if (side < 0 && axis !== "x") { var t = lo; lo = -hi; hi = -t; }
      joint.rawSet.jointSetLimits(joint.handle, id, lo, hi);
      joint.rawSet.jointConfigureMotorVelocity(joint.handle, id, 0, FIGURE_JOINT_DRAG);
    });
  }
  figure.joints.push({ joint: joint, a: a, b: b, spec: spec, side: side });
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
