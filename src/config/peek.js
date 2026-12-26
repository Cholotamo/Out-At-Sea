/**
 * @module config/peek
 * Peeking over the rail: when the gaze brings it on, how far the eyes go, and how fast
 * (player/peek.js; docs/peek-design.md). Metres, radians and seconds; `low` is for the rail
 * amidships, `high` for the one at the bow, blended by its height above the deck.
 */

export var PEEK = {
  railLow: 1.02, railHigh: 1.45,       // heights of the cap those two are for
  out: { low: 0.78, high: 0.34 },      // how far the eyes go out
  drop: { low: 0.4, high: -0.1 },      // and down; at the high rail, up on the toes
  tip: { low: 1.1, high: 0.08 },        // how far the figure's back bends forward
  toes: 1.0,                           // and stands up on its toes, at the high rail
  // How far down the gaze is for the whole of it. It starts this share of the way from level
  // to where the cap would cover what is looked at.
  full: { low: 1.2, high: 0.75 },
  startShare: 0.75,
  near: 0.36, far: 0.75,               // from the cap's inner edge: all of it, none of it
  facing: 0.45, aside: 0.1,            // cosine between the gaze and straight outboard: the same
  spring: 11, springGentle: 6,         // 1/s, critically damped: about 0.4 s; with reduced motion
  walk: 0.5,                           // share of the walking speed left, unless walking away
  stem: { z: -9.9, none: 0.15, all: 0.4 },   // forward of `z`, none right over the stem, all of it this far beside it
  // The empty hand on the cap: comes when leaning this far, this far to its side of the body (and
  // that much wider leaning right out), and this far from the cap's outer edge then.
  restFrom: 0.3, restAside: 0.31, restWider: 0.18, restEdge: 0.07,
  restAlong: 0.2, restAcross: 0.28,    // both go this far along towards where it looks, the one behind more
  elbow: { aside: 0.5, back: 0.8, up: -0.6 },   // the way its elbow points: outwards, inboard, up
  // Moving along the rail it stays put until this far off, then goes over in `handTime`, a little
  // lifted, to land as far ahead. One hand at a time.
  handOff: 0.15, handTime: 0.26, handLift: 0.06,
  handLong: 3,                         // a longer move takes longer, by this share for every metre over 20 cm
  elbowOver: 0.05, elbowEase: 18,      // its elbow: this high over the cap; 1/s, trailing into place
  elbowFirm: 0.16,                     // hand at least this far from the shoulder: it bends square to the line between them
  elbowInside: 0.08,                   // and at least this far inboard of the hand
  round: 0.19,                         // passing its shoulder, a hand swings round in front this far off
  restReach: 0.56,                     // from the shoulder at most
  overClear: 0.08                      // a held thing passes this far above the cap
};
