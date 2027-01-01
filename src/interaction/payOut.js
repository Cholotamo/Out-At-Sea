/**
 * @module interaction/payOut
 * Paying a rope out hand over hand: hauling (`haul.js`) in reverse, with its moves, and hauling does not know of it (docs/rope-design.md). Pushed right out,
 * that hand has done its part: the free one goes to its hip, by hauling's own way in, with whatever rope is there. The next pinch is that hand's, and the outer
 * one lets go. Pulled well back again, what the free hand took is let go, and it is hauling. With the other hand busy the same one lets go and takes hold
 * further in. `strokeNow()` is asked before the hand moves, `updatePayOut()` runs once per frame.
 *
 * `handState.pay`: `way`, 1 or -1, which end goes out, or 0: the rope lies across, and nothing happens; `faced`, `stood`: { x, z }, how the player stood when that was settled;
 * `out`, the hold that is right out, and `made`, the gesture that brought it there; `inner`, the hold that waits at the hip, and `since` (ms); `offered`,
 * it has had its chance; `due`: { turn, by, at }, a push that waits for it; `again`: { side, prop, mode, at }, one hand on its way; `turn`, `net`,
 * `most`, `least` (m): the gesture now going on, how far it has spread in all, and the widest and the narrowest of that.
 */

import { THREE } from "../lib/three.js";
import { HAUL, PAY } from "../config/haul.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { insideBulwark, railTopNear } from "../world/hull.js";
import { GRAB_REACH } from "../config/interaction.js";
import { wrap } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { GROUPS_ROPE, GROUPS_ROPE_HAULED, GROUPS_ROPE_PASSES, GROUPS_ROPE_TAKEN } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { pocketMouth } from "../player/figure/places.js";
import { clampDepth, holdMaxDepth, holdMinDepth } from "./holds.js";
import { releaseGrab } from "./grab.js";
import { heldGrabWorld } from "./handHelpers.js";
import { handPlace } from "./handPlace.js";
import { eyeTo, gestureOf, otherOn, pullsNow, takeOn } from "./haul.js";

/** The player sends the hand to depth `to`: is that for the hand? As `pullsNow()`, which has the rest of it. Fingers open and close a little whenever they
 * touch or lift, and that changes nothing here. */
export function strokeNow(hold, to, source, now) {
  if (!hold.prop.tuning.hauled) return true;
  var pay = handState.pay, turn = gestureOf(source, now), by = hold.depthTarget - to;
  if (pay.turn !== turn) { pay.turn = turn; pay.net = pay.most = pay.least = 0; }
  pay.net += by;
  pay.most = Math.max(pay.most, pay.net);
  pay.least = Math.min(pay.least, pay.net);
  var pushed = by < 0 ? pay.most - pay.net : 0;
  if (by > 0 && pay.net - pay.least > PAY.meant) pay.due = null;
  if (pay.out === hold && pay.made !== turn && pushed > PAY.meant) {
    pay.due = { turn: turn, by: pushed, at: pay.due ? pay.due.at : now };
    nextPush(now);
    return false;
  }
  if (pay.out === hold && pay.net - pay.least > PAY.back) stop();
  var moves = pullsNow(hold, to, source, now);
  if (pay.out !== hold && pushed > PAY.meant && to >= PAY.right) isOut(hold, turn);
  return moves;
}
function isOut(hold, turn) {
  var pay = handState.pay;
  pay.out = hold;
  pay.made = turn;
  pay.offered = false;
  hold.prop.colliders.forEach(function (c) { if (c.collisionGroups() === GROUPS_ROPE_TAKEN) c.setCollisionGroups(GROUPS_ROPE); });   // out there it touches things again
  if (!pay.way) settle(handState.haul.way || wayOut(hold));
}
function settle(way) { var pay = handState.pay; pay.way = way; pay.faced = player.yaw; pay.stood = { x: player.x, z: player.z }; }
/** No longer paying out: what the free hand took is let go. */
function stop() {
  var pay = handState.pay, inner = pay.inner;
  pay.out = pay.inner = pay.due = null;
  pay.way = 0;
  if (inner && handState.hands[inner.handSide] === inner) releaseGrab(false, inner);
}
/** The end that goes out: the rope, as if it were drawn straight through the hand, leads that way ahead. It may have none left on that side, as with the
 * bare end. 0 if that line lies across. What is overboard counts as ahead, as in hauling. */
