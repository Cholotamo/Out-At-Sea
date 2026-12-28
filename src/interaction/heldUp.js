/**
 * @module interaction/heldUp
 * Held up: pulled right in, some things come up before your eyes with their face
 * to you, instead of down to the hip. Any gripped prop with `tuning.heldUp` does;
 * so far the compass. Its face is its own +y and the top of that +x.
 *
 * Turning to you is only part of being pulled in. Rotated once it is up, it stays
 * as it was turned until it has been lowered.
 *
 * `tuning.heldUp`: `from` which depth, `slack`, `below` the middle of the view (m). On the hold: `heldUp`, `turnedUp`.
 */

import { THREE } from "../lib/three.js";
import { computeHandTarget } from "../physics/handPhysics.js";
import { cameraOrientationQuat } from "../player/silhouette.js";
import { holdMinDepth } from "./handHelpers.js";
import { eyePos } from "./grab.js";

/** How far up a held thing is, 0..1, by how far in it has been pulled. */
export function heldUpBy(hold) {
  var up = hold.prop.tuning && hold.prop.tuning.heldUp;
  if (!up || hold.pairPartner) return 0;
  var full = holdMinDepth(hold.prop) + up.slack;
  var t = Math.max(0, Math.min(1, (up.from - hold.depth) / (up.from - full)));
  return t * t * (3 - 2 * t);
}

/** Turn `quat`, how it is held lower down, to face the eye by as much as it is up. */
export function faceTheEye(hold, quat) {
  var by = heldUpBy(hold);
  if (by <= 0) return quat;
  // Wiped aside it turns after the eye by only half, so that it does not swing about.
  var x = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraOrientationQuat());
  var y = eyePos().sub(computeHandTarget(hold)).addScaledVector(x, hold.offsetLat / 2);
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
