/**
 * @module config/pen
 * The pen, and writing with it in the notebook (interaction/writing.js, docs/book-design.md).
 * Lines are those of the picture, as in config/book.js; px are those of the screen.
 */

/** It lies along its own x, its point at +x. `r`: half as thick as it is taken to be. */
export var PEN = { l: 0.145, r: 0.0065, nib: 0.015, mass: 0.05, held: 0.034, touch: 0.034 };
// `held`: from its point to the fingers; `touch`: as thick as it is to a finger that takes it
/** In the middle drawer, from the middle of its floor. */
export var PEN_SPAWN = { drawer: "middle drawer", x: 0, z: -0.09, yaw: 1.8 };

/** On the page: which way it leans from its point (to the side of its hand, up the page, towards you), and where it waits. */
export var PEN_POSE = {
  lean: { side: 0.52, up: -0.8, near: 0.32 },
  rest: { x: 1, y: 6, over: 3 },          // lines from where the next sign goes, and above the paper
  aside: { x: 178, y: -45, over: 25 },    // out of the way of a page that turns
  follow: 0.035,                          // s behind what it writes
  upTime: 0.3                             // from the hand to the page, and back
};

export var WRITING = {
  done: 500, doneLine: 300,         // ms without a stroke: a letter is finished; a lone line is no letter
  apart: 0.23,                      // of the screen's height: further aside than this, the next letter has begun
  tap: 8,                           // px: less is no stroke
  step: 1.5,                        // px between two points kept
  mini: 7, miniFrom: 0.3,           // lines tall it is copied; drawn smaller than this share of the screen, it stays small
  signPx: 13, linePx: 30,           // two fingers dragged that far move it by one sign, one line
  tapMs: 300, tapsMs: 450,          // two fingers tapped, and again: capitals locked
  loudAt: 1.4,                      // screen heights a second at which it scratches loudest
  keyS: 0.09                        // a key pressed scratches this long
};
