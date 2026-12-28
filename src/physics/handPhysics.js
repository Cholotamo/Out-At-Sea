/**
 * @module physics/handPhysics
 * Spring-damper physics hand targets, depth chase, held-target velocity,
 * carry-yaw stabilization, gripped-tool orientation servo, joint
 * velocity-servo assist (dragged props: see physics/dragHold), and capped PD hand forces applied at exact grab points.
 */

import { THREE } from "../lib/three.js";
import {
  CARRY_YAW_KD,
  CARRY_YAW_KP,
  CARRY_YAW_MAX_LEAD,
  CARRY_YAW_MAX_TORQUE,
  CARRY_YAW_PAIR_LEAD,
  CARRY_YAW_PAIR_SERVO_MUL,
  CARRY_YAW_STALL_SPEED,
  CARRY_YAW_STALL_TIME,
  CONSTRAINED_DEPTH_MIN,
  CONSTRAINED_HAND_REACH_MAX,
  DEPTH_MAX,
  DEPTH_MIN,
  DRAG_LIFT_RAMP,
  FREE_BREAK_DIST,
  FREE_STRAIN_DIST,
  HAND_REACH_MAX,
  HIP_DRIFT_LAT,
  HIP_DRIFT_START,
  HIP_DRIFT_VERT,
  PHYS_DT,
  POCKET_DEPTH_EPS
} from "../config/interaction.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import {
  activeHeld,
  clampDepth,
  gripPitch,
  holdList,
  holdMaxDepth,
  holdMinDepth,
  holdsForProp,
  pocketAnimatingHold,
  syncPairFrom
} from "../interaction/handHelpers.js";
import { eyePos, lookDir, releaseGrab } from "../interaction/grab.js";
import { easeTurning, faceTheEye, followHead, heldUpBy } from "../interaction/heldUp.js";
import { applyRotateTorque, clampOffsets, manipulationLimits } from "../interaction/clutch.js";
import { neckAboard, neckNow } from "../player/neck.js";
import { overTheRail } from "../player/peek.js";
import { cameraTiltQuat } from "../player/silhouette.js";
import {
  boatLocalToWorldDir,
  boatLocalToWorldPoint,
  boatPointVelocityWorld
} from "./boatPhysics.js";
import { seatMoved } from "./seat.js";
import { applyDragForce, dragTilt, isDragged, updateDragHold } from "./dragHold.js";
import { hookCarries, magnetReach } from "./magnets.js";
import { jointAngle, jointOmega, slides } from "./jointForces.js";