function wayOut(hold) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop), from = boatWorldToLocalPoint(heldGrabWorld(hold)), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  function lead(parts) {
    var on = 0, across = 0, n = Math.max(1, parts.length);
    parts.forEach(function (part) {
      var at = boatWorldToLocalPoint(part.body.translation()), x = from.x - at.x, z = from.z - at.z, by = x * sin + z * cos;
      on += insideBulwark(at.x, at.z) < 0 && by > -HAUL.beside ? Math.max(1, by) : by;
      across += x * cos - z * sin;
    });
    return { on: on / n, across: across / n };
  }
  var fore = lead(all.slice(i + 1)), back = lead(all.slice(0, i)), on = fore.on - back.on;
  return Math.abs(fore.across - back.across) * HAUL.across > Math.abs(on) || Math.abs(on) < PAY.least ? 0 : Math.sign(on);
}
/** The piece on the other side, still to go out. */
function backOf(hold) { var all = hold.prop.whole; return handState.pay.way && all[all.indexOf(hold.prop) - handState.pay.way]; }
/** What lies at the hip of the free hand, the rope leading straight there from the one that is out: { prop, y }, y along that piece. */
function atHip(hold) {
  var all = hold.prop.whole, half = worldState.rope.half, long = half * 2, depth = hold.depth;
  var hip = pocketMouth(-hold.handSide, new THREE.Vector3()), at = boatWorldToLocalPoint(hip);
  if (insideBulwark(at.x, at.z) < HAUL.near) { at.y = Math.max(at.y, railTopNear(at.x, at.z) + HAUL.over); hip = boatLocalToWorldPoint(at); }
  hold.depth = holdMaxDepth(hold.prop);   // where that hand is going
  var far = handPlace(hold).distanceTo(hip) + PAY.loose;
  hold.depth = depth;
  var along = all.indexOf(hold.prop) * long - hold.local.y - handState.pay.way * far, i = Math.max(0, Math.min(all.length - 1, Math.round(along / long)));
  return { prop: all[i], y: Math.max(-half, Math.min(half, i * long - along)) * PAY.within };
}
/** The free hand takes that, and has it at the hip. */
function takeInner(hold, now) {
  var pay = handState.pay, at = atHip(hold), inner = at.prop !== hold.prop && takeOn(at.prop, -hold.handSide, hold.mode);
  if (!inner) {   // out of reach yet: the next piece, by its far end
    at.y = pay.way * worldState.rope.half * PAY.within;
    inner = takeOn(backOf(hold), -hold.handSide, hold.mode);
  }
  if (inner) inner.local.set(0, at.y, 0);   // whatever is there, and not the middle of a piece
  handState.activeHand = hold.handSide;
  if (!inner) return;
  inner.depth = inner.depthTarget = holdMinDepth(inner.prop);
  pushNothing(inner);
  hold.depthTarget = holdMaxDepth(hold.prop);   // and the other finishes its stroke, as firmly held
  hold.tookOn = true;
  pay.inner = inner;
  pay.since = now;
  pay.offered = true;
}
/** On its way to the hip, and there, it does not push the chair they sit on, or anything else. Hauling has the piece touch things again whenever it starts or
 * stops to pass the rail, so this is once per frame. */
function pushNothing(inner) {
  inner.prop.colliders.forEach(function (c) {
    var now = c.collisionGroups();
    if (now === GROUPS_ROPE) c.setCollisionGroups(GROUPS_ROPE_TAKEN);
    else if (now === GROUPS_ROPE_HAULED) c.setCollisionGroups(GROUPS_ROPE_PASSES);
  });
}
/** With the rope taut from hand to hand they would pull against each other until both slip, as from a load: first the arm that is out gives way, then the one
 * at the hip. */
