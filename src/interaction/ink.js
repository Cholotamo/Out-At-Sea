/**
 * @module interaction/ink
 * Ink on the notebook's pages (docs/book-design.md). A page is its dots, one bit each, `PAGE.w` by `PAGE.h`, so it
 * never takes more room however much is written over; one without ink is null. `notebook.inked` counts the changes to each.
 *
 * Places on the open book are dots right of the spine (left of it below 0) and down from the top of the page.
 */

import { PAGE } from "../config/book.js";
import { worldState } from "../state/world.js";
import { firstPlace } from "./scribbleLines.js";

/** All that is written in a notebook, while nothing is: these fields of `worldState.notebook`, described there. Put others in their place to have another. */
export function emptyNotebook() {
  function each(n, make) { return Array.from({ length: n }, make); }
  return {
    pages: each(PAGE.count, function () { return null; }), inked: each(PAGE.count, function () { return 0; }),
    places: each(PAGE.count / 2, firstPlace), scribbles: each(PAGE.count / 2, function () { return []; }), drawing: false
  };
}

function bit(x, y) { return y * PAGE.w + x; }
export function hasInk(dots, x, y) { var b = bit(x, y); return !!dots && (dots[b >> 3] >> (b & 7) & 1) === 1; }

/** The page of the open book that a place is on: 0 the left one, 1 the right one. */
export function sideOf(x) { return x < 0 ? 0 : 1; }

/** Ink on one dot of the open book; beyond its pages there is none. */
export function putInk(x, y) {
  if (x < -PAGE.w || x >= PAGE.w || y < 0 || y >= PAGE.h) return;
  var book = worldState.notebook, index = 2 * book.spread + sideOf(x), b = bit(x < 0 ? x + PAGE.w : x, y);
  var dots = book.pages[index] || (book.pages[index] = new Uint8Array(Math.ceil(PAGE.w * PAGE.h / 8)));
  dots[b >> 3] |= 1 << (b & 7);
  book.inked[index]++;
}

/**
 * A line drawn on, dot by dot, one dot thick. Where it would turn a square corner that dot is left out, or a slanting
 * line looks twice as thick; so the last dot is only certain, and given to `put`, once the next is known.
 */
export function newLine(put) {
  var before = null, last = null;
  function dot(x, y) {
    if (last && last[0] === x && last[1] === y) return;
    var corner = before && Math.abs(x - before[0]) === 1 && Math.abs(y - before[1]) === 1;
    if (last && !corner) { put(last[0], last[1]); before = last; }
    last = [x, y];
  }
  return {
    to: function (px, py) {
      var x = Math.floor(px), y = Math.floor(py);
      if (!last) { dot(x, y); return; }
      var x0 = last[0], y0 = last[1], n = Math.max(Math.abs(x - x0), Math.abs(y - y0));
      for (var i = 1; i <= n; i++) dot(Math.round(x0 + (x - x0) * i / n), Math.round(y0 + (y - y0) * i / n));
    },
    end: function () { if (last) put(last[0], last[1]); before = last = null; }
  };
}

/** The part of a stretch from `a` to `b` that lies in `box`, { x0, y0, x1, y1 }, as [from, to] in shares of it, or null. */
export function within(box, a, b) {
  var from = 0, to = 1, dx = b[0] - a[0], dy = b[1] - a[1];
  var out = [[-dx, a[0] - box.x0], [dx, box.x1 - a[0]], [-dy, a[1] - box.y0], [dy, box.y1 - a[1]]].some(function (s) {
    if (!s[0]) return s[1] < 0;
    var at = s[1] / s[0];
    if (s[0] < 0) from = Math.max(from, at); else to = Math.min(to, at);
    return false;
  });
  return out || from > to ? null : [from, to];
}