export function applyGripServo(hold, body, r) {
  var grip = hold.prop.grip;
  if (!grip) return;
  hold.gripBlend = Math.min(1, hold.gripBlend + PHYS_DT / 0.35);
  easeTurning(hold);
  if (hold.rotating) return;   // the wrist owns it now
  var yaw = player.yaw
    - hold.handBlend * grip.outward
    - Math.max(-0.8, Math.min(0.8, hold.offsetLat)) * 0.3;
  var pitch = gripPitch(hold);
  var cp = Math.cos(pitch);
  var headDir = new THREE.Vector3(
    -Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  // Local axes: +X head, +Y flat-face normal, +Z width.
  var zAxis = new THREE.Vector3()
    .crossVectors(headDir, new THREE.Vector3(0, 1, 0))
    .normalize();
  var yAxis = new THREE.Vector3().crossVectors(zAxis, headDir);
  var target = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(headDir, yAxis, zAxis));
  // Slight roll toward the holding hand's side.
  target.premultiply(new THREE.Quaternion().setFromAxisAngle(
    headDir, hold.handBlend * grip.roll));
  faceTheEye(hold, target);
  // Player's clutch reorientation lives in the player-yaw
  // frame so manual turns follow camera yaw cleanly.
  var qPlayerYaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0), player.yaw);
  var worldClutch = qPlayerYaw.clone()
    .multiply(hold.gripClutchQuat)
    .multiply(qPlayerYaw.clone().invert());
  target.premultiply(worldClutch);
  var tip = hold.prop.tip;
  if (tip && tip.quat) target.slerp(tip.quat, tip.amount);   // the lighter, leaning in to the burner (physics/fire.js)
  else if (tip && tip.amount > 0.001) {   // the oil bottle, tipped over the lantern (physics/pour.js)
    var up = new THREE.Vector3(0, 1, 0).applyQuaternion(target);
    target.premultiply(new THREE.Quaternion().slerp(
      new THREE.Quaternion().setFromUnitVectors(up, tip.neck), tip.amount));
  }
  var current = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  var qErr = target.multiply(current.invert());
  if (qErr.w < 0) qErr.set(-qErr.x, -qErr.y, -qErr.z, -qErr.w);
  var angle = 2 * Math.acos(
    Math.max(-1, Math.min(1, qErr.w)));
  var errX = 0, errY = 0, errZ = 0;
  if (angle > 0.0001) {
    var s = Math.sqrt(Math.max(0, 1 - qErr.w * qErr.w));
    if (s > 0.0001) {
      errX = qErr.x / s * angle;
      errY = qErr.y / s * angle;
      errZ = qErr.z / s * angle;
    }
  }
  var av = body.angvel();
  var m = hold.prop.mass;
  // Half strength during the rotate settle tail, so
  // servo and wrist never double up on the same turn.
  var strength = hold.gripBlend *
    (hold.rotateSettleUntil ? 0.5 : 1);
  var kp = grip.servoKp * m * strength;
  var kd = grip.servoKd * m * strength;
  var cap = grip.servoCap * m * strength;
  var tx = kp * errX - kd * av.x;
  var ty = kp * errY - kd * av.y;
  var tz = kp * errZ - kd * av.z;
  var tl = Math.hypot(tx, ty, tz);
  if (tl > cap && tl > 0) {
    tx *= cap / tl; ty *= cap / tl; tz *= cap / tl;
  }
  body.addTorque({ x: tx, y: ty, z: tz }, true);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

function worldYawTwist(qFrom, qTo) {
  var qd = qTo.clone().multiply(qFrom.clone().invert());
  if (qd.w < 0) qd.set(-qd.x, -qd.y, -qd.z, -qd.w);
  var norm = Math.hypot(qd.y, qd.w);
  if (norm < 1e-6) return { yaw: 0, norm: 0 };
  return { yaw: wrapAngle(2 * Math.atan2(qd.y, qd.w)), norm: norm };
}

