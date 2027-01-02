/**
 * @module config/knots
 * Where a rope end can be tied, and how (docs/rope-design.md, Tying and untying; `physics/knots.js`, `world/knots.js`). Metres, in the boat's space. Another tying place
 * is another row of `TYING_PLACES`: `at`, where the rope's end comes to; `look`, which knot is seen there: "posts" a figure of eight round the two
 * of a bollard, "ring" a short sleeve on a ring, "bar" the same on a bar. `on`: the loose thing it is part of, by name, and then `at` is in the space of that.
 */

import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y } from "./boat.js";

/** In the boat's own units: the middle of each, two posts with a bar across. */
export var BOLLARDS = [[-1.15, -5.95], [1.15, -5.95], [-1.55, 5.6], [1.55, 5.6]];
/** Its posts from its middle, and how thick they are with the rope round them. */
export var BOLLARD = { post: 0.14 * BOAT_SCALE, round: 0.18, up: 0.5 };
/**
 * The iron rings inside the rail amidships. So far below its top, or the first piece of the rope, 60 cm of it and stiff, would stand up over the rail instead of
 * bending there. `out`: from the inner face of the wood, clear of the cap above.
 */
export var RING = { z: 0.5, below: 0.57, out: 0.085, r: 0.066, thick: 0.014 };

export var TYING_PLACES = BOLLARDS.map(function (b, i) {
  return { name: "bollard " + (i + 1), look: "posts", at: { x: b[0] * BOAT_SCALE, y: DECK_Y * BOAT_SCALE + BOLLARD.up, z: b[1] * BOAT_SCALE } };
}).concat([-1, 1].map(function (side) {
  // `x` is where the wood is there, which the hull knows: `world/knots.js` sets it.
  return { name: side < 0 ? "port ring" : "starboard ring", look: "ring", side: side, at: { x: 0, y: DECK_WORLD_Y, z: RING.z } };
})).concat([
  { name: "bucket handle", look: "bar", on: "bucket", at: { x: 0, y: 0.46, z: 0 } }   // its top, in the middle, so that it hangs straight
]);

export var KNOT = {
  // The hand has to be aimed at the place, so near to it: all drawn there within `full`, not at all beyond `gone`. Too near or too far
  // counts only `deep` of what aside does, or the hand would first have to be sent out to the right depth; further than `reach` from the eyes counts in full.
  aim: { full: 0.2, gone: 0.35, deep: 0.12, reach: 1.65 },
  rise: 0.45,                       // on the boat the end comes in no steeper than this, up against level: under the bar of a bollard
  pull: { stiff: 200, most: 25, damp: 3 },   // of the very end to the place, N per m, N, N per m/s
  turn: { most: 2.5, damp: 0.12 },   // of the piece, to point its tip at the place: N m, N m per rad/s
  lift: { stiff: 350, most: 60 },   // of its middle to where the hand has it, N per m and N, against the weight of the rope that hangs from it
  ties: 0.06, drawn: 0.5,           // it ties with the end this near, and the hand drawn there by this much
  undo: 0.2,                        // of a pull unties it, a third of a full one and 36 px of a spread: half that is soon done by fingers that only shift. Less is forgotten after `forget` s without more
  forget: 0.4,
  rises: 1.6,                       // m/s, at the most, of something loose that is hauled up
  clear: 0.5                        // m from the place, and the end meets a bollard again
};
/** The rope of the knot itself, and how often round. */
export var KNOT_ROPE = { r: 0.026, sides: 6, lap: 0.09, cross: 0.022, sleeve: 0.018, turns: 3 };

/** Hauling and paying out with the rope tied (`physics/tether.js`): it is taut this much short of its length, and `near` either end nothing is in its way. Less than `worth` of a push or pull is
 * none. Where it goes round something, it is taut with its joints `open` by this much, while the hand still moves or was sent on within the last `after` s. Led by a hand, and the player `off` past where it is
 * taut for `slipAfter` s, or `gone`, it slips; from `slows` m the walk is as slow as it gets. Something loose on it
 * is hauled up to `hangs` below the top of the rail. m, s. */
export var TETHER = { spare: 0.02, near: 0.08, worth: 0.05, step: 0.01, open: 0.012, after: 0.5, slows: 0.1, off: 0.45, slipAfter: 1, gone: 0.9, hangs: 0.6 };
