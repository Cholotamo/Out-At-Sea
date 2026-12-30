/**
 * @module config/vessels
 * What holds water, and how it runs from one to another (`physics/vessels.js`). Litres, which are kilograms too; metres in the
 * vessel's own space, y up from its middle.
 */

import { KETTLE } from "./water.js";

/**
 * `floor`, `rim`: heights inside; `full`: of the water when full, some way under the rim, so that a swell spills nothing;
 * `r0`, `r1`: inner radius at floor and rim; `lip`: where a stream over the rim falls clear, standing straight; `flow`: l/s over
 * the rim; `handle`: with water in it, it is taken here wherever it is tapped; `steady`: a full one swings that much less in the hand; `stream`: how thick, m; `shown`: the hand makes up for this share of the water's weight, the rest drags it down.
 */
export var VESSELS = {
  kettle: { litres: 1.6, floor: -0.05, rim: KETTLE.h / 2, full: 0.052, r0: KETTLE.neck - 0.003, r1: KETTLE.neck - 0.003,
    lip: KETTLE.r + 0.01, flow: 1, stream: 0.011, shown: 0.5 },
  mug: { litres: 0.4, floor: -0.04, rim: 0.049, full: 0.034, r0: 0.041, r1: 0.044, lip: 0.052, flow: 0.8, stream: 0.007, shown: 0.8 },
  bucket: { litres: 8, floor: -0.178, rim: 0.215, full: 0.14, r0: 0.18, r1: 0.232, lip: 0.285, flow: 4, stream: 0.026, shown: 0.65,
    handle: { x: 0, y: 0.455, z: 0 }, steady: 5 }
};
/** Less than this is nothing. */
export var LEAST = 0.006;
/** Held, none spills until it leans this far: swinging from the hand, the water is thrown into it, not out. */
export var HELD_LEAN = 1.05;
/** It catches only while its up points this much up. */
export var CATCH_UP = 0.6;
/** Out of the hand, a knock that changes its speed by this at once, m/s, throws out `slop` of its water for each m/s, `most` at most. */
export var KNOCK = { least: 1.8, slop: 0.13, most: 0.6 };
/** The stream is followed this far down. */
export var STREAM_REACH = 3;
