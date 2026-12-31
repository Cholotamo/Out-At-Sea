/**
 * @module physics/overVessel
 * Where a tool in the hand goes to tip something into a vessel: the kettle (`physics/kettlePour.js`), the tins (`physics/scoop.js`).
 * Which one it goes to, and the geometry they share. When each comes, tips and leaves is its own (docs/special-interactions.md). All in the world.
 */

import { THREE } from "../lib/three.js";
import { pocketHas } from "../interaction/holds.js";
import { heldUpBy } from "../interaction/heldUp.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { quatOf } from "../lib/pose.js";
import { upOf } from "./hollow.js";

/** Level, from the vessel to the side it stands on: where it is, or, right above, the side of the hand, `handSide` m of it. */
export function besideVessel(v, prop, hold, handSide) {
  var at = v.prop.body.translation(), from = prop.body.translation(), hand = handSide * hold.handSide;
  return new THREE.Vector3(from.x - at.x + Math.cos(player.yaw) * hand, 0, from.z - at.z - Math.sin(player.yaw) * hand).normalize();
}
/** The same for one with its handle over its hole (`arch`): to whichever side of the handle that is. */
export function besideArch(v, prop, hold, handSide) {
  var across = new THREE.Vector3(0, 0, 1).applyQuaternion(quatOf(v.prop.body)).setY(0).normalize();
  return across.multiplyScalar(across.dot(besideVessel(v, prop, hold, handSide)) < 0 ? -1 : 1);
}
/** Turned with its x to the vessel, from that side, and that end `lean` rad down. */
export function leantOver(side, lean) {
  var x = side.clone().multiplyScalar(-Math.cos(lean)).setY(-Math.sin(lean)), y = side.clone().multiplyScalar(-Math.sin(lean)).setY(Math.cos(lean));
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}
/** On the way to `goal`: higher, by `clear` at most, for as long as it is that far to the side of it. */
export function fromAbove(goal, prop, clear) {
  var from = prop.body.translation();
  return goal.clone().setY(goal.y + Math.min(clear, Math.hypot(from.x - goal.x, from.z - goal.z)));
}
/** Which vessel a tool in the hand is for: the nearest that `takes` it (`takesScoops`, `takesPour`), or none. Whoever has begun with one keeps to it. */
export function nearestTaker(prop, takes) {
  var from = prop.body.translation(), least = Infinity;
  return worldState.vessels.reduce(function (best, v) {
    if (v.prop === prop || !v.shape[takes]) return best;
    var p = v.prop.body.translation(), far = Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z);
    if (far >= least) return best;
    least = far;
    return v;
  }, null);
}
/** Can anything be tipped into it: its up points at least so much up, and it is neither in a pocket nor in the sea. */
export function standsReady(v, leastUp) { return upOf(v).y > leastUp && !pocketHas(v.prop) && !v.prop.inWater; }
/** How much of it is to be had, 0..1: at the player's mouth it is left alone. `hold`: the hand that has it, or none. */
export function toBeHad(hold) { return 1 - (hold ? heldUpBy(hold) : 0); }
