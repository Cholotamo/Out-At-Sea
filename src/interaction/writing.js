/**
 * @module interaction/writing
 * Writing: the notebook read with the pen in the other hand (docs/book-design.md).
 * A letter is drawn anywhere on the screen, or typed on a keyboard, and stands at the
 * point of the pen, which is the text cursor. Here are the text and the strokes;
 * where the pen is seen: interaction/penOnPage.js, which finger does what:
 * input/bookInput.js, which letter it is: interaction/letters.js.
 */

import { PAGE } from "../config/book.js";
import { WRITING } from "../config/pen.js";
import { worldState } from "../state/world.js";
import { fits, layText, overflowAt } from "../render/bookPages.js";
import { drawTrail } from "../render/penTrail.js";
import { glyph } from "../render/pixelFont.js";
import { holdForProp } from "./handHelpers.js";
import { boxOf, command, loneLine, recognise, sideways } from "./letters.js";
import { reading } from "./reading.js";

/** The hold the pen is in while it can write, or null. */
export function writingHold() {
  var pen = worldState.pen;
  return reading() && pen.prop.body && !pen.prop.pocketedSide ? holdForProp(pen.prop) : null;
}

/* ---------- the text ---------- */
function textNow() { return worldState.notebook.pages[worldState.pen.page]; }
function changed() { worldState.pen.rev++; }