// Track world-Y yaw error relative to player.yaw once per unique held
// prop per physics substep, before applyHandForce reads carryYaw.err.
export function updateCarryYawState(hold) {
  if (!hold || !hold.carryYaw || pocketAnimatingHold(hold) ||
      hold.prop.kind !== "free") return;
  var cy = hold.carryYaw;
  var r = hold.prop.body.rotation();
  var currQuat = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  var dPlayerYaw = wrapAngle(player.yaw - cy.lastPlayerYaw);
  cy.lastPlayerYaw = player.yaw;
  var qInvPlayerYaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0), -player.yaw);
  // A fallen chair standing up has no yaw of its own to keep yet.
  if (hold.rotating || (isDragged(hold) && dragTilt(hold.prop.body) > 0.2)) {
    cy.relQuat.copy(qInvPlayerYaw).multiply(currQuat).normalize();
    cy.yawOffset = 0;
    cy.err = 0;
    cy.stallTimer = 0;
    return;
  }
  if (hold.rotateSettleUntil && performance.now() < hold.rotateSettleUntil) {
    // Rotate targetQuat smoothly with camera yaw during the post-clutch
    // settle tail so turning right after releasing clutch never hitches.
    if (Math.abs(dPlayerYaw) > 1e-6 && hold.targetQuat) {
      hold.targetQuat.premultiply(new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0), dPlayerYaw)).normalize();
    }
    cy.relQuat.copy(qInvPlayerYaw).multiply(hold.targetQuat || currQuat).normalize();
    cy.yawOffset = 0;
    cy.err = 0;
    cy.stallTimer = 0;
    return;
  }
  if (hold.prop.grip) {
    // Gripped tools are owned by applyGripServo.
    cy.err = 0;
    cy.stallTimer = 0;
    return;
  }
  var targetQuat = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw + cy.yawOffset)
    .multiply(cy.relQuat);
  var twist = worldYawTwist(currQuat, targetQuat);
  if (twist.norm < 0.15) {
    cy.err = 0;
    cy.stallTimer = 0;
    return;
  }
  cy.err = twist.yaw;
  // Stall-gated lead cap with hysteresis band: open-air whip-turns
  // complete cleanly, while wedged/snagged props slip at ~60°.
  if (Math.abs(cy.err) > CARRY_YAW_MAX_LEAD) {
    var av = hold.prop.body.angvel();
    if (Math.abs(av.y) < CARRY_YAW_STALL_SPEED) {
      cy.stallTimer = Math.min(CARRY_YAW_STALL_TIME, cy.stallTimer + PHYS_DT);
      if (cy.stallTimer >= CARRY_YAW_STALL_TIME) {
        var sign = cy.err > 0 ? 1 : -1;
        var slip = cy.err - sign * CARRY_YAW_MAX_LEAD;
        cy.yawOffset = wrapAngle(cy.yawOffset - slip);
        cy.err = sign * CARRY_YAW_MAX_LEAD;
      }
    } else {
      cy.stallTimer = 0;
    }
  } else if (Math.abs(cy.err) < CARRY_YAW_MAX_LEAD - 0.05) {
    cy.stallTimer = 0;
  }
}

export function applyCarryYawTorque(hold, body) {
  if (!hold.carryYaw || hold.prop.kind !== "free" || hold.prop.grip ||
      hold.prop.whole) return;   // held by one part, it faces wherever the rest of it hangs
  if (hold.rotating || hold.rotateSettleUntil) return;
  var errY = hold.carryYaw.err;
  var av = body.angvel();
  var m = hold.prop.mass;
  var heavy = Math.max(0.55, Math.min(1.15,
    Math.pow(1.2 / Math.max(m, 0.01), 0.25)));
  var torqueMul = (hold.prop.tuning && hold.prop.tuning.torqueMul) || 1;
  var carryMul = (hold.prop.tuning && hold.prop.tuning.carryYawMul) || 1;
  if (hold.pairPartner) carryMul *= CARRY_YAW_PAIR_SERVO_MUL;
  var scale = m * heavy * torqueMul * carryMul;
  var kp = CARRY_YAW_KP * scale;
  var kd = CARRY_YAW_KD * scale;
  var maxTorque = CARRY_YAW_MAX_TORQUE * scale;
  var ty = kp * errY - kd * av.y;
  if (ty > maxTorque) ty = maxTorque;
  else if (ty < -maxTorque) ty = -maxTorque;
  if (ty !== 0) {
    body.addTorque({ x: 0, y: ty, z: 0 }, true);
  }
}

