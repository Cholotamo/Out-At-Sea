/**
 * @module input/joystick
 * Virtual left-thumb movement joystick with idle fade, pointer capture, and
 * hand-off into the two-finger pair-tap recogniser.
 */

import { JOY_IDLE_MS, JOY_R } from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import {
  beginPairTapCandidate,
  dropPairTapCandidate,
  endPairTapSuppression,
  pairTapFingerUp,
  suppressJoy
} from "./touchGestures.js";

export function showJoystick() {
  if (inputState.joyFadeTimer !== null) {
    clearTimeout(inputState.joyFadeTimer);
    inputState.joyFadeTimer = null;
  }
  inputState.joystick.classList.add("joy-visible");
}
export function scheduleJoystickFade() {
  if (inputState.joyFadeTimer !== null) clearTimeout(inputState.joyFadeTimer);
  inputState.joyFadeTimer = setTimeout(function () {
    inputState.joyFadeTimer = null;
    if (inputState.joyPointer === null) {
      inputState.joystick.classList.remove("joy-visible");
    }
  }, JOY_IDLE_MS);
}

export function joyUpdate(e) {
  var r = inputState.joystick.getBoundingClientRect();
  var dx = e.clientX - (r.left + r.width / 2);
  var dy = e.clientY - (r.top + r.height / 2);
  var len = Math.hypot(dx, dy);
  if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; len = JOY_R; }
  inputState.joyKnob.style.transform = "translate(" + dx + "px," + dy + "px)";
  var mag = len / JOY_R;
  if (mag < 0.12) { inputState.joyVec.x = 0; inputState.joyVec.z = 0; inputState.joyVec.mag = 0; return; }
  inputState.joyVec.x = dx / JOY_R;
  inputState.joyVec.z = -dy / JOY_R;
  inputState.joyVec.mag = mag;
}
export function joyReset(e) {
  // A second finger lifting off the stick must not reset
  // (or fade) it while the driving thumb is still down.
  if (e && inputState.joyPointer !== null && e.pointerId !== inputState.joyPointer) return;
  inputState.joyPointer = null;
  inputState.joyVec.x = 0; inputState.joyVec.z = 0; inputState.joyVec.mag = 0;
  inputState.joyKnob.style.transform = "translate(0px,0px)";
  scheduleJoystickFade();   // linger a beat, then fade out
}
export function joyEnd(e, cancelled) {
  // A stick finger can be half of a pair tap; complete
  // that bookkeeping before the stick itself resets.
  var jt = inputState.joyTouches[e.pointerId];
  if (jt) pairTapFingerUp(e.pointerId, cancelled, jt.maxMove);
  delete inputState.joyTouches[e.pointerId];
  joyReset(e);
}

export function initJoystick() {
  inputState.joystick = document.getElementById("joystick");
  inputState.joyKnob = document.getElementById("joyKnob");
  inputState.joystick.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    document.body.classList.add("touch");
    runtimeState.lastInputTouch = true;
    showJoystick();   // back instantly, even from invisible
    inputState.joyTouches[e.pointerId] = {
      x: e.clientX, y: e.clientY,
      startX: e.clientX, startY: e.clientY,
      downT: performance.now(), maxMove: 0
    };
    try { inputState.joystick.setPointerCapture(e.pointerId); } catch (err) {}
    if (inputState.joyPointer !== null) {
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
    inputState.joyPointer = e.pointerId;
    // A stage finger already down plus this stick finger
    // may be a left-side pair tap overlapping the stick.
    // Only a timing-clean pair claims both fingers
    // (walking/look held while it stays clean); a stage
    // finger already dragging look is too travelled, the
    // candidate drops and both controls carry on.
    var stageIds = Object.keys(inputState.touchPointers);
    if (runtimeState.started && !inputState.pairTapCandidate && !inputState.twoTouch &&
        stageIds.length === 1) {
      var cand = beginPairTapCandidate(e.pointerId, stageIds[0],
        inputState.joyTouches[e.pointerId], inputState.touchPointers[stageIds[0]], true);
      if (cand.valid) {
        if (inputState.tapPointers[stageIds[0]]) {
          inputState.tapPointers[stageIds[0]].invalid = true;
        }
        inputState.lastTap = null;
        return;   // suppressJoy already zeroed the stick
      }
      dropPairTapCandidate();
    }
    joyUpdate(e);
  });
  inputState.joystick.addEventListener("pointermove", function (e) {
    var jt = inputState.joyTouches[e.pointerId];
    if (jt) {
      jt.x = e.clientX; jt.y = e.clientY;
      jt.maxMove = Math.max(jt.maxMove,
        Math.hypot(e.clientX - jt.startX, e.clientY - jt.startY));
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
      showJoystick();
      joyUpdate(e);
    }
  });
  inputState.joystick.addEventListener("pointerup", function (e) { joyEnd(e, false); });
  inputState.joystick.addEventListener("pointercancel", function (e) { joyEnd(e, true); });
}
