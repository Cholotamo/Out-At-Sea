/**
 * @module physics/boatPhysics
 * 6-DOF hydrostatic buoyancy, multi-wave forcing, hydrodynamic damping, soft
 * station-keeping mooring, two-way player/cargo weight torques, pose
 * interpolation, and boat-local <-> world coordinate transform helpers.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y } from "../config/boat.js";
import { standingLevelY } from "../config/cabin.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  BOAT_BUOYANCY_STATIONS,
  BOAT_BUOYANCY_X_FRAC,
  BOAT_HEAVE_C,
  BOAT_HEAVE_K,
  BOAT_I_PITCH,
  BOAT_I_ROLL,
  BOAT_I_YAW,
  BOAT_MASS,
  BOAT_PITCH_C,
  BOAT_PITCH_K,
  BOAT_ROLL_C,
  BOAT_ROLL_K,
  BOAT_SUBMERGE_MAX,
  BOAT_SUBMERGE_MIN,
  CARGO_WEIGHT_GAIN,
  LANDING_IMPULSE_GAIN,
  LANDING_MIN_SPEED,
  MAX_BOAT_ANGVEL,
  MAX_BOAT_LINVEL,
  MAX_BOAT_PITCH,
  MAX_BOAT_ROLL,
  MOOR_C_XZ,
  MOOR_C_YAW,
  MOOR_K_XZ,
  MOOR_K_YAW,
  PLAYER_WEIGHT_KG,
  ROUGH_WAVES,
  WAVE_SURGE_GAIN
} from "../config/sea.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { handState } from "../state/hands.js";
import { physicsState } from "../state/physics.js";
import { boatState } from "../state/boat.js";
import { deckHalfWidthWorld } from "../world/hull.js";
import { notifyDeckPropLanding } from "../audio/boatCreaks.js";
import { waveHeight, waveSlope, waveVerticalVel } from "./waves.js";

var _invQuat = new THREE.Quaternion();
var _tmpVec = new THREE.Vector3();
var _tmpVec2 = new THREE.Vector3();
var _tmpWorldPt = new THREE.Vector3();
var _tmpLocalTau = new THREE.Vector3();
var _tmpBuoyTau = new THREE.Vector3();
var _tmpPayloadTau = new THREE.Vector3();
var _tmpLocalAngVel = new THREE.Vector3();
var _tmpStepQuat = new THREE.Quaternion();
var _tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
var _rollStiffScale = 1;
var _pitchStiffScale = 1;

export function activeBoatPos() {
  return boatState.inPhysicsStep ? boatState.pos : boatState.renderPos;
}

export function activeBoatQuat() {
  return boatState.inPhysicsStep ? boatState.quat : boatState.renderQuat;
}

export function boatLocalToWorldPoint(localVec, out) {
  out = out || new THREE.Vector3();
  return out.set(localVec.x, localVec.y, localVec.z)
    .applyQuaternion(activeBoatQuat())
    .add(activeBoatPos());
}

export function boatWorldToLocalPoint(worldVec, out) {
  out = out || new THREE.Vector3();
  _invQuat.copy(activeBoatQuat()).invert();
  return out.set(worldVec.x, worldVec.y, worldVec.z)
    .sub(activeBoatPos())
    .applyQuaternion(_invQuat);
}

export function boatLocalToWorldDir(localDir, out) {
  out = out || new THREE.Vector3();
  return out.set(localDir.x, localDir.y, localDir.z)
    .applyQuaternion(activeBoatQuat());
}

export function boatWorldToLocalDir(worldDir, out) {
  out = out || new THREE.Vector3();
  _invQuat.copy(activeBoatQuat()).invert();
  return out.set(worldDir.x, worldDir.y, worldDir.z)
    .applyQuaternion(_invQuat);
}

export function boatPointVelocityWorld(worldPoint, out) {
  out = out || new THREE.Vector3();
  var bp = activeBoatPos();
  var rx = worldPoint.x - bp.x;
  var ry = worldPoint.y - bp.y;
  var rz = worldPoint.z - bp.z;
  var av = boatState.angVel;
  var lv = boatState.linVel;
  return out.set(
    lv.x + av.y * rz - av.z * ry,
    lv.y + av.z * rx - av.x * rz,
    lv.z + av.x * ry - av.y * rx
  );
}

export function boatLocalPointVelocityWorld(localPoint, out) {
  var wp = boatLocalToWorldPoint(localPoint, _tmpWorldPt);
  return boatPointVelocityWorld(wp, out);
}

function propIsHeld(prop) {
  return !!(
    (handState.hands[-1] && handState.hands[-1].prop === prop) ||
    (handState.hands[1] && handState.hands[1].prop === prop)
  );
}

function syncBoatAnglesFromQuat() {
  _tmpEuler.setFromQuaternion(boatState.quat, "YXZ");
  boatState.pitch = _tmpEuler.x;
  boatState.yaw = _tmpEuler.y;
  boatState.roll = _tmpEuler.z;
}

export function initBoatPhysics() {
  boatState.pos.set(0, 0, 0);
  boatState.quat.identity();
  boatState.prevPos.set(0, 0, 0);
  boatState.currPos.set(0, 0, 0);
  boatState.prevQuat.identity();
  boatState.currQuat.identity();
  boatState.renderPos.set(0, 0, 0);
  boatState.renderQuat.identity();
  boatState.linVel.set(0, 0, 0);
  boatState.angVel.set(0, 0, 0);
  boatState.waveTime = 0;
  boatState.seaCalm = !!runtimeState.reducedMotion && !ROUGH_WAVES;   // asked for by name, it is not kept flat
  boatState.manualPoseLock = false;
  boatState.inPhysicsStep = false;
  boatState.roll = 0;
  boatState.pitch = 0;
  boatState.yaw = 0;
  boatState.propPrevDeckVy = new WeakMap();

  var pts = [];
  var totalWeight = 0;
  for (var i = 0; i < BOAT_BUOYANCY_STATIONS.length; i++) {
    var st = BOAT_BUOYANCY_STATIONS[i];
    var halfW = deckHalfWidthWorld(st.z);
    var xAbs = halfW * BOAT_BUOYANCY_X_FRAC;
    var w = st.weight * halfW;
    totalWeight += w * 2;
    pts.push({ x: -xAbs, y: 0, z: st.z, weight: w, k: 0 });
    pts.push({ x: xAbs, y: 0, z: st.z, weight: w, k: 0 });
  }
  var rawRollK = 0;
  var rawPitchK = 0;
  for (var j = 0; j < pts.length; j++) {
    var p = pts[j];
    p.k = BOAT_HEAVE_K * (p.weight / totalWeight);
    rawRollK += p.k * p.x * p.x;
    rawPitchK += p.k * p.z * p.z;
  }
  _rollStiffScale = rawRollK > 0 ? BOAT_ROLL_K / rawRollK : 1;
  _pitchStiffScale = rawPitchK > 0 ? BOAT_PITCH_K / rawPitchK : 1;
  boatState.buoyancyPoints = pts;

  snapshotBoat(true);
}

function detectCalmDeckLandings() {
  var props = worldState.props;
  for (var i = 0; i < props.length; i++) {
    var prop = props[i];
    if (!prop.body || prop.pocketedSide || prop.inWater || propIsHeld(prop)) {
      boatState.propPrevDeckVy.delete(prop);
      continue;
    }
    var pt = prop.body.translation();
    var halfW = deckHalfWidthWorld(pt.z);
    if (Math.abs(pt.x) <= halfW && pt.y >= DECK_WORLD_Y - 0.5) {
      var relVyLocal = prop.body.linvel().y;
      var prevVy = boatState.propPrevDeckVy.get(prop);
      if (prevVy != null && prevVy < -LANDING_MIN_SPEED && relVyLocal > -0.25 &&
          pt.y >= standingLevelY(pt.x, pt.z) - 0.1 && pt.y <= DECK_WORLD_Y + 1.2) {
        var impactJ = prop.mass * Math.abs(prevVy) * LANDING_IMPULSE_GAIN;
        notifyDeckPropLanding(prop, impactJ, pt.x, pt.z);
      }
      boatState.propPrevDeckVy.set(prop, relVyLocal);
    } else {
      boatState.propPrevDeckVy.delete(prop);
    }
  }
}

// Light props lean the boat more than they should, to be noticed.
function payloadGain(prop) {
  return (prop.tuning && prop.tuning.payloadGain) || CARGO_WEIGHT_GAIN;
}

export function stepBoatBuoyancy(dt) {
  var body = physicsState.boatBody;
  if (!body) return;

  if (boatState.manualPoseLock) {
    body.setNextKinematicTranslation({ x: boatState.pos.x, y: boatState.pos.y, z: boatState.pos.z });
    body.setNextKinematicRotation({ x: boatState.quat.x, y: boatState.quat.y, z: boatState.quat.z, w: boatState.quat.w });
    return;
  }

  if (boatState.seaCalm) {
    boatState.pos.set(0, 0, 0);
    boatState.quat.identity();
    boatState.linVel.set(0, 0, 0);
    boatState.angVel.set(0, 0, 0);
    boatState.roll = 0;
    boatState.pitch = 0;
    boatState.yaw = 0;
    detectCalmDeckLandings();
    body.setNextKinematicTranslation({ x: 0, y: 0, z: 0 });
    body.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
    return;
  }

  boatState.waveTime += dt;
  var t = boatState.waveTime;
  var bp = boatState.pos;
  var bq = boatState.quat;
  var lv = boatState.linVel;
  var av = boatState.angVel;

  var fx = 0, fy = 0, fz = 0;
  var buoyTauX = 0, buoyTauY = 0, buoyTauZ = 0;

  // 1. Multi-point hydrostatic buoyancy across hull stations.
  var pts = boatState.buoyancyPoints;
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i];
    _tmpVec.set(p.x, p.y, p.z).applyQuaternion(bq); // offset r in world space
    var wx = bp.x + _tmpVec.x;
    var wy = bp.y + _tmpVec.y;
    var wz = bp.z + _tmpVec.z;
    var waterY = waveHeight(wx, wz, t);
    var sub = waterY - wy;
    if (sub < BOAT_SUBMERGE_MIN) sub = BOAT_SUBMERGE_MIN;
    else if (sub > BOAT_SUBMERGE_MAX) sub = BOAT_SUBMERGE_MAX;
    var fiBuoy = p.k * sub;
    var waterVy = waveVerticalVel(wx, wz, t);
    fy += fiBuoy + (BOAT_HEAVE_C / pts.length) * (waterVy - lv.y);
    // r x (0, fiBuoy, 0) = (-r.z * fiBuoy, 0, r.x * fiBuoy)
    buoyTauX += -_tmpVec.z * fiBuoy;
    buoyTauZ += _tmpVec.x * fiBuoy;
  }

  // 2. Subtle wave-slope surge/sway coupling + soft station-keeping mooring.
  var slope = waveSlope(bp.x, bp.z, t);
  fx += -slope.dhdx * WAVE_SURGE_GAIN - MOOR_K_XZ * bp.x - MOOR_C_XZ * lv.x;
  fz += -slope.dhdz * WAVE_SURGE_GAIN - MOOR_K_XZ * bp.z - MOOR_C_XZ * lv.z;

  // 3. Transform buoyancy torque & angular velocity into boat-local frame so
  //    hydrostatic righting stiffness and hydrodynamic damping follow principal axes.
  _invQuat.copy(bq).invert();
  _tmpBuoyTau.set(buoyTauX, buoyTauY, buoyTauZ).applyQuaternion(_invQuat);
  _tmpLocalAngVel.copy(av).applyQuaternion(_invQuat);

  // 4. Two-way payload weight torques (player + onboard unheld free props).
  //    Skipped from static heave so the mean waterline stays centred at y = 0.
  var payTauX = 0, payTauZ = 0;
  var pFeetY = player.feetY != null ? player.feetY : DECK_WORLD_Y;
  _tmpVec.set(player.x, pFeetY, player.z).applyQuaternion(bq);
  var playerWeight = PLAYER_WEIGHT_KG * 9.81;
  // Held props ride at the player's centre of mass for subtle combined heel.
  [-1, 1].forEach(function (side) {
    var h = handState.hands[side];
    if (h && h.prop && h.prop.kind === "free") {
      var frac = h.pairPartner ? 0.5 : 1.0;
      playerWeight += h.prop.mass * frac * payloadGain(h.prop) * 9.81;
    }
  });
  payTauX += -_tmpVec.z * (-playerWeight);
  payTauZ += _tmpVec.x * (-playerWeight);

  // Unheld onboard free props: subtle weight torque + deck-landing impact kick.
  var props = worldState.props;
  for (var pi = 0; pi < props.length; pi++) {
    var prop = props[pi];
    if (!prop.body || prop.pocketedSide || prop.inWater || propIsHeld(prop)) {
      boatState.propPrevDeckVy.delete(prop);
      continue;
    }
    var pt = prop.body.translation();
    _tmpVec2.set(pt.x, pt.y, pt.z).sub(bp).applyQuaternion(_invQuat);
    var halfW = deckHalfWidthWorld(_tmpVec2.z);
    if (Math.abs(_tmpVec2.x) <= halfW && _tmpVec2.y >= DECK_WORLD_Y - 0.5) {
      _tmpVec.set(pt.x, pt.y, pt.z).sub(bp);
      var pw = prop.mass * payloadGain(prop) * 9.81;
      payTauX += -_tmpVec.z * (-pw);
      payTauZ += _tmpVec.x * (-pw);

      // Deck-relative vertical landing impulse detection.
      var plv = prop.body.linvel();
      var bptv = boatPointVelocityWorld(pt, _tmpWorldPt);
      var relVyLocal = _tmpVec.set(plv.x - bptv.x, plv.y - bptv.y, plv.z - bptv.z)
        .applyQuaternion(_invQuat).y;
      var prevVy = boatState.propPrevDeckVy.get(prop);
      if (prevVy != null && prevVy < -LANDING_MIN_SPEED && relVyLocal > -0.25 &&
          _tmpVec2.y >= standingLevelY(_tmpVec2.x, _tmpVec2.z) - 0.1 &&
          _tmpVec2.y <= DECK_WORLD_Y + 1.2) {
        var impactJ = prop.mass * Math.abs(prevVy) * LANDING_IMPULSE_GAIN;
        lv.y -= Math.min(0.08, impactJ / BOAT_MASS);
        _tmpLocalAngVel.x += (-_tmpVec2.z * (-impactJ)) / BOAT_I_PITCH;
        _tmpLocalAngVel.z += (_tmpVec2.x * (-impactJ)) / BOAT_I_ROLL;
        notifyDeckPropLanding(prop, impactJ, _tmpVec2.x, _tmpVec2.z);
      }
      boatState.propPrevDeckVy.set(prop, relVyLocal);
    } else {
      boatState.propPrevDeckVy.delete(prop);
    }
  }

  _tmpPayloadTau.set(payTauX, 0, payTauZ).applyQuaternion(_invQuat);
  _tmpEuler.setFromQuaternion(bq, "YXZ");

  _tmpLocalTau.set(
    _tmpBuoyTau.x * _pitchStiffScale - BOAT_PITCH_C * _tmpLocalAngVel.x + _tmpPayloadTau.x,
    -MOOR_K_YAW * _tmpEuler.y - MOOR_C_YAW * _tmpLocalAngVel.y,
    _tmpBuoyTau.z * _rollStiffScale - BOAT_ROLL_C * _tmpLocalAngVel.z + _tmpPayloadTau.z
  );

  // 5. Semi-implicit Euler integration + safety clamps.
  lv.x += (fx / BOAT_MASS) * dt;
  lv.y += (fy / BOAT_MASS) * dt;
  lv.z += (fz / BOAT_MASS) * dt;
  var linSpeed = lv.length();
  if (linSpeed > MAX_BOAT_LINVEL) lv.multiplyScalar(MAX_BOAT_LINVEL / linSpeed);

  _tmpLocalAngVel.x += (_tmpLocalTau.x / BOAT_I_PITCH) * dt;
  _tmpLocalAngVel.y += (_tmpLocalTau.y / BOAT_I_YAW) * dt;
  _tmpLocalAngVel.z += (_tmpLocalTau.z / BOAT_I_ROLL) * dt;
  var angSpeed = _tmpLocalAngVel.length();
  if (angSpeed > MAX_BOAT_ANGVEL) _tmpLocalAngVel.multiplyScalar(MAX_BOAT_ANGVEL / angSpeed);

  av.copy(_tmpLocalAngVel).applyQuaternion(bq);

  bp.addScaledVector(lv, dt);
  var wLen = av.length();
  if (wLen > 1e-6) {
    var halfAng = 0.5 * wLen * dt;
    var s = Math.sin(halfAng) / wLen;
    _tmpStepQuat.set(av.x * s, av.y * s, av.z * s, Math.cos(halfAng));
    bq.premultiply(_tmpStepQuat).normalize();
  }

  // Clamp extreme roll/pitch angles for safety.
  _tmpEuler.setFromQuaternion(bq, "YXZ");
  var clamped = false;
  if (_tmpEuler.z > MAX_BOAT_ROLL) { _tmpEuler.z = MAX_BOAT_ROLL; clamped = true; }
  else if (_tmpEuler.z < -MAX_BOAT_ROLL) { _tmpEuler.z = -MAX_BOAT_ROLL; clamped = true; }
  if (_tmpEuler.x > MAX_BOAT_PITCH) { _tmpEuler.x = MAX_BOAT_PITCH; clamped = true; }
  else if (_tmpEuler.x < -MAX_BOAT_PITCH) { _tmpEuler.x = -MAX_BOAT_PITCH; clamped = true; }
  if (clamped) bq.setFromEuler(_tmpEuler);

  boatState.pitch = _tmpEuler.x;
  boatState.yaw = _tmpEuler.y;
  boatState.roll = _tmpEuler.z;

  body.setNextKinematicTranslation({ x: bp.x, y: bp.y, z: bp.z });
  body.setNextKinematicRotation({ x: bq.x, y: bq.y, z: bq.z, w: bq.w });
}

export function snapshotBoat(both) {
  if (both) {
    boatState.prevPos.copy(boatState.pos);
    boatState.prevQuat.copy(boatState.quat);
  } else {
    boatState.prevPos.copy(boatState.currPos);
    boatState.prevQuat.copy(boatState.currQuat);
  }
  boatState.currPos.copy(boatState.pos);
  boatState.currQuat.copy(boatState.quat);
}

export function updateBoatRenderPose() {
  var alpha = physicsState.ready ? Math.max(0, Math.min(1, physicsState.acc / PHYS_DT)) : 1;
  boatState.renderPos.lerpVectors(boatState.prevPos, boatState.currPos, alpha);
  boatState.renderQuat.copy(boatState.prevQuat).slerp(boatState.currQuat, alpha);
}

export function syncBoatVisual() {
  updateBoatRenderPose();

  if (sceneState.boatRoot) {
    sceneState.boatRoot.position.copy(boatState.renderPos);
    sceneState.boatRoot.quaternion.copy(boatState.renderQuat);
    sceneState.boatRoot.updateMatrixWorld(true);
  }
  if (sceneState.waterMat && sceneState.waterMat.uniforms) {
    sceneState.waterMat.uniforms.uWaveTime.value = boatState.waveTime;
    sceneState.waterMat.uniforms.uWaveAmpScale.value = boatState.seaCalm ? 0 : 1;
  }
}

export function setSeaCalm(flag) {
  boatState.seaCalm = !!flag;
  if (boatState.seaCalm) {
    boatState.manualPoseLock = false;
    boatState.pos.set(0, 0, 0);
    boatState.quat.identity();
    boatState.linVel.set(0, 0, 0);
    boatState.angVel.set(0, 0, 0);
    boatState.roll = 0;
    boatState.pitch = 0;
    boatState.yaw = 0;
    if (physicsState.boatBody) {
      physicsState.boatBody.setTranslation({ x: 0, y: 0, z: 0 }, true);
      physicsState.boatBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      physicsState.boatBody.setNextKinematicTranslation({ x: 0, y: 0, z: 0 });
      physicsState.boatBody.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
    }
    snapshotBoat(true);
    syncBoatVisual();
  } else if (sceneState.waterMat && sceneState.waterMat.uniforms) {
    sceneState.waterMat.uniforms.uWaveAmpScale.value = 1;
  }
}

export function setBoatPose(pos, eulerXYZ, linVel, angVel, lock) {
  if (pos === null) {
    boatState.manualPoseLock = false;
    return;
  }
  boatState.manualPoseLock = lock !== false;
  if (pos) {
    boatState.pos.set(pos.x || 0, pos.y || 0, pos.z || 0);
  }
  if (eulerXYZ) {
    var ex = eulerXYZ.x || 0;
    var ey = eulerXYZ.y || 0;
    var ez = eulerXYZ.z || 0;
    _tmpEuler.set(ex, ey, ez, "YXZ");
    boatState.quat.setFromEuler(_tmpEuler);
    syncBoatAnglesFromQuat();
  }
  if (linVel) {
    boatState.linVel.set(linVel.x || 0, linVel.y || 0, linVel.z || 0);
  } else {
    boatState.linVel.set(0, 0, 0);
  }
  if (angVel) {
    boatState.angVel.set(angVel.x || 0, angVel.y || 0, angVel.z || 0);
  } else {
    boatState.angVel.set(0, 0, 0);
  }
  if (physicsState.boatBody) {
    var bp = boatState.pos, bq = boatState.quat;
    physicsState.boatBody.setTranslation({ x: bp.x, y: bp.y, z: bp.z }, true);
    physicsState.boatBody.setRotation({ x: bq.x, y: bq.y, z: bq.z, w: bq.w }, true);
    physicsState.boatBody.setNextKinematicTranslation({ x: bp.x, y: bp.y, z: bp.z });
    physicsState.boatBody.setNextKinematicRotation({ x: bq.x, y: bq.y, z: bq.z, w: bq.w });
  }
  snapshotBoat(true);
  syncBoatVisual();
}
