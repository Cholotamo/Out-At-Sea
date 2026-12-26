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

/** Where it lights the lantern: leaning in over the tank's shoulder with its flame at the
    burner, at the foot of the glass. */
export var LIGHTER_AT_BURNER = {
  wickR: 0.077,            // wick from the lantern's middle, just outside the cage
  wickUp: 0.032,           // and above the tank's shoulder
  lean: 0.85,              // rad towards the lantern
  aside: 0.9,              // drawn round to the hand's own side, so that you see it
  leanS: 0.12,             // how gently it turns to it
  waitTurn: 0.4,           // rad: until turned to within this it waits,
  waitOut: 0.045, waitUp: 0.015   // this much further out and up
};
/** From its middle to that place, m. */
export var LIGHTER_NEAR = 0.23;          // opens
export var LIGHTER_FAR = 0.31;           // shuts again
export var LIGHTER_TOUCH = 0.015;        // close enough to be at the burner: only then does it light.
                                         // Once there the swell may shake it a little further off
export var LIGHTER_STRIKE_S = 0.3;       // from lid to flame
export var LIGHTER_CATCH_S = 1.0;        // flame held at the burner before it catches
export var LIGHTER_LID_S = 0.07;
export var LIGHTER_LID_ANGLE = 2.0;
/** Draws the lighter, never the lantern, to the burner: N, fading to nothing at `range`,
    and N per m/s against the speed between them. The hand's own pull is 9 N per metre. */
export var LIGHTER_PULL = { force: 2.2, range: 0.24, damp: 2 };

/* ================= Flame ================= */
export var FLAME = { h: 0.04, r: 0.0085, halo: 0.055 };
export var FLAME_TINT = [0.62, 0.36, 0.12];
export var FLAME_TINT_RANGE = 0.25;
