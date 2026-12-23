/**
 * @module input/touchRecovery
 * Lets go of touches whose pointerup/pointercancel never arrived (system
 * swipes, notifications, app switches). Without this a lost lift leaves the
 * joystick walking forever, or a ghost finger blocking look and pinch.
 *
 * Every tracked touch is checked against the browser's own TouchEvent.touches
 * list, and all touches are released when the page loses focus or is hidden.
 * Recovery reuses the ordinary cancel paths, so it never counts as a tap and
 * never drops a held prop. Mouse input is left alone.
 */

import { inputState } from "../state/input.js";
import { sceneState } from "../state/scene.js";
import { adoptStick, joyEnd } from "./joystick.js";
import { endStagePointer } from "./pointerEvents.js";

function cancelJoyTouch(id) {
  joyEnd({ pointerId: Number(id) }, true);
}

function cancelStageTouch(id) {
  endStagePointer({ pointerId: Number(id), pointerType: "touch" }, true);
}

export function releaseAllTouches() {
  Object.keys(inputState.joyTouches).forEach(cancelJoyTouch);
  Object.keys(inputState.touchPointers).forEach(cancelStageTouch);
}

function surfaceFor(target) {
  if (inputState.joystickZone.contains(target)) return inputState.joyTouches;
  if (sceneState.stage.contains(target)) return inputState.touchPointers;
  return null;
}

// Pointer ids and touch identifiers are unrelated numbers,
// so tie a newly landed touch to the unclaimed pointer that
// went down nearest to it on the same surface.
function linkLanded(touch) {
  var tracked = surfaceFor(touch.target);
  if (!tracked) return null;
  var best = null, bestDist = Infinity;
  Object.keys(tracked).forEach(function (id) {
    var entry = tracked[id];
    if (entry.touchId !== undefined) return;
    var dist = Math.hypot(entry.startX - touch.x, entry.startY - touch.y);
    if (dist < bestDist) { best = id; bestDist = dist; }
  });
  if (best !== null) tracked[best].touchId = touch.id;
  return tracked === inputState.joyTouches ? best : null;
}

function cancelStale(tracked, live, landedIds, eventT, cancel) {
  Object.keys(tracked).forEach(function (id) {
    var entry = tracked[id];
    if (!entry) return;
    var stale = entry.touchId === undefined
      // Never linked: only certain once no finger is left.
      ? live.length === 0 && entry.downT <= eventT
      // Browsers reuse identifiers, so a new touch with this
      // one's identifier also proves this one ended.
      : live.indexOf(entry.touchId) === -1 || landedIds.indexOf(entry.touchId) !== -1;
    if (stale) cancel(id);
  });
}

function reconcile(live, landed, eventT) {
  var landedIds = landed.map(function (touch) { return touch.id; });
  var driver = inputState.joyPointer;
  cancelStale(inputState.joyTouches, live, landedIds, eventT, cancelJoyTouch);
  cancelStale(inputState.touchPointers, live, landedIds, eventT, cancelStageTouch);
  var joyLanded = landed.map(linkLanded).filter(function (id) { return id !== null; });
  // The driving thumb turned out to be a ghost: the thumb that
  // just landed was refused as a second finger, so give it the stick.
  if (driver !== null && inputState.joyPointer === null && joyLanded.length > 0) {
    adoptStick(Number(joyLanded[0]));
  }
}

function onTouchEvent(e) {
  var live = Array.from(e.touches, function (touch) { return touch.identifier; });
  var landed = e.type !== "touchstart" ? [] :
    Array.from(e.changedTouches, function (touch) {
      return { id: touch.identifier, x: touch.clientX, y: touch.clientY, target: touch.target };
    });
  var eventT = performance.now();
  // Deferred so the matching pointer events are always handled
  // first, whichever order the browser dispatches the two in.
  setTimeout(function () { reconcile(live, landed, eventT); }, 0);
}

export function initTouchRecovery() {
  ["touchstart", "touchend", "touchcancel"].forEach(function (type) {
    window.addEventListener(type, onTouchEvent, { capture: true, passive: true });
  });
  window.addEventListener("blur", releaseAllTouches);
  window.addEventListener("pagehide", releaseAllTouches);
  document.addEventListener("visibilitychange", releaseAllTouches);
}
