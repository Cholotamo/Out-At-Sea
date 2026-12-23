/**
 * @module input/joystick
 * Floating virtual left-thumb movement joystick bound to #joystickZone with
 * delayed reveal, dynamic leash, rescaled deadzone, quick-tap pass-through,
 * hand-off into the two-finger pair-tap recogniser, and selection guards.
 */

import {
  JOY_DEADZONE_PX,
  JOY_EDGE_MARGIN,
  JOY_IDLE_MS,
  JOY_R,
  JOY_RELEASE_FADE_MS,
  JOY_REVEAL_DELAY_MS,
  JOY_REVEAL_PX,
  JOY_TAP_MAX_MS,
  JOY_TAP_MAX_MOVE_PX
} from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { inputState } from "../state/input.js";
import {
  beginPairTapCandidate,
  dropPairTapCandidate,
  endPairTapSuppression,
  noteTap,
  pairTapFingerUp,
  suppressJoy
} from "./touchGestures.js";

function joyVisualHalf() {
  return (inputState.joystick && inputState.joystick.offsetWidth ? inputState.joystick.offsetWidth / 2 : 61);
}

function positionJoystickVisual(cx, cy) {
  var half = joyVisualHalf();
  var visMinX = half + JOY_EDGE_MARGIN;
  var visMaxX = Math.max(visMinX, window.innerWidth - half - JOY_EDGE_MARGIN);
  var visMinY = half + JOY_EDGE_MARGIN;
  var visMaxY = Math.max(visMinY, window.innerHeight - half - JOY_EDGE_MARGIN);
  var visX = Math.max(visMinX, Math.min(visMaxX, cx));
  var visY = Math.max(visMinY, Math.min(visMaxY, cy));
  inputState.joystick.style.left = (visX - half) + "px";
  inputState.joystick.style.top = (visY - half) + "px";
  inputState.joystick.style.bottom = "auto";
}

function resetJoystickToResting() {
  if (!inputState.joystick) return;
  inputState.joystick.style.left = "";
  inputState.joystick.style.top = "";
  inputState.joystick.style.bottom = "";
}

function revealJoystick() {
  if (inputState.joyRevealTimer !== null) {
    clearTimeout(inputState.joyRevealTimer);
    inputState.joyRevealTimer = null;
  }
  if (!inputState.joyOrigin) return;
  inputState.joyRevealed = true;
  positionJoystickVisual(inputState.joyOrigin.x, inputState.joyOrigin.y);
  showJoystick();
}

export function showJoystick() {
  if (inputState.joyFadeTimer !== null) {
    clearTimeout(inputState.joyFadeTimer);
    inputState.joyFadeTimer = null;
  }
  if (inputState.joyResetPosTimer !== null) {
    clearTimeout(inputState.joyResetPosTimer);
    inputState.joyResetPosTimer = null;
  }
  inputState.joystick.classList.add("joy-visible");
}

export function scheduleJoystickFade(delayMs) {
  if (inputState.joyFadeTimer !== null) clearTimeout(inputState.joyFadeTimer);
  if (inputState.joyResetPosTimer !== null) {
    clearTimeout(inputState.joyResetPosTimer);
    inputState.joyResetPosTimer = null;
  }
  var wait = typeof delayMs === "number" ? delayMs : JOY_IDLE_MS;
  inputState.joyFadeTimer = setTimeout(function () {
    inputState.joyFadeTimer = null;
    if (inputState.joyPointer === null) {
      inputState.joystick.classList.remove("joy-visible");
      inputState.joyResetPosTimer = setTimeout(function () {
        inputState.joyResetPosTimer = null;
        if (inputState.joyPointer === null &&
            !inputState.joystick.classList.contains("joy-visible")) {
          resetJoystickToResting();
        }
      }, 480);
    }
  }, wait);
}

