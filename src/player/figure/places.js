/**
 * @module player/figure/places
 * Places on the body of the player's figure, in the world, for whatever an animation moves to or from it
 * (docs/figure-design.md). They go along as it bends, turns, crouches or sits; one taken from the camera or the
 * floor under the player does not. As it was last posed: a frame old for what moves before it does.
 */

import { player } from "../../state/player.js";
import { playerFeetWorld } from "../silhouette.js";

/** `x` right, `y` up and `z` back from the middle of its hips: a point into `out`. */
export function onHips(at, out) {
  var hips = player.figure.pose.limbs.pelvis;
  return out.copy(at).applyQuaternion(hips.turn).add(hips.at).add(playerFeetWorld());
}
/** The same for a direction. */
export function alongHips(dir, out) { return out.copy(dir).applyQuaternion(player.figure.pose.limbs.pelvis.turn); }
