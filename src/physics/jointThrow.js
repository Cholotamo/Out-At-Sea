/**
 * @module physics/jointThrow
 * Throwing something on a hinge (door, hatch): a short, limited push at the
 * grabbed point instead of an instant launch. Part way through, the free edge
 * must really have moved, or it is not a throw: whatever blocks it wins, and
 * the hand keeps its hold. See interaction/throw.js for the gesture.
 */

import { THREE } from "../lib/three.js";
import {
  JOINT_THROW_CHECK_S,
  JOINT_THROW_MIN_TRAVEL,
  JOINT_THROW_PUSH_S,
  JOINT_THROW_STOP_TRAVEL,
  PHYS_DT
} from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { handState } from "../state/hands.js";
import { clampDepth, syncPairFrom } from "../interaction/handHelpers.js";
import { eyePos, releaseGrab } from "../interaction/grab.js";
import { notifyJointSlam } from "../audio/index.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { jointAngle, jointOmega } from "./jointForces.js";

function grabPoint(item, local) {
  var t = item.body.translation(), r = item.body.rotation();
  return local.clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(new THREE.Vector3(t.x, t.y, t.z));
}
/** Way the grabbed point moves as the joint opens (unit), or null on the hinge line. */
function tangentAt(item, point) {
  var tangent = boatLocalToWorldDir(item.joint.axis)
    .cross(point.clone().sub(boatLocalToWorldPoint(item.joint.anchor)));
  return tangent.length() > 0.001 ? tangent.normalize() : null;
}

/** Start a throw of `impulse` N·s aimed along `dir`. False if one is already under way. */
export function startJointThrow(hold, dir, impulse) {
  var item = hold.prop;
  if (item.throwPush) return false;
  var tangent = tangentAt(item, grabPoint(item, hold.local));
  var along = tangent ? dir.dot(tangent) : 0;
  item.throwPush = {
    hold: hold, local: hold.local.clone(), time: 0, from: jointAngle(item),
    sign: Math.sign(along),
    force: Math.min(item.tuning.throwForce, impulse * Math.abs(along) / JOINT_THROW_PUSH_S)
  };
  return true;
}

function endThrow(item, thrown) {
  var hold = item.throwPush.hold, holding = handState.hands[hold.handSide] === hold;
  item.throwPush = null;
  if (thrown) {
    item.latchEngaged = false;
    item.latchGraceUntil = performance.now() + 700;
    if (holding) {
      releaseGrab(true, hold, true);
      // The same pinch/scroll motion must not instantly re-grab.
      handState.grabCooldownUntil = performance.now() + 650;
      handState.wheelDepthGuardUntil = performance.now() + 500;
    }
    return;
  }
  var point = grabPoint(item, hold.local), at = boatWorldToLocalPoint(point);
  notifyJointSlam(item, "close", 1.0, at.x, at.z);
  if (!holding) return;
  // The hand stops with it, so repeated tries do not walk the item along.
  var bav = boatState.angVel;
  item.body.setAngvel({ x: bav.x, y: bav.y, z: bav.z }, true);
  // The hand comes back to the handle, or the outflung reach would strain the
  // grip loose a moment later.
  hold.depthTarget = clampDepth(eyePos().distanceTo(point), item);
  hold.depthSamples.length = 0;
  hold.depthSamples.push({ t: performance.now(), d: hold.depthTarget, src: "grab" });
  syncPairFrom(hold);
}

/** Once per substep, after joint forces (which clear an unheld item's). */
export function applyJointThrow(item) {
  var push = item.throwPush;
  if (!push) return;
  var angle = jointAngle(item), limits = item.joint.limits;
  var travel = (angle - push.from) * push.sign * item.tuning.throwEdge;
  var atStop = push.sign > 0 ? angle > limits[1] - 0.01 : angle < limits[0] + 0.01;
  if (atStop && travel > JOINT_THROW_STOP_TRAVEL) { endThrow(item, true); return; }
  if (push.time >= JOINT_THROW_CHECK_S && travel < JOINT_THROW_MIN_TRAVEL) {
    endThrow(item, false);
    return;
  }
  if (push.time >= JOINT_THROW_PUSH_S ||
      jointOmega(item) * push.sign >= item.tuning.releaseAngCap) {
    endThrow(item, true);
    return;
  }
  push.time += PHYS_DT;
  // The fingers may already have let go; the push carries on without the latch
  // catching the item again.
  item.latchEngaged = false;
  item.latchGraceUntil = performance.now() + 100;
  var point = grabPoint(item, push.local), tangent = tangentAt(item, point);
  if (!tangent) return;
  item.body.applyImpulseAtPoint(
    tangent.multiplyScalar(push.sign * push.force * PHYS_DT), point, true);
}
