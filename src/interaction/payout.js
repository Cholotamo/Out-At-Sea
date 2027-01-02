/**
 * @module interaction/payout
 * Paying out, as far as it differs from hauling (docs/rope-design.md): a full push sends the rope out until the arm is straight, and the free hand takes the
 * next piece and waits on the pocket's way out of that hip, as far in as the rope between the hands lets it. The rest is in
 * `handOverHand.js`, which also says what each of these is asked.
 *
 * On the hold: `pushed`, the player has pushed since it was taken or last pulled; `turned`, when (ms) they turned round with it, till the other
 * hand takes the piece on that side.
 */

import { OVER_HAND, PAY_OUT } from "../config/handOverHand.js";
import { THREE } from "../lib/three.js";
import { handState } from "../state/hands.js";
import { hipShare, leadOn } from "../physics/handLead.js";
import { pocketMouth } from "../player/figure/places.js";
import { clampDepth, holdMaxDepth, holdMinDepth } from "./holds.js";
import { heldGrabWorld } from "./handHelpers.js";
import { handPlace } from "./handPlace.js";
import { arriving, hasTurned, lies, pieceOn, piecesFrom, settleWay, wayAhead } from "./ropeInHands.js";

function straight(hold) { return hold.depthTarget > holdMaxDepth(hold.prop) - 0.001; }
/** Out, as far as the player is concerned: lifting their fingers draws it back a little. */
function isOut(hold, depth) { return depth > holdMaxDepth(hold.prop) - PAY_OUT.slack; }
/** To the end that goes out: the side ahead, as in hauling. With the very end in hand it is that, if all the rest lies behind, `least` m or more. */
function wayOut(hold, least) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop);
  if (i && i < all.length - 1) return wayAhead(hold, OVER_HAND.ahead, 0);
  var at = lies(all.filter(function (part) { return part !== hold.prop; }), -Infinity);
  var behind = -at.on / (all.length - 1) > least && Math.abs(at.across) * OVER_HAND.across <= -at.on;
  return behind ? (i ? 1 : -1) : wayAhead(hold, OVER_HAND.ahead, 0);
}
/** All of it paid out, and they turned round: the end they hold goes out on that side now. Having turned, the heap at the feet will do, as in hauling. */
function lookRound(hold, now) {
  var row = handState.overHand;
  if (!row.way || handState.activeHand !== hold.handSide || !hold.pushed || pieceOn(hold, -row.way)) return;
  var way = wayOut(hold, hasTurned() ? OVER_HAND.before : OVER_HAND.ahead);
  if (!way || way === row.way) return;
  settleWay(way);
  if (hold.offered === "payout") hold.offered = null;
  hold.turned = now;
}
/** Does that hand have the rope on the side that is still to go out? */
function isBack(other, hold) { return piecesFrom(other, hold) * handState.overHand.way > 0; }
/** Or the two hands would pull the rope apart between them, the one going to the hip and the other still on its way to the front. */
function hasComeRound(hold, now) {
  return now > hold.turned + PAY_OUT.round * 1000 || heldGrabWorld(hold).distanceTo(handPlace(hold)) < PAY_OUT.there;
}
/** Stopped by a rope that is taut from hand to hand, the one that waits goes to its place, `to`, all the same: a hand that leads stops when the
 * rope pulls, and there both would pull until it slips. */
function giveWay(hold, to, from, rope, now) {
  var row = handState.overHand, dt = Math.min(0.05, (now - row.at) / 1000);
  row.at = now;
  if (hold.led && hold.led.since && from.distanceTo(heldGrabWorld(hold)) > rope) leadOn(hold, to, dt);
}
/** As far in on the pocket's way as the rope reaches from the other hand, where that is and, at first, where it is still going. */
function findPlace(hold, other, now) {
  var found = placeFor(hold, other, now);
  giveWay(hold, found.on, found.from, found.rope, now);
  hold.depthTarget = clampDepth(found.depth, hold.prop);
  hold.depthSamples = [{ t: now, d: hold.depthTarget, src: "grab" }];
}
function placeFor(hold, other, now) {
  var from = heldGrabWorld(other), far = Object.create(other), arriving = now < hold.taken.at + OVER_HAND.reach * 1000, hip = pocketMouth(hold.handSide, new THREE.Vector3()), at = Object.create(hold), d = holdMinDepth(hold.prop), on;
  var rope = Math.abs(piecesFrom(other, hold)) * hold.prop.tuning.hauled.piece, most = rope - PAY_OUT.slacker;
  far.depth = other.depthTarget;
  far = handPlace(far);
  for (; d < holdMaxDepth(hold.prop); d += PAY_OUT.step) {
    at.depth = d;
    on = handPlace(at).lerp(hip, hipShare(at));
    if (on.distanceTo(from) < most && !(arriving && on.distanceTo(far) > most)) break;
  }
  return { depth: d, on: on, from: from, rope: rope };
}

export var PAYING_OUT = {
  name: "payout", sign: 1,
  way: function (hold) { return wayOut(hold, OVER_HAND.ahead); },
  mind: lookRound,
  arrived: function (hold) { return isOut(hold, hold.depthTarget); },
  keeps: isOut,
  begin: function (hold, now) {
    hold.pushed = true;
    if (hold.taken && hold.taken.by === "payout") hold.taken = null;
    lookRound(hold, now);
  },
  leave: function (hold) { hold.pushed = false; },
  notYet: function (hold, other, now) { return other && !isBack(other, hold) ? "wrong side" : arriving(other, now) ? "arriving" : ""; },
  // The rest of that pinch only straightens the arm, and then the other hand takes hold.
  ask: function (hold, turn) { hold.arrivedIn.payout = turn; },
  wants: function (hold, now) {
    return hold.pushed && (hold.turned ? isOut(hold, hold.depthTarget) && hasComeRound(hold, now) : straight(hold)) &&
      hold.depth > holdMaxDepth(hold.prop) - PAY_OUT.nearly;
  },
  none: function (hold) { return wayOut(hold, OVER_HAND.ahead) ? "end" : "across"; },
  // At the same place along it as the other has its own.
  along: function (hold) { var most = hold.prop.tuning.hauled.piece / 2 - PAY_OUT.grip; return Math.max(-most, Math.min(most, hold.local.y)); },
  waitsAt: function (then, hold, now) { then.leads = true; return clampDepth(placeFor(then, hold, now).depth, then.prop); },
  took: function (took, hold, now) {
    took.leads = took.exact = true;   // from the start, on the pocket's way
    findPlace(took, hold, now);
    took.depth = took.depthTarget;   // or it would first go out to where the other hand is
    hold.turned = 0;
  },
  own: function () {},
  // They turned round: it takes the one on that side.
  lost: function (hold, other, now) {
    if (isBack(hold, other)) return false;
    other.turned = now;
    return true;
  },
  wait: findPlace
};
