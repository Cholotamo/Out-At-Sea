/**
 * @module player/silhouette
 * Where the player's feet are. The eyes above them: player/eyes.js.
 */

import { DECK_WORLD_Y } from "../config/boat.js";
import { player } from "../state/player.js";
import { boatLocalToWorldPoint } from "../physics/boatPhysics.js";

export function playerFeetY() {
  return player.feetY != null ? player.feetY : DECK_WORLD_Y;
}

export function playerFeetWorld(out) {
  return boatLocalToWorldPoint(
    { x: player.x, y: playerFeetY(), z: player.z }, out);
}
