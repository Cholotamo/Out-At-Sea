/**
 * @module config/stove
 * The galley's stove: its size, its wheel and its fire (docs/galley-design.md). Metres, kg, seconds,
 * radians. Its own space starts at STOVE_AT, in the middle of it: +x is its front, out into the
 * cabin, z runs aft as on the boat. Boat-local where it is a place aboard.
 */

import { CABIN_FLOOR_Y } from "./cabin.js";
import { CASING, COUNTER, STOVE_BASE_Y } from "./furniture.js";

export var STOVE_AT = { x: -1.71, y: CABIN_FLOOR_Y + 0.70, z: (COUNTER.z1 + CASING.z0) / 2 };

/** Bolted down: a part of the boat like the counter, with nothing about it that moves but its wheel. */
export var STOVE = {
  back: -0.25, front: 0.22, low: -0.26, high: 0.16, side: 0.25,   // the iron box
  plate: 0.03, over: 0.02,        // the top plate: its thickness, and how far it stands out all round
  rail: 0.055, bar: 0.007,        // height of the brass rail over the plate, and its thickness
  foot: 0.045, flange: 0.085      // its four feet, down to the base, and the plates they are bolted through: widths
};
export var STOVE_TOP = STOVE.high + STOVE.plate;

/** The one ring, on its plate. */
export var RING = { x: 0.04, z: -0.11, r: 0.105, hole: 0.082, flames: 0.056, up: 0.014 };

/** The flue leaves the back of the plate, goes up and turns aft into the funnel casing. */
export var FLUE = { x: -0.18, z: 0.15, r: 0.042, collar: 0.052, collarH: 0.07, top: 0.72, bend: 0.1 };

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
  halo: 0.17, spread: 1.7,                             // and how far it spreads under a kettle
  tint: [0.72, 0.34, 0.09], range: 0.8, steps: 3       // warm bands on whatever is near
};

/* ================= Smoke ================= */
/** From the funnel's mouth, boat-local, while the stove burns. */
export var SMOKE = { x: -1.275, y: 6.14, z: 0.975, puffs: 9, life: 7, rise: 2.4, drift: 1.5, from: 0.2, to: 0.75, sway: 0.22, jet: 0, ease: 3,
  color: [[0.33, 0.33, 0.34], [0.62, 0.64, 0.62]], strength: 1.7 };

/** What loose things meet, boat-local: [x0, x1, y0, y1, z0, z1]. The rail is as solid as a fiddle. */
export var STOVE_SOLIDS = (function () {
  var S = STOVE, o = S.over, x0 = S.back - o, x1 = S.front + o, z = S.side + o, top = STOVE_TOP + S.rail, r = RING.r * 0.9;
  return [
    [S.back, S.front, STOVE_BASE_Y - STOVE_AT.y, S.high, -S.side, S.side],
    [x0, x1, S.high, STOVE_TOP, -z, z],
    [x1 - 0.03, x1 - 0.01, STOVE_TOP, top, -z, z],
    [x0 + 0.01, x0 + 0.03, STOVE_TOP, top, -z, z],
    [x0, x1, STOVE_TOP, top, -z + 0.01, -z + 0.03],
    [x0, x1, STOVE_TOP, top, z - 0.03, z - 0.01],
    [RING.x - r, RING.x + r, STOVE_TOP, STOVE_TOP + RING.up, RING.z - r, RING.z + r],
    [FLUE.x - FLUE.r, FLUE.x + FLUE.r, STOVE_TOP, FLUE.top + FLUE.bend, FLUE.z - FLUE.r, FLUE.z + FLUE.r]
  ].map(function (b) {
    return [b[0] + STOVE_AT.x, b[1] + STOVE_AT.x, b[2] + STOVE_AT.y, b[3] + STOVE_AT.y, b[4] + STOVE_AT.z, b[5] + STOVE_AT.z];
  });
})();
