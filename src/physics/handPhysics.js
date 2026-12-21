/**
 * @module physics/handPhysics
 * Spring-damper physics hand targets, depth chase, held-target velocity,
 * gripped-tool orientation servo, joint velocity-servo assist, and capped
 * PD hand forces applied at exact grab points.
 */

import { THREE } from "../lib/three.js";
import { DEPTH_MAX, DEPTH_MIN, HAND_REACH_MAX, PHYS_DT, POCKET_DEPTH_EPS } from "../config/interaction.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import {
  activeHeld,
  clampDepth,
  holdList,
  holdsForProp,
  pocketAnimatingHold,
  syncPairFrom
} from "../interaction/handHelpers.js";
import { eyePos, lookDir, releaseGrab } from "../interaction/grab.js";
import { applyRotateTorque, clampOffsets, manipulationLimits } from "../interaction/clutch.js";
import { jointAngle, jointOmega } from "./jointForces.js";

export function applyGripServo(hold, body, r) {
  var grip = hold.prop.grip;
  if (!grip) return;
  hold.gripBlend = Math.min(1, hold.gripBlend + PHYS_DT / 0.35);
  if (hold.rotating) return;   // the wrist owns it now
  var yaw = player.yaw
    - hold.handBlend * grip.outward
    - Math.max(-0.8, Math.min(0.8, hold.offsetLat)) * 0.3;
  var pitch = Math.max(-1.0, Math.min(1.1,
    player.pitch * grip.pitchFollow + grip.headPitch
    + hold.offsetVert * 0.25));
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
  // Player's clutch reorientation rides on top.
  target.premultiply(hold.gripClutchQuat);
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
  hold.depth = clampDepth(hold.depth);
  // The pocket dwell clock starts when the ACTUAL
  // depth reaches the hip clamp, not when the
  // target first pins there — the thing must have
  // sat at the hip, not merely been aimed at it.
  if (hold.depthTarget <= DEPTH_MIN + 0.001 &&
      hold.depth <= DEPTH_MIN + POCKET_DEPTH_EPS) {
    if (!hold.pocketClampSince) {
      hold.pocketClampSince = performance.now();
    }
  } else if (hold.depthTarget > DEPTH_MIN + 0.001) {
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
// pulls in from 1.15m to 0.55m it eases toward the
// active hand's side and down to the hip (0.28m over,
// 0.18m down), clearing the centre of the screen. The
// drift and the clutch offsets share one allowed area
// (manipulationLimits): the hip position itself is
// always inside it, and a wipe can only use whatever
// room the drift has not already taken on that side.
// Hinged door and hatch get half drift strength, so
// the angled pull does not drag them into their
// frames. Throw ignores all of this and launches pure
// camera direction, as before. The area and the
// combined reach are re-clamped here too (without
// mutating the stored offsets), since look, depth or
// aspect can change between the stored clamp and the
// target being read.
export function handDrift(hold) {
  hold = hold || activeHeld();
  if (!hold) return { lat: 0, vert: 0 };
  // Two hands carry centred: no hip drift for a
  // pair, however close it is pulled in.
  if (hold.pairPartner) return { lat: 0, vert: 0 };
  var t = (1.15 - hold.depth) / (1.15 - DEPTH_MIN);
  t = Math.max(0, Math.min(1, t));
  var smooth = t * t * (3 - 2 * t);
  var strength = hold.prop.kind === "constrained" ? 0.5 : 1;
  return {
    lat: hold.handBlend * 0.28 * smooth * strength,
    vert: -0.18 * smooth * strength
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
  var allowed2 = HAND_REACH_MAX * HAND_REACH_MAX -
                 hold.depth * hold.depth;
  if (off2 > allowed2 && off2 > 0) {
    var offScale = Math.sqrt(Math.max(0, allowed2) / off2);
    effLat *= offScale;
    effVert *= offScale;
  }
  var camRight = new THREE.Vector3(
    Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  var target = eyePos().addScaledVector(lookDir(), hold.depth)
    .addScaledVector(camRight, effLat);
  target.y += effVert;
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
      offset.applyQuaternion(new THREE.Quaternion(
        br.x, br.y, br.z, br.w));
    }
    target.add(offset);
  }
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
  var axis = prop.joint.axis, anchor = prop.joint.anchor;
  var rvx = grabWorld.x - anchor.x;
  var rvy = grabWorld.y - anchor.y;
  var rvz = grabWorld.z - anchor.z;
  var tx = axis.y * rvz - axis.z * rvy;
  var ty = axis.z * rvx - axis.x * rvz;
  var tz = axis.x * rvy - axis.y * rvx;
  var lever = Math.hypot(tx, ty, tz);
  var desiredRaw = 0;
  if (lever > 0.02) {
    var tangentVel = (hold.targetVel.x * tx +
                      hold.targetVel.y * ty +
                      hold.targetVel.z * tz) / lever;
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
      { x: axis.x * torque, y: axis.y * torque,
        z: axis.z * torque }, true);
  }
}
export function applyHandForce(hold) {
  // A pair released by the other hand's grip-break
  // earlier in this same substep pulls no more.
  // A hold still sliding out of its pocket has no
  // physics yet: the hand waits for it to land.
  if (handState.hands[hold.handSide] !== hold ||
      pocketAnimatingHold(hold)) return;
  var prop = hold.prop, body = prop.body;
  var t = body.translation(), r = body.rotation();
  var grabWorld = hold.local.clone()
    .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(new THREE.Vector3(t.x, t.y, t.z));
  var target = computeHandTarget(hold);
  var dist = target.distanceTo(grabWorld);
  // Grip break: wedged or walked away from, the hand slips.
  // A constrained item gets a little more strain room —
  // dragging against a crate or a limit slips after a
  // beat of honest straining, not instantly. Either
  // hand slipping drops a two-handed crate/hatch
  // outright (releaseGrab).
  var constrained = prop.kind === "constrained";
  var breakDist = constrained ? 1.7 : 1.8;
  var strainDist = constrained ? 1.12 : 1.0;
  var strainTime = constrained ? 0.45 : 0.3;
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
  // Velocity of the grab point itself, spin included.
  var vpx = lv.x + av.y * rz - av.z * ry;
  var vpy = lv.y + av.z * rx - av.x * rz;
  var vpz = lv.z + av.x * ry - av.y * rx;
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
  var kp = (prop.hand ? prop.hand.kp : m * 60) * handMul;
  var kd = (prop.hand ? prop.hand.kd : m * 8) * handMul;
  var maxForce = (prop.hand ? prop.hand.maxForce :
    m * 9.81 * 5) * handMul;
  var fx = kp * (target.x - grabWorld.x) - kd * vpx;
  var fy = kp * (target.y - grabWorld.y) - kd * vpy;
  var fz = kp * (target.z - grabWorld.z) - kd * vpz;
  var fl = Math.hypot(fx, fy, fz);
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
  applyRotateTorque(hold, body, r);
  // Gripped tools ease to their natural held pose
  // (see applyGripServo); free props dangle as ever.
  if (prop.grip) applyGripServo(hold, body, r);
  // The servo: constrained items only, alongside the
  // hand spring (see applyJointServo).
  if (constrained) applyJointServo(hold, prop, grabWorld);
}