export function joyUpdate(e) {
  if (!inputState.joyOrigin) return;
  var dx = e.clientX - inputState.joyOrigin.x;
  var dy = e.clientY - inputState.joyOrigin.y;
  var len = Math.hypot(dx, dy);

  if (!inputState.joyRevealed && len >= JOY_REVEAL_PX) {
    revealJoystick();
  }

  // Dynamic leash: dragging past JOY_R pulls the stick origin smoothly
  // behind the thumb, but its centre never leaves #joystickZone. A thumb
  // beyond that keeps walking at full deflection. Edge touchdowns closer to
  // the screen edge than the visual fits do not make the origin jump.
  if (len > JOY_R) {
    var ux = dx / len;
    var uy = dy / len;
    var nextOx = e.clientX - ux * JOY_R;
    var nextOy = e.clientY - uy * JOY_R;
    var half = joyVisualHalf();
    var visMinX = half + JOY_EDGE_MARGIN;
    var zone = inputState.joystickZone.getBoundingClientRect();
    var leashMaxX = Math.max(visMinX, zone.right);
    var leashMinY = Math.max(half + JOY_EDGE_MARGIN, zone.top);
    var visMaxY = Math.max(leashMinY, window.innerHeight - half - JOY_EDGE_MARGIN);
    var minX = Math.min(inputState.joyOrigin.x, visMinX);
    var maxX = Math.max(inputState.joyOrigin.x, leashMaxX);
    var minY = Math.min(inputState.joyOrigin.y, leashMinY);
    var maxY = Math.max(inputState.joyOrigin.y, visMaxY);
    inputState.joyOrigin.x = Math.max(minX, Math.min(maxX, nextOx));
    inputState.joyOrigin.y = Math.max(minY, Math.min(maxY, nextOy));
    dx = e.clientX - inputState.joyOrigin.x;
    dy = e.clientY - inputState.joyOrigin.y;
    len = Math.hypot(dx, dy);
    if (len > JOY_R) {
      dx = (dx / len) * JOY_R;
      dy = (dy / len) * JOY_R;
      len = JOY_R;
    }
  }

  if (inputState.joyRevealed) {
    positionJoystickVisual(inputState.joyOrigin.x, inputState.joyOrigin.y);
    inputState.joyKnob.style.transform = "translate(" + dx + "px," + dy + "px)";
  }

  if (len <= JOY_DEADZONE_PX) {
    inputState.joyVec.x = 0;
    inputState.joyVec.z = 0;
    inputState.joyVec.mag = 0;
    return;
  }
  var mag = Math.min(1, (len - JOY_DEADZONE_PX) / (JOY_R - JOY_DEADZONE_PX));
  inputState.joyVec.x = (dx / len) * mag;
  inputState.joyVec.z = -(dy / len) * mag;
  inputState.joyVec.mag = mag;
}

export function joyReset(e) {
  // A second finger lifting off the stick must not reset
  // (or fade) it while the driving thumb is still down.
  if (e && inputState.joyPointer !== null && e.pointerId !== inputState.joyPointer) return;
  if (inputState.joyRevealTimer !== null) {
    clearTimeout(inputState.joyRevealTimer);
    inputState.joyRevealTimer = null;
  }
  var wasRevealed = inputState.joyRevealed;
  inputState.joyPointer = null;
  inputState.joyOrigin = null;
  inputState.joyRevealed = false;
  inputState.joyVec.x = 0;
  inputState.joyVec.z = 0;
  inputState.joyVec.mag = 0;
  inputState.joyKnob.style.transform = "translate(0px,0px)";
  if (wasRevealed) {
    scheduleJoystickFade(JOY_RELEASE_FADE_MS);
  }
}

export function joyEnd(e, cancelled) {
  // A stick finger can be half of a pair tap; complete
  // that bookkeeping before the stick itself resets.
  var jt = inputState.joyTouches[e.pointerId];
  var wasCandidate = jt ? pairTapFingerUp(e.pointerId, cancelled, jt.maxMove) : false;
  if (!cancelled && runtimeState.started && jt && !wasCandidate &&
      !jt.tapInvalid && jt.maxMove <= JOY_TAP_MAX_MOVE_PX &&
      performance.now() - jt.downT <= JOY_TAP_MAX_MS) {
    noteTap(e.clientX, e.clientY, performance.now());
  }
  delete inputState.joyTouches[e.pointerId];
  joyReset(e);
}

function claimStick(pointerId, x, y) {
  inputState.joyPointer = pointerId;
  inputState.joyOrigin = { x: x, y: y };
  inputState.joyRevealed = false;
  inputState.joyVec.x = 0;
  inputState.joyVec.z = 0;
  inputState.joyVec.mag = 0;
  inputState.joyKnob.style.transform = "translate(0px,0px)";
  if (inputState.joyRevealTimer !== null) {
    clearTimeout(inputState.joyRevealTimer);
    inputState.joyRevealTimer = null;
  }
}

function scheduleReveal(pointerId) {
  inputState.joyRevealTimer = setTimeout(function () {
    inputState.joyRevealTimer = null;
    if (inputState.joyPointer !== pointerId) return;
    if (inputState.pairTapCandidate && inputState.pairTapCandidate.suppressing) return;
    revealJoystick();
  }, JOY_REVEAL_DELAY_MS);
}

// Hand the free stick to a finger already down in the zone
// (see input/touchRecovery.js).
export function adoptStick(pointerId) {
  var jt = inputState.joyTouches[pointerId];
  if (!jt) return;
  claimStick(pointerId, jt.startX, jt.startY);
  scheduleReveal(pointerId);
  joyUpdate({ clientX: jt.x, clientY: jt.y });
}

