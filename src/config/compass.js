/**
 * @module config/compass
 * The pocket compass: held up close it opens by itself and its needle swings to
 * north (see `physics/compass.js`). Metres, seconds, radians. Lying flat, its own
 * +y is up out of the dial and +x is the N on it, where the lid hinges.
 */

export var COMPASS = { r: 0.04, h: 0.016, lid: 0.004, mass: 0.12 };   // h: with the lid shut
/** In the top drawer, from the middle of its floor. */
export var COMPASS_SPAWN = { drawer: "top drawer", x: -0.07, z: 0.12, yaw: 0.6 };

/** North in the world: 30 degrees to port of the bow, which puts the sun at late morning. */
export var NORTH = { x: -Math.sin(Math.PI / 6), z: -Math.cos(Math.PI / 6) };

/** Open when this near the eye and this squarely facing it; shut again beyond the second of each. */
export var COMPASS_LID = {
  near: 0.28, far: 0.33,
  facing: 35 * Math.PI / 180, away: 50 * Math.PI / 180,
  angle: 105 * Math.PI / 180,      // further back it looms: its edge comes towards the eye
  time: 0.25,
  openClick: 0.3, shutClick: 0.45, pitch: 0.72    // the lighter's click, lower
};

/** Swings home in some 1.6 s a time and overshoots; a turning case drags it along a little. */
export var NEEDLE = { length: 0.027, pull: 15, drag: 1.9, turnMost: 12 };
