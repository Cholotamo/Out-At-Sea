/**
 * @module config/vessels
 * What holds water, and how it runs from one to another (`physics/vessels.js`). Litres, which are kilograms too; metres in the
 * vessel's own space, y up from its middle.
 */

import { KETTLE, MUGFUL } from "./water.js";

/**
 * A vessel is a prop with a row here, given to `addVessel()`. It fills, spills, dips, floats and mixes by its sizes alone; the rest it does only if its row says so.
 *
 * `foot`: from its middle down to what it stands on, for one that can stand on the stove's ring and warms there; `boils`: it hisses and steams there, and is drawn to the ring; `whistles`: with its lid on; `steams`: wisps over what is hot in it; `wide`: radius of its hollow on average, and `weightAt`: how high its own weight hangs, both for floating; `floor`, `rim`: heights inside; `full`: of the water when full, some way under the rim, so that a swell spills nothing;
 * `r0`, `r1`: inner radius at floor and rim; `lip`: where a stream over the rim falls clear, standing straight; `outline`: in its place, the outside from the rim down, which water runs down until it curves in under it; `flow`: l/s over
 * the rim; `fills`: l/s in over it, well under water; `turns`: a wide one turns the water in and round it along, so that it rights itself slowly (in place of `spin`, config/floating.js); `handle`: with water in it, it is taken here wherever it is tapped; `steady`: a full one swings that much less in the hand; `sloshes`: its water is heard; `stream`: how thick, m; `takesScoops`: the tins are drawn to it, `takesPour`: the kettle is, each to the nearest; `arch`: its handle stands over its hole along x, so the tins come from either side of that, higher by `lift`, and tip in `aside` from the middle, m; `shown`: the hand makes up for this share of the water's weight, the rest drags it down.
 */
export var VESSELS = {
  kettle: { litres: 1.6, foot: KETTLE.h / 2, wide: 0.088, weightAt: 0, floor: -0.05, rim: KETTLE.h / 2, full: 0.052, r0: KETTLE.neck - 0.003, r1: KETTLE.neck - 0.003,
    outline: KETTLE.outline, flow: 1, fills: 0.5, stream: 0.011, shown: 0.5, boils: true, whistles: true, takesScoops: true, arch: { aside: 0.03, lift: 0.12 } },
  mug: { litres: MUGFUL, foot: 0.049, wide: 0.0425, weightAt: -0.01, floor: -0.04, rim: 0.049, full: 0.034, r0: 0.041, r1: 0.044, lip: 0.052, flow: 0.8, fills: 1.2, stream: 0.007, shown: 0.8, takesScoops: true, takesPour: true, steams: true },
  bucket: { litres: 8, wide: 0.206, weightAt: -0.058, floor: -0.178, rim: 0.215, full: 0.14, r0: 0.18, r1: 0.232, lip: 0.285, flow: 4, fills: 12, turns: 35, stream: 0.026, shown: 0.65,
    handle: { x: 0, y: 0.455, z: 0 }, steady: 5, sloshes: true }
};
/** Less than this is nothing. */
export var LEAST = 0.006;
/** Held, none spills until it leans this far: swinging from the hand, the water is thrown into it, not out. */
export var HELD_LEAN = 1.05;
/** Under water: as it goes into another vessel it is heard as if the water there had swung so hard (`SLOSH`, config/audio.js), or so much for each m/s that
    anything falls in with; and so much of what it holds changes places with the water round it, 1/s. */
export var DIP = { heard: 0.35, plop: 0.3, mixes: 0.6 };
/** It catches only while its up points this much up. */
export var CATCH_UP = 0.6;
/** Out of the hand, a knock that changes its speed by this at once, m/s, throws out `slop` of its water for each m/s, `most` at most.
    One of `powder` m/s throws out all its dry powder, however it lands: a throw does, setting it down or a short drop does not. */
export var KNOCK = { least: 1.8, slop: 0.13, most: 0.6, powder: 3 };
/** The water in it swings like a pendulum: rad/s, and how soon it settles (1/s); no further than `most` (1 is 45 degrees).
    `step`: how hard a footfall jolts it in the hand, to one side and then the other. */
export var SWING = { w: 8.5, damp: 1.6, most: 1.5, step: [0.08, 0.2] };
/** A stream as it is drawn: how many rings, m/s it leaves at, a break this short does not show (s), and for how long water in the air is followed. */
export var STREAM = { rings: 16, leaves: 0.5, gapS: 0.05, keepS: 1.2 };
/** The stream is followed this far down. */
export var STREAM_REACH = 3;

/**
 * Drinking (`interaction/heldUp.js`, `physics/vessels.js`): held up to the mouth, the mug leans with the look. `down`, `ahead`: the mouth from the
 * eyes, m, along the head; `before`: m in front of it while level, so that you see into it; `from`: rad of looking up that do nothing; `by`: rad it leans for each beyond that, `most` in all; `feet`: looking down between these it comes away; `near`: m from the mouth
 * that water still reaches it; `flow`: l/s, barely running over and well over; `well`: that is so much of a full mug too much for how it leans; `last`: leaning so far, rad, what is left goes down whole once it is no more than so many l.
 */
export var DRINK = { down: 0.08, ahead: 0.065, before: 0.06, from: 0.12, by: 1.3, most: 1.6, feet: [-1.25, -0.8], near: 0.05, flow: [0.02, 0.075], well: 0.4, last: { lean: 0.9, litres: 0.15 } };

/** The kettle over the mug (`physics/kettlePour.js`). How near the hand must be: `DRAW`, config/drawing.js, over `near`. */
export var KETTLE_POUR = {
  flow: 0.16,               // l/s: a mug in 2.5 s
  stream: 0.006,            // how thick, m
  near: 0.75,
  over: 0.03,               // m from the mug's rim up to the spout
  lift: 0.09,               // comes in this much higher, so that it clears the mug as it tips,
  clear: 0.1,               // and higher yet while it is that far to the side
  handSide: 0.25,           // stands beside the mug, m from it, on the side of the hand that has it
  low: 0.05, out: 0.22,     // from further than this below its place, it first goes so far out to the side
  facing: 0.7,              // rad it may still be turned off as it starts to tip
  lean: [0.6, 1],           // rad it leans, full, and nearly empty
  dip: 0.3,                 // pours while the spout points at least this much down
  keeps: 0.6,               // and goes on until it leans further than this
  upright: 0.9,             // only into a mug whose up points this much up
  tipNear: 0.06, tipFar: 0.15, tipS: 0.25,     // as for the oil bottle
  refill: 0.75              // once full it does not pour again until less than this is left
};
/**
 * The kettle tilted by the player's own hand (`physics/kettlePour.js`). `from`: rad it must be turned before anything runs out or the mug lets it be, and
 * `until`: back to this before that ends; `head`: m of water above the lip of the spout that make the full stream, `least`: share of it at first;
 * `steady`: s until the wrist has it, so that its weight no longer hangs it upright.
 */
export var KETTLE_TILT = { from: 0.26, until: 0.2, head: 0.05, least: 0.12, steady: 0.12 };