function giveWay(hold, inner) {
  var all = hold.prop.whole, a = all.indexOf(hold.prop), b = all.indexOf(inner.prop), half = worldState.rope.half, most = 0;
  function end(part, y) { return new THREE.Vector3(0, y, 0).applyQuaternion(quatOf(part.body)).add(part.body.translation()); }
  for (var i = Math.min(a, b); i < Math.max(a, b); i++) most = Math.max(most, end(all[i], -half).distanceTo(end(all[i + 1], half)));
  if (hold.firm) hold.firm.since = 0;
  if (inner.firm) inner.firm.since = 0;
  if (most < HAUL.ease) {   // and back, slower
    if (inner.depthTarget > holdMinDepth(inner.prop)) inner.depthTarget = clampDepth(inner.depthTarget - PAY.gives / 4, inner.prop);
    else hold.depthTarget = clampDepth(hold.depthTarget + PAY.gives / 4, hold.prop);
  } else if (hold.depthTarget > PAY.right) hold.depthTarget = Math.max(PAY.right, hold.depthTarget - PAY.gives);
  else inner.depthTarget = Math.min(PAY.near, inner.depthTarget + PAY.gives);
}
/** A push asked for with the rope right out: as soon as the other hand is there it carries on, and that one lets go. */
function nextPush(now) {
  var pay = handState.pay, due = pay.due, hold = pay.out, inner = pay.inner, back = backOf(hold), busy = handState.hands[-hold.handSide];
  if (inner ? now < pay.since + HAUL.reach * 1000 : back && !busy) {
    if (now > due.at + PAY.waits * 1000) pay.due = null;
    return;
  }
  pay.due = null;
  if (inner) {
    releaseGrab(false, hold);
    pay.inner = null;
    carry(inner, due.turn, due.by);
  } else if (back && !otherOn(hold)) {
    releaseGrab(false, hold);
    handState.activeHand = hold.handSide;   // what the other hand is busy with is not to feel the rest of it
    handState.wheelDepthGuardUntil = now + HAUL.again * 1000;
    pay.again = { side: hold.handSide, prop: back, mode: hold.mode, at: now + HAUL.again * 1000, turn: due.turn };
  }
}
/** The rest of the gesture is that hand's, and so is the `by` m it has gone already. */
function carry(hold, turn, by) {
  var pay = handState.pay;
  handState.activeHand = hold.handSide;
  hold.pulled = true;
  hold.turn = turn;
  if (turn && turn === inputState.twoTouch) turn.holdRef = hold;
  hold.depthTarget = clampDepth(hold.depthTarget + by, hold.prop);
  hold.depthSamples = [{ t: performance.now(), d: hold.depthTarget, src: "grab" }];
  pay.out = null;
  if (hold.depthTarget >= PAY.right) isOut(hold, turn);
}
/** The loose rope dragged after the hand would whip: no piece goes faster than in hauling. */
function calm() {
  (worldState.rope.segments || []).forEach(function (part) {
    [["linvel", "setLinvel", PAY.calm], ["angvel", "setAngvel", PAY.turns]].forEach(function (of) {
      var v = part.body[of[0]](), much = Math.hypot(v.x, v.y, v.z) / of[2];
      if (much > 1) part.body[of[1]]({ x: v.x / much, y: v.y / much, z: v.z / much }, true);
    });
  });
}
/** Once per frame, after `updateHaul()`. */
export function updatePayOut(now) {
  var pay = handState.pay, again = pay.again, hold = pay.out, inner = pay.inner;
  if (again && now >= again.at) {
    pay.again = null;
    if (!handState.hands[again.side]) {
      var took = takeOn(again.prop, again.side, again.mode);
      if (took) carry(took, again.turn, 0);
    }
  }
  if (pay.way && (handState.hands[1] || handState.hands[-1])) calm();
  if (inner && handState.hands[inner.handSide] !== inner) { pay.inner = inner = null; }
  if (!hold || handState.hands[hold.handSide] !== hold) {
    if (hold) { pay.out = pay.inner = pay.due = null; if (inner) handState.activeHand = inner.handSide; }
    if (!handState.hands[1] && !handState.hands[-1] && !pay.again) pay.way = 0;
    return;
  }
  // As in hauling: turned round, or walked to where it leads the other way; at its end only that matters.
  var turned = Math.abs(wrap(player.yaw - pay.faced)) > HAUL.turned, walked = pay.stood && Math.hypot(player.x - pay.stood.x, player.z - pay.stood.z) > HAUL.walked;
  if (handState.activeHand === hold.handSide && (turned || walked || !backOf(hold))) {
    var way = wayOut(hold), was = pay.way;
    if (way && way !== was) {
      if (inner) { releaseGrab(false, inner); pay.inner = inner = null; }
      pay.offered = false;
    }
    if (way) settle(way);
  }
  if (inner && eyeTo(inner.prop) > GRAB_REACH + HAUL.slack) { releaseGrab(false, inner); pay.inner = null; }
  else if (!inner && (!pay.offered || pay.due) && backOf(hold) && handState.activeHand === hold.handSide && hold.depth > PAY.right - HAUL.there
    && !handState.hands[-hold.handSide] && !handState.pocketAnims[-hold.handSide]) takeInner(hold, now);
  if (pay.inner) { pushNothing(pay.inner); giveWay(hold, pay.inner); }
  if (pay.due) nextPush(now);
}
