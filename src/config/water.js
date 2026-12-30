/**
 * @module config/water
 * The galley's tap over the sink, and the kettle (docs/galley-design.md). Metres, kg, seconds, radians. Places are
 * boat-local; the kettle's own space starts in the middle of its body, +x towards its spout. The sink's hole is in
 * `config/furniture.js`, with the counter it is cut from.
 */

import { COUNTER_TOP_Y, SINK } from "./furniture.js";
import { RING, STOVE_AT, STOVE_TOP } from "./stove.js";

/* ================= Tap ================= */
/** Up from the counter behind the sink, over, and down to its mouth. */
export var TAP = {
  x: SINK.x0 - 0.07, z: (SINK.z0 + SINK.z1) / 2, r: 0.011,
  top: COUNTER_TOP_Y + 0.3, bend: 0.05,
  mouth: { x: SINK.x0 + 0.15, y: COUNTER_TOP_Y + 0.245 },
  reach: 0.8,                       // the stream is lost beyond this
  fall: 2.6                         // m/s it comes down
};
/** Beside it: up is off, pulled forward is on, and it tips over to whichever is nearer. */
export var LEVER = {
  x: SINK.x0 - 0.07, y: COUNTER_TOP_Y + 0.055, z: SINK.z1 - 0.02,
  arm: 0.1, turn: 1.2, mass: 2,
  snap: 0.32, friction: 0.03, damping: 0.05,     // N·m towards the nearer end; N·m; per rad/s
  hand: { kp: 200, kd: 9, maxForce: 22 }
};
export var TAP_SOLIDS = [
  [TAP.x - TAP.r, TAP.x + TAP.r, COUNTER_TOP_Y, TAP.top, TAP.z - TAP.r, TAP.z + TAP.r],
  [TAP.x, TAP.mouth.x + TAP.r, TAP.top - 0.03, TAP.top + TAP.r, TAP.z - TAP.r, TAP.z + TAP.r],
  [TAP.mouth.x - TAP.r, TAP.mouth.x + TAP.r, TAP.mouth.y, TAP.top, TAP.z - TAP.r, TAP.z + TAP.r]
];

/* ================= Kettle ================= */
export var KETTLE = {
  h: 0.13, r: 0.095, foot: 0.084, neck: 0.062,   // height and radius of the body, its foot, and the hole under the lid
  handleTop: 0.185, spout: { x: 0.152, y: 0.066 },
  mass: 1.3, water: 1.6,                         // empty, and what a full one adds
  shown: 0.5                                     // the hand makes up for this share of the water; the rest drags it down
};
export var KETTLE_SPAWN = {
  x: STOVE_AT.x + 0.075, y: STOVE_AT.y + STOVE_TOP + KETTLE.h / 2, z: STOVE_AT.z + 0.125, yaw: 0.25
};
export var KETTLE_FILL_S = 8;
/** Without its lid it spills over its rim whatever it is too tilted to keep, a full one in so many seconds. */
export var KETTLE_EMPTY_S = 1.6;
/**
 * The lid comes off, out of the hand, when the kettle's up points less than `tilt` up, or when a knock changes its speed by `knock`
 * m/s at once; `slop` of its water for each m/s goes over the rim then, `most` at most. It hops off at `up` and `out` m/s,
 * and flies back in `back` s when the kettle is picked up.
 */
export var LID_OFF = { tilt: 0.5, knock: 1.8, slop: 0.13, most: 0.6, up: 0.7, out: 0.8, back: 0.22 };
export var LID_PROP = { r: 0.067, h: 0.012, mass: 0.18 };
export var LID = { open: 1.75, s: 0.13, rattle: 0.09, gap: [0.16, 0.5] };   // the last: s between two rattles that are heard

/* ================= On the fire ================= */
/** The middle of the ring, aboard. */
export var ON_RING = { x: STOVE_AT.x + RING.x, y: STOVE_AT.y + STOVE_TOP, z: STOVE_AT.z + RING.z };
/** On the ring if its foot is this near the middle, and this near its height. */
export var RING_NEAR = 0.055, RING_HIGH = 0.02;
/** The magnet, only in the hand: all of its pull within `full` of the middle, none beyond `gone`, nor higher than `above`. */
export var RING_DRAW = { share: 0.8, full: 0.04, gone: 0.13, above: 0.16 };
/** To boil on high, s: `dry` and so much more for a full one. That is 60 full and 20 with a mug, a quarter. */
export var BOIL_S = { dry: 6.7, water: 53.3 };
export var COOL_S = 170;                    // off the fire, until about a third of its heat is left
export var KETTLE_LEAST = 0.03;             // less water than this neither boils nor weighs
export var STEAM_FROM = 0.6;                // share of boiling hot at which wisps begin
export var STEAM_S = { up: 2.2, down: 1.1 };
export var WHISTLE_S = { up: 5, down: 2.2 };  // from nothing to full, and back
export var STEAM = { puffs: 12, life: 1.5, rise: 0.34, drift: 0.02, from: 0.013, to: 0.085, sway: 0.03, jet: 0.17,
  color: [[0.93, 0.94, 0.92], [0.78, 0.81, 0.8]], strength: 1.35 };

/* ================= Puddles ================= */
/** `r`: of a whole kettle, m; `spokes` round its edge, `ragged` by so much; `join`: water landing this near adds to it; `dry` s for a whole one. */
export var PUDDLE = { most: 8, r: 0.42, spokes: 24, ragged: 0.22, join: 0.2, step: 0.03, lift: 0.003, spread: 0.5, dry: 300,
  wet: [0.035, 0.085, 0.1, 0.5], glint: [0.32, 0.4, 0.41, 0.6] };   // light it adds, and share of what is under it that it hides
