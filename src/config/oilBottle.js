/**
 * @module config/oilBottle
 * The lamp oil bottle: open, and never empty. Near the lantern it tips itself over
 * the filler and pours (see `physics/pour.js`). Metres and seconds; upright, its
 * neck is along its own y.
 */

export var BOTTLE = { r: 0.034, h: 0.18, bodyH: 0.105, neckR: 0.0115, mass: 0.45 };
/** In the bottom drawer, from the middle of its floor, on its side so that it rolls. */
export var BOTTLE_SPAWN = { drawer: "bottom drawer", x: -0.08, z: 0.05 };

/** How it rests against the lantern while it pours. */
export var POUR = {
  mouthR: 0.078,           // mouth from the lantern's middle, over the filler
  mouthUp: 0.052,          // and above the tank's shoulder
  down: 0.3,               // rad the neck dips below level
  /** Bottle's middle to where it pours. The hand's own pull is 27 N per metre. */
  draw: { force: 9.5, range: 0.36, damp: 6 },
  lift: 0.02,              // comes in this much higher, so the neck clears the rim as it tips
  under: 0.03,             // m short of its place both up and out: still under the rim
  stride: 0.6,             // rad it goes round the lantern at a time
  tipNear: 0.06,           // tips when this close,
  tipFar: 0.15,            // rights itself when this far
  tipS: 0.22,              // how gently, either way
  settled: 0.035           // pours only when it is this near
};
export var FILL_S = 4;     // an empty lantern to full
export var OIL_COLOR = 0xe8a93a;
