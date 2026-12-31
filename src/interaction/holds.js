/**
 * @module interaction/holds
 * What is in which hand and what is in a pocket: only asked here, from `state/hands.js`, so that anything may ask without knowing how
 * things are taken, carried or put away. The doing: `handHelpers.js`, `grab.js`, `pocket.js`.
 */

import { CONSTRAINED_DEPTH_MAX, CONSTRAINED_DEPTH_MIN, DEPTH_MAX, DEPTH_MIN } from "../config/interaction.js";
import { handState } from "../state/hands.js";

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
/** The hold a tap on this prop means: its own, or that on the segment of the rope next to it, as the hand covers both. */
export function holdHere(prop) {
  return holdForProp(prop) || (prop.beside || []).map(holdForProp).find(Boolean) || null;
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

/** In a pocket, or on its way in or out: not in the world, nor in the hand as anything else is. */
export function pocketHas(prop) { return !!prop.pocketedSide || !!pocketAnimForProp(prop); }
/** Is what this hand holds on its way in or out? All else that is done with it waits until it lands; pulling it is what moves it. */
export function pocketAnimatingHold(hold) {
  return !!(hold && handState.pocketAnims[hold.handSide] &&
    handState.pocketAnims[hold.handSide].hold === hold);
}
/** Its way there, if it is on it. */
export function pocketAnimForProp(prop) {
  if (handState.pocketAnims[-1] && handState.pocketAnims[-1].prop === prop) {
    return handState.pocketAnims[-1];
  }
  if (handState.pocketAnims[1] && handState.pocketAnims[1].prop === prop) {
    return handState.pocketAnims[1];
  }
  return null;
}
/** The same, but for one that was given up and is on its way back to the hand: that may be taken up again. */
export function pocketBusy(hold) {
  var anim = pocketAnimatingHold(hold) && handState.pocketAnims[hold.handSide];
  return !!anim && !(anim.dir === "in" && anim.phase === "settle" && anim.outcome === "abort");
}
