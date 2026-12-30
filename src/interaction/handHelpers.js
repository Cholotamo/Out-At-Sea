/**
 * @module interaction/handHelpers
 * Switching the active hand and passing across, letting a pair go to one hand,
 * and mode-cue timing. Who holds what is asked in holds.js.
 */

import { THREE } from "../lib/three.js";
import { activeHeld, pocketAnimatingHold, syncPairFrom } from "./holds.js";
import { quatOf } from "../lib/pose.js";
import {
  MODE_CUE_FADE_MS,
  MODE_CUE_HOLD_MS
} from "../config/interaction.js";
import { handState } from "../state/hands.js";
import { endClutch } from "./clutch.js";
import { cancelPocketing } from "./pocket.js";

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
  return hold.local.clone()
    .applyQuaternion(quatOf(hold.prop.body))
    .add(new THREE.Vector3(t.x, t.y, t.z));
}
export function interactableCenter(prop) {
  if (!prop.centerOffset) return prop.group.position;
  return prop.centerOffset.clone()
    .applyQuaternion(prop.group.quaternion)
    .add(prop.group.position);
}
