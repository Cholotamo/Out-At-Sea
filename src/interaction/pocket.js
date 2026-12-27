/**
 * @module interaction/pocket
 * Hip-pocket spatial anchoring, unified critically-damped pocket-in/pocket-out
 * spring animations, live hip tracking with start-offset decay, velocity-seeded
 * physics handoff, interruptible abort settles, and retrieval detection.
 */

import { THREE } from "../lib/three.js";
import {
  DEPTH_MIN,
  POCKET_AT,
  POCKET_DWELL_MS,
  POCKET_GAP_MS,
  POCKET_HANDOFF_ANG_CAP,
  POCKET_HANDOFF_LIN_CAP,
  POCKET_OVERSHOOT,
  POCKET_RESTORE_GUARD_MS,
  POCKET_RETRIEVE_PINCH,
  POCKET_SCALE_RECOVER_TAU,
  POCKET_SCRUB_OMEGA,
  POCKET_SCRUB_WHEEL_ABORT_MS,
  POCKET_SETTLE_OMEGA,
  POCKET_START_OFF_FAR,
  POCKET_START_OFF_TAU
} from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { GROUPS_PROP_HELD } from "../state/physics.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { snapshotProp } from "../physics/world.js";
import { computeHandTarget } from "../physics/handPhysics.js";
import { faceTheEye } from "./heldUp.js";
import {
  anyHeld,
  gripPitch,
  holdMinDepth,
  pocketAnimForProp
} from "./handHelpers.js";
import { makeHold } from "./grab.js";
import { bow } from "../player/figure/steps.js";
import { endClutch } from "./clutch.js";
import { dropPairTapCandidate } from "../input/touchGestures.js";

