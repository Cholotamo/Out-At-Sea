/**
 * @module input/touchGestures
 * Multi-touch gesture recogniser: joystick-zone checks, pair double-tap
 * detection (hand switch/pass and mode cycle), single double-tap grab/release,
 * and pinch/spread vs parallel-drag clutch classification with mid-touch
 * pause and strong-motion breakout.
 */

import {
  PAIR_DOUBLE_GAP_MS,
  PAIR_TAP_LAND_MS,
  PAIR_TAP_LIFT_MS,
  PAIR_TAP_MAX_MS,
  PAIR_TAP_MOVE_PX,
  PINCH_K,
  TWO_TOUCH_BREAKOUT_CLUTCH_MIN_COS,
  TWO_TOUCH_BREAKOUT_CLUTCH_PX,
  TWO_TOUCH_BREAKOUT_MIN_FINGER_PX,
  TWO_TOUCH_BREAKOUT_PINCH_PX,
  TWO_TOUCH_BREAKOUT_WINDOW_MS,
  TWO_TOUCH_CLUTCH_MIN_COS,
  TWO_TOUCH_CLUTCH_MIN_FINGER_PX,
  TWO_TOUCH_CLUTCH_PX,
  TWO_TOUCH_PAUSE_JITTER_PX,
  TWO_TOUCH_PAUSE_MS,
  TWO_TOUCH_PINCH_PX,
  TWO_TOUCH_RECLASSIFY_CLUTCH_PX,
  TWO_TOUCH_RECLASSIFY_MIN_FINGER_PX,
  TWO_TOUCH_RECLASSIFY_PINCH_PX
} from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import {
  activeHeld,
  handSideForTapX,
  holdForProp,
  holdList,
  pocketAnimatingHold,
  setActiveHand
} from "../interaction/handHelpers.js";
import { grabProp, itemFirst, pickAtTap, releaseGrab, tryGrabAt } from "../interaction/grab.js";
import { orderAt } from "../interaction/orders.js";
import { usableAt, useHeld } from "../interaction/use.js";
import { isPocketInAbortSettle, tryPocketRetrieve } from "../interaction/pocket.js";
import { setHeldDepthTarget } from "../interaction/throw.js";
import {
  applyClutchDrag,
  beginClutch,
  cycleClutchMode,
  endClutch
} from "../interaction/clutch.js";
import { joyReset, joyUpdate } from "./joystick.js";

export function inJoystickZone(x, y) {
  var el = inputState.joystickZone ||
    document.getElementById("joystickZone") ||
    document.getElementById("joystick");
  if (!el) return false;
  var r = el.getBoundingClientRect();
  if (!r || (r.width === 0 && r.height === 0)) return false;
  var m = 0;   // exact #joystickZone bounds (no dead halo on #stage)
  return x >= r.left - m && x <= r.right + m &&
         y >= r.top - m && y <= r.bottom + m;
}
export function nonZoneTouchIds() {
  return Object.keys(inputState.touchPointers).filter(function (id) {
    return !inputState.touchPointers[id].zone;
  });
}
/** A gesture of two stage fingers, undecided yet. `hold`: what the active hand holds, or null. */
export function newTwoTouch(a, b, hold) {
  var pa = inputState.touchPointers[a], pb = inputState.touchPointers[b];
  var sample = makeMotionSample(pa, pb, performance.now());
  return {
    a: a, b: b,
    startA: { x: pa.x, y: pa.y },
    startB: { x: pb.x, y: pb.y },
    startMid: { x: sample.midX, y: sample.midY },
    lastMid: { x: sample.midX, y: sample.midY },
    startDist: sample.dist, lastDist: sample.dist,
    mode: null, hasClassified: false,
    holdRef: hold,
    // Retrieval arms only when the gesture
    // starts with the active hand empty and
    // its pocket full: a gesture that
    // pockets mid-way can never run on into
    // pulling the thing straight back out.
    // If the active hand is holding, the
    // pinch binds to that held thing instead
    // and never reaches into a pocket.
    retrievalArmed: !hold && !!handState.pockets[handState.activeHand],
    retrieval: { travel: 0, lastT: 0 },
    formedT: sample.t,
    stillAnchor: sample,
    motionWindow: [sample],
    samples: [{ t: sample.t, dist: sample.dist }]
  };
}
/* Pair-tap candidate lifecycle, shared by the three
   ways a pair can form: both fingers on the stage
   (the usual case, twoTouch suspends look), one
   finger on/near the joystick and one on the stage,
   or both on the stick — a left-side switch tap
   naturally overlaps the stick, and excluding it made
   that side's gesture silently do nothing. Bridged
   pairs (any joystick involvement) form no twoTouch
   gesture, so pinch/clutch are unaffected; instead
   walking and look are held only while the pair stays
   tap-clean and nearly still (suppressing), then
   resume rebased the moment it travels, expires or
   a finger lifts — walk-and-look starting together
   loses at most the first few px, never a jump. */