export function updateHandDepth(dt, hold) {
  if (!hold) {   // both hands, each at its own pace
    holdList().forEach(function (h) { updateHandDepth(dt, h); });
    return;
  }
  // A pair has ONE depth: the primary drives it,
  // the secondary copies it (its handBlend still
  // eases below, inert while paired).
  if (hold.pairPartner && !hold.pairPrimary) {
    hold.depth = hold.pairPartner.depth;
    hold.depthTarget = hold.pairPartner.depthTarget;
    var hk2 = 1 - Math.exp(-dt / 0.16);
    hold.handBlend += (hold.handSide - hold.handBlend) * hk2;
    return;
  }
  var k = 1 - Math.exp(-dt / 0.09);
  hold.depth += (hold.depthTarget - hold.depth) * k;
  if (Math.abs(hold.depthTarget - hold.depth) < 0.0005) {
    hold.depth = hold.depthTarget;
  }
  var minD = holdMinDepth(hold.prop);
  hold.depth = Math.max(minD, hold.depth);
  // The pocket dwell clock starts when the ACTUAL
  // depth reaches the hip clamp, not when the
  // target first pins there — the thing must have
  // sat at the hip, not merely been aimed at it.
  if (hold.depthTarget <= minD + 0.001 &&
      hold.depth <= minD + POCKET_DEPTH_EPS) {
    if (!hold.pocketClampSince) {
      hold.pocketClampSince = performance.now();
    }
  } else if (hold.depthTarget > minD + 0.001) {
    hold.pocketClampSince = 0;
  }
  // Hand blend chases the active side (~0.5s swing), so a
  // close grab drifts to the hip and a mid-carry switch
  // carries the item across the body, never a snap.
  var hk = 1 - Math.exp(-dt / 0.16);
  hold.handBlend += (hold.handSide - hold.handBlend) * hk;
  if (Math.abs(hold.handSide - hold.handBlend) < 0.002) {
    hold.handBlend = hold.handSide;
  }
  // Allowed area, re-judged as depth and drift move:
  // a pinch pull-in with a big wipe offset eases the
  // offset in with the depth, a hand pass swings the
  // drift without ever pushing the target out of the
  // area, and looking down/up re-trims the height
  // bounds. Each hand clamps on its own depth/drift.
  clampOffsets(hold);
}
// Where the hand wants the grab point: centre-ray depth
// target plus the hold's persistent offsets — lateral
// along camera-right (yaw only, so looking up/down never
// tilts the window plane) and vertical along world up —
// plus the active-hand drift: far away the item rides
// the centre ray (aiming stays honest), and as depth
// pulls in toward the close stop it eases toward the
// active hand's side and down to the hip (tighter for
// free props so close tools stay clearly framed). The
// drift and the clutch offsets share one allowed area
// (manipulationLimits): the hip position itself is
// always inside it, and a wipe can only use whatever
// room the drift has not already taken on that side.
// Hinged door and hatch keep the original 1.15m->0.55m
// ramp at half drift strength, so the angled pull does
// not drag them into their frames. Throw ignores all of
// this and launches pure camera direction, as before.
export function handDrift(hold) {
  hold = hold || activeHeld();
  if (!hold) return { lat: 0, vert: 0 };
  // Up before the eyes, not down at the hip.
  if (hold.prop.tuning && hold.prop.tuning.heldUp) return { lat: 0, vert: -hold.prop.tuning.heldUp.below * heldUpBy(hold) };
  // Two hands carry centred: no hip drift for a
  // pair, however close it is pulled in.
  if (hold.pairPartner) return { lat: 0, vert: 0 };
  // A drawer goes nowhere near the hip.
  if (hold.prop.kind === "constrained" && slides(hold.prop)) return { lat: 0, vert: 0 };
  if (hold.prop.kind === "constrained") {
    var ct = (1.15 - hold.depth) / (1.15 - CONSTRAINED_DEPTH_MIN);
    ct = Math.max(0, Math.min(1, ct));
    var cSmooth = ct * ct * (3 - 2 * ct);
    return {
      lat: hold.handBlend * 0.28 * cSmooth * 0.5,
      vert: -0.18 * cSmooth * 0.5
    };
  }
  var minD = holdMinDepth(hold.prop);
  var t = (HIP_DRIFT_START - hold.depth) / Math.max(0.05, HIP_DRIFT_START - minD);
  t = Math.max(0, Math.min(1, t));
  var smooth = t * t * (3 - 2 * t);
  return {
    lat: hold.handBlend * HIP_DRIFT_LAT * smooth,
    vert: HIP_DRIFT_VERT * smooth
  };
}
export function computeHandTarget(hold) {
  hold = hold || activeHeld();
  if (!hold) return eyePos();
  var lim = manipulationLimits(hold);
  var effLat = Math.max(-lim.lat, Math.min(lim.lat,
    hold.offsetLat + lim.drift.lat));
  var effVert = Math.max(-lim.down, Math.min(lim.up,
    hold.offsetVert + lim.drift.vert));
  var off2 = effLat * effLat + effVert * effVert;
  var reachMax = hold.prop.kind === "constrained" ?
    CONSTRAINED_HAND_REACH_MAX : HAND_REACH_MAX;
  var allowed2 = reachMax * reachMax -
                 hold.depth * hold.depth;
  if (off2 > allowed2 && off2 > 0) {
    var offScale = Math.sqrt(Math.max(0, allowed2) / off2);
    effLat *= offScale;
    effVert *= offScale;
  }
  var tiltQ = cameraTiltQuat();
  var camRight = new THREE.Vector3(
    Math.cos(player.yaw), 0, -Math.sin(player.yaw)).applyQuaternion(tiltQ);
  var camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(tiltQ);
  var reach = hold.depth, level = 0, away = player.yaw;
  if (hold.prop.kind === "constrained" && slides(hold.prop)) {
    // Pulled level. Along the look, down at a low drawer, the hand would mostly rise.
    reach = hold.reach;
    level = hold.depth - hold.tookDepth;
    away += hold.lean.turn;
  }
  var from = eyePos();
  if (hold.prop.kind === "constrained") {
    // Taking a drawer ends the lean over it. That must not move the hand, or the drawer; nor must the swing of the neck.
    var now = player.peek.drawer, then = hold.lean, swung = neckNow();
    var neck = neckAboard({ ahead: then.neck.ahead - swung.ahead, up: then.neck.up - swung.up });
    from.add(boatLocalToWorldDir({ x: then.x - now.x + neck.x, y: then.y - now.y + neck.y, z: then.z - now.z + neck.z }));
  }
  var target = from.addScaledVector(lookDir(), reach)
    .addScaledVector(new THREE.Vector3(-Math.sin(away), 0, -Math.cos(away)), level)
    .addScaledVector(camRight, effLat)
    .addScaledVector(camUp, effVert);
  // A pair's centre rides that target (centred, in
  // the manipulation area, at the shared depth);
  // each hand aims at its own grip offset from
  // the centre. The offset turns with the item —
  // with the rotate clutch's target while
  // rotating, so the hands walk around the crate
  // as it turns — never snapping it to a pose.
  if (hold.pairPartner && hold.pairCentreLocal) {
    var offset = hold.local.clone()
      .sub(hold.pairCentreLocal);
    if (hold.rotating || hold.rotateSettleUntil) {
      offset.applyQuaternion(hold.targetQuat);
    } else {
      var br = hold.prop.body.rotation();
      var bodyQuat = new THREE.Quaternion(br.x, br.y, br.z, br.w);
      if (hold.prop.kind === "free" && !hold.prop.grip &&
          hold.carryYaw && Math.abs(hold.carryYaw.err) > 1e-5) {
        var lead = Math.max(-CARRY_YAW_PAIR_LEAD,
          Math.min(CARRY_YAW_PAIR_LEAD, hold.carryYaw.err));
        bodyQuat.premultiply(new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), lead));
      }
      offset.applyQuaternion(bodyQuat);
    }
    target.add(offset);
  }
  return target;
}
/** Where the hand really takes a thing whose grip is now at `grab`: during a peek, over the rail and within an arm's reach. */
export function handPlace(hold, grab) {
  var target = computeHandTarget(hold);
  if (hold.prop.kind === "free") overTheRail(hold, target, grab);
  return target;
}
// Hand-target velocity, sampled once per frame after the
// player and depth have moved. This is the input signal
// for the joint velocity-servo: looking, walking, pinch
// depth and window/table wipes all move the target, and
// the servo reads whichever of them you are doing. The
// rotate clutch does not move the target, so it never
// feeds the servo — the wrist keeps that job.
export function updateHeldTargetVelocity(dt, hold) {
  if (!hold) {
    holdList().forEach(function (h) {
      updateHeldTargetVelocity(dt, h);
    });
    return;
  }
  var target = computeHandTarget(hold);
  followHead(hold, target, dt);
  if (hold.prevTarget && dt > 0.0001) {
    var vx = (target.x - hold.prevTarget.x) / dt;
    var vy = (target.y - hold.prevTarget.y) / dt;
    var vz = (target.z - hold.prevTarget.z) / dt;
    var speed = Math.hypot(vx, vy, vz);
    if (speed > 4) {   // look teleports are not input
      vx *= 4 / speed; vy *= 4 / speed; vz *= 4 / speed;
    }
    var k = 1 - Math.exp(-dt / 0.045);
    hold.targetVel.x += (vx - hold.targetVel.x) * k;
    hold.targetVel.y += (vy - hold.targetVel.y) * k;
    hold.targetVel.z += (vz - hold.targetVel.z) * k;
  }
  hold.prevTarget = target;
}

