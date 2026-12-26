/**
 * @module config/lighter
 * The lighter: a small flip-top that opens and burns by itself near an unlit
 * lantern (see `physics/fire.js`). Metres and seconds. Held upright, its own
 * x is its thickness, z its width; the lid hinges at the -z side.
 */

export var LIGHTER = { t: 0.018, h: 0.07, w: 0.046, lid: 0.027, mass: 0.15,
  wick: 0.022, chimney: 0.014 };         // the wick above its middle: the flame stands here
/** In the top drawer, from the middle of its floor, lying on its broad side. */
export var LIGHTER_SPAWN = { drawer: "top drawer", x: -0.08, z: -0.13, yaw: 0.5 };

/** Lighter to the lantern's base, m. */
export var LIGHTER_NEAR = 0.17;          // opens
export var LIGHTER_FAR = 0.25;           // shuts again
export var LIGHTER_TOUCH = 0.015;        // close enough to count as touching: only then does it light
export var LIGHTER_STRIKE_S = 0.3;       // from lid to flame
export var LIGHTER_CATCH_S = 1.0;        // flame held against the base before it catches
export var LIGHTER_LID_S = 0.07;
export var LIGHTER_LID_ANGLE = 2.0;
/** Draws the lighter, never the lantern, against the base: N, fading to nothing at `range`,
    and N per m/s against the speed between them. The hand's own pull is 9 N per metre. */
export var LIGHTER_PULL = { force: 1.0, range: 0.18, damp: 2 };

/* ================= Flame ================= */
export var FLAME = { h: 0.04, r: 0.0085, halo: 0.055 };
export var FLAME_TINT = [0.62, 0.36, 0.12];
export var FLAME_TINT_RANGE = 0.25;
