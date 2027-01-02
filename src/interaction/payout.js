/**
 * @module interaction/payout
 * Paying out hand over hand, the opposite of hauling and for the same things (docs/rope-design.md). Pushed out until the arm is straight, the free
 * hand takes the rope 60 cm back and holds it on the pocket's way out of that hip, as far in as the rope between the hands lets it. The next pinch is
 * that hand's: the outer one lets go. One pinch is one push. The push itself, and that way, are hauling's (`firmly()` in `haul.js`), which also says
 * which side lies ahead (`handState.haul.way`): that side goes out. A push asks `pushesNow()`, and `updatePayOut()` runs once per frame.
 *
 * On the hold: `pushed`, the player has pushed since it was taken or last pulled; `pushTurn`, the gesture that last did; `fed`, when (ms) that hand took it by
 * itself, 0 once it is the player's own; `fedOn`, the other hand has had its chance at the next piece; `turned`, when (ms) they turned round with it, till the other takes the piece on that side; `paid`, paying out gave it to
 * the hand: the figure's has it right where it is (`player/figure/nearFace.js`). In `handState.payOut`: `at`, when (ms) the free hand's place was last seen to; `turn`, `push` (m), of the
 * gesture now going on, how far it has pushed with the arm out already; `notes`, null but for the pinch recorder (`pinchRecorder.js`, which puts them
 * in words): what was made of each pinch, and why.
 */

import { THREE } from "../lib/three.js";
import { GRAB_REACH } from "../config/interaction.js";
import { HAUL } from "../config/haul.js";
import { PAY_OUT } from "../config/payout.js";
import { boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { wrap } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { eyePos } from "../player/eyes.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { pocketMouth } from "../player/figure/places.js";
import { clampDepth, holdList, holdMaxDepth, holdMinDepth } from "./holds.js";
import { grabProp, releaseGrab } from "./grab.js";
import { heldGrabWorld } from "./handHelpers.js";
import { handPlace } from "./handPlace.js";
import { giveTurn, haulIn, otherOn, settleWay, wayAhead } from "./haul.js";

function note(what) { if (handState.payOut.notes) handState.payOut.notes.push(what); }
function straight(hold) { return hold.depthTarget > holdMaxDepth(hold.prop) - 0.001; }
/** Out, as far as the player is concerned: lifting their fingers draws it back a little. */
function isOut(hold, depth) { return depth > holdMaxDepth(hold.prop) - PAY_OUT.slack; }

/** The player sends the hand to depth `to`, and hauling has no use for it. Is that for the hand? Not a new pinch with the arm out: that is the next push. */
export function pushesNow(hold, to, now) {
  if (!hold.prop.tuning.hauled) return true;
  var pay = handState.payOut, haul = handState.haul, turn = haul.turn, by = to - hold.depthTarget;
  if (pay.turn !== turn) { pay.turn = turn; pay.push = 0; }
  if (by <= 0) {
    if (!isOut(hold, to)) { letFedGo(hold); hold.pushed = false; }
    pay.push = 0;
    return true;
  }
  hold.pushed = true;
  hold.fed = 0;
  if (!haul.way) settleWay(wayOut(hold, HAUL.ahead)); else lookRound(hold, now);
  haul.stood = { x: player.x, z: player.z };
  if (!isOut(hold, hold.depthTarget)) { hold.pushTurn = turn; note("pushes"); return true; }
  if (hold.pushTurn === turn) { note("done"); return true; }
  pay.push += by;
  if (pay.push > HAUL.away) nextPush(hold, turn, now); else note("small");
  return false;
}
/** To the end that goes out: the side ahead, as in hauling. With the very end in hand it is that, if all the rest lies behind, `least` m or more. */
function wayOut(hold, least) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop);
  if (i && i < all.length - 1) return wayAhead(hold, HAUL.ahead, 0);
  var on = 0, across = 0, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  all.forEach(function (part) {
    if (part === hold.prop) return;
    var at = boatWorldToLocalPoint(part.body.translation()), x = player.x - at.x, z = player.z - at.z;
    on += x * sin + z * cos;
    across += x * cos - z * sin;
  });
  var behind = -on / (all.length - 1) > least && Math.abs(across) * HAUL.across <= -on;
  return behind ? (i ? 1 : -1) : wayAhead(hold, HAUL.ahead, 0);
}
/** All of it paid out, and they turned round: the end they hold goes out on that side now. Having turned, the heap at the feet will do, as in hauling. */
function lookRound(hold, now) {
  var haul = handState.haul;
  if (!haul.way || nextBack(hold)) return;
  var way = wayOut(hold, Math.abs(wrap(player.yaw - haul.faced)) > HAUL.turned ? HAUL.before : HAUL.ahead);
  if (!way || way === haul.way) return;
  settleWay(way);
  hold.fedOn = false;
  hold.turned = now;
}
/** What is still to go out after this; none at the end of the rope. */
function nextBack(hold) { var all = hold.prop.whole, way = handState.haul.way; return way && all[all.indexOf(hold.prop) - way]; }
/** Does that hand have the rope on the side that is still to go out? */
function isBack(other, hold) {
  var all = hold.prop.whole;
  return (all.indexOf(hold.prop) - all.indexOf(other.prop)) * handState.haul.way > 0;
}
/** What the other hand took by itself it lets go again. */
function letFedGo(hold) {
  var other = otherOn(hold);
  hold.fedOn = false;
  if (other && other.fed) releaseGrab(false, other);
}
/** A new pinch with the arm out: that hand lets go and the other one pushes; or the other takes hold, if it has not yet. */
function nextPush(hold, turn, now) {
  var other = otherOn(hold);
  if (!other) { note("asks"); hold.pushTurn = turn; hold.fedOn = false; return; }
  if (!isBack(other, hold)) { note("wrong side"); return; }
  if (now < (other.fed || 0) + HAUL.reach * 1000) { note("arriving"); return; }   // not before that arm is really there
  note("changes");
  releaseGrab(false, hold);
  giveTurn(other, turn, -handState.payOut.push);
  other.pushed = true;
  other.pushTurn = turn;
  other.fed = 0;
}
/** Once per frame: does the free hand take the next piece, and where does it hold it? */
export function updatePayOut(now) {
  var led = handState.hands[handState.activeHand];
  if (led && led.prop.tuning.hauled && led.pushed) lookRound(led, now);
  holdList().forEach(function (hold) {
    if (!hold.prop.tuning.hauled || handState.hands[hold.handSide] !== hold) return;
    var other = otherOn(hold);
    if (hold.fed) {
      if (!other || handState.activeHand === hold.handSide) hold.fed = 0;   // the player's own now
      else if (!isBack(hold, other)) { letFedGo(other); other.turned = now; }   // they turned round: it takes the one on that side
      else findPlace(hold, other, now);
    } else if (handState.activeHand === hold.handSide && hold.pushed && !hold.fedOn && (hold.turned ? isOut(hold, hold.depthTarget) && hasComeRound(hold, now) : straight(hold))
      && hold.depth > holdMaxDepth(hold.prop) - PAY_OUT.nearly) {
      if (!handState.hands[-hold.handSide] && !handState.pocketAnims[-hold.handSide]) feed(hold, now);
      else if (!other) note("busy");
    }
  });
}
/** Or the two hands would pull the rope apart between them, the one going to the hip and the other still on its way to the front. */
function hasComeRound(hold, now) {
  return now > hold.turned + PAY_OUT.round * 1000 || heldGrabWorld(hold).distanceTo(handPlace(hold)) < PAY_OUT.there;
}
/** The free hand takes the next piece at the same place along it as the other has its own: a piece's length of rope between them. */
function feed(hold, now) {
  var next = nextBack(hold);
  if (!next) { note(wayOut(hold, HAUL.ahead) ? "end" : "across"); return; }
  var along = Math.max(-PAY_OUT.grip, Math.min(PAY_OUT.grip, hold.local.y));
  var point = new THREE.Vector3(0, along, 0).applyQuaternion(quatOf(next.body)).add(next.body.translation()), dist = eyePos().distanceTo(point);
  if (dist > GRAB_REACH) { note("far"); return; }
  var took = grabProp({ prop: next, point: point, dist: dist }, hold.mode, -hold.handSide);
  if (!took) return;
  note("takes");
  took.tookOn = true;   // led by the hand from the start, on the pocket's way
  took.fed = now;
  took.paid = true;
  findPlace(took, hold, now);
  took.depth = took.depthTarget;   // or it would first go out to where the other hand is
  hold.fedOn = true;
  hold.turned = 0;
  handState.activeHand = hold.handSide;
}
/** Stopped by a rope that is taut from hand to hand, the one that waits goes to its place, `to`, all the same: a hand that hauls stops when the rope pulls
 * (`firmly()`), and there both would pull until it slips. */
