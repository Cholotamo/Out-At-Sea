/**
 * @module physics/overVessel
 * Where a tool in the hand goes to tip something into a vessel: the kettle (`physics/kettlePour.js`), the tins (`physics/scoop.js`).
 * Only the geometry they share. When each comes, tips and leaves is its own (docs/special-interactions.md). All in the world.
 */

import { THREE } from "../lib/three.js";
import { quatOf } from "../lib/pose.js";
import { player } from "../state/player.js";

/** Level, from the vessel to the side it stands on: where it is, or, right above, the side of the hand, `handSide` m of it. */
export function besideVessel(v, prop, hold, handSide) {
  var at = v.prop.body.translation(), from = prop.body.translation(), hand = handSide * hold.handSide;
  return new THREE.Vector3(from.x - at.x + Math.cos(player.yaw) * hand, 0, from.z - at.z - Math.sin(player.yaw) * hand).normalize();
}
/** Turned with its x to the vessel, from that side, and that end `lean` rad down. */
export function leantOver(side, lean) {
  var x = side.clone().multiplyScalar(-Math.cos(lean)).setY(-Math.sin(lean)), y = side.clone().multiplyScalar(-Math.sin(lean)).setY(Math.cos(lean));
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}
/** The middle of its rim. */
export function rimOf(v) {
  return new THREE.Vector3(0, v.shape.rim, 0).applyQuaternion(quatOf(v.prop.body)).add(v.prop.body.translation());
}
/** On the way to `goal`: higher, by `clear` at most, for as long as it is that far to the side of it. */
export function fromAbove(goal, prop, clear) {
  var from = prop.body.translation();
  return goal.clone().setY(goal.y + Math.min(clear, Math.hypot(from.x - goal.x, from.z - goal.z)));
}
