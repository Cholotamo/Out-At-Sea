/**
 * @module input/touchGestures
 * Multi-touch gesture recogniser: joystick-zone checks, pair double-tap
 * detection (hand switch/pass and mode cycle), single double-tap grab/release,
 * and pinch/spread vs clutch gesture classification.
 */

import {
  PAIR_DOUBLE_GAP_MS,
  PAIR_TAP_GRACE_MS,
  PAIR_TAP_LAND_MS,
  PAIR_TAP_LIFT_MS,
  PAIR_TAP_MAX_MS,
  PAIR_TAP_MOVE_PX,
  PINCH_K
} from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import {
  activeHeld,
  handSideForTapX,
  holdForProp,
  holdList,
  setActiveHand
} from "../interaction/handHelpers.js";
import { grabProp, pickAtTap, releaseGrab, tryGrabAt } from "../interaction/grab.js";
import { tryPocketRetrieve } from "../interaction/pocket.js";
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
  var m = 8;   // a thumb's margin around the stick zone itself
  return x >= r.left - m && x <= r.right + m &&
         y >= r.top - m && y <= r.bottom + m;
}
export function nonZoneTouchIds() {
  return Object.keys(inputState.touchPointers).filter(function (id) {
    return !inputState.touchPointers[id].zone;
  });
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
      (inputState.twoTouch && inputState.twoTouch.mode) ||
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
export function noteTap(x, y, now) {
  if (inputState.lastTap && now - inputState.lastTap.t <= 480 &&
      Math.hypot(x - inputState.lastTap.x, y - inputState.lastTap.y) <= 85) {
    inputState.lastTap = null;
    handleDoubleTap(x, y);
  } else {
    inputState.lastTap = { t: now, x: x, y: y };
  }
}
/* Two-touch classification. The tell is who moves:
   - Pinch/spread: BOTH fingers travel along the axis
     between them, in opposite senses, and their distance
     clearly changes. A one-finger drag toward a still
     clutch also changes the distance, but only one finger
     contributes — that is a rotate, not a pinch, however
     horizontal the drag.
   - Clutch drag: one finger stays near its landing spot
     while the other drags clear of it.
   Pinch is checked first, so a genuinely two-finger pinch
   wins even if one finger leads; a clutch kept honestly
   still (a few px of drift) always reads as clutch.
   Buffered motion is replayed/applied on classification,
   then the mode locks until a finger lifts: a clutch drag
   never feeds the throw detector, pinch never drags. */
// The hold a two-touch gesture is bound to, if it is
// still in that hand. Throwing or grip-breaking it
// mid-gesture leaves the gesture inert — it can never
// wander onto the other hand's item.
export function gestureHold(g) {
  var hold = g && g.holdRef;
  return hold && handState.hands[hold.handSide] === hold ? hold : null;
}
export function enterPinchGesture() {
  var g = inputState.twoTouch;
  g.mode = "pinch";
  var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
  g.lastDist = Math.hypot(pa.x - pb.x, pa.y - pb.y);
  // Replay the buffered distance samples with their real
  // timestamps, so depth and the pull-push throw detector
  // see the whole gesture, not just the part after the
  // classifier was sure.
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
  g.samples = [];
}
export function enterClutchGesture(dragId, clutchId, dragDx, dragDy) {
  var g = inputState.twoTouch;
  g.mode = "clutch";
  g.dragId = dragId;
  g.clutchId = clutchId;
  var pd = inputState.touchPointers[dragId];
  g.lastDrag = { x: pd.x, y: pd.y };
  g.samples = [];
  // The drag that proved the clutch counts too: apply its
  // whole travel from where the finger landed, in
  // whatever mode the bound hold is currently in.
  var clutchHold = gestureHold(g);
  if (clutchHold && clutchHold.mode === "touch") {
    beginClutch(clutchHold);
    applyClutchDrag(dragDx, dragDy, "touch", clutchHold);
  }
}
export function classifyTwoTouch() {
  var g = inputState.twoTouch;
  if (!g || g.mode) return;
  var pa = inputState.touchPointers[g.a], pb = inputState.touchPointers[g.b];
  if (!pa || !pb) return;
  var vax = pa.x - g.startA.x, vay = pa.y - g.startA.y;
  var vbx = pb.x - g.startB.x, vby = pb.y - g.startB.y;
  var dA = Math.hypot(vax, vay), dB = Math.hypot(vbx, vby);
  var dist = Math.hypot(pa.x - pb.x, pa.y - pb.y);
  var dDist = dist - g.startDist;
  // Pair-tap grace: a fresh pair still within tap
  // travel may yet be a tap — fingertip squish on
  // landing changes the inter-finger distance enough
  // to look like a small pinch, and classifying it
  // would both depth the item and void the tap.
  // Wait out the grace (samples keep buffering, clutch
  // travel applies whole on classification) unless a
  // finger travels past tap range, or the distance
  // change is already unmistakably a pinch/spread —
  // no tap squish separates fingers that far.
  if (performance.now() - g.formedT < PAIR_TAP_GRACE_MS &&
      dA <= PAIR_TAP_MOVE_PX && dB <= PAIR_TAP_MOVE_PX &&
      Math.abs(dDist) < 34) return;
  // Each finger's travel along the start axis, signed from
  // a toward b. Spread: a goes negative, b positive.
  // Pinch: a positive, b negative.
  var axisX = 1, axisY = 0;
  if (g.startDist > 1) {
    axisX = (g.startB.x - g.startA.x) / g.startDist;
    axisY = (g.startB.y - g.startA.y) / g.startDist;
  }
  var aAxial = vax * axisX + vay * axisY;
  var bAxial = vbx * axisX + vby * axisY;
  // Contribution threshold is deliberately low and pinch
  // is checked first: an asymmetric pinch/spread (one
  // finger leading 4:1) must still read as depth, because
  // pinch and the pull-push throw are approved controls.
  // The price is that a clutch drifting 5px+ directly
  // along the axis can read as pinch — keep it still.
  var pinchEvidence =
    (Math.abs(dDist) >= 16 &&
     ((dDist > 0 && -aAxial >= 5 && bAxial >= 5) ||
      (dDist < 0 && aAxial >= 5 && -bAxial >= 5))) ||
    // Both fingers clearly travelling and the distance
    // clearly changed, even if the axis has swung enough
    // to muddy the contributions above.
    (Math.abs(dDist) >= 34 && dA >= 12 && dB >= 12);
  if (pinchEvidence) { enterPinchGesture(); return; }
  var dragIsA = dA >= dB;
  var dragDisp = dragIsA ? dA : dB;
  var clutchDisp = dragIsA ? dB : dA;
  var clutchEvidence =
    (dragDisp >= 20 && clutchDisp <= 8 &&
     clutchDisp <= 0.45 * dragDisp) ||
    // A longer drag forgives a clutch that drifted a
    // little more getting settled.
    (dragDisp >= 34 && clutchDisp <= 12 &&
     clutchDisp <= 0.4 * dragDisp);
  if (clutchEvidence) {
    // Pinch-leaning deferral: if the stiller finger is
    // also travelling along the axis in the pinch/spread
    // sense, this may be a lopsided pinch whose lead
    // finger simply moved first. Wait for the stiller
    // finger to commit (pinch, above) or for the drag to
    // run long enough that it is plainly a clutch drag
    // with a drifting clutch — the buffered travel is
    // applied whole either way, so nothing is lost.
    var leanA = dDist > 0 ? -aAxial : aAxial;
    var leanB = dDist > 0 ? bAxial : -bAxial;
    // The stiller finger counts as leaning only if its
    // small travel is mostly along the axis — random
    // clutch drift rarely is.
    var stillerLean = dragIsA ? leanB : leanA;
    var pinchLean = Math.abs(dDist) >= 16 &&
      Math.min(leanA, leanB) >= 2 &&
      stillerLean >= 0.75 * clutchDisp;
    if (!pinchLean || dragDisp >= 44) {
      if (dragIsA) enterClutchGesture(g.a, g.b, vax, vay);
      else enterClutchGesture(g.b, g.a, vbx, vby);
    }
  }
  // Otherwise still undecided: both fingers wandering
  // together, or neither has committed. Nothing moves
  // until the motion tells, or a finger lifts.
}
