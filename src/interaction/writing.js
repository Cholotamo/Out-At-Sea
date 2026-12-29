/**
 * @module interaction/writing
 * Writing: the notebook read with the pen in the other hand (docs/book-design.md). In write mode what is scribbled in
 * the writing pad lands small in the cell, and the pen goes on to the next; in draw mode (`notebook.drawing`) the pen
 * follows the finger on the page. Ink is only ever added. The ink itself: interaction/ink.js, the pad:
 * render/writingPad.js, where the pen is seen: interaction/penOnPage.js, which finger does what: input/bookInput.js.
 *
 * Cells are counted over both open pages, line by line; `notebook.cells` has the pen's for each pair of pages.
 */

import { PAGE } from "../config/book.js";
import { CELL, WRITING } from "../config/pen.js";
import { worldState } from "../state/world.js";
import { drawPad, onPad, showPad } from "../render/writingPad.js";
import { holdForProp } from "./handHelpers.js";
import { newLine, putInk, within } from "./ink.js";
import { reading } from "./reading.js";

var PER_PAGE = CELL.cols * CELL.rows, LAST = 2 * PER_PAGE - 1;
var PAD = { x0: 0, y0: 0, x1: 1, y1: 1 }, PAPER = { x0: -PAGE.w, y0: 0, x1: PAGE.w, y1: PAGE.h };

/** The hold the pen is in while it can write, or null. */
export function writingHold() {
  var pen = worldState.pen;
  return reading() && pen.prop.body && !pen.prop.pocketedSide ? holdForProp(pen.prop) : null;
}

/* ---------- the cell ---------- */
function cellNow() { var book = worldState.notebook; return book.cells[book.spread]; }
/** The top left dot of the cell the pen is in, on the open book. */
export function cellPlace() {
  var cell = cellNow(), n = cell % PER_PAGE;
  return { x: (cell < PER_PAGE ? -PAGE.w : 0) + PAGE.margin + n % CELL.cols * CELL.w, y: PAGE.margin + Math.floor(n / CELL.cols) * CELL.h };
}
function goTo(cell) {
  var book = worldState.notebook, pen = worldState.pen;
  book.cells[book.spread] = Math.max(0, Math.min(LAST, cell));
  pen.tip = null;
  pen.rev++;
}
/** By so many cells along, on over the ends of lines and the fold, or so many lines on the same page. */
export function movePen(along, lines) {
  if (worldState.notebook.drawing) return;
  finishScribble();
  if (along) goTo(cellNow() + along);
  if (lines) {
    var cell = cellNow(), n = cell % PER_PAGE, column = n % CELL.cols;
    var line = Math.max(0, Math.min(CELL.rows - 1, (n - column) / CELL.cols + lines));
    goTo(cell - n + line * CELL.cols + column);
  }
}
export function switchMode() {
  finishScribble();
  worldState.notebook.drawing = !worldState.notebook.drawing;
  worldState.pen.tip = null;
  worldState.pen.rev++;
}

/* ---------- strokes ---------- */
/** Where a finger is: on the pad, or in draw mode at `at` on the open book. */
function placeOf(x, y, at) { return worldState.notebook.drawing ? [at.x, at.y + PAGE.h / 2] : onPad(x, y); }
/** From there to the paper. One dot of the cell stays free to the right and below, to keep scribbles apart. */
function onPaper(p) {
  if (worldState.notebook.drawing) return p;
  var c = cellPlace(), least = 1e-6;
  return [c.x + Math.min(1 - least, p[0]) * (CELL.w - 1), c.y + Math.min(1 - least, p[1]) * (CELL.h - 1)];
}
/** A stroke may still turn out to be the first of two fingers: until it is certain its dots only show. */
function ink(x, y) {
  var pen = worldState.pen;
  if (pen.stroke && !pen.stroke.sure) pen.stroke.fresh.push([x, y]); else putInk(x, y);
}
function makeSure(stroke) {
  if (stroke.sure) return;
  stroke.sure = true;
  stroke.fresh.forEach(function (d) { putInk(d[0], d[1]); });
  stroke.fresh = [];
  worldState.pen.rev++;
}

/** Can a stroke begin there? `x`, `y` in screen px; `at`: the same on the open book (`onBook`). */
export function canStroke(x, y, at) {
  var p = writingHold() && placeOf(x, y, at);
  return !!p && !!within(worldState.notebook.drawing ? PAPER : PAD, p, p);
}
export function strokeBegin(x, y, at) {
  var pen = worldState.pen, p = placeOf(x, y, at);
  pen.due = 0;
  pen.stroke = { since: performance.now(), sure: false, fresh: [], line: null, last: p, lastPx: [x, y], moved: false, trailFrom: pen.trail.length };
  touchPaper(p);
  if (!worldState.notebook.drawing) pen.trail.push([p]);
}
function touchPaper(p) { var q = onPaper(p); worldState.pen.tip = { x: q[0], y: q[1] }; }

