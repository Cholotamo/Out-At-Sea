/**
 * @module config/peek
 * Peeking over the rail and into a drawer: when the gaze brings it on, how far the eyes go, and how fast
 * (player/peek.js, player/drawerPeek.js; docs/peek-design.md). Metres, radians and seconds; `low` is for the rail
 * amidships, `high` for the one at the bow, blended by its height above the deck.
 */

export var PEEK = {
  railLow: 1.02, railHigh: 1.45,       // heights of the cap those two are for
  railBlur: 0.8,                       // m along it, either way, that count for that
  out: { low: 0.78, high: 0.34 },      // how far the eyes go out
  drop: { low: 0.4, high: -0.1 },      // and down; at the high rail, up on the toes
  tip: { low: 1.1, high: 0.08 },       // how far the figure's back bends forward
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
  restFrom: 0.3, restAside: 0.31, restWider: 0.2, restEdge: 0.07,
  restAlong: 0.35,                     // looking aside, the hand on that side reaches this much further
  elbow: { aside: 0.5, back: 0.8, up: -0.6 },   // the way its elbow points: outwards, inboard, up
  // Looking this far aside, the arm on the other side goes over the outer edge, in `overTime`: the hand holds that
  // edge from outside, this far past it and below the top, in front of the body (0: the middle); the elbow hangs
  // under its shoulder, this far out to its side, past the edge and below the top.
  overFrom: 0.3, overTime: 0.5, overAlong: -0.07, overOut: 0.04, overDown: 0.16,
  overAside: 0.02, overElbow: 0.09, overHang: 0.3,
  overRound: 0.17,                     // on the way there, hand and elbow swing this wide round the edge
  // Moving along the rail it stays put until this far off, then goes over in `handTime`, a little
  // lifted, to land as far ahead. One hand at a time.
  handOff: 0.15, handTime: 0.26, handLift: 0.06,
  handLong: 3,                         // a longer move takes longer, by this share for every metre over 20 cm
  elbowOver: 0.05, elbowEase: 18,      // its elbow: this high over the cap; 1/s, trailing into place
  elbowFirm: 0.16,                     // hand at least this far from the shoulder: it bends square to the line between them
  elbowInside: 0.08,                   // and at least this far inboard of the hand
  restReach: 0.6,                      // from the shoulder at most
  armReach: 0.69,                      // a held thing is taken no further than this from the shoulder: an arm, hardly stretched
  armsReach: 0.78,                     // in both hands, a little further: it is big
  armSpare: 0.16,                      // and this much more before leaning out, or to keep clear of the face
  faceClear: 0.08,                     // held above the cap, a thing is this far in front of the eyes
  armOver: 0.05,                       // the arm itself passes this far above the cap's outer edge
  overClear: 0.08,                     // a held thing passes this far above the cap
  beside: 0.1                          // and, lying against the rail, its grip is up to this far off the cap
};

/** Peeking into a drawer (player/drawerPeek.js). `open`, `shut`: share of its way out from which it starts, and at which it ends. */
export var DRAWER_PEEK = {
  open: 0.9, shut: 0.6,
  near: 0.85,                          // the player this far at most from where the eyes would go
  facing: 0.1,                         // and stays turned to it: cosine between the view and the way there
  slack: 0.08,                         // once in, the gaze may stray this far past the drawer's edges
  inside: 0.04,                        // the eyes go over this place, in from the front
  out: 0.36,                           // this far at most
  over: 0.5, dropMost: 0.45,           // and down to this far above the drawer, but no further than this
  back: 0.62                           // from hips to eyes: how much it bends for that
};
