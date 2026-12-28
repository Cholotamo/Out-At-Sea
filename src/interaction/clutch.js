/**
 * @module interaction/clutch
 * Rotate / window-wipe / table-wipe clutch modes, soft manipulation bounds,
 * viewport & deck/ceiling offset clamping, player-yaw-space gripped-tool
 * clutch accumulation, and capped torque rotation spring.
 *
 * The player's word for these is grab mode (CONTEXT.md); "clutch" is from an older gesture.
 */

import { THREE } from "../lib/three.js";
import { EYE } from "../config/boat.js";
import {
  CLUTCH_MODES,
  CONSTRAINED_HAND_REACH_MAX,
  CONSTRAINED_MANIP_CEIL_H,
  CONSTRAINED_OFFSET_LAT_MAX,
  CONSTRAINED_OFFSET_VERT_MAX,
  CONSTRAINED_OFFSET_VERT_MIN,
  HAND_REACH_MAX,
  MANIP_CEIL_H,
  MANIP_CEIL_MIN_UP,
  MANIP_FLOOR_H,
  MANIP_LAT_TAN_MAX,
  MANIP_SOFT_KNEE,
  MANIP_SOFT_MIN,
  MANIP_VERT_DOWN_TAN_MAX,
  MANIP_VERT_UP_TAN_MAX,
  MANIP_VIEW_MARGIN,
  MOVE_SENS_DESKTOP,
  MOVE_SENS_TOUCH,
  OFFSET_LAT_MAX,
  OFFSET_VERT_MAX,
  OFFSET_VERT_MIN,
  ROTATE_SENS_DESKTOP,
  ROTATE_SENS_TOUCH,
  ROTATE_SETTLE_MS
} from "../config/interaction.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { playerFeetY } from "../player/silhouette.js";
import {
  activeHeld,
  clampDepth,
  holdsForProp,
  pocketAnimatingHold,
  setActiveHand,
  syncPairFrom,
  wakeModeCue
} from "./handHelpers.js";
import { isDragged } from "../physics/dragHold.js";
import { neckNow } from "../player/neck.js";
import { sitDrop } from "../player/sit.js";
import { handDrift } from "../physics/handPhysics.js";
import { eyePos, lookDir } from "./grab.js";
import { wipeScale } from "./heldUp.js";
import { handoffPocketInNow, isPocketInAbortSettle } from "./pocket.js";