export function pocketRight() {
  return new THREE.Vector3(
    Math.cos(player.yaw), 0, -Math.sin(player.yaw));
}
export function pocketForward() {
  return new THREE.Vector3(
    -Math.sin(player.yaw), 0, -Math.cos(player.yaw));
}
// Where the pocket is: on that hip, where the player's figure has it
// too. Bowing to look straight down takes the hips back under the head.
// Seated they are lower, and face the way the seat does.
export function pocketAnchorWorld(side) {
  var feet = playerFeetWorld(), sit = player.sit, low = sit.low;
  var turn = low ? sit.face + boatState.yaw - player.yaw : 0;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn)) * low;
  var up = new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(feet.x, feet.y + POCKET_AT.up + (POCKET_AT.seated - POCKET_AT.up) * low, feet.z)
    .addScaledVector(pocketRight().applyAxisAngle(up, turn), side * POCKET_AT.side)
    .addScaledVector(pocketForward().applyAxisAngle(up, turn), POCKET_AT.ahead - POCKET_AT.bowBack * bow());
}
// Just over its mouth.
function pocketMouthWorld(side) {
  var at = pocketAnchorWorld(side)
    .addScaledVector(pocketRight(), side * 0.05)
    .addScaledVector(pocketForward(), 0.06);
  at.y += POCKET_AT.over;
  return at;
}
// Where the hand has a thing just before it goes in or after it comes out.
// Leaning out, the hand itself is over the rail or in the wood of it: it is
// passed over the pocket instead, inboard, and goes over the rail from there.
function atHip(hold) {
  return computeHandTarget(hold)
    .lerp(pocketMouthWorld(hold.handSide), pocketSmooth(player.peek.by / 0.3));
}
export function toPlayerLocal(point) {
  var delta = point.clone().sub(playerFeetWorld());
  return {
    right: delta.dot(pocketRight()),
    fwd: delta.dot(pocketForward()),
    y: delta.y
  };
}
export function fromPlayerLocal(local) {
  var feet = playerFeetWorld();
  return new THREE.Vector3(feet.x, feet.y + local.y, feet.z)
    .addScaledVector(pocketRight(), local.right)
    .addScaledVector(pocketForward(), local.fwd);
}
function toPlayerLocalDelta(vec) {
  return {
    right: vec.dot(pocketRight()),
    fwd: vec.dot(pocketForward()),
    y: vec.y
  };
}
function fromPlayerLocalDelta(local) {
  return new THREE.Vector3(0, local.y, 0)
    .addScaledVector(pocketRight(), local.right)
    .addScaledVector(pocketForward(), local.fwd);
}
export function playerYawQuat() {
  return new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0), player.yaw);
}
function clampVecMag(v, cap) {
  var len = v.length();
  if (len > cap && len > 0) v.multiplyScalar(cap / len);
  return v;
}
function stepCritSpring(x, v, target, omega, dt) {
  if (dt <= 0) return { x: x, v: v };
  var dx = x - target;
  var e = Math.exp(-omega * dt);
  var c1 = dx;
  var c2 = v + omega * dx;
  var nx = target + (c1 + c2 * dt) * e;
  var nv = (c2 - omega * (c1 + c2 * dt)) * e;
  if (nx < 0) {
    nx = 0;
    if (nv < 0) nv = 0;
  } else if (nx > 1) {
    nx = 1;
    if (nv > 0) nv = 0;
  }
  return { x: nx, v: nv };
}
// The pose inside the pocket: a gripped tool dips
// naturally head-down with +Z aligned to +pocketRight()
// so there is no ~180° twist around the shaft during
// the slide; anything else keeps the pose it has.
export function pocketPoseQuat(prop, side, fallback) {
  if (!prop.grip) return fallback.clone();
  var fwd = pocketForward();
  var right = pocketRight();
  var xAxis = fwd.clone().multiplyScalar(0.28)
    .add(new THREE.Vector3(0, -0.95, 0))
    .addScaledVector(right, -side * 0.10)
    .normalize();
  var zAxis = new THREE.Vector3().crossVectors(xAxis, fwd).normalize();
  var yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
}
export function pocketSmooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
function liveHipPose(anim) {
  var prop = anim.prop;
  var hipPoint = atHip(anim.hold);
  var hipQuat;
  if (prop.grip) {
    hipQuat = gripPoseQuat(anim.hold);
  } else if (anim.hipQuatRel) {
    hipQuat = playerYawQuat().multiply(anim.hipQuatRel);
  } else {
    hipQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      player.yaw - (prop.pocketYaw || 0))
      .multiply(prop.pocketQuat || new THREE.Quaternion());
  }
  if (anim.startOffWeight > 0) {
    if (anim.startPosOffLocal) {
      hipPoint.addScaledVector(
        fromPlayerLocalDelta(anim.startPosOffLocal),
        anim.startOffWeight);
    }
    if (anim.startQuatOff) {
      var offQ = new THREE.Quaternion().slerp(
        anim.startQuatOff, anim.startOffWeight);
      hipQuat.multiply(offQ).normalize();
    }
  }
  return { point: hipPoint, quat: hipQuat };
}
// Pose the scrubbing/settling mesh at its shown
// pocketedness: 0 at the live hip hand pose, 1 inside
// the pocket. Tracks live pitch/yaw/wipe offsets with
// smooth entry-offset decay, comes over the pocket and
// down into it, keeps a consistent
// quaternion hemisphere, and shrinks smoothly into
// the mouth.
export function posePocketAnim(anim) {
  var prop = anim.prop, side = anim.side;
  var p = Math.max(0, Math.min(1, anim.shownP));
  var hip = liveHipPose(anim);
  var hipPoint = hip.point;
  var hipQuat = hip.quat;
  var targetQuat = pocketPoseQuat(prop, side, hipQuat);
  if (anim.prevPocketQuat && anim.prevPocketQuat.dot(targetQuat) < 0) {
    targetQuat.set(-targetQuat.x, -targetQuat.y, -targetQuat.z, -targetQuat.w);
  }
  anim.prevPocketQuat = targetQuat.clone();
  var pocket = pocketAnchorWorld(side), over = pocketMouthWorld(side);
  var grabPoint = hipPoint.clone().lerp(over, p).lerp(over.lerp(pocket, p), p);
  var quat = hipQuat.clone().slerp(targetQuat, p);
  var baseScale = 1 - (1 - POCKET_AT.small) *
    pocketSmooth((p - 0.50) / 0.50);
  var scale = baseScale *
    (1 + (anim.startScaleOff || 0) * (anim.startOffWeight || 0));
  prop.group.scale.setScalar(scale);
  prop.group.quaternion.copy(quat);
  prop.group.position.copy(grabPoint).sub(
    anim.localGrip.clone().multiplyScalar(scale)
      .applyQuaternion(quat));
  prop.group.visible = true;
  return p;
}
export function poseActivePocketAnims() {
  [-1, 1].forEach(function (side) {
    var anim = handState.pocketAnims[side];
    if (anim) posePocketAnim(anim);
  });
}
// Transition smoothly into a critically-damped settle
// toward toP while preserving anim.shownVel so there is
// never a velocity kink on scrub -> settle.
export function beginPocketSettle(anim, toP, outcome, now) {
  anim.phase = "settle";
  anim.outcome = outcome;
  anim.settleFrom = anim.shownP;
  anim.settleTo = toP;
  anim.p = toP;
  var dist = Math.abs(toP - anim.shownP);
  anim.dur = runtimeState.reducedMotion ? 60 :
    Math.round(90 + 170 * dist);
  anim.startT = now;
  anim.lastUpdateT = now;
  if (dist < 0.006 && Math.abs(anim.shownVel || 0) < 0.05) {
    anim.shownP = toP;
    anim.shownVel = 0;
    posePocketAnim(anim);
    finishPocketAnim(anim, now);
    return;
  }
  posePocketAnim(anim);
}
// Put the body back into physics in the hand, at the
// pose and rendered velocity on screen: held collision
// groups, velocity-seeded handoff (safely capped),
// full gripBlend so gripped tools never dip, and a
// brief depenetration velocity guard.
export function restoreHeldBody(anim, now, freshAnchor) {
  var prop = anim.prop, hold = anim.hold;
  prop.pocketedSide = 0;
  var quat = prop.group.quaternion.clone();
  var bodyPos = prop.group.position.clone();
  hold.targetQuat.copy(quat);
  if (prop.grip) hold.gripBlend = 1;
  if (hold.carryYaw) {
    hold.carryYaw.relQuat
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), -player.yaw)
      .multiply(quat).normalize();
    hold.carryYaw.yawOffset = 0;
    hold.carryYaw.err = 0;
    hold.carryYaw.lastPlayerYaw = player.yaw;
    hold.carryYaw.stallTimer = 0;
  }
  if (freshAnchor) {
    hold.depthSamples = [{ t: now, d: holdMinDepth(prop),
      src: "pocket" }];
  }
  hold.prevTarget = null;
  hold.targetVel.set(0, 0, 0);
  var lin = anim.velLin ? clampVecMag(anim.velLin.clone(), POCKET_HANDOFF_LIN_CAP) :
    new THREE.Vector3();
  var ang = anim.velAng ? clampVecMag(anim.velAng.clone(), POCKET_HANDOFF_ANG_CAP) :
    new THREE.Vector3();
  prop.pocketRestoreGuardUntil = now + POCKET_RESTORE_GUARD_MS;
  prop.body.setEnabled(true);
  prop.body.setTranslation(
    { x: bodyPos.x, y: bodyPos.y, z: bodyPos.z }, true);
  prop.body.setRotation(
    { x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
  prop.body.setLinvel({ x: lin.x, y: lin.y, z: lin.z }, true);
  prop.body.setAngvel({ x: ang.x, y: ang.y, z: ang.z }, true);
  prop.body.setAngularDamping(prop.heldAngDamp || 0.9);
  prop.body.setLinearDamping(0.1);
  prop.colliders.forEach(function (c) {
    c.setCollisionGroups(GROUPS_PROP_HELD);
  });
  prop.releaseGrace = false;
  prop.sleepTimer = 0;
  prop.body.wakeUp();
  snapshotProp(prop, true);
}
export function finishPocketAnim(anim, now) {
  var prop = anim.prop, side = anim.side;
  handState.pocketAnims[side] = null;
  if (anim.dir === "in") {
    if (anim.outcome === "commit") {
      // Arrived: now it disappears into the pocket.
      prop.pocketScale = 1;
      prop.group.scale.setScalar(1);
      prop.group.visible = false;
      return;
    }
    // Aborted: back in the hand at the hip, held
    // smoothly with continuous orientation and velocity.
    anim.shownP = 0;
    anim.shownVel = 0;
    posePocketAnim(anim);
    prop.pocketScale = 1;
    prop.group.scale.setScalar(1);
    if (handState.hands[side] === anim.hold) {
      var minD = holdMinDepth(prop);
      anim.hold.depth = minD;
      anim.hold.depthTarget = minD;
      anim.hold.pocketOvershoot = 0;
      restoreHeldBody(anim, now,
        !anim.cancelledByReverse);
    } else {
      prop.body.setEnabled(true);
      snapshotProp(prop, true);
    }
    return;
  }
  if (anim.outcome === "abort" ||
      handState.hands[side] !== anim.hold) {
    // Aborted (or the receiving hand went away):
    // back into the pocket it came from, hand
    // empty, ready for a fresh pinch.
    if (handState.hands[side] === anim.hold) handState.hands[side] = null;
    if (!handState.pockets[side]) handState.pockets[side] = prop;
    prop.pocketedSide = side;
    prop.pocketScale = 1;
    prop.group.scale.setScalar(1);
    prop.group.visible = false;
    return;
  }
  // Committed and arrived at the hip hand position:
  // physics and the grip resume with full gripBlend
  // so gripped tools never dip under gravity.
  anim.hold.gripBlend = 1;
  anim.hold.pocketGuardUntil = now + 800;
  prop.pocketScale = 1;
  prop.group.scale.setScalar(1);
  restoreHeldBody(anim, now, true);
}
// Immediately hand a pocket-in scrub or abort settle back to
// physics from its current rendered pose and residual scale
// (no teleport to shownP = 0).
export function handoffPocketInNow(anim, now, freshAnchor) {
  if (!anim || anim.dir !== "in" || anim.outcome === "commit") return false;
  var prop = anim.prop, side = anim.side, hold = anim.hold;
  handState.pocketAnims[side] = null;
  prop.pocketScale = prop.group.scale ? prop.group.scale.x : 1;
  if (handState.hands[side] === hold) {
    var minD = holdMinDepth(prop);
    hold.depth = minD;
    hold.depthTarget = minD;
    hold.pocketOvershoot = 0;
    hold.pocketClampSince = 0;
    restoreHeldBody(anim, now, freshAnchor);
  } else {
    prop.body.setEnabled(true);
    snapshotProp(prop, true);
  }
  return true;
}
export function isPocketInAbortSettle(hold) {
  if (!hold) return false;
  var anim = handState.pocketAnims[hold.handSide];
  return !!(anim && anim.hold === hold &&
    anim.dir === "in" && anim.phase === "settle" &&
    anim.outcome === "abort");
}
// Catch an in-flight abort settle back into active scrub,
// preserving shownP, shownVel, and startOffWeight.
export function resumePocketScrubFromAbort(anim, pullTravel, source, now) {
  if (!anim || anim.phase !== "settle" || anim.outcome !== "abort") return false;
  anim.phase = "scrub";
  anim.outcome = null;
  anim.source = source;
  anim.lastInputT = now;
  anim.lastUpdateT = now;
  if (anim.dir === "in") {
    anim.p = Math.max(0, Math.min(1,
      anim.shownP + pullTravel / POCKET_OVERSHOOT));
    if (!anim.clampSince || now - anim.clampSince > POCKET_GAP_MS) {
      anim.clampSince = now;
    }
    if (anim.hold) {
      anim.hold.pocketOvershoot = anim.p * POCKET_OVERSHOOT;
      anim.hold.pocketLastSpreadT = now;
    }
    if (anim.p >= 1 && now - anim.clampSince >= POCKET_DWELL_MS) {
      commitPocketIn(anim, now);
    }
  } else {
    anim.p = Math.max(0, Math.min(1,
      anim.shownP + pullTravel / POCKET_RETRIEVE_PINCH));
    if (anim.p <= 0) {
      commitPocketOut(anim, now);
    }
  }
  return true;
}
// Full progress reached going in (and the dwell satisfied):
// commit is locked once sealed.
export function commitPocketIn(anim, now) {
  if (!anim || anim.phase !== "scrub") return false;
  var hold = anim.hold, prop = anim.prop;
  var side = anim.side;
  if (hold && hold.clutchEngaged) endClutch(hold);
  handState.hands[side] = null;
  handState.pockets[side] = prop;
  prop.pocketedSide = side;
  prop.releaseGrace = false;
  prop.bodyPushContact = false;
  prop.sleepTimer = 0;
  if (inputState.pairTapCandidate &&
      inputState.pairTapCandidate.heldRef === hold) {
    dropPairTapCandidate();
  }
  if (inputState.pairTapSeq && inputState.pairTapSeq.heldRef === hold) {
    inputState.pairTapSeq = null;
  }
  if (!handState.hands[handState.activeHand] && anyHeld()) {
    handState.activeHand = handState.hands[-1] ? -1 : 1;
  }
  handState.pocketRetrieveGuardUntil = now + 650;
  beginPocketSettle(anim, 1, "commit", now);
  return true;
}
// Full progress reached coming out: commit is locked once sealed.
export function commitPocketOut(anim, now) {
  if (!anim || anim.phase !== "scrub") return false;
  anim.hold.pocketGuardUntil = now + 800;
  anim.hold.pocketDepthGuardUntil = now + 320;
  beginPocketSettle(anim, 0, "commit", now);
  return true;
}
// Stopping before commit undoes the whole thing via a
// velocity-preserving critically-damped abort settle.
export function abortPocketScrub(anim, now) {
  if (!anim || anim.phase !== "scrub") return false;
  beginPocketSettle(anim,
    anim.dir === "in" ? 0 : 1, "abort", now);
  return true;
}
export function abortPocketScrubForHold(hold, now) {
  if (!hold) return false;
  var anim = handState.pocketAnims[hold.handSide];
  if (!anim || anim.hold !== hold) return false;
  return abortPocketScrub(anim, now);
}
// Drive a scrub with signed depth-equivalent travel:
// positive pulls in (spread / scroll in), negative pushes
// away (pinch / scroll out). Unwinding a pocket-in scrub
// past the hip hands off seamlessly from the current
// rendered pose and returns leftover outward travel so a
// fast push carries straight on. Unwinding retrieval past
// the pocket smoothly abort-settles back inside.
export function drivePocketScrub(anim, pullTravel, source, now) {
  if (!anim || anim.phase !== "scrub") return 0;
  anim.source = source;
  anim.lastInputT = now;
  if (anim.dir === "in") {
    var rawP = anim.p + pullTravel / POCKET_OVERSHOOT;
    if (rawP <= 0) {
      var leftover = -rawP * POCKET_OVERSHOOT;
      handoffPocketInNow(anim, now, false);
      return leftover;
    }
    anim.p = Math.min(1, rawP);
    if (anim.hold) {
      anim.hold.pocketOvershoot =
        anim.p * POCKET_OVERSHOOT;
      anim.hold.pocketLastSpreadT = now;
    }
    if (anim.p >= 1 &&
        now - anim.clampSince >= POCKET_DWELL_MS) {
      commitPocketIn(anim, now);
    } else {
      posePocketAnim(anim);
    }
    return 0;
  }
  var rawOut = anim.p +
    pullTravel / POCKET_RETRIEVE_PINCH;
  if (rawOut >= 1) {
    abortPocketScrub(anim, now);
    return 0;
  }
  anim.p = Math.max(0, rawOut);
  if (anim.p <= 0) {
    commitPocketOut(anim, now);
  } else {
    posePocketAnim(anim);
  }
  return 0;
}
export function updatePocketAnims(now) {
  now = now != null ? now : performance.now();
  [-1, 1].forEach(function (side) {
    var anim = handState.pocketAnims[side];
    if (!anim) return;
    var rawDt = Math.max(0,
      (now - (anim.lastUpdateT || now)) / 1000);
    anim.lastUpdateT = now;
    if (runtimeState.reducedMotion) {
      anim.startOffWeight = 0;
    } else if (anim.startOffWeight > 0) {
      anim.startOffWeight *= Math.exp(-rawDt / anim.startOffTau);
      if (anim.startOffWeight < 0.002) anim.startOffWeight = 0;
    }
    if (anim.phase === "scrub") {
      if (anim.dir === "in" && anim.p >= 1 &&
          now - anim.clampSince >= POCKET_DWELL_MS) {
        commitPocketIn(anim, now);
        return;
      }
      if (anim.source === "wheel" &&
          now - anim.lastInputT >
            POCKET_SCRUB_WHEEL_ABORT_MS) {
        abortPocketScrub(anim, now);
        return;
      }
      if (runtimeState.reducedMotion) {
        anim.shownP = anim.p;
        anim.shownVel = 0;
      } else {
        var scrubStep = stepCritSpring(
          anim.shownP, anim.shownVel || 0, anim.p,
          POCKET_SCRUB_OMEGA, rawDt);
        anim.shownP = scrubStep.x;
        anim.shownVel = scrubStep.v;
      }
    } else {
      var elapsed = now - anim.startT;
      if (runtimeState.reducedMotion) {
        var rt = anim.dur > 0 ? Math.max(0, Math.min(1,
          elapsed / anim.dur)) : 1;
        var re = 1 - Math.pow(1 - rt, 3);
        anim.shownP = anim.settleFrom +
          (anim.settleTo - anim.settleFrom) * re;
        anim.shownVel = 0;
      } else {
        var settleStep = stepCritSpring(
          anim.shownP, anim.shownVel || 0, anim.settleTo,
          POCKET_SETTLE_OMEGA, rawDt);
        anim.shownP = settleStep.x;
        anim.shownVel = settleStep.v;
      }
    }
    posePocketAnim(anim);
    var prop = anim.prop;
    if (rawDt > 0.001 && rawDt <= 0.08 && anim.prevPosePos && anim.prevPoseQuat) {
      var instLin = prop.group.position.clone()
        .sub(anim.prevPosePos).divideScalar(rawDt);
      var dq = prop.group.quaternion.clone()
        .multiply(anim.prevPoseQuat.clone().invert());
      if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      var ang = 2 * Math.acos(Math.max(-1, Math.min(1, dq.w)));
      var instAng = new THREE.Vector3();
      if (ang > 0.0001) {
        var s = Math.sqrt(Math.max(0, 1 - dq.w * dq.w));
        if (s > 0.0001) {
          instAng.set(dq.x / s, dq.y / s, dq.z / s)
            .multiplyScalar(ang / rawDt);
        }
      }
      var vk = 1 - Math.exp(-rawDt / 0.025);
      anim.velLin.lerp(instLin, vk);
      anim.velAng.lerp(instAng, vk);
    } else if (rawDt > 0.08) {
      anim.velLin.set(0, 0, 0);
      anim.velAng.set(0, 0, 0);
    }
    if (!anim.prevPosePos) anim.prevPosePos = new THREE.Vector3();
    if (!anim.prevPoseQuat) anim.prevPoseQuat = new THREE.Quaternion();
    anim.prevPosePos.copy(prop.group.position);
    anim.prevPoseQuat.copy(prop.group.quaternion);
    if (anim.phase === "settle") {
      var err = Math.abs(anim.shownP - anim.settleTo);
      var settleElapsed = now - anim.startT;
      var done = (err < 0.004 && Math.abs(anim.shownVel || 0) < 0.04) ||
        (runtimeState.reducedMotion && settleElapsed >= anim.dur) ||
        (settleElapsed >= anim.dur && rawDt > 0.08) ||
        (settleElapsed >= anim.dur + 180);
      if (done) {
        anim.shownP = anim.settleTo;
        anim.shownVel = 0;
        posePocketAnim(anim);
        finishPocketAnim(anim, now);
      }
    }
  });
  // Ease any residual scale back to 1.0 after a mid-pocket handoff.
  var scaleDt = handState.pocketScaleLastT ?
    Math.max(0, Math.min(0.05, (now - handState.pocketScaleLastT) / 1000)) : 0;
  handState.pocketScaleLastT = now;
  worldState.props.forEach(function (prop) {
    if (prop.pocketScale < 1 && !prop.pocketedSide && !pocketAnimForProp(prop)) {
      if (runtimeState.reducedMotion || scaleDt === 0) {
        prop.pocketScale = 1;
      } else {
        prop.pocketScale += (1 - prop.pocketScale) *
          (1 - Math.exp(-scaleDt / POCKET_SCALE_RECOVER_TAU));
        if (1 - prop.pocketScale < 0.002) prop.pocketScale = 1;
      }
      prop.group.scale.setScalar(prop.pocketScale);
    }
  });
}
// Begin pocketing: ends any active clutch, snapshots the
// initial pose offset from the live hip target so entry
// never jumps, seeds initial velocity from the body, and
// disables physics for the slide.
export function startPocketInScrub(hold, initialPull,
    source, now, clampSince) {
  if (!hold || handState.hands[hold.handSide] !== hold) return null;
  var prop = hold.prop, side = hold.handSide;
  if (!prop.pocketable || hold.pairPartner ||
      handState.pockets[side] || handState.pocketAnims[side]) return null;
  if (hold.clutchEngaged || hold.rotating) {
    endClutch(hold);
    hold.rotating = false;
    hold.rotateSettleUntil = 0;
  } else if (hold.rotateSettleUntil) {
    hold.rotateSettleUntil = 0;
  }
  prop.pocketLocal = hold.local.clone();
  var r = prop.body.rotation();
  prop.pocketQuat = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  prop.pocketYaw = player.yaw;
  var lv = prop.body.linvel(), av = prop.body.angvel();
  var initLin = clampVecMag(new THREE.Vector3(lv.x, lv.y, lv.z), POCKET_HANDOFF_LIN_CAP);
  var initAng = clampVecMag(new THREE.Vector3(av.x, av.y, av.z), POCKET_HANDOFF_ANG_CAP);
  var fromGrab = hold.local.clone()
    .applyQuaternion(prop.group.quaternion)
    .add(prop.group.position);
  var livePoint = atHip(hold);
  var liveQuat = prop.grip ? gripPoseQuat(hold) : prop.group.quaternion.clone();
  var startQuatOff = liveQuat.clone().invert()
    .multiply(prop.group.quaternion).normalize();
  if (startQuatOff.w < 0) {
    startQuatOff.set(-startQuatOff.x, -startQuatOff.y,
      -startQuatOff.z, -startQuatOff.w);
  }
  var curScale = prop.group.scale ? prop.group.scale.x : 1;
  var startScaleOff = Math.max(-0.7, Math.min(0.5, curScale - 1));
  prop.pocketScale = 1;
  var anim = {
    prop: prop, side: side, dir: "in", hold: hold,
    localGrip: hold.local.clone(),
    fromLocal: toPlayerLocal(fromGrab),
    fromQuatRel: playerYawQuat().invert()
      .multiply(prop.group.quaternion),
    hipQuatRel: playerYawQuat().invert()
      .multiply(prop.group.quaternion),
    startPosOffLocal: toPlayerLocalDelta(fromGrab.clone().sub(livePoint)),
    startQuatOff: startQuatOff,
    // From further off, as over the rail, it takes longer rather than coming faster.
    startOffTau: POCKET_START_OFF_TAU * Math.max(1, fromGrab.distanceTo(livePoint) / POCKET_START_OFF_FAR),
    startScaleOff: startScaleOff,
    startOffWeight: runtimeState.reducedMotion ? 0 : 1,
    prevPocketQuat: null,
    prevPosePos: prop.group.position.clone(),
    prevPoseQuat: prop.group.quaternion.clone(),
    velLin: initLin,
    velAng: initAng,
    phase: "scrub", outcome: null,
    p: Math.max(0, Math.min(1,
      initialPull / POCKET_OVERSHOOT)),
    shownP: 0, shownVel: 0, source: source,
    lastInputT: now, lastUpdateT: Math.max(now, performance.now()),   // `now` may be from before the pinch was told from a drag
    clampSince: clampSince || now,
    startT: now, dur: 0, cancelledByReverse: false
  };
  prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  prop.body.resetForces(false);
  prop.body.resetTorques(false);
  prop.body.setEnabled(false);
  handState.pocketAnims[side] = anim;
  hold.pocketOvershoot = anim.p * POCKET_OVERSHOOT;
  posePocketAnim(anim);
  if (anim.p >= 1 &&
      now - anim.clampSince >= POCKET_DWELL_MS) {
    commitPocketIn(anim, now);
  }
  return anim;
}
// Direct pocket (test hook / one-shot callers):
// full progress at once, dwell already satisfied.
export function pocketHeld(hold) {
  if (!hold || handState.hands[hold.handSide] !== hold) return false;
  var now = performance.now();
  var anim = handState.pocketAnims[hold.handSide];
  if (anim && anim.hold === hold &&
      anim.dir === "in" && anim.phase === "scrub") {
    anim.p = 1;
    return commitPocketIn(anim, now);
  }
  return !!startPocketInScrub(hold, POCKET_OVERSHOOT,
    "direct", now, now - POCKET_DWELL_MS);
}
// The natural gripped pose for a tool in this hand,
// mirroring applyGripServo's target verbatim (including
// wipe offsets and player-yaw-frame clutch rotation).
export function gripPoseQuat(hold) {
  var grip = hold.prop.grip;
  var yaw = player.yaw
    - hold.handBlend * grip.outward
    - Math.max(-0.8, Math.min(0.8, hold.offsetLat || 0)) * 0.3;
  var pitch = gripPitch(hold);
  var cp = Math.cos(pitch);
  var headDir = new THREE.Vector3(
    -Math.sin(yaw) * cp, Math.sin(pitch),
    -Math.cos(yaw) * cp);
  var zAxis = new THREE.Vector3()
    .crossVectors(headDir, new THREE.Vector3(0, 1, 0))
    .normalize();
  var yAxis = new THREE.Vector3().crossVectors(zAxis, headDir);
  var target = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(headDir, yAxis, zAxis));
  target.premultiply(new THREE.Quaternion().setFromAxisAngle(
    headDir, hold.handBlend * grip.roll));
  faceTheEye(hold, target);
  if (hold.gripClutchQuat) {
    var qPlayerYaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0), player.yaw);
    var worldClutch = qPlayerYaw.clone()
      .multiply(hold.gripClutchQuat)
      .multiply(qPlayerYaw.clone().invert());
    target.premultiply(worldClutch);
  }
  return target;
}
// Begin retrieval: the first pinch (scroll out) with that
// hand empty.
export function startPocketOutScrub(side, mode, initialPinch,
    source, now) {
  var prop = handState.pockets[side];
  if (!prop || handState.hands[side] || !prop.body ||
      handState.pocketAnims[side]) return null;
  handState.pockets[side] = null;
  prop.pocketScale = 1;
  var local = (prop.pocketLocal ||
    new THREE.Vector3()).clone();
  var minD = holdMinDepth(prop);
  var hold = makeHold(prop, local, mode, side, minD,
    prop.pocketQuat || new THREE.Quaternion());
  hold.handBlend = side;
  hold.depthSamples = [{ t: now, d: minD,
    src: "pocket" }];
  hold.pocketGuardUntil = now + 800;
  handState.hands[side] = hold;
  handState.activeHand = side;
  prop.releaseGrace = false;
  prop.sleepTimer = 0;
  var hipQuatRel = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), -(prop.pocketYaw || 0))
    .multiply(prop.pocketQuat || new THREE.Quaternion());
  var anim = {
    prop: prop, side: side, dir: "out", hold: hold,
    localGrip: local.clone(),
    fromLocal: null, fromQuatRel: null,
    hipQuatRel: hipQuatRel,
    startPosOffLocal: null,
    startQuatOff: null,
    startScaleOff: 0,
    startOffWeight: 0,
    prevPocketQuat: null,
    prevPosePos: prop.group.position.clone(),
    prevPoseQuat: prop.group.quaternion.clone(),
    velLin: new THREE.Vector3(),
    velAng: new THREE.Vector3(),
    phase: "scrub", outcome: null,
    p: 1 - Math.max(0, Math.min(1,
      initialPinch / POCKET_RETRIEVE_PINCH)),
    shownP: 1, shownVel: 0, source: source,
    lastInputT: now, lastUpdateT: Math.max(now, performance.now()),   // `now` may be from before the pinch was told from a drag
    clampSince: now,
    startT: now, dur: 0, cancelledByReverse: false
  };
  handState.pocketAnims[side] = anim;
  posePocketAnim(anim);
  anim.prevPosePos.copy(prop.group.position);
  anim.prevPoseQuat.copy(prop.group.quaternion);
  if (anim.p <= 0) commitPocketOut(anim, now);
  return hold;
}
// Direct retrieval (test hook / one-shot callers):
// full pinch at once.
export function retrievePocket(side, mode) {
  return startPocketOutScrub(side, mode,
    POCKET_RETRIEVE_PINCH,
    mode === "desktop" ? "wheel" : "pinch",
    performance.now());
}
export function resetPocketRetrieveState(state, side) {
  state.side = side;
  state.pos = 0;
  state.lastT = 0;
  state.travel = 0;
}
// Empty-hand retrieval, fed by pinch (touch) and scroll-out (desktop)
// through one funnel.
export function tryPocketRetrieve(travel, mode, now, state) {
  if (!state || !isFinite(travel) || travel === 0) {
    return null;
  }
  if (handState.hands[handState.activeHand] || !handState.pockets[handState.activeHand] ||
      handState.pocketAnims[handState.activeHand] ||
      now < handState.pocketRetrieveGuardUntil) {
    resetPocketRetrieveState(state, handState.activeHand);
    return null;
  }
  if (travel > 0) {
    resetPocketRetrieveState(state, handState.activeHand);
    return null;
  }
  state.side = handState.activeHand;
  state.lastT = now;
  state.pos = Math.min(POCKET_RETRIEVE_PINCH, -travel);
  state.travel = state.pos;
  return startPocketOutScrub(handState.activeHand, mode, -travel,
    mode === "desktop" ? "wheel" : "pinch", now);
}