export function applyJointServo(hold, prop, grabWorld) {
  var cfg = prop.servo;
  if (!cfg) return;
  var axisW = boatLocalToWorldDir(prop.joint.axis);
  var anchorW = boatLocalToWorldPoint(prop.joint.anchor);
  var rvx = grabWorld.x - anchorW.x;
  var rvy = grabWorld.y - anchorW.y;
  var rvz = grabWorld.z - anchorW.z;
  var tx = axisW.y * rvz - axisW.z * rvy;
  var ty = axisW.z * rvx - axisW.x * rvz;
  var tz = axisW.x * rvy - axisW.y * rvx;
  var lever = Math.hypot(tx, ty, tz);
  var desiredRaw = 0;
  if (lever > 0.02) {
    var vBoatServo = boatPointVelocityWorld(grabWorld);
    var tangentVel = ((hold.targetVel.x - vBoatServo.x) * tx +
                      (hold.targetVel.y - vBoatServo.y) * ty +
                      (hold.targetVel.z - vBoatServo.z) * tz) / lever;
    var denom = Math.max(lever, cfg.refLever * 0.7);
    desiredRaw = Math.max(-cfg.maxOmega,
      Math.min(cfg.maxOmega, tangentVel / denom));
  }
  if (Math.abs(desiredRaw) > 0.08) {
    hold.servoOmega += (desiredRaw - hold.servoOmega) *
      (1 - Math.exp(-PHYS_DT / 0.07));
    hold.servoHold = 0.22;
  } else {
    // Desired-speed decay: no input, desired speed
    // falls to zero and the servo brakes to a stop.
    hold.servoOmega *= Math.exp(-PHYS_DT / 0.16);
    hold.servoHold -= PHYS_DT;
  }
  if (hold.servoHold <= 0 && Math.abs(hold.servoOmega) < 0.05) {
    hold.servoOmega = 0;
    return;
  }
  var omega = jointOmega(prop);
  var kpServo = cfg.inertia * cfg.gain;
  var torque = kpServo * (hold.servoOmega - omega);
  var capRatio = Math.max(1, Math.min(cfg.capRatio,
    cfg.refLever / Math.max(lever, 0.05)));
  var cap = cfg.maxTorque * capRatio;
  torque = Math.max(-cap, Math.min(cap, torque));
  var theta = jointAngle(prop);
  var limits = prop.joint.limits;
  if (torque > 0) {
    torque *= Math.max(0, Math.min(1, (limits[1] - theta) / 0.06));
  } else if (torque < 0) {
    torque *= Math.max(0, Math.min(1, (theta - limits[0]) / 0.06));
  }
  if (torque !== 0) {
    prop.body.addTorque(
      { x: axisW.x * torque, y: axisW.y * torque,
        z: axisW.z * torque }, true);
  }
}
/** A hand's pull on a loose thing: N per metre, per kg, and N per m/s, per kg. */
export var HAND_SPRING = 60, HAND_DAMP = 8;
export function applyHandForce(hold) {
  // A pair released by the other hand's grip-break
  // earlier in this same substep pulls no more.
  // A hold still sliding out of its pocket has no
  // physics yet: the hand waits for it to land.
  if (handState.hands[hold.handSide] !== hold ||
      pocketAnimatingHold(hold)) return;
  var prop = hold.prop, body = prop.body;
  // Mid throw the push does the work (physics/jointThrow.js).
  if (prop.throwPush) return;
  if (seatMoved(prop)) return;   // sitting down on it (physics/seat.js)
  var t = body.translation(), r = body.rotation();
  var grabWorld = hold.local.clone()
    .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(new THREE.Vector3(t.x, t.y, t.z));
  var target = handPlace(hold, grabWorld);
  updateDragHold(hold, target);
  if (isDragged(hold)) {
    if (!applyDragForce(hold, body, grabWorld, target, r)) {
      releaseGrab(false, hold);
      return;
    }
    applyRotateTorque(hold, body, r);
    if (!magnetReach(prop)) applyCarryYawTorque(hold, body);
    return;
  }
  if (hookCarries(prop, target)) {   // still on its hook: the hand only turns it
    applyRotateTorque(hold, body, r);
    return;
  }
  var dist = target.distanceTo(grabWorld);
  // Grip break: wedged or walked away from, the hand slips.
  // A constrained item gets a little more strain room —
  // dragging against a crate or a limit slips after a
  // beat of honest straining, not instantly. Either
  // hand slipping drops a two-handed crate/hatch
  // outright (releaseGrab).
  var constrained = prop.kind === "constrained";
  var breakDist = constrained ? 1.7 : prop.tuning.breakDist || FREE_BREAK_DIST;
  var strainDist = constrained ? 1.12 : prop.tuning.strainDist || FREE_STRAIN_DIST;
  var strainTime = constrained ? 0.45 : prop.tuning.strainTime || 0.3;
  if (dist > breakDist) { releaseGrab(false, hold); return; }
  if (dist > strainDist) {
    hold.breakTimer += PHYS_DT;
    if (hold.breakTimer > strainTime) {
      releaseGrab(false, hold); return;
    }
  } else {
    hold.breakTimer = Math.max(0, hold.breakTimer - PHYS_DT * 2);
  }
  var com = body.worldCom(), lv = body.linvel(), av = body.angvel();
  var rx = grabWorld.x - com.x, ry = grabWorld.y - com.y, rz = grabWorld.z - com.z;
  // Velocity of the grab point itself, spin included, damped relative to boat motion.
  var vBoat = boatPointVelocityWorld(grabWorld);
  // Held up it goes along with the head, at once and exactly: that near, trailing on the
  // spring would show. What the fingers do is left to the spring, as for anything held.
  var up = heldUpBy(hold), head = hold.headVel;
  if (up > 0 && head) {
    var went = hold.wentAlong || head;
    body.applyImpulse({ x: (head.x - went.x) * prop.mass * up, y: (head.y - went.y) * prop.mass * up,
      z: (head.z - went.z) * prop.mass * up }, true);
    hold.wentAlong = head;
    lv = body.linvel();
    vBoat = { x: vBoat.x + (head.x - vBoat.x) * up, y: vBoat.y + (head.y - vBoat.y) * up,
      z: vBoat.z + (head.z - vBoat.z) * up };
  } else hold.wentAlong = null;
  var vpx = lv.x + av.y * rz - av.z * ry - vBoat.x;
  var vpy = lv.y + av.z * rx - av.x * rz - vBoat.y;
  var vpz = lv.z + av.x * ry - av.y * rx - vBoat.z;
  var m = prop.mass;
  // Free props: mass-scaled spring. Constrained: the
  // interactable's own hand cap, tuned against its
  // gravity/latch torque at the intended grab lever.
  // Per-object hand force multiplier from tuning data.
  var handMul = (prop.tuning && prop.tuning.handForceMul) || 1;
  // Per-item pair strength: the hatch's two hands
  // each pull at tuning.pairForceMul, so together
  // they lift the bare lid easily yet a crate on
  // it still blocks. The crate sets none, so its
  // two hands each pull full — combined, that is
  // the stronger two-handed grip.
  if (hold.pairPartner && prop.tuning &&
      prop.tuning.pairForceMul) {
    handMul *= prop.tuning.pairForceMul;
  }
  var kp = (prop.hand ? prop.hand.kp : m * HAND_SPRING) * handMul;
  var kd = (prop.hand ? prop.hand.kd : m * HAND_DAMP) * handMul;
  var maxForce = (prop.hand ? prop.hand.maxForce :
    m * 9.81 * 5) * handMul;
  var fx = kp * (target.x - grabWorld.x) - kd * vpx;
  var fy = kp * (target.y - grabWorld.y) - kd * vpy;
  var fz = kp * (target.z - grabWorld.z) - kd * vpz;
  // Hangs from the hand: its weight is carried at the grip, so it neither sags
  // out of the hand nor loses its swing, as support at its middle would do.
  if (prop.tuning && prop.tuning.hangs) fy += m * 9.81;
  if (hold.liftBlend < 1) {   // a chair leaving the floor takes up its weight, no jerk
    hold.liftBlend = Math.min(1, hold.liftBlend + PHYS_DT / DRAG_LIFT_RAMP);
    maxForce *= 0.3 + 0.7 * hold.liftBlend;
  }
  var fl = Math.hypot(fx, fy, fz);
  if (prop.tuning.pullLoad) hold.pull += (Math.min(1, fl / maxForce) - hold.pull) * 0.12;
  if (fl > maxForce) {
    fx *= maxForce / fl; fy *= maxForce / fl; fz *= maxForce / fl;
  }
  // Forces accumulate: stepPhysics resets each held
  // body ONCE before the hands pull, so a pair's
  // two springs add instead of the second wiping
  // the first, and resets again after the step —
  // otherwise a released prop keeps accelerating.
  body.addForceAtPoint({ x: fx, y: fy, z: fz },
    { x: grabWorld.x, y: grabWorld.y, z: grabWorld.z }, true);
  // Shared extras ride once, from the primary:
  // gravity compensation, wrist torque, grip and
  // joint servos must not double up on a pair.
  if (hold.pairPartner && !hold.pairPrimary) return;
  // Partial pose stabilisation for free props: ~35%
  // gravity compensation at the centre of mass while
  // held, so a carried prop droops less and needs less
  // constant correction — but it still dangles from the
  // exact grab point, tips on a rim grab, and drops the
  // moment you let go. Constrained items get none: the
  // hinge carries their weight, gravity keeps its say.
  var gravityComp = (!constrained && prop.tuning) ?
    (prop.tuning.gravityComp || 0) : 0;
  if (gravityComp > 0) {
    body.addForce(
      { x: 0, y: gravityComp * m * 9.81, z: 0 }, true);
  }
  // The wrist: rotate-clutch torque rides alongside the
  // hand force, so grip point, collisions and grip-break
  // all keep their say while the prop turns.
  if (!constrained || !slides(prop)) applyRotateTorque(hold, body, r);
  // Carry-yaw stabilization for free/two-handed props
  // (after applyRotateTorque so an expired settle tail hands off cleanly).
  applyCarryYawTorque(hold, body);
  // Gripped tools ease to their natural held pose
  // (see applyGripServo); free props dangle as ever.
  if (prop.grip) applyGripServo(hold, body, r);
  // The servo: constrained items only, alongside the
  // hand spring (see applyJointServo).
  if (constrained) applyJointServo(hold, prop, grabWorld);
}

