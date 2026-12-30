/**
 * @module physics/jointThrow
 * Throwing something on a hinge (door, hatch) or a slide (drawer): a short, limited push at the
 * grabbed point instead of an instant launch. Part way through, the free edge
 * must really have moved, or it is not a throw and the hand keeps its hold. It
 * thuds only if blocked, that is, if a loose object is what held it. See interaction/throw.js for the gesture.
 */

import { THREE } from "../lib/three.js";
import {
  JOINT_THROW_CHECK_S,
  JOINT_THROW_MIN_TRAVEL,
  JOINT_THROW_PUSH_S,
  JOINT_THROW_STOP_TRAVEL,
  PHYS_DT
} from "../config/interaction.js";
import { DRAWER_DEPTH } from "../config/drawers.js";
import { boatState } from "../state/boat.js";
import { physicsState } from "../state/physics.js";
import { handState } from "../state/hands.js";
import { clampDepth, syncPairFrom } from "../interaction/handHelpers.js";
import { releaseGrab } from "../interaction/grab.js";
import { eyePos } from "../player/eyes.js";
import { notifyJointSlam } from "../audio/index.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { jointAngle, jointOmega, slides } from "./jointForces.js";

function grabPoint(item, local) {
  var t = item.body.translation(), r = item.body.rotation();
  return local.clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(new THREE.Vector3(t.x, t.y, t.z));
}
/** Way the grabbed point moves as the joint opens (unit), or null on the hinge line. */
function tangentAt(item, point) {
  if (slides(item)) return boatLocalToWorldDir(item.joint.axis);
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

/** Would this push have moved the item far enough with nothing in the way? */
function pushWouldMove(item, push) {
  if (slides(item)) {
    return 0.5 * (push.force - item.jointFriction) / item.body.mass() *
      JOINT_THROW_CHECK_S * JOINT_THROW_CHECK_S >= JOINT_THROW_MIN_TRAVEL;
  }
  var axis = boatLocalToWorldDir(item.joint.axis);
  var anchor = boatLocalToWorldPoint(item.joint.anchor);
  var com = item.body.worldCom();
  var arm = new THREE.Vector3(com.x, com.y, com.z).sub(anchor);
  var weight = arm.cross(new THREE.Vector3(0, -9.81 * item.body.mass(), 0)).dot(axis);
  var lever = grabPoint(item, push.local).sub(anchor).cross(axis).length();
  var torque = push.force * lever + weight * push.sign - item.jointFriction;
  return 0.5 * torque / item.servo.inertia * JOINT_THROW_CHECK_S * JOINT_THROW_CHECK_S *
    item.tuning.throwEdge >= JOINT_THROW_MIN_TRAVEL;
}
function stopBand(item) { return slides(item) ? 0.003 : 0.01; }
function touchedByProp(item) {
  var world = physicsState.world, touched = false;
  function check(own) {
    world.contactPairsWith(own, function (other) {
      var meta = physicsState.colliderMeta.get(other.handle);
      if (touched || !meta || meta.kind !== "prop") return;
      world.contactPair(own, other, function (manifold) {
        if (manifold.numContacts() > 0) touched = true;
      });
    });
  }
  for (var i = 0; i < item.body.numColliders(); i++) check(item.body.collider(i));
  return touched;
}
/**
 * Blocked means a loose object is really holding it. Pushed into its own stop,
 * or too weakly to move it, is only a failed throw.
 */
function isBlocked(item, push) {
  var angle = jointAngle(item), limits = item.joint.limits, near = stopBand(item);
  var atStop = push.sign > 0 ? angle > limits[1] - near : angle < limits[0] + near;
  return !atStop && !item.joint.turns && !item.joint.snap && pushWouldMove(item, push) && touchedByProp(item);
}

function endThrow(item, thrown) {
  var push = item.throwPush, hold = push.hold, holding = handState.hands[hold.handSide] === hold;
  item.throwPush = null;
  item.throwBlocked = false;
  if (thrown) {
    item.latchEngaged = false;
    item.latchGraceUntil = performance.now() + 700;
    if (holding) {
      var along = tangentAt(item, grabPoint(item, push.local));
      if (along) hold.thrown = { dir: along.multiplyScalar(push.sign), strength: push.force / item.tuning.throwForce };
      if (hold.pairPartner) hold.pairPartner.thrown = hold.thrown;
      releaseGrab(true, hold, true);
      // The same pinch/scroll motion must not instantly re-grab.
      handState.grabCooldownUntil = performance.now() + 650;
      handState.wheelDepthGuardUntil = performance.now() + 500;
    }
    return;
  }
  var point = grabPoint(item, hold.local), at = boatWorldToLocalPoint(point);
  item.throwBlocked = isBlocked(item, push);
  if (item.throwBlocked) notifyJointSlam(item, "close", 1.0, at.x, at.z);
  if (!holding) return;
  // The hand stops with it, so repeated tries do not walk the item along.
  var bav = boatState.angVel;
  item.body.setAngvel({ x: bav.x, y: bav.y, z: bav.z }, true);
  if (slides(item)) item.body.setLinvel(boatPointVelocityWorld(item.body.translation()), true);
  // The hand comes back to the handle, or the outflung reach would strain the
  // grip loose a moment later.
  hold.depthTarget = clampDepth(slides(item) ?
    DRAWER_DEPTH.shut - jointAngle(item) : eyePos().distanceTo(point), item);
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
  var near = stopBand(item);
  var atStop = push.sign > 0 ? angle > limits[1] - near : angle < limits[0] + near;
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
