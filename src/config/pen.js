/**
 * @module config/pen
 * The pen, and writing with it in the notebook (interaction/writing.js, docs/book-design.md).
 * Lines are those of the picture, as in config/book.js; px are those of the screen.
 */

import { PAGE } from "./book.js";

/** It lies along its own x, its point at +x. `r`: half as thick as it is taken to be. */
export var PEN = { l: 0.145, r: 0.0065, nib: 0.015, mass: 0.05, held: 0.034, touch: 0.034 };
// `held`: from its point to the fingers; `touch`: as thick as it is to a finger that takes it
/** In the middle drawer, from the middle of its floor. */
export var PEN_SPAWN = { drawer: "middle drawer", x: 0, z: -0.09, yaw: 1.8 };

/** On the page: which way it leans from its point (to the side of its hand, up the page, towards you), and where it waits. */
export var PEN_POSE = {
  lean: { side: 0.52, up: -0.8, near: 0.32 },
  rest: { x: 1, y: 7, over: 3 },          // lines from the corner of its cell, and above the paper
  aside: { x: 178, y: -45, over: 25 },    // out of the way of a page that turns
  follow: 0.035,                          // s behind what it writes
  upTime: 0.3                             // from the hand to the page, and back
};

/**
 * The small spot on the page that the writing pad stands for, in dots; its last ones to the right and below stay free, to keep scribbles
 * apart. `blank`: as wide as a space; `lines`: as many as a page has room for above its number; `most`: as far along as one can begin.
 */
export var CELL = { w: 8, h: 11, blank: 4 };
CELL.lines = Math.floor((PAGE.h - PAGE.margin - 14) / CELL.h);
CELL.most = PAGE.w - PAGE.margin - (CELL.w - 1);

export var WRITING = {
  done: 600,                        // ms without a stroke: the scribble is done
  sure: 150,                        // ms after which a stroke is no first of two fingers any more
  tap: 4, step: 1.5,                // px: less is a dot; between two points taken
  // px a finger is dragged over the book to move the pen: the first step, the second, which a short swipe does not reach, and any after.
  first: 14, second: 46, along: 22, line: 30,
  tapMs: 300, tapsMs: 450,          // two fingers tapped, and again: the other mode
  loudAt: 1.1                       // screen heights a second at which it scratches loudest
};
