/**
 * @module interaction/writing
 * Writing: the notebook read with the pen in the other hand (docs/book-design.md). In write mode what is scribbled in
 * the writing pad lands small in the cell, and the pen goes on to the next; in draw mode (`notebook.drawing`) the pen
 * follows the finger on the page. Ink is only ever added. The ink itself: interaction/ink.js, the pad:
 * render/writingPad.js, where the pen is seen: interaction/penOnPage.js, which finger does what: input/bookInput.js.
 *
 * A scribble is as wide as it is: done, it closes up to the one before. So a line has no columns but places to be at
 * (`placesOn`): every scribble, and blanks where there is none. The pen's own is in `notebook.places`, for each pair of pages.
 */

import { PAGE } from "../config/book.js";
import { CELL, WRITING } from "../config/pen.js";
import { worldState } from "../state/world.js";
import { drawPad, onPad, showPad } from "../render/writingPad.js";
import { holdForProp } from "./handHelpers.js";
import { newLine, putInk, within } from "./ink.js";
import { reading } from "./reading.js";

var PAD = { x0: 0, y0: 0, x1: 1, y1: 1 }, PAPER = { x0: -PAGE.w, y0: 0, x1: PAGE.w, y1: PAGE.h };

/** The hold the pen is in while it can write, or null. */
export function writingHold() {
  var pen = worldState.pen;
  return reading() && pen.prop.body && !pen.prop.pocketedSide ? holdForProp(pen.prop) : null;
}

/* ---------- where the pen is ---------- */
function here() { var book = worldState.notebook; return book.places[book.spread]; }
function scribblesOn(side, line) {
  var book = worldState.notebook;
  return book.scribbles[book.spread].filter(function (s) { return s.side === side && s.line === line; })
    .sort(function (a, b) { return a.x - b.x; });
}
/** The scribble the pen is on, or undefined. */
function under() { var at = here(); return scribblesOn(at.side, at.line).filter(function (s) { return s.x === at.x; })[0]; }
/** Every place to be at on a line, from the left: its scribbles, blanks between them, and blanks on to its end. */
function placesOn(side, line) {
  var x = PAGE.margin, all = [];
  function blanksTo(end) { for (; x + CELL.blank <= end; x += CELL.blank) all.push(x); }
  scribblesOn(side, line).forEach(function (s) {
    blanksTo(s.x);
    all.push(s.x);
    x = Math.max(x, s.x + s.w + 1);
  });
  if (x <= CELL.most) { all.push(x); x += CELL.blank; }
  blanksTo(CELL.most + CELL.blank);
  return all;
}
/** Just after what is written on a line, or the last place there is. */
function endOf(side, line) {
  var last = scribblesOn(side, line).pop();
  return last ? Math.min(CELL.most, last.x + last.w + 1) : PAGE.margin;
}
function goTo(side, line, x) {
  var at = here(), pen = worldState.pen;
  at.side = side; at.line = line; at.x = x;
  pen.tip = null;
  pen.rev++;
}
/** One place on (1) or back (-1), on over the ends of lines and the fold; not off the open pages. */
function stepAlong(by) {
  var at = here(), all = placesOn(at.side, at.line), line = at.side * CELL.lines + at.line + by;
  var next = by > 0 ? all.filter(function (x) { return x > at.x; })[0] : all.filter(function (x) { return x < at.x; }).pop();
  if (next !== undefined) goTo(at.side, at.line, next);
  else if (line >= 0 && line < 2 * CELL.lines) {
    var side = line < CELL.lines ? 0 : 1;
    line %= CELL.lines;
    goTo(side, line, by > 0 ? placesOn(side, line)[0] : endOf(side, line));
  }
}
/** The top left dot of the cell, on the open book: over the middle of a scribble that is there. */
export function cellPlace() {
  var at = here(), on = under(), x = at.x + (on ? Math.floor((on.w - (CELL.w - 1)) / 2) : 0);
  return { x: (at.side ? 0 : -PAGE.w) + Math.max(PAGE.margin, Math.min(CELL.most, x)), y: PAGE.margin + at.line * CELL.h };
}
/** By a place along (-1, 1), or by a line up or down on the same page, to whatever is nearest there. */
export function movePen(along, down) {
  var pen = worldState.pen;
  if (worldState.notebook.drawing) return;
  finishScribble();
  if (along) { stepAlong(along); pen.wish = null; }
  if (down) {
    var at = here(), line = at.line + down;
    if (line < 0 || line >= CELL.lines) return;
    if (pen.wish === null) pen.wish = at.x;
    goTo(at.side, line, placesOn(at.side, line).reduce(function (best, x) {
      return Math.abs(x - pen.wish) < Math.abs(best - pen.wish) ? x : best;
    }));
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
/** From there to the paper. */
function onPaper(p) {
  if (worldState.notebook.drawing) return p;
  var c = cellPlace(), least = 1e-6;
  return [c.x + Math.min(1 - least, p[0]) * (CELL.w - 1), c.y + Math.min(1 - least, p[1]) * (CELL.h - 1)];
}
/** Drawn, it is on the page. Scribbled, it only shows until the scribble is done, as it may move over a little then. */
function settle(x, y) { if (worldState.notebook.drawing) putInk(x, y); else worldState.pen.scribble.push([x, y]); }
/** A stroke may still turn out to be the first of two fingers: until it is certain it is kept apart. */
function ink(x, y) {
  var pen = worldState.pen;
  if (pen.stroke && !pen.stroke.sure) pen.stroke.fresh.push([x, y]); else settle(x, y);
}
function makeSure(stroke) {
  if (stroke.sure) return;
  stroke.sure = true;
  stroke.fresh.forEach(function (d) { settle(d[0], d[1]); });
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
  if (!s.moved) { var q = onPaper(s.last); settle(Math.floor(q[0]), Math.floor(q[1])); }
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

/**
 * What was scribbled is done. It closes up to the scribble before it, and the pen goes on to just after it. On top of an older one it
 * stays where it was put, and the pen goes on to the next place. At the very end of the right page the pen stays on the last one.
 */
export function finishScribble() {
  var pen = worldState.pen, book = worldState.notebook;
  if (pen.stroke) strokeNone();
  pen.due = 0;
  if (!pen.trail.length) return;
  var dots = pen.scribble, at = here(), on = under();
  pen.trail = []; pen.scribble = [];
  pen.wish = null;
  if (!dots.length) { pen.rev++; return; }
  var xs = dots.map(function (d) { return d[0]; }), left = Math.min.apply(null, xs), start = (at.side ? 0 : -PAGE.w) + at.x, by = on ? 0 : start - left;
  dots.forEach(function (d) { putInk(d[0] + by, d[1]); });
  if (!on) book.scribbles[book.spread].push({ side: at.side, line: at.line, x: at.x, w: Math.max.apply(null, xs) - left + 1 });
  stepAlong(1);
  pen.rev++;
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
    fresh: pen.scribble.concat(pen.stroke ? pen.stroke.fresh : []).filter(function (d) { return (d[0] < 0 ? 0 : 1) === side; })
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