export function beginRotate(hold) {
  hold = hold || activeHeld();
  if (!hold || hold.rotating) return;
  var r = hold.prop.body.rotation();
  hold.targetQuat.set(r.x, r.y, r.z, r.w);   // start from here, no snap
  hold.rotating = true;
  hold.rotateSettleUntil = 0;
  syncPairFrom(hold);
  hold.prop.body.setAngularDamping(1.8);
}
export function endRotate(hold) {
  hold = hold || activeHeld();
  if (!hold || !hold.rotating) return;
  hold.rotating = false;
  hold.rotateSettleUntil = performance.now() + ROTATE_SETTLE_MS;
  syncPairFrom(hold);
}
export function rotateHeldBy(dxPx, dyPx, sens, hold) {
  hold = hold || activeHeld();
  if (!hold) return;
  if (!hold.rotating) beginRotate(hold);
  if (isDragged(hold)) dyPx = 0;   // on the floor it only turns, never tips
  // Yaw: drag right pulls the near face right (positive
  // rotation about world up). Pitch: drag down tips the
  // top toward you (positive about camera-right), drag up
  // tips it away. World-frame premultiply, yaw then pitch.
  var qYaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0), dxPx * sens);
  var right = new THREE.Vector3(
    Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  var qPitch = new THREE.Quaternion().setFromAxisAngle(
    right, dyPx * sens);
  var delta = qYaw.multiply(qPitch);
  hold.targetQuat.premultiply(delta).normalize();
  // Gripped tool: accumulate the drag in the player-yaw
  // frame (world up = +Y, camera-right = +X) so when the
  // clutch lifts the tool stays aligned with the player's
  // facing as they turn instead of staying fixed in world yaw.
  if (hold.prop.grip) {
    var deltaLocal = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), dxPx * sens)
      .multiply(new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(1, 0, 0), dyPx * sens));
    hold.gripClutchQuat.premultiply(deltaLocal).normalize();
  }
}
// The allowed area for one hold at its current depth:
// how far the EFFECTIVE target (wipe offset + hip
// drift) may sit sideways / up / down from the centre
// ray, in metres. Lateral is exact at any pitch (the
// camera-right axis is perpendicular to the look ray).
// Vertical offsets run along world up, so their angle
// from the look ray depends on pitch: solving
// vert*cos(pitch) / (depth + vert*sin(pitch)) = tan
// gives the pitch-corrected cone. Looking down, a
// downward wipe runs almost along the look ray and
// the floor bound is what stops it; looking steeply
// up, an upward wipe barely leaves the look ray and
// the ceiling bound is what stops it. Each hand is
// judged on its own depth and drift, independently.
export function manipulationLimits(hold) {
  hold = hold || activeHeld();
  var drift = handDrift(hold);
  if (!hold) return { lat: 0, up: 0, down: 0, drift: drift };
  var constrained = hold.prop.kind === "constrained";
  var offLatMax = constrained ? CONSTRAINED_OFFSET_LAT_MAX : OFFSET_LAT_MAX;
  var offVertMin = constrained ? CONSTRAINED_OFFSET_VERT_MIN : OFFSET_VERT_MIN;
  var offVertMax = constrained ? CONSTRAINED_OFFSET_VERT_MAX : OFFSET_VERT_MAX;
  var ceilH = constrained ? CONSTRAINED_MANIP_CEIL_H : MANIP_CEIL_H;
  var depth = clampDepth(hold.depth, hold.prop);
  var tanV = Math.tan(sceneState.viewFov * Math.PI / 360)   /* not zoomed in on a book */;
  var tanH = tanV * sceneState.camera.aspect;
  var lat = Math.min(offLatMax, depth * Math.min(
    tanH * MANIP_VIEW_MARGIN, MANIP_LAT_TAN_MAX));
  // The hip carry is always inside the area.
  lat = Math.max(lat, Math.abs(drift.lat));
  var cosP = Math.cos(player.pitch), sinP = Math.sin(player.pitch);
  var tUp = Math.min(tanV * MANIP_VIEW_MARGIN,
    MANIP_VERT_UP_TAN_MAX);
  var denomUp = cosP - tUp * sinP;
  var up = denomUp > 0.05 ? tUp * depth / denomUp :
    offVertMax;
  var tDown = Math.min(tanV * MANIP_VIEW_MARGIN,
    MANIP_VERT_DOWN_TAN_MAX);
  var denomDown = cosP + tDown * sinP;
  var down = denomDown > 0.05 ? tDown * depth / denomDown :
    -offVertMin;
  up = Math.min(offVertMax, up);
  down = Math.min(-offVertMin, down);
  down = Math.max(down, Math.abs(Math.min(drift.vert, 0)));
  // Absolute height bounds, from the feet you stand
  // on. The centre ray itself is never below the
  // floor bound (looking fully down at full depth it
  // is still ~0.42m up), so the floor only ever trims
  // a downward wipe. The ceiling trims an upward wipe
  // at level look, but when you look up past it —
  // lifting the hatch — it leaves a small allowance
  // instead of dragging the target back down.
  var centreH = EYE - sitDrop() + player.peek.y + player.peek.drawer.y + neckNow().up + depth * sinP;
  up = Math.min(up, Math.max(MANIP_CEIL_MIN_UP,
    ceilH - centreH));
  down = Math.min(down, Math.max(0, centreH - MANIP_FLOOR_H + 2 * player.peek.by));   // no deck outside the rail
  return { lat: lat, up: up, down: down, drift: drift };
}
// Soft edge for wipe drags: moving the effective
// target outward past the knee stiffens progressively
// (an arm reaching its limit, not a wall), while
// moving inward is always full speed, so reversing a
// drag responds immediately. Sub-stepped so one huge
// flick stiffens along the way instead of slamming
// the edge. The result is stored clamped, never the
// raw drag, so no dead travel accumulates.
export function softManipMove(eff, delta, limPos, limNeg) {
  if (!delta) return eff;
  var steps = Math.max(1, Math.min(240,
    Math.ceil(Math.abs(delta) / 0.01)));
  var step = delta / steps;
  for (var i = 0; i < steps; i++) {
    var lim = step > 0 ? limPos : limNeg;
    var outward = step > 0 ? eff : -eff;
    var factor = 1;
    if (lim > 0 && outward > MANIP_SOFT_KNEE * lim) {
      var progress = Math.min(1, (outward -
        MANIP_SOFT_KNEE * lim) / ((1 - MANIP_SOFT_KNEE) * lim));
      factor = Math.max(MANIP_SOFT_MIN,
        Math.pow(1 - progress, 1.5));
    }
    eff += step * factor;
    eff = Math.max(-limNeg, Math.min(limPos, eff));
  }
  return eff;
}
// Keep the stored offsets inside the allowed area and
// the combined reach (depth with offsets) inside the
// item's reach ceiling, so the target can never leave
// grip range, swing behind the player, or leave the view.
export function clampOffsets(hold) {
  hold = hold || activeHeld();
  if (!hold) return;
  var lim = manipulationLimits(hold);
  var effLat = Math.max(-lim.lat, Math.min(lim.lat,
    hold.offsetLat + lim.drift.lat));
  var effVert = Math.max(-lim.down, Math.min(lim.up,
    hold.offsetVert + lim.drift.vert));
  var off2 = effLat * effLat + effVert * effVert;
  var depth = clampDepth(hold.depth, hold.prop);
  var reachMax = hold.prop.kind === "constrained" ?
    CONSTRAINED_HAND_REACH_MAX : HAND_REACH_MAX;
  var allowed2 = reachMax * reachMax -
                 depth * depth;
  if (off2 > allowed2 && off2 > 0) {
    var scale = Math.sqrt(Math.max(0, allowed2) / off2);
    effLat *= scale;
    effVert *= scale;
  }
  hold.offsetLat = effLat - lim.drift.lat;
  hold.offsetVert = effVert - lim.drift.vert;
  syncPairFrom(hold);   // the pair shares one area
}
export function cycleClutchMode(hold) {
  hold = hold || activeHeld();
  if (!hold) return;
  if (pocketAnimatingHold(hold)) {
    if (isPocketInAbortSettle(hold)) {
      handoffPocketInNow(handState.pocketAnims[hold.handSide], performance.now(), true);
    } else {
      return;
    }
  }
  var next = CLUTCH_MODES[
    (CLUTCH_MODES.indexOf(hold.clutchMode) + 1) % CLUTCH_MODES.length];
  hold.clutchMode = next;
  // Offsets and depth are preserved exactly — switching
  // modes never moves the target. Leaving rotate lets
  // the wrist settle out; entering it mid-clutch (T with
  // R still down) re-syncs the target orientation.
  if (next !== "rotate" && hold.rotating) endRotate(hold);
  if (next === "rotate" && hold.clutchEngaged) beginRotate(hold);
  wakeModeCue(hold);   // new mode's shape, then it fades again
  syncPairFrom(hold);   // both hands share the mode
}
export function beginClutch(hold) {
  hold = hold || activeHeld();
  if (!hold) return;
  if (pocketAnimatingHold(hold)) {
    if (isPocketInAbortSettle(hold)) {
      handoffPocketInNow(handState.pocketAnims[hold.handSide], performance.now(), true);
    } else {
      return;
    }
  }
  hold.clutchEngaged = true;
  syncPairFrom(hold);
  // No wakeModeCue here: clutching never shows the cue.
  if (hold.clutchMode === "rotate") beginRotate(hold);
}
export function endClutch(hold) {
  hold = hold || activeHeld();
  if (!hold) return;
  hold.clutchEngaged = false;
  syncPairFrom(hold);
  // No wakeModeCue here either: releasing the clutch
  // neither shows nor extends the switch cue.
  if (hold.rotating) endRotate(hold);
}
// One funnel for clutch drags, touch and desktop alike:
// the current mode decides what the same drag means.
export function applyClutchDrag(dxPx, dyPx, input, hold) {
  hold = hold || activeHeld();
  if (!hold) return;
  if (pocketAnimatingHold(hold)) {
    if (isPocketInAbortSettle(hold)) {
      handoffPocketInNow(handState.pocketAnims[hold.handSide], performance.now(), true);
    } else {
      return;
    }
  }
  // Doing the motion never wakes/extends the cue; a
  // still-fading switch cue fades on schedule mid-drag.
  if (hold.clutchMode === "rotate") {
    rotateHeldBy(dxPx, dyPx,
      input === "desktop" ? ROTATE_SENS_DESKTOP : ROTATE_SENS_TOUCH,
      hold);
    return;
  }
  var sens = (input === "desktop" ? MOVE_SENS_DESKTOP : MOVE_SENS_TOUCH) * wipeScale(hold);
  // Wipe inside the allowed area: the effective target
  // (offset + hip drift) stiffens near its edge and
  // the stored offset is the clamped result, so a
  // table wipe can never shove a thing out of sight
  // and reversing the drag answers at once.
  var lim = manipulationLimits(hold);
  hold.offsetLat = softManipMove(
    hold.offsetLat + lim.drift.lat, dxPx * sens,
    lim.lat, lim.lat) - lim.drift.lat;
  if (hold.clutchMode === "window") {
    hold.offsetVert = softManipMove(
      hold.offsetVert + lim.drift.vert, -dyPx * sens,
      lim.up, lim.down) - lim.drift.vert;   // drag up raises
  } else {   // table: drag up pushes away, down pulls in
    // Pulling in shrinks the area with the depth:
    // clampOffsets in updateHandDepth eases the
    // lateral offset in as the depth follows, so a
    // sideways-then-in table wipe stays in view.
    var nextDepth = clampDepth(hold.depthTarget - dyPx * sens, hold.prop);
    if (nextDepth !== hold.depthTarget) {
      hold.depthTarget = nextDepth;
      // Re-anchor the throw detector at the new depth:
      // table travel leaves no pull/push history behind,
      // so it can never combine into a throw. A later
      // pinch pull-push still reads from this anchor.
      hold.depthSamples = [{
        t: performance.now(), d: nextDepth, src: "table"
      }];
    }
  }
  clampOffsets(hold);
}
export function applyRotateTorque(hold, body, r) {
  if (!hold.targetQuat) return;
  if (!hold.rotating) {
    if (hold.rotateSettleUntil &&
        performance.now() >= hold.rotateSettleUntil) {
      hold.rotateSettleUntil = 0;
      syncPairFrom(hold);
      body.setAngularDamping(hold.prop.heldAngDamp || 0.9);
    }
    if (!hold.rotateSettleUntil) return;
  }
  var current = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  var qErr = hold.targetQuat.clone()
    .multiply(current.clone().invert());
  if (qErr.w < 0) {   // shortest way round
    qErr.set(-qErr.x, -qErr.y, -qErr.z, -qErr.w);
  }
  var angle = 2 * Math.acos(Math.max(-1, Math.min(1, qErr.w)));
  // Cap how far the target may lead a prop that cannot
  // follow (wedged, heavy, snagged): dragging further
  // keeps full torque on, but lifting the clutch never
  // leaves a wound-up spring flinging it round.
  var MAX_LEAD = 1.1;
  if (angle > MAX_LEAD) {
    var clampedTarget = current.clone().slerp(
      hold.targetQuat, MAX_LEAD / angle);
    hold.targetQuat.copy(clampedTarget);
    qErr = hold.targetQuat.clone()
      .multiply(current.clone().invert());
    if (qErr.w < 0) qErr.set(-qErr.x, -qErr.y, -qErr.z, -qErr.w);
    angle = 2 * Math.acos(Math.max(-1, Math.min(1, qErr.w)));
  }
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
  // Per-object caps, sublinear in mass: the crate's wrist
  // is stronger than the bucket's, but not proportionally,
  // so it turns slower and lags a side grab. The cap still
  // beats the gravity torque of a face-centre grab
  // (m*g*0.275), so deliberate rotation always wins slowly.
  var heavy = Math.max(0.55, Math.min(1.15,
    Math.pow(1.2 / Math.max(m, 0.01), 0.25)));
  // Per-object wrist torque multiplier from tuning data.
  var torqueMul = (hold.prop.tuning &&
    hold.prop.tuning.torqueMul) || 1;
  // Two hands turn together: a paired crate/hatch
  // gets a stronger combined wrist (applied once,
  // by the primary — see applyHandForce).
  if (hold.pairPartner) torqueMul *= 1.5;
  var kpT = 7 * m * heavy * torqueMul;
  var kdT = 1.35 * m * heavy * torqueMul;
  var maxTorque = 4.2 * m * heavy * torqueMul;
  var tx = kpT * errX - kdT * av.x;
  var ty = kpT * errY - kdT * av.y;
  var tz = kpT * errZ - kdT * av.z;
  var tl = Math.hypot(tx, ty, tz);
  if (tl > maxTorque) {
    tx *= maxTorque / tl; ty *= maxTorque / tl; tz *= maxTorque / tl;
  }
  if (isDragged(hold)) tx = tz = 0;   // the upright servo owns the tilt
  body.addTorque({ x: tx, y: ty, z: tz }, true);
}


