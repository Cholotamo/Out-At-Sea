/**
 * @module input/bookInput
 * The screen while a book is read (interaction/reading.js): all of it belongs to the
 * book, and nothing else listens. One finger, or the mouse, swiped from beside the book
 * turns a page: left the next one, right the one before. Two fingers push it shut or pull it on into the pocket; the gesture
 * that opened it can do only the first, however far it goes on. So can the wheel.
 * With the pen in the other hand (interaction/writing.js) one finger scribbles in the writing pad, and
 * swiped over the book it moves the pen; in draw mode it draws there. Two fingers tapped twice switch between them.
 */

import { PINCH_K } from "../config/interaction.js";
import { BOOK_PINCH, PAGE, PAGE_TURN } from "../config/book.js";
import { WRITING } from "../config/pen.js";
import { RT_H } from "../config/boat.js";
import { inputState } from "../state/input.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { pocketHas } from "../interaction/pocket.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { dropPage, movePage, reading, shutBook, stopReading, takePage } from "../interaction/reading.js";
import { canStroke, finishScribble, movePen, strokeBegin, strokeEnd, strokeNone, strokeOn, switchMode, writingHold } from "../interaction/writing.js";
import { onPad } from "../render/writingPad.js";
import { setHeldDepthTarget } from "../interaction/throw.js";
import { joyEnd } from "./joystick.js";
import { requestLock } from "./mouse.js";
import { dropPairTapCandidate, newTwoTouch } from "./touchGestures.js";

var pair = null;        // the two fingers: { a, b, opened, mode, from, near, t }
var turn = null;        // the finger that began beside the book: { id, sheet: null until it has a direction, start, trail: [{ t, x }] }
var stroke = null;      // the pointer that draws
var slide = null;       // the pointer that moves the pen: { id, x, y: where it last did, steps }
var pairTapAt = 0;      // when two fingers last tapped
var wheel = { last: 0, out: 0, stopped: false };
var hadLock = false;

/** Opened: whatever fingers, keys and mouse were doing ends here. */
export function giveScreenToBook() {
  var two = inputState.twoTouch;
  pair = two ? { a: two.a, b: two.b, opened: true, mode: null } : null;
  if (pair && bothDown()) pair.near = apart(); else pair = null;
  turn = stroke = slide = null;
  pairTapAt = 0;
  inputState.twoTouch = null;
  dropPairTapCandidate();
  Object.keys(inputState.joyTouches).forEach(function (id) { joyEnd({ pointerId: Number(id) }, true); });
  Object.assign(inputState, { pairTapSeq: null, lastTap: null, lookPointer: null, tapPointers: {}, grabPointerIds: {}, clickAt: 0, keys: {},
    // On a PC it stays in the hand without the button, which is now for the pages.
    desktopGrabPointer: null, desktopGrabHold: null });
  wheel = { last: performance.now(), out: 0, stopped: true };
  document.body.classList.add("reading");
  hadLock = inputState.locked;
  if (hadLock && document.exitPointerLock) document.exitPointerLock();
}
export function giveScreenBack() {
  pair = turn = stroke = slide = null;
  document.body.classList.remove("reading");
  if (hadLock) requestLock();
  hadLock = false;
}