/** On to there. What lies outside the pad, or off the paper, is left out. */
export function strokeOn(x, y, at) {
  var pen = worldState.pen, s = pen.stroke, p = s && placeOf(x, y, at), drawing = worldState.notebook.drawing;
  if (!p) return;
  var px = Math.hypot(x - s.lastPx[0], y - s.lastPx[1]);
  if (px < (s.moved ? WRITING.step : WRITING.tap)) return;
  var part = within(drawing ? PAPER : PAD, s.last, p);
  function along(k) { return [s.last[0] + (p[0] - s.last[0]) * k, s.last[1] + (p[1] - s.last[1]) * k]; }
  if (part) {
    var from = along(part[0]), to = along(part[1]), a = onPaper(from), b = onPaper(to);
    if (!s.line) {
      s.line = newLine(ink);
      s.line.to(a[0], a[1]);
      if (!drawing && s.moved) pen.trail.push([from]);
    }
    s.line.to(b[0], b[1]);
    if (!drawing) pen.trail[pen.trail.length - 1].push(to);
    touchPaper(to);
    pen.drawn += px * (part[1] - part[0]);
  }
  if (s.line && (!part || part[1] < 1)) { s.line.end(); s.line = null; }
  s.last = p; s.lastPx = [x, y]; s.moved = true;
  pen.rev++;
}
/** The finger is lifted. Where it never moved it leaves a dot. */
export function strokeEnd() {
  var pen = worldState.pen, s = pen.stroke;
  if (!s) return;
  makeSure(s);
  if (!s.moved) { var q = onPaper(s.last); putInk(Math.floor(q[0]), Math.floor(q[1])); }
  strokeOver(s);
}
function strokeOver(s) {
  var pen = worldState.pen;
  if (s.line) s.line.end();
  pen.stroke = null;
  if (pen.trail.length) pen.due = performance.now() + WRITING.done;
  pen.rev++;
}
/** Cut short, by a second finger or a phone call: one just begun was no stroke, any other stays as far as it went. */
export function strokeNone() {
  var pen = worldState.pen, s = pen.stroke;
  if (!s) return;
  if (s.moved && performance.now() - s.since >= WRITING.sure) makeSure(s);
  else {
    s.line = null;
    pen.trail.length = s.trailFrom;   // it may have left the pad and come back
    if (!pen.trail.length) pen.tip = null;
  }
  strokeOver(s);
}

/** What was scribbled is done: on to the next cell, but not off the end of the right page. */
export function finishScribble() {
  var pen = worldState.pen;
  if (pen.stroke) strokeNone();
  pen.due = 0;
  if (!pen.trail.length) return;
  pen.trail = [];
  goTo(cellNow() + 1);
}

/* ---------- a keyboard ---------- */
var KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], " ": [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export function writeKey(key) {
  if (!writingHold()) return;
  if (KEYS[key]) movePen(KEYS[key][0], KEYS[key][1]);
  else if (key === "Tab") switchMode();
}

/** What page `side` (0 left, 1 right) shows besides its ink: the cell, and dots not certain yet. */
export function markOn(side) {
  var pen = worldState.pen, at = cellPlace(), off = side ? 0 : PAGE.w, cellHere = !worldState.notebook.drawing && (at.x < 0 ? 0 : 1) === side;
  return {
    rev: pen.rev, cell: cellHere ? { x: at.x + off, y: at.y } : null,
    fresh: (pen.stroke ? pen.stroke.fresh : []).filter(function (d) { return (d[0] < 0 ? 0 : 1) === side; })
      .map(function (d) { return [d[0] + off, d[1]]; })
  };
}

var drawnRev = -1;
/** Once per frame, after `updateReading()`. Gives the hold the pen writes in, or null. */
export function updateWriting(dt) {
  var pen = worldState.pen, book = worldState.notebook, hold = writingHold(), now = performance.now();
  if (!hold) {
    finishScribble();
    pen.drawn = 0;
  } else {
    if (pen.stroke && pen.stroke.moved && now - pen.stroke.since >= WRITING.sure) makeSure(pen.stroke);
    if (pen.due && now >= pen.due) finishScribble();
    if (pen.spread !== book.spread) { pen.spread = book.spread; pen.tip = null; }
  }
  showPad(hold && !book.drawing ? hold.handSide : 0);
  if (drawnRev !== pen.rev) { drawnRev = pen.rev; drawPad(pen.trail); }
  var loud = dt > 0 ? Math.min(1, pen.drawn / dt / window.innerHeight / WRITING.loudAt) : 0;
  pen.noise += (loud - pen.noise) * (1 - Math.exp(-dt / 0.03));
  pen.drawn = 0;
  return hold;
}