export function initJoystick() {
  inputState.joystickZone = document.getElementById("joystickZone");
  inputState.joystick = document.getElementById("joystick");
  inputState.joyKnob = document.getElementById("joyKnob");

  function blockNonError(e) {
    var target = e.target;
    var el = target && target.nodeType === 1 ? target : (target && target.parentElement);
    if (el && el.closest && el.closest("#errorBox")) return;
    e.preventDefault();
  }
  document.addEventListener("selectstart", blockNonError);
  document.addEventListener("dragstart", blockNonError);
  document.addEventListener("contextmenu", blockNonError);

  inputState.joystickZone.addEventListener("touchstart", function (e) {
    e.preventDefault();
  }, { passive: false });

  inputState.joystickZone.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    document.body.classList.add("touch");
    runtimeState.lastInputTouch = true;
    inputState.joyTouches[e.pointerId] = {
      x: e.clientX, y: e.clientY,
      startX: e.clientX, startY: e.clientY,
      downT: performance.now(), maxMove: 0,
      tapInvalid: false
    };
    try { inputState.joystickZone.setPointerCapture(e.pointerId); } catch (err) {}
    if (inputState.joyPointer !== null) {
      if (inputState.joyTouches[inputState.joyPointer]) {
        inputState.joyTouches[inputState.joyPointer].tapInvalid = true;
      }
      inputState.joyTouches[e.pointerId].tapInvalid = true;
      // Second finger on the stick: never steals it.
      // With the driving thumb it may form a bridged
      // pair tap (both fingers low-left); a thumb that
      // has been down walking is too staggered, the
      // candidate drops and walking carries on. A third
      // finger beyond a bridged pair breaks that pair.
      if (runtimeState.started && !inputState.pairTapCandidate && !inputState.twoTouch) {
        var both = beginPairTapCandidate(inputState.joyPointer, e.pointerId,
          inputState.joyTouches[inputState.joyPointer], inputState.joyTouches[e.pointerId], true);
        if (!both.valid) dropPairTapCandidate();
      } else if (inputState.pairTapCandidate && inputState.pairTapCandidate.bridged) {
        dropPairTapCandidate();
        inputState.pairTapSeq = null;
      }
      return;
    }
    claimStick(e.pointerId, e.clientX, e.clientY);

    // A stage finger already down plus this stick finger
    // may be a left-side pair tap overlapping the stick.
    // Only a timing-clean pair claims both fingers
    // (walking/look held while it stays clean); a stage
    // finger already dragging look is too travelled, the
    // candidate drops and both controls carry on.
    var stageIds = Object.keys(inputState.touchPointers);
    if (stageIds.length > 0) {
      inputState.joyTouches[e.pointerId].tapInvalid = true;
    }
    if (runtimeState.started && !inputState.pairTapCandidate && !inputState.twoTouch &&
        stageIds.length === 1) {
      var cand = beginPairTapCandidate(e.pointerId, stageIds[0],
        inputState.joyTouches[e.pointerId], inputState.touchPointers[stageIds[0]], true);
      if (cand.valid) {
        if (inputState.tapPointers[stageIds[0]]) {
          inputState.tapPointers[stageIds[0]].invalid = true;
        }
        inputState.lastTap = null;
        return;   // suppressJoy already zeroed the stick and cleared reveal timer
      }
      dropPairTapCandidate();
    }

    scheduleReveal(e.pointerId);
  });

  inputState.joystickZone.addEventListener("pointermove", function (e) {
    var jt = inputState.joyTouches[e.pointerId];
    if (jt) {
      jt.x = e.clientX; jt.y = e.clientY;
      jt.maxMove = Math.max(jt.maxMove,
        Math.hypot(e.clientX - jt.startX, e.clientY - jt.startY));
      if (jt.maxMove > JOY_TAP_MAX_MOVE_PX) jt.tapInvalid = true;
    }
    // Bridged pair tap in progress: walking stays held
    // while the pair is clean and nearly still, then
    // resumes the moment a finger travels — a walking
    // thumb plus look finger starting together loses
    // only the first few px.
    if (inputState.pairTapCandidate && inputState.pairTapCandidate.suppressing &&
        (String(e.pointerId) === inputState.pairTapCandidate.a ||
         String(e.pointerId) === inputState.pairTapCandidate.b)) {
      if (jt && jt.maxMove > 14) {
        endPairTapSuppression(inputState.pairTapCandidate);
      } else {
        suppressJoy();
        return;
      }
    }
    if (e.pointerId === inputState.joyPointer) {
      joyUpdate(e);
    }
  });

  inputState.joystickZone.addEventListener("pointerup", function (e) { joyEnd(e, false); });
  inputState.joystickZone.addEventListener("pointercancel", function (e) { joyEnd(e, true); });
}
