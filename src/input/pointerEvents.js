/**
 * @module input/pointerEvents
 * Stage pointerdown/pointermove/pointerup/pointercancel dispatch bridging
 * desktop click-hold grabbing, touch drag-look, pinch/pocket scrub, and
 * two-finger parallel-drag clutch with mid-touch breakout.
 */

import { PINCH_K } from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { activeHeld, holdForProp } from "../interaction/handHelpers.js";
import { pickProp, releaseGrab, tryGrabAt } from "../interaction/grab.js";
import { orderAt } from "../interaction/orders.js";
import {
  abortPocketScrub,
  abortPocketScrubForHold,
  resetPocketRetrieveState,
  tryPocketRetrieve
} from "../interaction/pocket.js";
import { setHeldDepthTarget } from "../interaction/throw.js";
import { applyClutchDrag, endClutch } from "../interaction/clutch.js";
import { clampPitch, requestLock } from "./mouse.js";
import {
  beginPairTapCandidate,
  classifyTwoTouch,
  dropPairTapCandidate,
  endPairTapSuppression,
  gestureHold,
  inJoystickZone,
  nonZoneTouchIds,
  noteTap,
  pairTapFingerUp,
  rebaseLookTo,
  resumeJoy,
  suppressJoy,
  updateTwoTouchBreakout
} from "./touchGestures.js";

var CLICK_MS = 220;
export function endStagePointer(e, cancelled) {
  var wasMultiTouch = e.pointerType === "touch" &&
    nonZoneTouchIds().length > 1;
  var tap = inputState.tapPointers[e.pointerId];
  if (tap) {
    delete inputState.tapPointers[e.pointerId];
    if (!cancelled && runtimeState.started && !tap.moved && !tap.invalid &&
        performance.now() - tap.t <= 420) {
      noteTap(e.clientX, e.clientY, performance.now());
    }
  }
  // Pair-tap bookkeeping (spatial action), shared
  // with joystick fingers in pairTapFingerUp. Pair
  // fingers' single taps are already invalid, so this
  // can never grab or drop, and look was suspended/
  // rebased throughout, so it cannot jump.
  if (e.pointerType === "touch") {
    var tpUp = inputState.touchPointers[e.pointerId];
    var wasCandidate = pairTapFingerUp(e.pointerId, cancelled,
      tpUp ? tpUp.maxMove : Infinity);
    if (!wasCandidate && tpUp && !tpUp.zone) {
      // A lone stage touch between pair taps (the
      // joystick is a separate element and never counts)
      // breaks the double-tap sequence.
      inputState.pairTapSeq = null;
    }
  }
  delete inputState.touchPointers[e.pointerId];
  if (e.pointerId === inputState.desktopGrabPointer) {
    inputState.desktopGrabPointer = null;
    // Release only the hold this mouse press grabbed;
    // the other hand keeps holding.
    if (inputState.desktopGrabHold &&
        handState.hands[inputState.desktopGrabHold.handSide] === inputState.desktopGrabHold) {
      releaseGrab(false, inputState.desktopGrabHold, true);
    }
    inputState.desktopGrabHold = null;
  }
  // A quick click, not a hold: the desktop's lone tap (after any hold it made has let go).
  if (e.pointerType === "mouse" && inputState.clickAt) {
    // The click that captures the mouse gives no order.
    if (!cancelled && inputState.locked && performance.now() - inputState.clickAt <= CLICK_MS) orderAt(0, 0);
    inputState.clickAt = 0;
  }
  if (inputState.twoTouch && (String(e.pointerId) === inputState.twoTouch.a ||
                   String(e.pointerId) === inputState.twoTouch.b)) {
    // The gesture ends with either finger lifting. If it
    // was a clutch drag, the clutch lets go (rotate into
    // its settle tail); the rebase below hands the
    // remaining finger straight back to look, unmoved.
    if (inputState.twoTouch.mode === "clutch") {
      var endHold = gestureHold(inputState.twoTouch);
      if (endHold) endClutch(endHold);
    }
    // Lifting a finger before a pocket scrub
    // commits undoes the whole thing: the slide
    // settles back into the hand (pocketing) or
    // back into the pocket (retrieving). A scrub
    // that already committed is settling and
    // ignores this.
    abortPocketScrubForHold(gestureHold(inputState.twoTouch),
      performance.now());
    inputState.twoTouch = null;
  }
  if (wasMultiTouch) {
    // Look was suspended; the one finger still down (if
    // exactly one) becomes the look finger, rebased to where
    // it actually is — the camera does not move until that
    // finger does. Its tap stays invalid, so lifting it
    // cannot release the prop. With two or more still down,
    // look stays suspended; with none, there is no look
    // finger until the next touch.
    var remaining = nonZoneTouchIds();
    if (remaining.length === 1) {
      var other = inputState.touchPointers[remaining[0]];
      inputState.lookPointer = Number(remaining[0]);
      inputState.lookLast.x = other.x; inputState.lookLast.y = other.y;
      inputState.downPos.x = other.x; inputState.downPos.y = other.y;
      inputState.dragged = true;
    } else if (remaining.length === 0 &&
               String(inputState.lookPointer) === String(e.pointerId)) {
      inputState.lookPointer = null;
    }
    delete inputState.grabPointerIds[e.pointerId];
    return;
  }
  if (e.pointerId !== inputState.lookPointer) return;
  inputState.lookPointer = null;
  var wasGrab = !!inputState.grabPointerIds[e.pointerId];
  delete inputState.grabPointerIds[e.pointerId];
  if (!cancelled && !inputState.dragged && !wasGrab &&
      e.pointerType === "mouse" && runtimeState.started) requestLock();
}

