/**
 * @module physics/jointForces
 * Constrained-joint angle/omega queries, latch state transitions, spring
 * return forces, and sticky rest limits for hinged/prismatic fixtures.
 */

import { THREE } from "../lib/three.js";
import { boatState } from "../state/boat.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  activeBoatQuat,
  boatLocalToWorldDir,
  boatLocalToWorldPoint,
  boatPointVelocityWorld
} from "./boatPhysics.js";
import { holdForProp } from "../interaction/handHelpers.js";

/** Which way its joint points and where it is, now, in the world. A hinge is on the boat, or on what it is mounted on:
    the stove, for its wheel. Only then do the rest of its numbers go by that instead of the boat. */
export function jointAxis(item) {
  return item.mount ? item.joint.axis.clone().applyQuaternion(quatOf(item.mount.body)) : boatLocalToWorldDir(item.joint.axis);
}
export function jointAnchor(item) {
  if (!item.mount) return boatLocalToWorldPoint(item.joint.anchor);
  var at = item.mount.body.translation();
  return item.joint.anchor.clone().sub(item.mount.at).applyQuaternion(quatOf(item.mount.body)).add(new THREE.Vector3(at.x, at.y, at.z));
}
function quatOf(body) {
  var r = body.rotation();
  return new THREE.Quaternion(r.x, r.y, r.z, r.w);
}

/** On a slide (a drawer), not a hinge. */
export function slides(item) { return item.joint.type === "prismatic"; }

/** How far open: radians on a hinge, metres on a slide. */
export function jointAngle(item) {
  if (slides(item)) {
    var at = item.body.translation(), shut = boatLocalToWorldPoint(item.joint.anchor);
    return new THREE.Vector3(at.x, at.y, at.z).sub(shut).dot(boatLocalToWorldDir(item.joint.axis));
  }
  var q = item.body.rotation(), axis = item.joint.axis;
  var qRel = (item.mount ? quatOf(item.mount.body) : activeBoatQuat().clone()).invert()
    .multiply(new THREE.Quaternion(q.x, q.y, q.z, q.w));
  if (qRel.w < 0) qRel.set(-qRel.x, -qRel.y, -qRel.z, -qRel.w);
  var angle = 2 * Math.atan2(
    qRel.x * axis.x + qRel.y * axis.y + qRel.z * axis.z, qRel.w);
  // Round further than half a turn: counted on from where it was at the last step.
  return item.joint.turns ? item.woundTo + Math.atan2(Math.sin(angle - item.woundTo), Math.cos(angle - item.woundTo)) : angle;
}
/** How fast it opens: rad/s on a hinge, m/s on a slide. */
export function jointOmega(item) {
  if (slides(item)) {
    var lv = item.body.linvel(), bv = boatPointVelocityWorld(item.body.translation());
    var out = boatLocalToWorldDir(item.joint.axis);
    return (lv.x - bv.x) * out.x + (lv.y - bv.y) * out.y + (lv.z - bv.z) * out.z;
  }
  var av = item.body.angvel(), bav = item.mount ? item.mount.body.angvel() : boatState.angVel;
  var axisW = jointAxis(item);
  return (av.x - bav.x) * axisW.x +
    (av.y - bav.y) * axisW.y +
    (av.z - bav.z) * axisW.z;
}
/** Push along the way it opens: a torque on a hinge, a force on a slide. */
export function addJointEffort(item, effort) {
  var out = jointAxis(item).multiplyScalar(effort);
  if (slides(item)) item.body.addForce(out, true);
  else item.body.addTorque(out, true);
}
/** How near its open stop counts as fully open. */
export function openBand(item) { return slides(item) ? 0.02 : 0.16; }
/* Dry friction, which holds a slide quite still until something beats it. (A
   hinge's below only slows it: it would creep.) */
function slideFriction(item, omega, effort) {
  var m = item.body.mass();
  var pull = -9.81 * m * boatLocalToWorldDir(item.joint.axis).y;
  var stop = -(m * omega / PHYS_DT + pull + effort);
  return Math.max(-item.jointFriction, Math.min(item.jointFriction, stop));
}
/* The same on what turns freely round, with the stop at either end, which is a spring: the solver's own stops only work
   to half a turn. */
function turnFriction(item, theta, omega, effort) {
  var T = item.joint.turns, past = theta - Math.max(item.joint.limits[0], Math.min(item.joint.limits[1], theta));
  if (past) effort -= T.stop * past + T.damping * omega;
  var still = -(T.inertia * omega / PHYS_DT + effort);
  return effort + Math.max(-item.jointFriction, Math.min(item.jointFriction, still));
}
export function applyJointForces(item) {
  var body = item.body;
  if (!body) return;
  item.detentTorque = 0;
  var isHeld = !!holdForProp(item);
  if (!isHeld) {
    body.resetForces(true);
    body.resetTorques(true);
  }
  var theta = item.woundTo = jointAngle(item);
  var omega = jointOmega(item);
  var torque = -item.jointDamping * omega;
  if (item.joint.turns) { addJointEffort(item, turnFriction(item, theta, omega, torque)); return; }
  if (!slides(item) && Math.abs(omega) > 0.02) {
    torque -= item.jointFriction * Math.sign(omega);
  }
  if (item.latch) {
    var openAngle = item.joint.limits[1] - openBand(item);
    if (isHeld) {
      item.latchEngaged = false;
      item.openDetent = false;
    } else if (performance.now() > item.latchGraceUntil) {
      if (theta < item.latch.autoAngle) item.latchEngaged = true;
      else if (theta > item.latch.autoAngle + 0.03) {
        item.latchEngaged = false;
      }
      item.openDetent = theta > openAngle;
    }
    if (item.latchEngaged && theta < item.latch.angle &&
        theta > -0.05) {
      var latchT = -item.latch.torque * Math.cos(
        Math.max(0, theta) / item.latch.angle * Math.PI / 2);
      torque += latchT;
      item.detentTorque += latchT;
    }
    // Engaged-latch spring (hatch only, via latch
    // data): stiff return to shut while latched.
    // A grab disengages the latch, so this only
    // ever acts unheld — snap-shut and body-push
    // resistance near closed, never hand strain.
    if (item.latchEngaged && item.latch.springK &&
        theta > -0.05 && theta < item.latch.springAngle) {
      var latchSpring = -item.latch.springK * theta -
        item.latch.damping * omega;
      latchSpring = Math.max(-item.latch.springMaxTorque,
        Math.min(item.latch.springMaxTorque, latchSpring));
      torque += latchSpring;
    }
    if (item.openDetent && theta > openAngle) {
      var openSpan = Math.max(0.01,
        item.joint.limits[1] - openAngle);
      var openT = (item.latch.openTorque || 0) * Math.sin(
        Math.min(1, (theta - openAngle) / openSpan) *
        Math.PI / 2);
      torque += openT;
      item.detentTorque += openT;
    }
  }
  if (slides(item)) torque += slideFriction(item, omega, torque);
  addJointEffort(item, torque);
}

