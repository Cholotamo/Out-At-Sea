/**
 * @module config/stove
 * The galley's stove: its size, how it swings, its wheel and its fire (docs/galley-design.md). Metres, kg, seconds,
 * radians. Its own space starts in the middle, on the line between its two pivots: +x is its front, out into the
 * cabin, z runs aft as on the boat. Boat-local where it is a place aboard.
 */

import { CABIN_FLOOR_Y } from "./cabin.js";
import { CASING, COUNTER, STOVE_BASE_Y } from "./furniture.js";

/** The line it swings about runs fore and aft, so that it stays level as the boat rolls. */
export var STOVE_PIVOT = { x: -1.71, y: CABIN_FLOOR_Y + 0.70, z: (COUNTER.z1 + CASING.z0) / 2 };

export var STOVE = {
  back: -0.25, front: 0.22, low: -0.26, high: 0.16, side: 0.25,   // the iron box
  plate: 0.03, over: 0.02,        // the top plate: its thickness, and how far it stands out all round
  rail: 0.055, bar: 0.007,        // height of the brass rail over the plate, and its thickness
  mass: 60, sunk: 0.2,            // its weight hangs this far below the pivots, which rights it
  inertia: 4.6,
  damping: 4,                     // against the world, not the boat: it hangs still while the boat rolls round it
  swing: 0.16                     // as far as it can go
};
export var STOVE_TOP = STOVE.high + STOVE.plate;

/** The one ring, on its plate. */
export var RING = { x: 0.04, z: -0.11, r: 0.105, hole: 0.082, flames: 0.056, up: 0.014 };

/** The flue leaves the back of the plate, goes up and turns aft into the funnel casing. Its collar is the stove's, wide
    enough to swing round the pipe. */
export var FLUE = { x: -0.18, z: 0.15, r: 0.042, collar: 0.062, collarH: 0.07, top: 0.72, bend: 0.1 };

/* ================= Wheel ================= */
/** A valve on the front, turned by the hand at its rim like any hinged thing. */
export var WHEEL = {
  x: 0.295, y: -0.03, z: 0.08, r: 0.09, rim: 0.011,
  mass: 3, inertia: 0.024,        // heavier than it looks, so that it turns steadily
  turn: Math.PI * 2,              // from shut to wide open
  friction: 0.4, damping: 0.08,   // N·m, and per rad/s
  stop: 45, stopDamping: 0.9,     // N·m per rad past either end, and per rad/s
  hand: { kp: 260, kd: 12, maxForce: 40 }
};
/** How far open it gives a low fire and a high one, and how much it must be turned back before that goes again. */
export var FUEL_LOW = 0.7, FUEL_HIGH = 3.6, FUEL_SLACK = 0.12;

/* ================= Fire ================= */
export var STOVE_GLOW = [0, 0.55, 1];    // brightness by level: off, low, high. Steps, never a fade
export var STOVE_CATCH_LOW_S = 0.9;      // low for this long after catching
/** Where the lighter lights it: its wick at the front edge of the ring, leaning in from outside, almost lying down.
    As `LIGHTER_AT_FUSE` in config/lighter.js. */
export var LIGHTER_AT_RING = {
  wickR: 0.068, wickUp: 0.034, lean: 1.25, leanS: 0.12, waitTurn: 0.4, waitOut: 0.03, waitUp: 0.05
};
export var BURNER = {
  count: 9, r: 0.013, low: 0.026, high: 0.05,          // its flames: how many, how wide, how tall
  halo: 0.17,
  tint: [0.72, 0.34, 0.09], range: 0.8, steps: 3       // warm bands on whatever is near
};

/* ================= Smoke ================= */
/** From the funnel's mouth, boat-local, while the stove burns. */
export var SMOKE = { x: -1.275, y: 6.14, z: 0.975, puffs: 9, life: 7, rise: 2.4, drift: 1.5, from: 0.2, to: 0.75, ease: 3 };

/** What stands still round it, as boxes for loose things to meet: [x0, x1, y0, y1, z0, z1] from the pivot. */
export var STOVE_STILL = [
  [FLUE.x - FLUE.r, FLUE.x + FLUE.r, STOVE_TOP + FLUE.collarH, FLUE.top + FLUE.bend, FLUE.z - FLUE.r, FLUE.z + FLUE.r],
  [-0.02, 0.02, STOVE_BASE_Y - STOVE_PIVOT.y, 0.02, -0.325, -0.3],
  [-0.02, 0.02, STOVE_BASE_Y - STOVE_PIVOT.y, 0.02, 0.3, 0.325]
];
