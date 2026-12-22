/**
 * @module physics/jointForces
 * Constrained-joint angle/omega queries, latch state transitions, spring
 * return forces, and sticky rest limits for hinged/prismatic fixtures.
 */

import { worldState } from "../state/world.js";
import { holdForProp, holdsForProp } from "../interaction/handHelpers.js";

export function jointAngle(item) {
  var q = item.body.rotation(), axis = item.joint.axis;
  return 2 * Math.atan2(
    q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
}
export function jointOmega(item) {
  var av = item.body.angvel(), axis = item.joint.axis;
  return av.x * axis.x + av.y * axis.y + av.z * axis.z;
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
  var axis = item.joint.axis;
  var theta = jointAngle(item);
  var omega = jointOmega(item);
  var torque = -item.jointDamping * omega;
  if (Math.abs(omega) > 0.02) {
    torque -= item.jointFriction * Math.sign(omega);
  }
  if (item.latch) {
    var openAngle = item.joint.limits[1] - 0.16;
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
  body.addTorque({ x: axis.x * torque, y: axis.y * torque,
                   z: axis.z * torque }, true);
}