export function suppressJoy() {
  if (inputState.joyRevealTimer !== null) {
    clearTimeout(inputState.joyRevealTimer);
    inputState.joyRevealTimer = null;
  }
  if (typeof inputState.joyVec !== "undefined") {
    inputState.joyVec.x = 0; inputState.joyVec.z = 0; inputState.joyVec.mag = 0;
  }
  var knob = document.getElementById("joyKnob");
  if (knob) knob.style.transform = "translate(0px,0px)";
}
export function resumeJoy() {
  if (inputState.joyPointer === null) return;
  var jt = inputState.joyTouches[inputState.joyPointer];
  if (jt && typeof joyUpdate === "function") {
    joyUpdate({ clientX: jt.x, clientY: jt.y });
  }
}
export function rebaseLookTo(id) {
  var tp = inputState.touchPointers[id];
  if (!tp) return;
  inputState.lookPointer = Number(id);
  inputState.lookLast.x = tp.x; inputState.lookLast.y = tp.y;
  inputState.downPos.x = tp.x; inputState.downPos.y = tp.y;
  inputState.dragged = true;   // resumed drags never count as taps
}
export function endPairTapSuppression(cand) {
  if (!cand || !cand.suppressing) return;
  cand.suppressing = false;
  resumeJoy();
  // Hand look back to a candidate finger still down
  // on the stage, rebased to where it actually is.
  if (!cand.up[cand.a] && inputState.touchPointers[cand.a]) rebaseLookTo(cand.a);
  else if (!cand.up[cand.b] && inputState.touchPointers[cand.b]) rebaseLookTo(cand.b);
}
export function dropPairTapCandidate() {
  var cand = inputState.pairTapCandidate;
  inputState.pairTapCandidate = null;
  endPairTapSuppression(cand);
}
// aPt/bPt: {x, y, downT, maxMove} for each finger.
export function beginPairTapCandidate(aId, bId, aPt, bPt, bridged) {
  // A pair still awaiting its second lift overlaps
  // this one, so it was never clean — drop any
  // sequence it belonged to and end its suppression.
  if (inputState.pairTapCandidate) {
    inputState.pairTapSeq = null;
    endPairTapSuppression(inputState.pairTapCandidate);
  }
  var firstDownT = Math.min(aPt.downT, bPt.downT);
  var cand = {
    a: String(aId), b: String(bId), heldRef: activeHeld(),
    firstDownT: firstDownT,
    midX: (aPt.x + bPt.x) / 2,
    midY: (aPt.y + bPt.y) / 2,
    valid: Math.abs(aPt.downT - bPt.downT) <= PAIR_TAP_LAND_MS &&
           aPt.maxMove <= PAIR_TAP_MOVE_PX &&
           bPt.maxMove <= PAIR_TAP_MOVE_PX,
    bridged: !!bridged, suppressing: false, up: {}
  };
  cand.suppressing = cand.bridged && cand.valid;
  inputState.pairTapCandidate = cand;
  if (cand.suppressing) {
    suppressJoy();
    // Held past tap length with no motion to expire
    // it: stop holding walk/look hostage.
    var wait = PAIR_TAP_MAX_MS -
      (performance.now() - firstDownT) + 60;
    setTimeout(function () {
      if (inputState.pairTapCandidate === cand &&
          !(cand.up[cand.a] && cand.up[cand.b])) {
        cand.valid = false;
        endPairTapSuppression(cand);
      }
    }, Math.max(60, wait));
  }
  return cand;
}
// One candidate finger lifted. Returns true if the
// finger belonged to the candidate. A pair counts
// only if it never classified as pinch/clutch, both
// fingers stayed within tap travel, landed/lifted
// within stagger and lifted promptly, with the same
// active hold throughout. Two clean pair taps in
// quick succession act where they landed; anything
// dirty breaks the sequence.
export function pairTapFingerUp(id, cancelled, maxMove) {
  var cand = inputState.pairTapCandidate;
  id = String(id);
  if (!cand || (id !== cand.a && id !== cand.b)) return false;
  if (cancelled || maxMove > PAIR_TAP_MOVE_PX ||
      (inputState.twoTouch && (inputState.twoTouch.mode || inputState.twoTouch.hasClassified)) ||
      activeHeld() !== cand.heldRef) {
    cand.valid = false;
  }
  cand.up[id] = performance.now();
  if (!(cand.up[cand.a] && cand.up[cand.b])) {
    // First finger up: walk/look resume now, the
    // pair can still complete cleanly on the second.
    endPairTapSuppression(cand);
    return true;
  }
  var endT = Math.max(cand.up[cand.a], cand.up[cand.b]);
  var clean = cand.valid && runtimeState.started &&
    endT - cand.firstDownT <= PAIR_TAP_MAX_MS &&
    Math.abs(cand.up[cand.a] - cand.up[cand.b]) <= PAIR_TAP_LIFT_MS;
  inputState.pairTapCandidate = null;
  endPairTapSuppression(cand);
  if (clean && inputState.pairTapSeq &&
      inputState.pairTapSeq.heldRef === activeHeld() &&
      cand.firstDownT >= inputState.pairTapSeq.endT &&
      cand.firstDownT - inputState.pairTapSeq.endT <= PAIR_DOUBLE_GAP_MS) {
    // Spatial rule reads where the pair taps landed
    // (averaged): on a held thing cycles its mode,
    // empty side switches/selects that hand.
    var actX = (inputState.pairTapSeq.midX + cand.midX) / 2;
    var actY = (inputState.pairTapSeq.midY + cand.midY) / 2;
    inputState.pairTapSeq = null;
    pairDoubleTapAction(actX, actY);
  } else {
    inputState.pairTapSeq = clean ? { heldRef: activeHeld(), endT: endT,
      midX: cand.midX, midY: cand.midY } : null;
  }
  return true;
}
export function handleDoubleTap(x, y) {
  var ndcX = (x / window.innerWidth) * 2 - 1;
  var ndcY = -(y / window.innerHeight) * 2 + 1;
  var found = pickAtTap(ndcX, ndcY);
  if (found) {
    found.pick = itemFirst(found.pick, ndcX, ndcY, "touch");
    var hold = holdForProp(found.pick.prop);
    if (hold) {
      if (hold.mode !== "touch") return;
      // Double-tap a held item itself: release it,
      // velocity preserved. One item in one hand
      // frees that hand only; a two-handed item
      // (crate or hatch) releases from both hands
      // together.
      releaseGrab(false, hold, true);
      return;
    }
    // Another object: grab it with the free hand at
    // the exact tapped point. Both hands full, this
    // does nothing — no stealing the nearer hand.
    if (performance.now() < handState.grabCooldownUntil) return;
    var preferred = handState.activeHand;
    var side = handSideForTapX(x);
    if (side !== 0) preferred = side;
    grabProp(found.pick, "touch", preferred);
    return;
  }
  // Empty space: the oblong reach may still find the
  // thing in front for a free hand (tap side chooses
  // when both are free). It never releases: releasing
  // means tapping the held item itself, above.
  tryGrabAt(ndcX, ndcY, "touch", true, x);
}
/* Spatial two-finger double-tap: tap a held thing
   itself and it is about the thing — cycle its rotate /
   window / table mode and make its hand active. Tap
   anywhere else on a side and it is about your hand —
   switch to that hand (passing a held item across if
   it is empty — or, toward a full pocket, selecting
   first and passing on a second switch — selecting
   it if both are full). Only a
   held thing counts as "on the thing": an unheld
   prop, hatch or door under the tap midpoint is
   empty space for this gesture, not a dead zone —
   on a small deck the midpoint of an honest empty-
   side tap often crosses one. A small forgiving ring
   around the tap counts as on the held thing, so a
   fingertip's width off its edge still cycles it. */
