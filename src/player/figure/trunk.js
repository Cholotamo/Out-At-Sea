/**
 * @module player/figure/trunk
 * Hips, chest and head of the player's figure, always joined: whatever moves or tips them here, the chest stands on the hips and the
 * head on the chest again. `limbs` are the figure's (pose.js), from its feet, in world directions. The head's own turn is
 * left alone by all of these: it looks where the player looks.
 */

import { THREE } from "../../lib/three.js";
import { NECK_TO_EYES } from "../../config/boat.js";
import { NECK, SHOULDER, WAIST } from "./limbs.js";

var V = THREE.Vector3;
var UP = new V(0, 1, 0);
var _q = new THREE.Quaternion();

/** Chest on hips and head on chest, after a change of `turn` or of the hips' place. */
export function join(limbs) {
  limbs.chest.at.set(0, WAIST, 0).applyQuaternion(limbs.pelvis.turn).add(limbs.pelvis.at);
  limbs.head.at.set(0, NECK, 0).applyQuaternion(limbs.chest.turn).add(limbs.chest.at);
}
/** Move all of it. */
export function moveTrunk(limbs, by) { limbs.pelvis.at.add(by); join(limbs); }
/** Move all of it so that its eyes are there. */
export function eyesTo(limbs, eyes) {
  limbs.pelvis.at.set(0, 0, 0); join(limbs);
  moveTrunk(limbs, new V(0, NECK_TO_EYES.up, -NECK_TO_EYES.ahead).applyQuaternion(limbs.head.turn).add(limbs.head.at).negate().add(eyes));
}
/** Bend it over towards `way` (level, of length 1) by `by` rad; the hips go along by `share` of that. */
export function bendOver(limbs, way, by, share) {
  var about = new V().crossVectors(UP, way);
  limbs.pelvis.turn.premultiply(_q.setFromAxisAngle(about, by * share));
  limbs.chest.turn.premultiply(_q.setFromAxisAngle(about, by));
  join(limbs);
}
/** Turn the chest on the hips. */
export function turnChest(limbs, by) { limbs.chest.turn.premultiply(_q.setFromAxisAngle(UP, by)); join(limbs); }
/** Where the shoulder of that side is, before it slides (joints.js). */
export function shoulderAt(limbs, side, out) {
  return (out || new V()).set(SHOULDER[0] * side, SHOULDER[1], 0).applyQuaternion(limbs.chest.turn).add(limbs.chest.at);
}
