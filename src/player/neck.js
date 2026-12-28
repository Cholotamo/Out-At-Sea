/**
 * @module player/neck
 * The eyes sit in front of the neck and above it, so looking up and down swings them round it, as in a real head
 * (docs/player-figure.md): down, they go forward and lower. Only the gaze does this, never what the body is doing.
 * Looking level, they are where they are measured from: EYE above the feet, right over them.
 */

import { NECK_BACK, NECK_TO_EYES as N } from "../config/boat.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";

/** How far the eyes are from where they are looking level, standing up: m ahead and up. */
export function neckSwing() {
  var a = player.pitch * (player.pitch > 0 ? NECK_BACK : 1), c = Math.cos(a), s = Math.sin(a);
  return { ahead: N.ahead * c - N.up * s - N.ahead, up: N.up * c + N.ahead * s - N.up };
}
/** The same now. Peeking, the bending back takes the eyes where they go instead; but over a drawer the head still nods,
 * and they go down with it. */
export function neckNow() {
  var n = neckSwing(), share = 1 - Math.max(0, Math.min(1, player.peek.by));
  return { ahead: n.ahead * share * (1 - player.peek.drawer.by), up: n.up * share };
}
/** Such a swing in boat-local directions. */
export function neckAboard(n) {
  var yaw = player.yaw - boatState.yaw;
  return { x: -Math.sin(yaw) * n.ahead, y: n.up, z: -Math.cos(yaw) * n.ahead };
}