function giveWay(hold, to, from, now) {
  var pay = handState.payOut, dt = Math.min(0.05, (now - pay.at) / 1000);
  pay.at = now;
  if (hold.firm && hold.firm.since && from.distanceTo(heldGrabWorld(hold)) > PAY_OUT.taut) {
    hold.firm.at.add(to.clone().sub(playerFeetWorld()).sub(hold.firm.at).clampLength(0, HAUL.fast * dt));
  }
}
/** As far in on the pocket's way as the rope reaches from the other hand, where that is and, at first, where it is still going. */
function findPlace(hold, other, now) {
  var from = heldGrabWorld(other), far = Object.create(other), arriving = now < hold.fed + HAUL.reach * 1000, hip = pocketMouth(hold.handSide, new THREE.Vector3()), at = Object.create(hold), d = holdMinDepth(hold.prop), on;
  far.depth = other.depthTarget;
  far = handPlace(far);
  for (; d < holdMaxDepth(hold.prop); d += PAY_OUT.step) {
    at.depth = d;
    on = handPlace(at).lerp(hip, haulIn(at));
    if (on.distanceTo(from) < PAY_OUT.between && !(arriving && on.distanceTo(far) > PAY_OUT.between)) break;
  }
  giveWay(hold, on, from, now);
  hold.depthTarget = clampDepth(d, hold.prop);
  hold.depthSamples = [{ t: now, d: hold.depthTarget, src: "grab" }];
}