export function initPointerEvents() {
  sceneState.stage.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "touch") {
      document.body.classList.add("touch");
      runtimeState.lastInputTouch = true;
      inputState.tapPointers[e.pointerId] = { t: performance.now(), x: e.clientX, y: e.clientY, moved: false, invalid: false };
      inputState.touchPointers[e.pointerId] = {
        x: e.clientX, y: e.clientY,
        startX: e.clientX, startY: e.clientY,
        downT: performance.now(), maxMove: 0,
        zone: inJoystickZone(e.clientX, e.clientY)
      };
      try { sceneState.stage.setPointerCapture(e.pointerId); } catch (err) {}
      var ids = Object.keys(inputState.touchPointers);
      // An extra finger beyond a bridged (joystick) pair
      // breaks it and any half-finished sequence, and
      // walk/look resume immediately.
      if (inputState.pairTapCandidate && inputState.pairTapCandidate.bridged &&
          String(e.pointerId) !== inputState.pairTapCandidate.a &&
          String(e.pointerId) !== inputState.pairTapCandidate.b) {
        dropPairTapCandidate();
        inputState.pairTapSeq = null;
      }
      if (ids.length > 2) {
        // A third finger is never a pair tap, and breaks
        // any half-finished mode-cycle sequence.
        dropPairTapCandidate();
        inputState.pairTapSeq = null;
      }
      if (ids.length > 1) {
        // Concurrent stage touches are a gesture, never taps:
        // they cannot grab, and above all cannot release.
        ids.forEach(function (id) {
          if (inputState.tapPointers[id]) inputState.tapPointers[id].invalid = true;
        });
        inputState.lastTap = null;
        // The two-touch gesture forms with exactly two
        // touches, neither in the joystick zone — holding
        // or not, so the pair double-tap can switch hands
        // or cycle either item. It binds to the active
        // hand's hold (possibly none) and starts undecided:
        // pinch or clutch is read from the motion
        // (classifyTwoTouch). A third finger never joins;
        // look stays suspended until one finger remains,
        // then resumes rebased. If a finger lands in the
        // joystick zone there is no pinch/clutch,
        // but the pair can still count as a pair tap
        // (bridged candidate, look held only while clean).
        if (runtimeState.started && !inputState.twoTouch && ids.length === 2) {
          var pa = inputState.touchPointers[ids[0]], pb = inputState.touchPointers[ids[1]];
          if (!pa.zone && !pb.zone) {
            var now = performance.now();
            var startDist = Math.hypot(pa.x - pb.x, pa.y - pb.y);
            var startMidX = (pa.x + pb.x) / 2;
            var startMidY = (pa.y + pb.y) / 2;
            var initSample = {
              t: now,
              ax: pa.x, ay: pa.y,
              bx: pb.x, by: pb.y,
              dist: startDist,
              midX: startMidX, midY: startMidY
            };
            inputState.twoTouch = {
              a: ids[0], b: ids[1],
              startA: { x: pa.x, y: pa.y },
              startB: { x: pb.x, y: pb.y },
              startMid: { x: startMidX, y: startMidY },
              lastMid: { x: startMidX, y: startMidY },
              startDist: startDist, lastDist: startDist,
              mode: null, hasClassified: false,
              holdRef: activeHeld(),
              // Retrieval arms only when the gesture
              // starts with the active hand empty and
              // its pocket full: a gesture that
              // pockets mid-way can never run on into
              // pulling the thing straight back out.
              // If the active hand is holding, the
              // pinch binds to that held thing instead
              // and never reaches into a pocket.
              retrievalArmed: !activeHeld() &&
                !!handState.pockets[handState.activeHand],
              retrieval: { travel: 0, lastT: 0 },
              formedT: now,
              stillAnchor: initSample,
              motionWindow: [initSample],
              samples: [{ t: now, dist: startDist }]
            };
            inputState.dragged = true;   // look resumes rebased, never jumps
            beginPairTapCandidate(ids[0], ids[1], pa, pb, false);
          } else {
            beginPairTapCandidate(ids[0], ids[1], pa, pb, true);
          }
        }
      } else if (runtimeState.started && inputState.joyPointer !== null &&
                 !inputState.pairTapCandidate && !inputState.twoTouch) {
        // One stage finger plus the stick finger: a
        // left-side pair tap overlapping the joystick.
        // Only a timing-clean pair claims the stage
        // finger — a thumb already down walking is too
        // staggered, the candidate is dropped and the
        // stage finger keeps its ordinary tap/look, so
        // double-tap grab while walking still works.
        var jt = inputState.joyTouches[inputState.joyPointer];
        if (jt) {
          var bridged = beginPairTapCandidate(inputState.joyPointer,
            e.pointerId, jt, inputState.touchPointers[e.pointerId], true);
          if (bridged.valid) {
            jt.tapInvalid = true;
            inputState.tapPointers[e.pointerId].invalid = true;
            inputState.lastTap = null;
          } else {
            dropPairTapCandidate();
          }
        }
      }
    } else if (e.pointerType === "mouse") {
      runtimeState.lastInputTouch = false;
    }
    if (!runtimeState.started) return;
    // Desktop hold-to-grab, centred thing, with the free
    // hand (Q/E's selection preferred). Works pointer-
    // locked (mouse look carries the hand) and unlocked
    // (drag-look below carries it the same way). A press
    // centred on a held item releases it instead,
    // mirroring the phone's double-tap-the-item; both
    // hands full and centred elsewhere, it does nothing.
    // The crate and hatch each take both hands for the
    // press (either hand busy, the press does nothing),
    // and releasing the button lets both hands go.
    if (e.pointerType === "mouse" && e.button === 0) {
      inputState.clickAt = performance.now();
      var centrePick = pickProp(0, 0);
      var centreHold = centrePick ?
        holdForProp(centrePick.prop) : null;
      if (centreHold && centreHold.mode === "desktop") {
        releaseGrab(false, centreHold, true);
        inputState.grabPointerIds[e.pointerId] = true;
        inputState.clickAt = 0;
      } else if (!centreHold &&
          tryGrabAt(0, 0, "desktop", false)) {
        inputState.desktopGrabPointer = e.pointerId;
        inputState.desktopGrabHold = activeHeld();
        inputState.grabPointerIds[e.pointerId] = true;
      }
    }
    if (inputState.locked) return;
    if (inputState.lookPointer !== null && e.pointerId !== inputState.lookPointer) return;
    inputState.lookPointer = e.pointerId;
    inputState.lookLast.x = e.clientX; inputState.lookLast.y = e.clientY;
    inputState.downPos.x = e.clientX; inputState.downPos.y = e.clientY;
    inputState.dragged = false;
    try { sceneState.stage.setPointerCapture(e.pointerId); } catch (err) {}
  });
  sceneState.stage.addEventListener("pointermove", function (e) {
    var tap = inputState.tapPointers[e.pointerId];
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 18) tap.moved = true;
    var tp = inputState.touchPointers[e.pointerId];
    if (tp) {
      tp.x = e.clientX; tp.y = e.clientY;
      tp.maxMove = Math.max(tp.maxMove,
        Math.hypot(e.clientX - tp.startX, e.clientY - tp.startY));
    }
    if (inputState.twoTouch) {
      // Look is suspended for the whole gesture, undecided
      // included. Only the two gesture fingers act, and only
      // in the locked mode; any other touch is inert. If the
      // grip breaks or the throw fires mid-gesture it still
      // runs out quietly until a finger lifts — no look jump
      // either way.
      var g = inputState.twoTouch;
      if (String(e.pointerId) === g.a || String(e.pointerId) === g.b) {
        var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
        if (pa && pb) {
          var nowMove = performance.now();
          if (updateTwoTouchBreakout(nowMove)) return;
          if (g.mode === "pinch") {
            var dist = Math.hypot(pa.x - pb.x, pa.y - pb.y);
            var delta = dist - g.lastDist;
            g.lastDist = dist;
            var moveHold = gestureHold(g);
            if (!moveHold && g.retrievalArmed && delta !== 0) {
              // Just a pinch, with the active hand
              // empty, starts pulling the pocketed
              // thing out into it, in proportion to
              // the pinch. The gesture then binds to
              // the new hold and the depth funnel
              // drives the scrub: keep pinching to
              // land it, spread to slide it back in,
              // lift to undo it (the pocket guards
              // stop the tail re-pocketing it).
              var retrieved = tryPocketRetrieve(
                delta * PINCH_K, "touch",
                nowMove, g.retrieval);
              if (retrieved) {
                g.holdRef = retrieved;
                g.retrievalArmed = false;
              }
            } else if (moveHold && moveHold.mode === "touch" && delta !== 0) {
              // Spread (delta > 0) pulls toward the player,
              // pinch pushes away. lastDist updates even at
              // the clamp, so reversing responds immediately.
              // The funnel may auto-throw on a pull-push
              // sequence; after that the bound hold is gone
              // and this pinch runs out quietly until a
              // finger lifts — the other hand never feels it.
              setHeldDepthTarget(
                moveHold.depthTarget - delta * PINCH_K,
                "pinch", nowMove, moveHold);
            }
          } else if (g.mode === "clutch") {
            // Symmetric two-finger parallel drag: both
            // fingers drive the midpoint together in the
            // current mode (no twist roll, no throw feed).
            var midX = (pa.x + pb.x) / 2;
            var midY = (pa.y + pb.y) / 2;
            var dx = midX - g.lastMid.x;
            var dy = midY - g.lastMid.y;
            g.lastMid.x = midX;
            g.lastMid.y = midY;
            var dragHold = gestureHold(g);
            if (dragHold && dragHold.mode === "touch" && (dx !== 0 || dy !== 0)) {
              applyClutchDrag(dx, dy, "touch", dragHold);
            }
          } else {
            // Undecided: buffer the distance, then let the
            // motion classify. Nothing has moved yet.
            var distNow = Math.hypot(pa.x - pb.x, pa.y - pb.y);
            var lastSample = g.samples[g.samples.length - 1];
            if (!lastSample || Math.abs(distNow - lastSample.dist) > 0.5) {
              g.samples.push({ t: nowMove, dist: distNow });
              if (g.samples.length > 240) g.samples.shift();
            }
            classifyTwoTouch(nowMove);
          }
        }
      }
      return;
    }
    // Bridged pair tap (joystick/zone finger involved):
    // look is held only while the pair is clean and
    // nearly still. Travelling past a few px — a look
    // drag starting alongside a fresh walking thumb —
    // resumes look rebased (and walking) at once; the
    // pair itself can still count as a tap up to
    // PAIR_TAP_MOVE_PX, at the price of a degree or two
    // of look if it does.
    if (inputState.pairTapCandidate && inputState.pairTapCandidate.suppressing &&
        (String(e.pointerId) === inputState.pairTapCandidate.a ||
         String(e.pointerId) === inputState.pairTapCandidate.b)) {
      if (tp && tp.maxMove > 14) {
        endPairTapSuppression(inputState.pairTapCandidate);
      } else {
        return;
      }
    }
    // Two non-joystick fingers down with empty hands is a
    // pinch that does nothing — including not looking around.
    if (e.pointerType === "touch" && nonZoneTouchIds().length > 1) return;
    if (e.pointerId !== inputState.lookPointer || !runtimeState.started || inputState.locked) return;
    if (Math.hypot(e.clientX - inputState.downPos.x, e.clientY - inputState.downPos.y) > 6) inputState.dragged = true;
    // Desktop R clutch, unlocked drag flavour: the same drag
    // acts on the prop in the current mode instead of the
    // camera. lookLast tracks through it, so releasing R
    // resumes look with no jump.
    var dragMouseHold = activeHeld();
    if (e.pointerType === "mouse" && dragMouseHold &&
        dragMouseHold.mode === "desktop" &&
        dragMouseHold.clutchEngaged) {
      applyClutchDrag(e.clientX - inputState.lookLast.x,
        e.clientY - inputState.lookLast.y, "desktop", dragMouseHold);
      inputState.lookLast.x = e.clientX; inputState.lookLast.y = e.clientY;
      return;
    }
    var sens = e.pointerType === "touch" ? 0.0042 : 0.0034;
    // One-finger drag always looks, hatch in hand or not.
    player.yaw -= (e.clientX - inputState.lookLast.x) * sens;
    player.pitch -= (e.clientY - inputState.lookLast.y) * sens;
    clampPitch();
    inputState.lookLast.x = e.clientX; inputState.lookLast.y = e.clientY;
  });

  sceneState.stage.addEventListener("pointerup", function (e) { endStagePointer(e, false); });
  sceneState.stage.addEventListener("pointercancel", function (e) { endStagePointer(e, true); });
}