export function pairDoubleTapAction(midX, midY) {
  var ndcX = (midX / window.innerWidth) * 2 - 1;
  var ndcY = -(midY / window.innerHeight) * 2 + 1;
  var found = pickAtTap(ndcX, ndcY, 28);
  if (found) {
    var hold = holdForProp(found.pick.prop);
    if (hold) {
      setActiveHand(hold.handSide);
      cycleClutchMode(hold);
      return;
    }
  }
  setActiveHand(midX < window.innerWidth / 2 ? -1 : 1);
}
var DOUBLE_TAP_MS = 480;
var USE_WAIT_MS = 300;   // on something a lone tap uses: less waiting for a second one
function loneTap(tap) {
  inputState.lastTap = null;
  orderAt((tap.x / window.innerWidth) * 2 - 1, -(tap.y / window.innerHeight) * 2 + 1);
}
export function noteTap(x, y, now) {
  if (inputState.lastTap && now - inputState.lastTap.t <= DOUBLE_TAP_MS &&
      Math.hypot(x - inputState.lastTap.x, y - inputState.lastTap.y) <= 85) {
    inputState.lastTap.doubled = true;
    inputState.lastTap = null;
    handleDoubleTap(x, y);
  } else {
    var tap = inputState.lastTap = { t: now, x: x, y: y };
    var used = usableAt((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    if (used) {
      // Only a second tap on it takes it back, not what the fingers go on to do.
      setTimeout(function () {
        if (tap.doubled) return;
        if (inputState.lastTap === tap) inputState.lastTap = null;
        useHeld(used);
      }, USE_WAIT_MS);
      return;
    }
    // Told apart from a double tap by waiting for the second one that does not come.
    setTimeout(function () { if (inputState.lastTap === tap) loneTap(tap); }, DOUBLE_TAP_MS + 10);
  }
}
/* Two-touch classification:
   - Pinch/spread: inter-finger distance clearly changes
     (symmetric spread/pinch, or one finger anchored while
     the other moves along the inter-finger axis).
   - Clutch drag: BOTH fingers travel together in roughly
     the same direction (parallel midpoint drag). One finger
     planted while the other moves sideways, or twisting in
     place, stays undecided.
   There is no time grace gate — classification is purely
   distance-based so drags and pinches feel immediate. Once
   classified, the mode locks until a finger lifts, a brief
   pause re-opens classification, or a strong opposing
   motion within the rolling window breaks out. Active
   pocket scrubs suppress all pause-reopen and breakout. */
// The hold a two-touch gesture is bound to, if it is
// still in that hand. Throwing or grip-breaking it
// mid-gesture leaves the gesture inert — it can never
// wander onto the other hand's item.
export function gestureHold(g) {
  var hold = g && g.holdRef;
  return hold && handState.hands[hold.handSide] === hold ? hold : null;
}
function reanchorThrowSamples(hold, src, now) {
  if (!hold) return;
  hold.depthSamples = [{ t: now, d: hold.depthTarget, src: src }];
}
function makeMotionSample(pa, pb, now) {
  return {
    t: now,
    ax: pa.x, ay: pa.y,
    bx: pb.x, by: pb.y,
    dist: Math.hypot(pa.x - pb.x, pa.y - pb.y),
    midX: (pa.x + pb.x) / 2,
    midY: (pa.y + pb.y) / 2
  };
}
export function enterPinchGesture(replayBuffered, now) {
  var g = inputState.twoTouch;
  if (!g) return;
  var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
  if (!pa || !pb) return;
  now = now != null ? now : performance.now();
  var sample = makeMotionSample(pa, pb, now);
  g.mode = "pinch";
  g.hasClassified = true;
  g.lastDist = sample.dist;
  g.lastMid = { x: sample.midX, y: sample.midY };
  g.stillAnchor = sample;
  g.motionWindow = [sample];
  // Replay buffered distance samples on initial or
  // post-pause classification so depth and the pull-push
  // throw detector see the whole gesture. Live breakout
  // from clutch skips replay so no pre-breakout drift leaks.
  if (replayBuffered !== false) {
    for (var i = 1; i < g.samples.length; i++) {
      var delta = g.samples[i].dist - g.samples[i - 1].dist;
      if (delta === 0) continue;
      var pinchHold = gestureHold(g);
      if (!pinchHold && g.retrievalArmed) {
        // Empty active hand, pocket full: the
        // buffered pinch starts the pull-out scrub
        // (any buffered spread earns no debt); the
        // rest of the replay then drives the scrub
        // through the depth funnel on the new hold,
        // spread unwinding it back into the pocket.
        var got = tryPocketRetrieve(delta * PINCH_K,
          "touch", g.samples[i].t, g.retrieval);
        if (got) {
          g.holdRef = got;
          g.retrievalArmed = false;
        }
        continue;
      }
      if (!pinchHold || pinchHold.mode !== "touch") break;
      setHeldDepthTarget(pinchHold.depthTarget - delta * PINCH_K,
        "pinch", g.samples[i].t, pinchHold);
    }
  }
  g.samples = [];
}
export function enterClutchGesture(applyInitialDx, applyInitialDy, now) {
  var g = inputState.twoTouch;
  if (!g) return;
  var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
  if (!pa || !pb) return;
  now = now != null ? now : performance.now();
  var sample = makeMotionSample(pa, pb, now);
  g.mode = "clutch";
  g.hasClassified = true;
  g.lastMid = { x: sample.midX, y: sample.midY };
  g.lastDist = sample.dist;
  g.stillAnchor = sample;
  g.motionWindow = [sample];
  g.samples = [];
  // Re-anchor throw history whenever entering clutch so
  // pre-clutch pulls never combine with post-clutch pinches.
  // Initial/post-pause entry applies the buffered midpoint
  // travel; live breakout from pinch passes (0, 0) to avoid
  // a sudden jump.
  var clutchHold = gestureHold(g);
  if (clutchHold && clutchHold.mode === "touch") {
    reanchorThrowSamples(clutchHold, "clutch", now);
    beginClutch(clutchHold);
    if (applyInitialDx || applyInitialDy) {
      applyClutchDrag(applyInitialDx, applyInitialDy, "touch", clutchHold);
    }
  }
}
function reopenTwoTouch(g, anchor, pa, pb, now) {
  if (g.mode === "clutch") {
    var endHold = gestureHold(g);
    if (endHold) {
      endClutch(endHold);
      reanchorThrowSamples(endHold, "clutch", now);
    }
  }
  g.mode = null;
  g.startA = { x: anchor.ax, y: anchor.ay };
  g.startB = { x: anchor.bx, y: anchor.by };
  g.startMid = { x: anchor.midX, y: anchor.midY };
  g.startDist = anchor.dist;
  var current = makeMotionSample(pa, pb, now);
  g.lastMid = { x: current.midX, y: current.midY };
  g.lastDist = current.dist;
  g.stillAnchor = current;
  g.motionWindow = [current];
  g.samples = [{ t: anchor.t, dist: anchor.dist }];
  if (Math.abs(current.dist - anchor.dist) > 0.5) {
    g.samples.push({ t: now, dist: current.dist });
  }
}
export function classifyTwoTouch(now) {
  var g = inputState.twoTouch;
  if (!g || g.mode) return;
  var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
  if (!pa || !pb) return;
  now = now != null ? now : performance.now();
  var vax = pa.x - g.startA.x, vay = pa.y - g.startA.y;
  var vbx = pb.x - g.startB.x, vby = pb.y - g.startB.y;
  var dA = Math.hypot(vax, vay), dB = Math.hypot(vbx, vby);
  var midX = (pa.x + pb.x) / 2, midY = (pa.y + pb.y) / 2;
  var midDx = midX - g.startMid.x, midDy = midY - g.startMid.y;
  var dMid = Math.hypot(midDx, midDy);
  var dist = Math.hypot(pa.x - pb.x, pa.y - pb.y);
  var dDist = dist - g.startDist;
  var absDist = Math.abs(dDist);
  var minFinger = Math.min(dA, dB);
  var cosAngle = (dA > 0.001 && dB > 0.001)
    ? (vax * vbx + vay * vby) / (dA * dB) : 0;
  var pinchPx = g.hasClassified ? TWO_TOUCH_RECLASSIFY_PINCH_PX : TWO_TOUCH_PINCH_PX;
  var clutchPx = g.hasClassified ? TWO_TOUCH_RECLASSIFY_CLUTCH_PX : TWO_TOUCH_CLUTCH_PX;
  var minF = g.hasClassified ? TWO_TOUCH_RECLASSIFY_MIN_FINGER_PX : TWO_TOUCH_CLUTCH_MIN_FINGER_PX;
  var pinchEvidence =
    absDist >= pinchPx &&
    (absDist >= dMid * 1.25 || (minFinger >= 6 && cosAngle <= -0.25));
  if (pinchEvidence) { enterPinchGesture(true, now); return; }
  var clutchEvidence =
    dMid >= clutchPx &&
    minFinger >= minF &&
    cosAngle >= TWO_TOUCH_CLUTCH_MIN_COS &&
    dMid >= absDist * 1.35;
  if (clutchEvidence) { enterClutchGesture(midDx, midDy, now); return; }
  // Otherwise still undecided (e.g. one finger planted moving
  // sideways, or twisting in place). Nothing moves until the
  // motion tells, or a finger lifts.
}
// Handles pause-reopen and rolling-window strong-motion
// breakout for the active two-touch gesture. Returns true
// when this pointermove event was consumed by a reopen or
// mode switch (caller must skip applying the old mode's delta).
export function updateTwoTouchBreakout(now) {
  var g = inputState.twoTouch;
  if (!g) return false;
  var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
  if (!pa || !pb) return false;
  now = now != null ? now : performance.now();
  var cur = makeMotionSample(pa, pb, now);
  var hold = gestureHold(g);
  // Never pause-reopen or break out during an active pocket
  // scrub or settle; keep anchors fresh so releasing the
  // settle does not trigger a spurious reopen.
  if (hold && pocketAnimatingHold(hold) && !isPocketInAbortSettle(hold)) {
    g.stillAnchor = cur;
    g.motionWindow = [cur];
    return false;
  }
  if (!g.stillAnchor) g.stillAnchor = cur;
  var movedFromStill =
    Math.hypot(pa.x - g.stillAnchor.ax, pa.y - g.stillAnchor.ay) > TWO_TOUCH_PAUSE_JITTER_PX ||
    Math.hypot(pb.x - g.stillAnchor.bx, pb.y - g.stillAnchor.by) > TWO_TOUCH_PAUSE_JITTER_PX;
  if (movedFromStill) {
    if (now - g.stillAnchor.t >= TWO_TOUCH_PAUSE_MS) {
      reopenTwoTouch(g, g.stillAnchor, pa, pb, now);
      classifyTwoTouch(now);
      return true;
    }
    g.stillAnchor = cur;
  }
  if (!g.mode) return false;
  if (!g.motionWindow) g.motionWindow = [];
  g.motionWindow.push(cur);
  while (g.motionWindow.length > 1 &&
         now - g.motionWindow[0].t > TWO_TOUCH_BREAKOUT_WINDOW_MS) {
    g.motionWindow.shift();
  }
  if (g.motionWindow.length > 120) g.motionWindow.shift();
  // Scan backward across recent anchors so an abrupt switch
  // breaks out immediately even after sustained old-mode travel.
  for (var k = g.motionWindow.length - 2; k >= 0; k--) {
    var w0 = g.motionWindow[k];
    var wVax = pa.x - w0.ax, wVay = pa.y - w0.ay;
    var wVbx = pb.x - w0.bx, wVby = pb.y - w0.by;
    var wDa = Math.hypot(wVax, wVay), wDb = Math.hypot(wVbx, wVby);
    var wDMid = Math.hypot(cur.midX - w0.midX, cur.midY - w0.midY);
    var wAbsDist = Math.abs(cur.dist - w0.dist);
    var wMinF = Math.min(wDa, wDb);
    var wCos = (wDa > 0.001 && wDb > 0.001)
      ? (wVax * wVbx + wVay * wVby) / (wDa * wDb) : 0;
    if (g.mode === "clutch") {
      if (wAbsDist >= TWO_TOUCH_BREAKOUT_PINCH_PX &&
          (wAbsDist >= wDMid * 1.5 || (wMinF >= 14 && wCos <= -0.35))) {
        if (hold) {
          endClutch(hold);
          reanchorThrowSamples(hold, "breakout", now);
        }
        enterPinchGesture(false, now);
        return true;
      }
    } else if (g.mode === "pinch") {
      if (wDMid >= TWO_TOUCH_BREAKOUT_CLUTCH_PX &&
          wMinF >= TWO_TOUCH_BREAKOUT_MIN_FINGER_PX &&
          wCos >= TWO_TOUCH_BREAKOUT_CLUTCH_MIN_COS &&
          wDMid >= wAbsDist * 1.8) {
        enterClutchGesture(0, 0, now);
        return true;
      }
    }
  }
  return false;
}
