/**
 * @module interaction/scribbleLines
 * Where scribbles stand on the lines of two open pages, and where the pen goes among them. Only numbers: no state is read
 * or changed but the list handed in, so it is tested without the game (tests/lines.mjs). Used by interaction/writing.js.
 *
 * `scribbles`: those of the open pages, each { side: 0 left, 1 right, line, x: its first dot from the page's left, w: dots wide,
 * end: the first dot free after it and whatever was put over it }. A line has no columns but places to be at: every
 * scribble, and blanks where there is none. A place is { side, line, x, wish: the x it would be at, going up and down, or null }.
 */

import { PAGE } from "../config/book.js";
import { CELL } from "../config/pen.js";

export function firstPlace() { return { side: 0, line: 0, x: PAGE.margin, wish: null }; }

function on(scribbles, side, line) {
  return scribbles.filter(function (s) { return s.side === side && s.line === line; }).sort(function (a, b) { return a.x - b.x; });
}
/** The scribble the pen is on, or undefined. */
function under(scribbles, at) { return on(scribbles, at.side, at.line).filter(function (s) { return s.x === at.x; })[0]; }

/** Every x to be at on a line, from the left: its scribbles, blanks between them, and blanks on to its end. */
function placesOn(scribbles, side, line) {
  var x = PAGE.margin, all = [];
  function blanksTo(end) { for (; x + CELL.blank <= end; x += CELL.blank) all.push(x); }
  on(scribbles, side, line).forEach(function (s) {
    blanksTo(s.x);
    all.push(s.x);
    x = Math.max(x, s.end + 1);
  });
  if (x <= CELL.most) { all.push(x); x += CELL.blank; }
  blanksTo(CELL.most + CELL.blank);
  return all;
}
/** The first of them after `x`, or undefined. */
function after(all, x) { return all.filter(function (p) { return p > x; })[0]; }
/** Just after what is written on a line; on the last scribble, where that leaves no room. */
function endOf(scribbles, side, line) {
  var last = on(scribbles, side, line).pop(), all = placesOn(scribbles, side, line);
  if (!last) return all[0];
  var next = after(all, last.x);
  return next === undefined ? last.x : next;
}

/** The place one on (`by` 1) or back (-1), on over the ends of lines and the fold; the same one at the ends of the open pages. */
export function placeAlong(scribbles, at, by) {
  var all = placesOn(scribbles, at.side, at.line), line = at.side * CELL.lines + at.line + by;
  var next = by > 0 ? after(all, at.x) : all.filter(function (x) { return x < at.x; }).pop();
  if (next !== undefined) return { side: at.side, line: at.line, x: next, wish: null };
  if (line < 0 || line >= 2 * CELL.lines) return { side: at.side, line: at.line, x: at.x, wish: null };
  var side = line < CELL.lines ? 0 : 1;
  line %= CELL.lines;
  return { side: side, line: line, x: by > 0 ? placesOn(scribbles, side, line)[0] : endOf(scribbles, side, line), wish: null };
}
/** The nearest place a line down (`by` 1) or up (-1) on the same page; the same one at its top and bottom. */
export function placeDown(scribbles, at, by) {
  var line = at.line + by, wish = at.wish === null ? at.x : at.wish;
  if (line < 0 || line >= CELL.lines) return at;
  return { side: at.side, line: line, wish: wish, x: placesOn(scribbles, at.side, line).reduce(function (best, x) {
    return Math.abs(x - wish) < Math.abs(best - wish) ? x : best;
  }) };
}

/** The top left dot of the cell, from its page's: over the middle of a scribble that is there. */
export function cellAt(scribbles, at) {
  var s = under(scribbles, at), x = at.x + (s ? Math.floor((s.w - (CELL.w - 1)) / 2) : 0);
  return { x: Math.max(PAGE.margin, Math.min(CELL.most, x)), y: PAGE.margin + at.line * CELL.h };
}
/**
 * A scribble is done at `at`, its ink from dot `left` to dot `right` of the page. Gives how far that is to move to close up to the one
 * before. On top of an older one it stays where it was put, and only what comes after keeps clear of it.
 */
export function addScribble(scribbles, at, left, right) {
  var s = under(scribbles, at);
  if (s) { s.end = Math.max(s.end, right + 1); return 0; }
  var w = right - left + 1;
  scribbles.push({ side: at.side, line: at.line, x: at.x, w: w, end: at.x + w });
  return at.x - left;
}