function apart() {
  var a = inputState.touchPointers[pair.a], b = inputState.touchPointers[pair.b];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function bothDown() { return !!inputState.touchPointers[pair.a] && !!inputState.touchPointers[pair.b]; }
function middle() {
  var a = inputState.touchPointers[pair.a], b = inputState.touchPointers[pair.b];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Where on the open book, in lines right of the spine and down from its middle. */
export function onBook(clientX, clientY) {
  var shift = worldState.notebook.shift;
  return { x: (clientX / window.innerWidth - 0.5) * sceneState.rt.width - shift.x, y: (clientY / window.innerHeight - 0.5) * RT_H + shift.y };
}
/** Beside its pages, or at the edge of the screen where they reach that far. */
function beside(at) { return Math.abs(at.x) > Math.min(PAGE.w, sceneState.rt.width / 2 - PAGE_TURN.edge); }
function padHas(x, y) {
  var p = onPad(x, y);
  return !!p && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1;
}

/** Each of these says whether the book took the event. */
export function bookDown(e) {
  if (!reading()) return false;
  if (e.pointerType === "touch") {
    // Kept here like any other touch, so that a lost lift is still found out (touchRecovery.js).
    inputState.touchPointers[e.pointerId] = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY,
      downT: performance.now(), maxMove: 0, zone: false };
    var ids = Object.keys(inputState.touchPointers);
    if (ids.length > 1) {
      letGo(true);   // two fingers never turn a page, and never draw
      stroke = slide = null;
      strokeNone();
      if (ids.length === 2) {
        pair = { a: ids[0], b: ids[1], opened: false, mode: null, t: performance.now() };
        pair.near = pair.start = apart();
        pair.from = middle();
      }
      return true;
    }
  } else if (e.button !== 0) return true;
  var at = onBook(e.clientX, e.clientY);
  if (!turn && !stroke && !slide) {
    if (beside(at) && !padHas(e.clientX, e.clientY)) {
      turn = { id: e.pointerId, sheet: null, start: at.x, trail: [{ t: performance.now(), x: at.x }] };
    } else if (canStroke(e.clientX, e.clientY, at)) {
      stroke = { id: e.pointerId };
      strokeBegin(e.clientX, e.clientY, at);
    } else if (writingHold()) slide = { id: e.pointerId, x: e.clientX, y: e.clientY, steps: 0 };
  }
  try { sceneState.stage.setPointerCapture(e.pointerId); } catch (err) { /* gone already */ }
  return true;
}
export function bookMove(e) {
  if (!reading()) return false;
  var tp = inputState.touchPointers[e.pointerId];
  if (tp) {
    tp.x = e.clientX; tp.y = e.clientY;
    tp.maxMove = Math.max(tp.maxMove, Math.hypot(e.clientX - tp.startX, e.clientY - tp.startY));
  }
  if (pair && (String(e.pointerId) === pair.a || String(e.pointerId) === pair.b)) movePair();
  else if (turn && e.pointerId === turn.id) {
    var now = performance.now(), x = onBook(e.clientX, e.clientY).x;
    turn.trail.push({ t: now, x: x });
    while (turn.trail.length > 2 && now - turn.trail[0].t > 90) turn.trail.shift();
    if (!turn.sheet && Math.abs(x - turn.start) >= PAGE_TURN.start) {
      finishScribble();
      turn.sheet = takePage(x < turn.start ? 1 : -1, turn.start * PAGE_TURN.gain);
      if (!turn.sheet) { turn = null; return true; }   // none that way
    }
    if (turn.sheet) movePage(turn.sheet, x * PAGE_TURN.gain);
  } else if (slide && e.pointerId === slide.id) slidePen(e.clientX, e.clientY);
  else if (stroke && e.pointerId === stroke.id) {
    var all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (all.length ? all : [e]).forEach(function (c) { strokeOn(c.clientX, c.clientY, onBook(c.clientX, c.clientY)); });
  }
  return true;
}
export function bookUp(e, cancelled) {
  if (!reading()) return false;
  delete inputState.touchPointers[e.pointerId];
  if (pair && (String(e.pointerId) === pair.a || String(e.pointerId) === pair.b)) endPair(cancelled);
  if (turn && e.pointerId === turn.id) letGo(cancelled);
  if (slide && e.pointerId === slide.id) slide = null;
  if (stroke && e.pointerId === stroke.id) {
    stroke = null;
    if (cancelled) strokeNone(); else strokeEnd();
  }
  return true;
}
/** A page let go of: flicked by how fast the finger still went, unless that was no flick. */
function letGo(cancelled) {
  if (!turn) return;
  if (!turn.sheet) { turn = null; return; }
  var trail = turn.trail, first = trail[0], last = trail[trail.length - 1], now = performance.now();
  var speed = (last.x - first.x) / Math.max(0.016, (now - first.t) / 1000);
  if (cancelled || Math.abs(last.x - turn.start) < PAGE_TURN.flickLeast) speed = 0;
  dropPage(turn.sheet, speed);
  turn = null;
}

function movePair() {
  if (!bothDown()) return;
  var now = apart();
  pair.near = Math.max(pair.near, now);
  if (pair.opened) {
    if (pair.near - now > BOOK_PINCH.shut) shutBook();
    return;
  }
  var m = middle();
  if (pair.mode) return;
  var moved = Math.hypot(m.x - pair.from.x, m.y - pair.from.y), wider = now - pair.start;
  if (moved > BOOK_PINCH.drag && moved > Math.abs(wider) * 0.7) pair.mode = "drag";
  else if (wider < -BOOK_PINCH.shut) shutBook();
  else if (wider > BOOK_PINCH.pocket) pullOn(wider);
}
/** Swiped over the book: a short swipe is one step, a longer one goes on, and may change direction. */
function slidePen(x, y) {
  for (;;) {
    var dx = x - slide.x, dy = y - slide.y, along = Math.abs(dx) > Math.abs(dy), by = along ? dx : dy;
    var px = slide.steps === 0 ? WRITING.first : slide.steps === 1 ? WRITING.second : along ? WRITING.along : WRITING.line;
    if (Math.abs(by) < px) return;
    if (along) { slide.x += Math.sign(by) * px; slide.y = y; } else { slide.y += Math.sign(by) * px; slide.x = x; }
    slide.steps++;
    movePen(along ? Math.sign(by) : 0, along ? 0 : Math.sign(by));
  }
}
function endPair(cancelled) {
  var now = performance.now(), tapped = !cancelled && !pair.opened && !pair.mode && now - pair.t < WRITING.tapMs;
  pair = null;
  if (!tapped || !writingHold()) return;
  if (now - pairTapAt < WRITING.tapsMs) { switchMode(); pairTapAt = 0; } else pairTapAt = now;
}
/** On into the pocket: from here it is the ordinary spread, which can also be taken back. */
function pullOn(wider) {
  var book = worldState.notebook, hold = holdForProp(book.prop);
  pair.mode = "spread";
  if (hold.mode !== "touch") return;
  setHeldDepthTarget(hold.depthTarget - wider * PINCH_K, "pinch", performance.now(), hold);
  if (!pocketHas(book.prop)) return;   // that pocket is full
  inputState.twoTouch = newTwoTouch(pair.a, pair.b, hold);
  inputState.twoTouch.mode = "pinch";
  inputState.twoTouch.hasClassified = true;
  stopReading();
}

/** `dy`: how far it was turned, forwards (away) below 0. */
export function bookWheel(dy) {
  if (!reading()) return false;
  var now = performance.now(), book = worldState.notebook, hold = holdForProp(book.prop);
  if (now - wheel.last > BOOK_PINCH.wheelRest) { wheel.stopped = false; wheel.out = 0; }
  wheel.last = now;
  if (dy < 0) {
    wheel.out -= dy;
    if (wheel.out >= BOOK_PINCH.wheelShut) shutBook();
  } else if (dy > 0) {
    wheel.out = 0;
    if (wheel.stopped || !hold || hold.mode !== "desktop") return true;
    setHeldDepthTarget(hold.depthTarget - dy * 0.0018, "wheel", null, hold);
    if (pocketHas(book.prop)) stopReading();
  }
  return true;
}
