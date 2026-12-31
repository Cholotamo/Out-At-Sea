/**
 * @module config/tins
 * The coffee tin and the tea tin, never empty: held to a mug each tips in one scoop (`physics/scoop.js`). Metres, seconds, radians. A tin's own
 * space starts in its middle, y up; its lid is hinged at -x and it pours over +x.
 */

import { COUNTER_TOP_Y } from "./furniture.js";

/** `powder`: which of `LIQUIDS` (`config/water.js`) it makes; `round`: or square; `r`: half as wide; `shows`: colour of the powder. */
export var TINS = [
  { name: "coffee tin", powder: "coffee", round: true, r: 0.046, h: 0.118, mass: 0.4, paint: 0x9c3a24, band: 0xe6d3a0, shows: 0x3a2010,
    spawn: { x: -1.965, y: COUNTER_TOP_Y + 0.059, z: -1.37, yaw: 0.3 } },
  { name: "tea tin", powder: "tea", round: false, r: 0.037, h: 0.1, mass: 0.32, paint: 0x2f5d50, band: 0xd9b45a, shows: 0x4a3a1a,
    spawn: { x: -1.965, y: COUNTER_TOP_Y + 0.05, z: -1.52, yaw: 0.12 } }
];
/** The kinds of powder there are: a third tin is one more row above, and what it makes one more in `LIQUIDS`. */
export var POWDERS = TINS.map(function (T) { return T.powder; });
export var SCOOP = {
  // How near the hand must be, m. `draw`: somewhat less than other tools (`DRAW`, config/drawing.js), which was too much; `fresh`: until the hand has once been
  // clear of the mug since it took the tin, or one just lifted past it would tip; `waits`: after its scoop. While it tips, all of `DRAW`.
  draw: { full: 0.1, gone: 0.17 }, fresh: { full: 0.06, gone: 0.12 }, waits: { full: 0.04, gone: 0.1 },
  keeps: 0.03,             // of mug and kettle, the hand must aim so much nearer to the other before it goes there, m
  over: 0.03,              // from the mug's rim up to the tin's edge
  lift: 0.12,              // comes in this much higher, so that its foot clears the mug,
  clear: 0.1,              // and higher yet while it is that far to the side
  handSide: 0.25,          // stands beside the mug, m from it, on the side of the hand that has it
  lean: 2.0,               // rad it tips over
  pours: 0.8,              // of that, before anything falls out
  s: 0.55,                 // how long a scoop falls
  tipNear: 0.05, tipFar: 0.14, tipS: 0.2,      // as for the oil bottle
  facing: 0.7,             // rad it may still be turned off as it starts to tip
  upright: 0.85,           // only into a mug whose up points this much up
  lid: 2.3                 // rad its lid stands open
};
/** The powder as it is seen: so many grains to a scoop, of that size, spread so far; and the heap a scoop makes, dry or afloat: share of the mug's width, and height. */
export var POWDER = { grains: 22, size: 0.0032, spread: 0.011, heap: 0.72, high: 0.009 };
