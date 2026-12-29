/**
 * @module config/book
 * Books held up and read (interaction/reading.js, docs/book-design.md). A page is
 * measured in lines, of the 240 the picture is drawn at: held up, one dot of the
 * page is one dot of the picture. Seconds and metres otherwise.
 */

import { NOTEBOOK } from "./drawers.js";

/** `rim`: how much taller the cover is than the page, above and below, in lines. Lying behind, it shows less. */
export var PAGE = { w: 148, h: 212, rim: 10, margin: 9, count: 40 };
/** Metres to a line. */
export var LINE = NOTEBOOK.d / (PAGE.h + 2 * PAGE.rim);

export var READING = {
  settle: 0.08,          // right up this long before it opens
  upTime: 0.35,          // to come square before the eyes, and back
  lidTime: 0.4,          // to open or shut
  // The view zooms in on it, so that it can be held as far off as a book is: m from the eyes, less where a wall or
  // table leaves less room (`spare` from that). It follows a change of room of `slack` or more.
  away: 0.35, spare: 0.03, slack: 0.015, zoomTime: 0.35, zoomEase: 6,
  lowered: 0.55,         // m from the eyes once shut
  swayMost: 4,           // lines it moves in the view with the boat, at most
  sway: 1.6              // lines per degree of roll or pitch
};

/** Two fingers, in screen px. The wheel's push: one notch is about 100. */
export var BOOK_PINCH = { shut: 36, pocket: 24, drag: 14, wheelShut: 90, wheelRest: 300 };

/** Turning a page by a swipe that starts beside the book. Lines and lines/s; `fall`: page widths of arc a second, and per second. */
export var PAGE_TURN = {
  edge: 24,                               // so much of the screen on either side counts as beside, if the book fills it
  start: 4,                               // a finger moved that far has a direction, and lifts the page
  gain: 1.6,                              // the page's edge goes that much further than the finger
  lift: 0.05,                             // of the way over, as soon as it is lifted
  follow: 0.035,                          // s behind the finger
  flick: 240, flickLeast: 8,
  fall: 2.2, fallGain: 9, fallMost: 5,
  bend: 0.9, lag: 0.5, skew: 0.2,         // led by its corner, trailing as it falls, the corner ahead of the rest
  shade: 0.24,                            // darker by this when it stands on edge
  height: 0.45,                           // it stands up only this much, not into the eye
  inAir: 4                                // pages falling at once
};
