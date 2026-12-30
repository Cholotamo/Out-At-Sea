/**
 * @module world/hullShape
 * How wide the deck is along the boat, from the hull's stations (`worldState.HULL_STATIONS`, set by `world/hull.js`, which builds it).
 */

import { BOAT_SCALE } from "../config/boat.js";
import { worldState } from "../state/world.js";

export function deckHalfWidthWorld(zWorld) {
  return deckHalfWidth(zWorld / BOAT_SCALE) * BOAT_SCALE;
}
export function deckHalfWidth(z) {
  var s = worldState.HULL_STATIONS;
  if (z <= s[0].z) return s[0].w;
  if (z >= s[s.length - 1].z) return s[s.length - 1].w;
  for (var i = 0; i < s.length - 1; i++) {
    if (z >= s[i].z && z <= s[i + 1].z) {
      var t = (z - s[i].z) / (s[i + 1].z - s[i].z);
      return s[i].w + (s[i + 1].w - s[i].w) * t;
    }
  }
  return 2.6;
}
