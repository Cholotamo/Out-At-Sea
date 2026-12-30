/**
 * @module interaction/heldUp
 * Held up: pulled right in, some things come up before your eyes with their face
 * to you, instead of down to the hip. Any gripped prop with `tuning.heldUp` does;
 * so far the compass. Its face is its own +y and the top of that +x.
 * One with a `mouth`, the mug, comes up to the mouth instead and stays level; looking up leans it to the player, and it runs over there.
 *
 * Turning to you is only part of being pulled in. Rotated once it is up, it stays
 * as it was turned until it has been lowered.
 *
 * `tuning.heldUp`: `from` which depth, `slack`, `below` the middle of the view (m), `as`; `mouth`: { r, y } of its lip. On the hold: `heldUp`, `turnedUp`.
 */

import { THREE } from "../lib/three.js";
import { DRINK } from "../config/vessels.js";
import { player } from "../state/player.js";
import { handPlace } from "./handPlace.js";
import { cameraOrientationQuat, eyePos, mouthPos } from "../player/eyes.js";
import { holdList, holdMinDepth } from "./handHelpers.js";

/** How far up a held thing is, 0..1, by how far in it has been pulled. */
export function heldUpBy(hold) {
  var up = hold.prop.tuning && hold.prop.tuning.heldUp;
  if (!up || hold.pairPartner) return 0;
  var full = holdMinDepth(hold.prop) + up.slack;
  var t = Math.max(0, Math.min(1, (up.from - hold.depth) / (up.from - full)));
  t = t * t * (3 - 2 * t);
  // Nobody drinks looking at their feet: there it is where any small thing held close is.
  if (t && up.mouth) t *= Math.max(0, Math.min(1, (player.pitch - DRINK.feet[0]) / (DRINK.feet[1] - DRINK.feet[0])));
  // The mug keeps out of the way of what the other hand holds before the eyes.
  if (t && up.mouth) holdList().forEach(function (h) { if (h !== hold && h.prop.tuning.heldUp && !h.prop.tuning.heldUp.mouth) t *= 1 - heldUpBy(h); });
  return t;
}

/** How far a mug held up to the mouth leans to the player, rad: by the look alone, and only once it is there. */
export function sipLean(hold) {
  var t = Math.max(0, Math.min(1, (heldUpBy(hold) - 0.75) / 0.2));
  return t * Math.max(0, Math.min(DRINK.most, (player.pitch - DRINK.from) * DRINK.by));
}
/** How it is held there: its handle straight out to the hand's side, leaning. */
function sipPose(hold) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(sipLean(hold), player.yaw, 0, "YXZ"))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 * (1 + hold.handBlend)));
}
/** Where the hand is to have it, `target`, moved to where its near lip is at the mouth, by as much as it is up. Wiping still moves it from there. */
export function toMouth(hold, target, right, up) {
  var mouth = hold.prop.tuning && hold.prop.tuning.heldUp && hold.prop.tuning.heldUp.mouth, by = heldUpBy(hold);
  if (!mouth || !by) return target;
  // From the lip nearest the player to the grip.
  var lean = sipLean(hold), lip = new THREE.Vector3(0, mouth.y, mouth.r).applyEuler(new THREE.Euler(lean, player.yaw, 0, "YXZ"));
  return target.lerp(mouthPos(DRINK.before * Math.max(0, 1 - lean / 0.25)).sub(lip).add(hold.local.clone().applyQuaternion(sipPose(hold)))
    .addScaledVector(right, hold.offsetLat).addScaledVector(up, hold.offsetVert), by);
}

/** Turn `quat`, how it is held lower down, to face the eye by as much as it is up. */
export function faceTheEye(hold, quat) {
  var by = heldUpBy(hold);
  if (by <= 0) return quat;
  if (hold.prop.tuning.heldUp.mouth) return quat.slerp(sipPose(hold), by);
  // Wiped aside it turns after the eye by only half, so that it does not swing about.
  var x = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraOrientationQuat());
  var y = eyePos().sub(handPlace(hold)).addScaledVector(x, hold.offsetLat / 2);
  x.set(0, 1, 0).applyQuaternion(cameraOrientationQuat());
  y.addScaledVector(x, hold.offsetVert / 2).normalize();
  x.addScaledVector(y, -x.dot(y)).normalize();
  return quat.slerp(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))), by);
}

/** Once per substep: coming up undoes earlier turning, but not what was turned up there. */
export function easeTurning(hold) {
  var by = heldUpBy(hold), was = hold.heldUp == null ? by : hold.heldUp;
  hold.heldUp = by;
  if (by < 0.5) hold.turnedUp = false;
  else if (hold.rotating) hold.turnedUp = true;
  if (by > was && !hold.turnedUp) hold.gripClutchQuat.slerp(new THREE.Quaternion(), (by - was) / (1 - was));
}

/** Once per frame: how fast the head alone carries it, leaving out what the fingers do. */
export function followHead(hold, target, dt) {
  var eye = eyePos(), turn = cameraOrientationQuat();
  if (hold.fromEye && hold.prevTarget && dt > 0.0001 && heldUpBy(hold) > 0) {
    hold.headVel = hold.fromEye.applyQuaternion(turn).add(eye).sub(hold.prevTarget)
      .divideScalar(dt).clampLength(0, 4);
  } else hold.headVel = null;
  hold.fromEye = target.clone().sub(eye).applyQuaternion(turn.clone().invert());
}

/** Wiping covers as much of the view held up as it does out in front, not more. */
export function wipeScale(hold) {
  var up = hold.prop.tuning && hold.prop.tuning.heldUp;
  return !up ? 1 : 1 + (hold.depth / up.as - 1) * heldUpBy(hold);
}
