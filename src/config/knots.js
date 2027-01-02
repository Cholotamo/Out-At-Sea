/**
 * @module config/knots
 * Where a rope end can be tied, and how (docs/rope-design.md, Tying and untying). Another tying place, on the boat or on any loose thing, is another row of `TYING_PLACES`
 * and no code: `npm run test:tieables` adds a crate, a chair and a second rope. Metres.
 * - `at`: where the rope's end comes to, in the boat's space, clear of what is solid there, or that keeps it out; or `ring`, 1 or -1: at the iron ring on that side.
 * - `on`: the loose thing it is part of, by name, and then `at` is in the space of that.
 * - `look`: which row of `LOOKS` its knot is.
 * - `rise`: the end comes in no steeper than this, up against level. None: from wherever the hand is.
 * - `posts`: it has posts that the end lies in among, and they let it pass until it is this far away.
 */

import { BOAT_SCALE, DECK_Y } from "./boat.js";
import { BOLLARD, BOLLARDS, RING } from "./mooring.js";

export var TYING_PLACES = BOLLARDS.map(function (b, i) {
  // So level, it comes in under the bar.
  return { name: "bollard " + (i + 1), look: "posts", at: { x: b[0] * BOAT_SCALE, y: DECK_Y * BOAT_SCALE + BOLLARD.up, z: b[1] * BOAT_SCALE }, rise: 0.45, posts: 0.5 };
}).concat([
  { name: "port ring", look: "ring", ring: -1, rise: 0.45 },
  { name: "starboard ring", look: "ring", ring: 1, rise: 0.45 },
  { name: "bucket handle", look: "bar", on: "bucket", at: { x: 0, y: 0.46, z: 0 } }   // its top, in the middle, so that it hangs straight
]);

/** What a knot looks like: a figure of eight round two posts, `apart` from the middle and `round` each; or a short sleeve on a bar so `thick`, along the boat's or the thing's z, or `turned` (rad) from that. */
export var LOOKS = {
  posts: { apart: BOLLARD.post, round: BOLLARD.round },
  ring: { thick: RING.thick },
  bar: { thick: RING.thick, turned: Math.PI / 2 }
};

export var KNOT = {
  // The hand has to be aimed at the place, so near to it: all drawn there within `full`, not at all beyond `gone`. Too near or too far
  // counts only `deep` of what aside does, or the hand would first have to be sent out to the right depth; further than `reach` from the eyes counts in full.
  aim: { full: 0.2, gone: 0.35, deep: 0.12, reach: 1.65 },
  pull: { stiff: 200, most: 25, damp: 3 },   // of the very end to the place, N per m, N, N per m/s
  turn: { most: 2.5, damp: 0.12 },   // of the piece, to point its tip at the place: N m, N m per rad/s
  lift: { stiff: 350, most: 60 },   // of its middle to where the hand has it, N per m and N, against the weight of the rope that hangs from it
  ties: 0.06, drawn: 0.5,           // it ties with the end this near, and the hand drawn there by this much
  undo: 0.2,                        // of a pull unties it, a third of a full one and 36 px of a spread: half that is soon done by fingers that only shift. Less is forgotten after `forget` s without more
  forget: 0.4
};
/** The rope of the knot itself, and how often round. */
export var KNOT_ROPE = { r: 0.026, sides: 6, lap: 0.09, cross: 0.022, sleeve: 0.018, turns: 3 };

/** Hauling and paying out with the rope tied (`physics/tether.js`): it is taut this much short of its length, and `near` either end nothing is in its way. Less than `worth` of a push or pull is
 * none. Where it goes round something, it is taut with its joints `open` by this much, while the hand still moves or was sent on within the last `after` s. Led by a hand, and the player `off` past where it is
 * taut for `slipAfter` s, or `gone`, it slips; from `slows` m the walk is as slow as it gets. Something loose on it
 * is hauled up to `hangs` below the top of the rail, no faster than `rises` m/s. m, s. */
export var TETHER = { spare: 0.02, near: 0.08, worth: 0.05, step: 0.01, open: 0.012, after: 0.5, slows: 0.1, off: 0.45, slipAfter: 1, gone: 0.9, hangs: 0.6, rises: 1.6 };
