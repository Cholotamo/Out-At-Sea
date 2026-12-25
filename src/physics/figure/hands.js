/**
 * @module physics/figure/hands
 * Which sore spot each of the figure's hands goes to, as far as a person could reach. The worst
 * spots get its hands, and a hand stays where it is unless something clearly worse comes along.
 */

import { FIGURE_NURSE, FIGURE_PAIN } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { holdForProp } from "../../interaction/handHelpers.js";
import { aches, weigh } from "./pain.js";

/** Which hand is which in `pain.hands`. */
export var HANDS = ["right ", "left "];

/** Can that hand (0 right, 1 left) get there at all, as a person would? */
export function reaches(figure, i, sore) {
  if (sore.where === "arm") return sore.side !== HANDS[i];
  if (sore.back) return (sore.limb.limb.kind === "pelvis" || sore.at.y < -0.08) && (sore.at.x > 0 ? 0 : 1) === i;
  if (sore.where === "head" && sore.at.z > 0.02) return (sore.at.x > 0 ? 0 : 1) === i;
  return !sore.shin || !!figure.pain.down;
}

/** The hand it would rather use. */
function handFor(sore) {
  var near = sore.limb.limb.side ? (sore.limb.limb.side > 0 ? 0 : 1) : sore.at.x > 0 ? 0 : 1;
  return sore.where === "chest" || sore.where === "arm" ? 1 - near : near;
}

/** Bad enough for both hands? */
function needsBoth(sore) {
  return sore.left > 0 && (sore.where === "belly" || sore.shin || sore.pain > FIGURE_PAIN.both);
}

/**
 * Which hand goes where. A hand keeps to its spot unless something clearly worse has none, and
 * not at once unless that is far worse; the two never swap.
 */
function chooseHands(figure) {
  var pain = figure.pain, hands = pain.hands, N = FIGURE_NURSE;
  hands.forEach(function (hand, i) {
    hand.since += PHYS_DT;
    if (hand.want && (pain.sores.indexOf(hand.want) < 0 || !reaches(figure, i, hand.want))) send(hand, null);
  });
  if (figure.rise && hands[0].want && hands[1].want) send(hands[lighter(hands)], null);   // it pushes itself up with that one
  [0, 1].sort(function (a, b) { return !!hands[a].want - !!hands[b].want; }).forEach(function (i) {
    var hand = hands[i], other = hands[1 - i], now = hand.want;
    if (figure.rise && other.want) return;
    var extra = now && now === other.want && lighter(hands) === i;
    if (now && now === other.want && !extra) return;
    var worst = pain.sores.find(function (sore) {
      if (sore === now || sore === other.want || !reaches(figure, i, sore) || pain.clock - sore.seen < N.notice) return false;
      return other.want || handFor(sore) === i || !reaches(figure, 1 - i, sore);   // else the other, free one takes it
    });
    var more = worst && now && !extra ? weigh(worst) / weigh(now) : Infinity;
    if (worst && (more > N.farWorse || more > N.worse && hand.since > N.stay)) send(hand, worst);
    else if (!now && other.want && needsBoth(other.want) && reaches(figure, i, other.want)) send(hand, other.want);
    else if (extra && !needsBoth(now)) send(hand, null);
  });
}

/** Of two hands that hold something, the one that can better be spared. */
function lighter(hands) {
  var a = hands[0].want, b = hands[1].want;
  if (a === b) return 1 - handFor(a);
  return weigh(a) < weigh(b) ? 0 : 1;
}

function send(hand, sore) { hand.want = sore; hand.since = 0; hand.rest = false; }

/**
 * Its hands go to what they hold, and let go of it. `busy`: 1 its arms are needed to balance, 2 to
 * break a fall.
 */
export function stepHands(figure, busy) {
  var N = FIGURE_NURSE, pain = figure.pain;
  if (figure.braced || figure.rise || pain.down) chooseHands(figure);
  else pain.hands.forEach(function (hand) { if (hand.want) send(hand, null); });   // it has other worries: it feels what is worst once it lies still
  var spare = busy && pain.hands[0].want && pain.hands[1].want ? lighter(pain.hands) : -1;
  pain.hands.forEach(function (hand, i) {
    var sore = hand.want, other = pain.hands[1 - i];
    // Staggering, the hand on what hurts most stays there and the other one balances.
    var want = sore && busy < 2 && !(busy && (i === spare || sore.left <= 0)) && !armHeld(figure, HANDS[i]);
    // What only aches it lets go of now and then, more often as it wears off, and never with both hands at once.
    hand.rest = !!want && sore.left <= 0 && !figure.rise && (hand.rest || !other.rest) &&
      hand.since / N.again % 1 > N.keeps + aches(sore);
    // To another spot it lets go, moves over and then takes hold.
    if (hand.sore !== sore && hand.w <= 0 && sore) hand.sore = sore;
    var on = want && !hand.rest && hand.sore === sore;
    hand.w = Math.max(0, Math.min(1, hand.w + (on ? 1 : -1) * PHYS_DT / N.reach));
    var off = sore && sore === other.want ? (i ? -1 : 1) * (sore.where === "belly" ? -0.05 : 0.05) : 0;   // side by side
    hand.off += Math.max(-0.005, Math.min(0.005, off - hand.off));
  });
}

function armHeld(figure, side) {
  return !!(holdForProp(figure.byName[side + "forearm"]) || holdForProp(figure.byName[side + "upper arm"]));
}

/** How surely the hand on that side (1 right, -1 left) is held to a sore spot. */
export function handFirm(figure, side) { return figure.pain.hands[side > 0 ? 0 : 1].w; }
