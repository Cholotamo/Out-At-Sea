/**
 * @module config/mooring
 * The iron to moor by: the bollards and the rings inside the rail. Only what they are and where; what ties to them is in `config/knots.js`.
 */

import { BOAT_SCALE } from "./boat.js";

/** In the boat's own units: the middle of each, two posts with a bar across. */
export var BOLLARDS = [[-1.15, -5.95], [1.15, -5.95], [-1.55, 5.6], [1.55, 5.6]];
/** Metres: its posts from its middle, how far from the middle of a post a rope runs round it, and how high above the deck. */
export var BOLLARD = { post: 0.14 * BOAT_SCALE, round: 0.18, up: 0.5 };
/**
 * The iron rings inside the rail amidships, m. So far below its top, or the first piece of the rope, 60 cm of it and stiff, would stand up over the rail instead of
 * bending there. `out`: from the inner face of the wood, clear of the cap above.
 */
export var RING = { z: 0.5, below: 0.57, out: 0.085, r: 0.066, thick: 0.014 };