/** Put `str` at the pen in place of the last `instead` signs. False: no room. */
function put(str, instead) {
  var pen = worldState.pen, pages = worldState.notebook.pages, text = textNow(), from = pen.at - (instead || 0);
  var next = text.slice(0, from) + str + text.slice(pen.at);
  if (next.length < text.length || fits(next)) {
    pages[pen.page] = next;
    pen.at = from + str.length;
  } else {
    // At the end of a full left page it goes on at the top of the right one, the unfinished word with it.
    if (pen.at < text.length || pen.page % 2 || pages[pen.page + 1]) return false;
    var cut = overflowAt(next);
    pages[pen.page] = next.slice(0, cut).replace(/\n$/, "");
    pages[++pen.page] = next.slice(cut);
    pen.at = textNow().length;
  }
  changed();
  return true;
}
function backspace() {
  var pen = worldState.pen;
  pen.capital = false;
  if (!pen.at && pen.page % 2) { pen.page--; pen.at = textNow().length; }
  if (pen.at) put("", 1);
  changed();
}
/** A letter that was drawn. */
function type(ch) {
  var pen = worldState.pen, apostrophe = /[a-z]/.test(ch) && /[A-Za-z],$/.test(textNow().slice(0, pen.at));
  if (pen.capital !== pen.caps) ch = ch.toUpperCase();
  pen.capital = false;
  if (apostrophe) put("'" + ch, 1); else put(ch);
}
function obey(cmd) {
  var pen = worldState.pen;
  if (cmd === "back") backspace();
  else if (cmd === "capital") pen.capital = !pen.capital;
  else if (cmd === "enter") put("\n");
  else if (/[A-Za-z0-9'] $/.test(textNow().slice(0, pen.at))) put(". ", 1);
  else put(" ");
  changed();
}

/* ---------- moving the pen ---------- */
function nearest(x, y) {
  var best = 0, least = Infinity;
  layText(textNow()).forEach(function (s, i) {
    var d = Math.abs(s.y - y) * 100 + Math.abs(s.x - x);
    if (d < least) { least = d; best = i; }
  });
  return best;
}
/** To the sign at `at`, lines from the middle of the open book (`onBook`). */
function jumpTo(at) {
  var pen = worldState.pen;
  if (Math.abs(at.x) >= PAGE.w || Math.abs(at.y) >= PAGE.h / 2) return;
  pen.page = 2 * worldState.notebook.spread + (at.x < 0 ? 0 : 1);
  pen.at = nearest(at.x < 0 ? at.x + PAGE.w : at.x, at.y + PAGE.h / 2 - 4);
  changed();
}
/** By so many signs, on over the fold between the two pages, or lines. */
export function movePen(signs, lines) {
  var pen = worldState.pen, i;
  for (i = 0; i < Math.abs(signs); i++) {
    var to = pen.at + Math.sign(signs);
    if (to >= 0 && to <= textNow().length) pen.at = to;
    else if (to < 0 && pen.page % 2) { pen.page--; pen.at = textNow().length; }
    else if (to > 0 && !(pen.page % 2)) { pen.page++; pen.at = 0; }
  }
  if (lines) {
    var spot = layText(textNow())[pen.at];
    pen.at = nearest(spot.x, spot.y + lines * PAGE.line);
  }
  changed();
}
export function lockCapitals() {
  var pen = worldState.pen;
  pen.caps = !pen.caps; pen.capital = false;
  changed();
}

/* ---------- strokes ---------- */
function show() {
  var pen = worldState.pen;
  drawTrail(pen.current ? pen.strokes.concat([pen.current]) : pen.strokes);
  changed();
}
/** What is being drawn, copied small: points in lines from the place it will stand. */
export function miniature() {
  var pen = worldState.pen, all = pen.current ? pen.strokes.concat([pen.current]) : pen.strokes, out = [];
  if (!all.length) return out;
  var b = boxOf(all), k = WRITING.mini / Math.max(b.w, b.h, window.innerHeight * WRITING.miniFrom);
  all.forEach(function (s) { s.forEach(function (p) { out.push([(p[0] - b.x0) * k, (p[1] - b.y0) * k]); }); });
  return out;
}

/** Each of these takes screen px. */
export function strokeBegin(x, y) {
  var pen = worldState.pen, H = window.innerHeight;
  if (pen.strokes.length) {
    var b = boxOf(pen.strokes), gap = Math.max(x - b.x1, b.x0 - x);
    if (gap > Math.max(H * WRITING.apart, b.h)) finishLetter();
  }
  pen.due = 0;
  pen.current = [[x, y]];
  pen.since = performance.now();
}
export function strokeOn(x, y) {
  var pen = worldState.pen, s = pen.current, last = s && s[s.length - 1];
  if (!s) return;
  var d = Math.hypot(x - last[0], y - last[1]);
  if (d < WRITING.step) return;
  s.push([x, y]);
  pen.drawn += d;
  show();
}
/** `at`: where that is on the open book. A tap puts the pen there. */
export function strokeEnd(at) {
  var pen = worldState.pen, s = pen.current, W = window.innerWidth, H = window.innerHeight, now = performance.now();
  if (!s) return;
  pen.current = null;
  var box = boxOf([s]), size = Math.max(box.w, box.h);
  if (!pen.strokes.length && size < WRITING.tap) { show(); jumpTo(at); return; }
  if (s.length === 1) s.push([s[0][0] + 1, s[0][1] + 1]);
  var cmd = command(s, now - pen.since, W, H);
  if (pen.strokes.length) {      // right after a letter: only a swipe much larger than it is not part of it
    var before = boxOf(pen.strokes);
    if (!cmd && size > W * 0.17) cmd = sideways(s, H);
    if (size < 1.5 * Math.max(before.w, before.h)) cmd = null;
    if (cmd) finishLetter();
  }
  if (cmd) obey(cmd);
  else {
    pen.strokes.push(s);
    pen.due = now + (pen.strokes.length === 1 && loneLine(s, H) ? WRITING.doneLine : WRITING.done);
  }
  show();
}
/** The stroke being drawn was none after all; a letter already drawn is typed, not lost. */
export function strokeNone() {
  worldState.pen.current = null;
  finishLetter();
}
function forget() {
  var pen = worldState.pen;
  pen.strokes = []; pen.current = null; pen.due = 0;
  show();
}

function cost(r) { return r.list.length ? r.list[0][1] : r.ch ? 0 : 9; }
/** Read what has been drawn and type it. */
function finishLetter() {
  var pen = worldState.pen, done = pen.strokes, H = window.innerHeight;
  pen.strokes = []; pen.due = 0;
  if (done.length) {
    var way = done.length === 1 && loneLine(done[0], H);      // nothing was added to it, so it is no T or E
    if (way) obey(way); else read(done, H);
  }
  show();
}
function read(done, H) {
  var prev = textNow()[worldState.pen.at - 1] || " ", last = done[done.length - 1], then = null;
  var r = recognise(done, H, prev), way = done.length > 1 && sideways(last, H);
  // A swipe right after a letter is taken for its last line, unless the letter is clearly better without.
  if (way) {
    var rest = done.slice(0, -1), b = boxOf(rest), l = boxOf([last]), alone = recognise(rest, H, prev);
    var mid = (b.x0 + b.x1) / 2, y = (l.y0 + l.y1) / 2;
    // Across an upright, above its middle and no wider than that is tall: a T, not an I and a space.
    var crossed = alone.ch === "i" && b.w < b.h * 0.3 && l.x0 < mid && l.x1 > mid && y < b.y0 + b.h * 0.5 && l.w < b.h * 1.2;
    if (!crossed && alone.ch && l.w > 0.8 * Math.max(b.w, b.h) && cost(alone) + 0.05 < cost(r)) { r = alone; then = way; }
  }
  if (r.ch) type(r.ch);
  if (then) obey(then);
}

/* ---------- a keyboard ---------- */
var KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** As on any keyboard: each key is just itself. */
export function writeKey(key) {
  var pen = worldState.pen;
  if (!writingHold()) return;
  if (pen.strokes.length) finishLetter();
  if (KEYS[key]) { movePen(KEYS[key][0], KEYS[key][1]); return; }
  if (key === "Backspace") backspace();
  else if (key === "Enter") put("\n");
  else if (key === " " || key.length === 1 && glyph(key)) put(key);
  else return;
  pen.keyFor = WRITING.keyS;
}

/** Once per frame, after `updateReading()`. Gives the hold the pen writes in, or null. */
export function updateWriting(dt) {
  var pen = worldState.pen, book = worldState.notebook, hold = writingHold();
  if (!hold) {
    if (pen.strokes.length || pen.current) forget();
    pen.caps = pen.capital = false;
    pen.drawn = pen.keyFor = 0;
  } else {
    if (pen.due && performance.now() >= pen.due) finishLetter();
    // Turned to other pages, it goes to where the writing ends there.
    if (pen.page >> 1 !== book.spread) {
      pen.page = 2 * book.spread + (book.pages[2 * book.spread + 1] ? 1 : 0);
      pen.at = textNow().length;
      changed();
    }
    pen.at = Math.min(pen.at, textNow().length);
  }
  var loud = pen.keyFor > 0 ? 0.7 : dt > 0 ? Math.min(1, pen.drawn / dt / window.innerHeight / WRITING.loudAt) : 0;
  pen.noise += (loud - pen.noise) * (1 - Math.exp(-dt / 0.03));
  pen.drawn = 0;
  pen.keyFor = Math.max(0, pen.keyFor - dt);
  return hold;
}
