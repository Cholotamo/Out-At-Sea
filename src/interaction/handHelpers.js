/**
 * @module interaction/handHelpers
 * Dual-hand lookup, free-hand selection, active-hand switching/passing,
 * pair-hold syncing, depth clamping, and mode-cue timing.
 */

import { THREE } from "../lib/three.js";
import {
  CONSTRAINED_DEPTH_MAX,
  CONSTRAINED_DEPTH_MIN,
  DEPTH_MAX,
  DEPTH_MIN,
  MODE_CUE_FADE_MS,
  MODE_CUE_HOLD_MS
} from "../config/interaction.js";
import { handState } from "../state/hands.js";
import { endClutch } from "./clutch.js";
import { cancelPocketing, pocketAnimatingHold } from "./pocket.js";

export function holdMinDepth(prop) {
  if (prop && prop.tuning && prop.tuning.minDepth != null) return prop.tuning.minDepth;
  if (prop && prop.kind === "constrained") return CONSTRAINED_DEPTH_MIN;
  return DEPTH_MIN;
}
export function holdMaxDepth(prop) {
  if (prop && prop.tuning && prop.tuning.maxDepth != null) return prop.tuning.maxDepth;
  if (prop && prop.kind === "constrained") return CONSTRAINED_DEPTH_MAX;
  return DEPTH_MAX;
}
export function clampDepth(d, prop) {
  return Math.max(holdMinDepth(prop), Math.min(holdMaxDepth(prop), d));
}
export function activeHeld() { return handState.hands[handState.activeHand] || null; }
export function holdList() {
  var out = [];
  if (handState.hands[-1]) out.push(handState.hands[-1]);
  if (handState.hands[1]) out.push(handState.hands[1]);
  return out;
}
export function anyHeld() { return !!(handState.hands[-1] || handState.hands[1]); }
export function holdForProp(prop) {
  if (handState.hands[-1] && handState.hands[-1].prop === prop) return handState.hands[-1];
  if (handState.hands[1] && handState.hands[1].prop === prop) return handState.hands[1];
  return null;
}
/** The same prop, or two parts of one whole? */
export function sameThing(a, b) { return a === b || !!a.whole && a.whole === b.whole; }
/** Is this prop held, or any other part of the whole it belongs to? */
export function heldAsWhole(prop) {
  var left = handState.hands[-1], right = handState.hands[1];
  return !!(left && sameThing(left.prop, prop) || right && sameThing(right.prop, prop));
}
// Every hold on one item: [] , [hold], or a pair.
export function holdsForProp(prop) {
  var out = [];
  if (handState.hands[-1] && handState.hands[-1].prop === prop) out.push(handState.hands[-1]);
  if (handState.hands[1] && handState.hands[1].prop === prop) out.push(handState.hands[1]);
  return out;
}
// Pair state sync: the two holds of a two-handed
// item share depth, clutch mode and wipe offsets.
// depthSamples and targetQuat are shared object
// references; the plain numbers/strings are copied
// across at every funnel that changes them, so
// acting on either hand acts on the pair as one.
export function syncPairFrom(hold) {
  var partner = hold && hold.pairPartner;
  if (!partner) return;
  partner.depth = hold.depth;
  partner.depthTarget = hold.depthTarget;
  partner.offsetLat = hold.offsetLat;
  partner.offsetVert = hold.offsetVert;
  partner.clutchMode = hold.clutchMode;
  partner.clutchEngaged = hold.clutchEngaged;
  partner.rotating = hold.rotating;
  partner.rotateSettleUntil = hold.rotateSettleUntil;
  partner.depthSamples = hold.depthSamples;
  partner.targetQuat = hold.targetQuat;
  partner.carryYaw = hold.carryYaw;
  partner.gripClutchQuat = hold.gripClutchQuat;
  partner.modeCueWakeUntil = hold.modeCueWakeUntil;
}
// Which hand takes a new grab: the preferred hand if
// it is free, else the other hand if that is free,
// else null (both full — the grab simply does not
// happen). Preferred is the tap side when both hands
// are free, or the previous/active hand for centre
// taps and desktop grabs.
export function freeHandSide(preferred) {
  if (preferred !== -1 && preferred !== 1) preferred = handState.activeHand;
  if (!handState.hands[preferred]) return preferred;
  if (!handState.hands[-preferred]) return -preferred;
  return null;
}
export function setActiveHand(side) {
  if (side !== -1 && side !== 1) return;
  // Switch hands mid-carry: selecting an empty hand
  // while the other holds something passes the item
  // across to it. Merely flipping activeHand left the
  // item in its old hand with pinch/clutch acting on
  // the empty one — the switch looked (and felt) like
  // nothing had happened. handBlend is left where it
  // is, so updateHandDepth swings the item across the
  // body to the new hip instead of snapping. This runs
  // even when side is already the active (empty) hand,
  // so a repeat switch gesture still rescues that
  // state. Both hands full: no pass, just select.
  if (side !== handState.activeHand) cancelPocketing(handState.activeHand);
  if (!handState.hands[side] && handState.hands[-side] && handState.pockets[side] &&
      handState.activeHand !== side) {
    // That hand is empty but its pocket is full:
    // the FIRST switch to that side selects the
    // empty hand, so a pinch can pull the
    // pocketed thing out into it, instead of
    // passing the other item across (which would
    // strand the pocketed thing behind a full
    // hand). Switching to that same side AGAIN,
    // while it is already the active empty hand,
    // falls through to the pass below: the held
    // item crosses to that hand and the pocket
    // stays full, untouched — retrieval simply
    // waits until that hand is empty again.
    // Double-switch to pass; no extra state, the
    // active hand itself remembers which step
    // you are on, so switching away and back
    // starts again at select-then-pinch.
    var prevHold = activeHeld();
    handState.activeHand = side;
    handState.wheelDepthGuardUntil = 0;
    if (prevHold && prevHold.clutchEngaged) {
      endClutch(prevHold);
    }
    return;
  }
  if (!handState.hands[side] && handState.hands[-side] &&
      !pocketAnimatingHold(handState.hands[-side])) {
    var passing = handState.hands[-side];
    if (passing.clutchEngaged) endClutch(passing);
    handState.hands[-side] = null;
    handState.hands[side] = passing;
    passing.handSide = side;
    handState.activeHand = side;
    handState.wheelDepthGuardUntil = 0;
    return;
  }
  if (side === handState.activeHand) return;
  handState.wheelDepthGuardUntil = 0;   // a deliberate select re-arms scroll
  // Selecting the other hand mid-clutch (Q/E with R
  // down) lets the old clutch go cleanly first.
  var prev = activeHeld();
  handState.activeHand = side;
  if (prev && prev.clutchEngaged) endClutch(prev);
}
// Tap x (client px) -> hand side, or 0 for "keep previous"
// inside the centre dead zone of the oblong.
export function handSideForTapX(x) {
  var dx = x - window.innerWidth / 2;
  var dead = Math.max(34, window.innerWidth * 0.07);
  if (Math.abs(dx) <= dead) return 0;
  return dx < 0 ? -1 : 1;
}

// The wake time lives on each hold, so cycling one
// item's mode never lights the other item.
export function wakeModeCue(hold) {
  if (hold) {
    hold.modeCueWakeUntil =
      performance.now() + MODE_CUE_HOLD_MS;
    syncPairFrom(hold);
  }
}
export function modeCueAlpha(hold, now) {
  if (!hold || !hold.modeCueWakeUntil) return 0;
  if (now <= hold.modeCueWakeUntil) return 1;
  var fadeT = (now - hold.modeCueWakeUntil) / MODE_CUE_FADE_MS;
  return fadeT >= 1 ? 0 : 1 - fadeT;
}

export function heldGrabWorld(hold) {
  hold = hold || activeHeld();
  var t = hold.prop.body.translation();
  var r = hold.prop.body.rotation();
  return hold.local.clone()
    .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(new THREE.Vector3(t.x, t.y, t.z));
}
export function interactableCenter(prop) {
  if (!prop.centerOffset) return prop.group.position;
  return prop.centerOffset.clone()
    .applyQuaternion(prop.group.quaternion)
    .add(prop.group.position);
}
