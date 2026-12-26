/**
 * @module interaction/heldUp
 * Held up: pulled right in, some things come up before your eyes with their face
 * to you, instead of down to the hip. Any gripped prop with `tuning.heldUp` does;
 * so far the compass. Its face is its own +y and the top of that +x.
 *
 * Turning to you is only part of being pulled in. Rotated once it is up, it stays
 * as it was turned until it has been lowered.
 */

import { THREE } from "../lib/three.js";
import { sceneState } from "../state/scene.js";
import { computeHandTarget } from "../physics/handPhysics.js";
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
  var y = eyePos().sub(computeHandTarget(hold)).normalize();
  var x = new THREE.Vector3(0, 1, 0).applyQuaternion(sceneState.camera.quaternion);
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
