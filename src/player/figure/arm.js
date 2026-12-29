/**
 * @module player/figure/arm
 * One arm of the player's figure, once its body stands. `poseArm()` tells what the hand does now, and so where it goes and
 * which way its elbow would like to point: it holds something, follows a throw, rests on the rail (capHand.js), a thigh or
 * the table, or just swings. Then the elbow goes that way as far as a shoulder allows (joints.js), out of walls.
 *
 * To add something for it to do: give `hand.grip` a place, call `changed()` when that begins and ends, and
 * give `elbowWish()` a direction if the usual one will not do. All else follows.
 */

import { THREE } from "../../lib/three.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { PEEK } from "../../config/peek.js";
import { player } from "../../state/player.js";
import { boatLocalToWorldDir } from "../../physics/boatPhysics.js";
import { poseCapArm, restOnCap } from "./capHand.js";
import { changed, throwDir } from "./hands.js";
import { outOfTrunk, possibleElbow, swingElbow, throughTrunk } from "./joints.js";
import { bend, FOREARM, reach, THIGH, UPPER_ARM } from "./limbs.js";
import { overTheEdge } from "./rail.js";
import { smooth } from "./steps.js";
import { inWall, keepOutOfWalls } from "./walls.js";

var V = THREE.Vector3;
var UP = new V(0, 1, 0);
var _p = new V(), _v = new V(), _w = new V();

/* ----- Where the hand goes ----- */

/** Where an empty hand rests on this side when seated: on the table, or else on the thigh. */
function restSeated(side, thigh) {
  var sit = player.sit, T = P.sitTable, s = Math.sin(sit.face), c = Math.cos(sit.face);
  if (!sit.plan.table) return new V(0, -THIGH * P.sitThigh, -P.sitThighUp).applyQuaternion(thigh.turn).add(thigh.at);
  return boatLocalToWorldDir({ x: -s * T.ahead + c * side * T.aside, y: T.up, z: -c * T.ahead - s * side * T.aside });
}

/** In a crouch for what the other hand holds, a free hand leans on its thigh; and seated, there or on the table.
 * `thigh`: where that would be. */
function restOnThigh(hands, hand, thigh, walk) {
  var busy = hands.all.some(function (other) { return other.hold; });
  var on = !hand.hold && (player.sit.phase && player.sit.by > P.sitHands ||
    busy && walk < 0.4 && hands.crouch > (hand.onThigh ? 0.08 : 0.14));
  if (on !== hand.onThigh) { if (!hand.hold) changed(hand); hand.onThigh = on; }
  if (on) hand.grip = (hand.grip || new V()).copy(thigh);
}

/** Where the hand is now: `swinging` when free, else on its grip, moving over in between. Null: just swing. */
function placeHand(hand, swinging, shoulder, chestTurn) {
  hand.shoulder.copy(shoulder);
  if (hand.thrown && !hand.grip) {
    if (hand.t < P.throwOut + P.throwBack) return followThrough(hand, swinging, shoulder);
    hand.thrown = null;
  }
  // Further away, it takes a little longer, and meets what comes flying.
  var far = hand.hold ? Math.max(0, Math.min(1, hand.took.length() - 1.4)) : 0;
  var u = smooth(hand.t / (hand.hold ? hand.on + P.handFar * far : P.handOff));
  if (!hand.grip && u >= 1) { hand.at.copy(swinging); return null; }
  _p.copy(hand.from).applyAxisAngle(UP, player.yaw).add(shoulder);
  hand.at.copy(_p.lerp(hand.grip || swinging, u));
  // In front of its shoulder, not through it: from overhead down to its side, the elbow would whip round.
  var near = !hand.grip && u < 1 ? hand.at.distanceTo(shoulder) : P.handRound;
  if (near < P.handRound) hand.at.add(_p.set(0, 0, -Math.sin(Math.PI * u) * Math.sqrt(P.handRound * P.handRound - near * near)).applyQuaternion(chestTurn));
  return hand.at;
}
/** Out along the throw to the arm's full length, then down across the body and back to its side. */
function followThrough(hand, swinging, shoulder) {
  var out = new V().copy(shoulder).addScaledVector(throwDir(hand), P.throwArm);
  if (hand.t < P.throwOut) {
    var u = hand.t / P.throwOut;
    _p.copy(hand.from).applyAxisAngle(UP, player.yaw).add(shoulder);
    return hand.at.copy(_p.lerp(out, u * (2 - u)));   // as fast as the throw, then slower
  }
  var down = new V(-hand.side * 0.12, 0.98, -0.34).applyAxisAngle(UP, player.yaw), w = smooth((hand.t - P.throwOut) / P.throwBack);
  return hand.at.copy(out.lerp(down, w).lerp(down.lerp(swinging, w), w));
}
/** How long this arm may get, in arm lengths. What is still on its way to the hand is met, not run after. */
function armMost(hand) {
  var coming = hand.hold && hand.hold.prop.kind === "free" ? 1 - smooth((hand.since - 0.3) / 0.3) : 0;
  return P.armMost + (P.armMeets - P.armMost) * coming;
}

/* ----- Where the elbow goes ----- */

/** How far a hand is up close before the face, 0..1: from its shoulder, in the chest's own directions. */
function handUp(from) {
  return smooth((from.y - P.elbowUpFrom) / (P.elbowUpBy - P.elbowUpFrom)) * smooth((P.elbowUpFar - from.length()) / (P.elbowUpFar - P.elbowUpNear));
}

/** Which way the elbow would like to point, from the shoulder; `hanging`: as it does by itself. */
function elbowWish(hand, hanging, chestTurn, toChest) {
  if (!hand.grip) return hanging;
  // From the chest, not the world: bent over, straight down would be in front of it.
  return hanging.set(P.elbowHeld[0] * hand.side, P.elbowHeld[1], P.elbowHeld[2])
    // Up before the face that is the way away from the hand: what is left of it would be across the chest, or behind.
    .lerp(_v.set(P.elbowUp[0] * hand.side, P.elbowUp[1], P.elbowUp[2]), handUp(_w.copy(hand.at).sub(hand.shoulder).applyQuaternion(toChest)))
    // Reaching out over the rail the elbow comes out to its side, over the cap. From the chest that too: from the rail, looking
    // across, it was behind the arm, as far one way round as the other.
    .lerp(_p.set(P.elbowOver[0] * hand.side, P.elbowOver[1], 0), overTheEdge(hand.shoulder, hand.at))
    .applyQuaternion(chestTurn);
}

/**
 * How far the shoulder itself slides after the hand (`hand.slid`, from the chest): up and forward, never down.
 * Only of an arm that holds something or follows a throw. It sets off before the arm is quite straight, and never gets
 * all the way: so nothing jumps. `hand.shoulder` stays where it is without this, for what is held goes by that (handPlace.js).
 */
function slideShoulder(hand, toChest, dt) {
  var want = _v.set(0, 0, 0), S = P.slide;
  if (hand.hold && !hand.cap || hand.thrown) {
    want.copy(hand.at).sub(hand.shoulder).applyQuaternion(toChest);
    var far = want.length(), over = Math.max(0, far - S.from);
    // Not for a hand on the other side: that would only fold the upper arm across the chest.
    var across = smooth(-want.x * hand.side / Math.max(0.01, far) / S.across);
    want.multiplyScalar((1 - across) * S.most * (1 - Math.exp(-over / S.most)) / Math.max(0.01, far));
    want.set(hand.side * Math.max(0, Math.min(S.out, want.x * hand.side)), Math.max(0, want.y), Math.min(S.back, want.z));
  }
  hand.slid.lerp(want, dt > 0 ? 1 - Math.exp(-dt * S.rate) : 1);
  if (hand.slid.lengthSq() < 1e-7 && !want.lengthSq()) hand.slid.set(0, 0, 0);
}

/** An arm that reaches for something, or swings where a wall is. */
function poseFreeArm(hand, upper, fore, wish, socket, toChest, dt) {
  var chestTurn = socket.chest.turn;
  // Whatever moved the hand there, the shoulder only does what a shoulder can.
  var pole = hand.pole.clone().applyQuaternion(chestTurn), most = P.elbowSpin * dt;
  if (hand.capped) pole.copy(hand.elbow).sub(socket.at);   // from where it lay
  swingElbow(pole, wish, 1 - Math.exp(-dt * P.elbowRate), most, socket, hand.at, UPPER_ARM, FOREARM, inWall);
  hand.pole.copy(pole).applyQuaternion(toChest);   // kept from the chest, and turns with it
  var away = pole.clone().negate();   // the thumb away from the elbow
  reach(upper, fore, socket.at, hand.at, UPPER_ARM, FOREARM, pole, away);
  // The elbow comes off the cap in a moment; and out of the chest, should there have been no way round it.
  if (hand.capped) hand.lift.copy(hand.elbow).sub(fore.at);
  hand.elbow.copy(fore.at);
  hand.lift.multiplyScalar(dt > 0 ? Math.exp(-dt * PEEK.elbowEase) : 0);
  hand.capped = false;
  if (hand.lift.lengthSq() > 1e-6) possibleElbow(hand.elbow.add(hand.lift), most, socket, hand.at);
  // That push changes only so fast: from before the chest to behind it the elbow goes, and does not leap.
  _p.copy(hand.elbow); outOfTrunk(_p, socket).sub(hand.elbow).applyQuaternion(toChest).sub(hand.push);
  hand.push.add(dt > 0 ? _p.clampLength(0, P.elbowPush * dt) : _p);
  hand.elbow.add(_p.copy(hand.push).applyQuaternion(chestTurn));
  if (hand.elbow.distanceToSquared(fore.at) > 1e-8) bend(upper, fore, socket.at, hand.elbow, hand.at, UPPER_ARM, FOREARM, away, away);
}

/**
 * Pose the arm of `hand`. `limbs` has the body and the legs where they are this frame, and this arm as it swings by itself.
 * `square`: the way the chest faces a rail it leans on, else the view; `walk`: 0..1, how much it walks.
 */
export function poseArm(hands, hand, limbs, feet, square, walk, dt) {
  var side = hand.side > 0 ? "right " : "left ", upper = limbs[side + "upper arm"], fore = limbs[side + "forearm"], thigh = limbs[side + "thigh"];
  var chestTurn = limbs.chest.turn, toChest = chestTurn.clone().invert(), sit = player.sit;
  var swinging = new V(0, -FOREARM, 0).applyQuaternion(fore.turn).add(fore.at);
  restOnThigh(hands, hand, sit.phase && sit.by > P.sitHands ? restSeated(hand.side, thigh)
    : new V(0, -THIGH * 0.72, -0.1).applyQuaternion(thigh.turn).add(thigh.at), walk);
  restOnCap(hands, hand, feet, dt);
  var natural = fore.at.clone(), socket = { side: hand.side, chest: limbs.chest, at: upper.at.clone() };
  // The elbow hangs down, out and back; it comes over from where it swung, and trails a little.
  var hanging = fore.at.clone().sub(upper.at).addScaledVector(_v.copy(swinging).sub(upper.at), -0.46);
  upper.root.set(0, 0, 0);
  if (!placeHand(hand, swinging, upper.at, chestTurn)) {
    if (!hand.apart) hand.pole.copy(hanging).normalize().applyQuaternion(toChest);
    var kept = keepOutOfWalls(fore.at.clone()) || throughTrunk(socket, fore.at, swinging);
    if (!keepOutOfWalls(swinging) && !kept && !hand.apart && !hand.slid.lengthSq()) { hand.elbow.copy(fore.at); hand.lift.set(0, 0, 0); hand.push.set(0, 0, 0); hand.capped = false; return; }
    hand.at.copy(swinging);
  } else if (!hand.grip) { keepOutOfWalls(hand.at); outOfTrunk(hand.at, socket); }
  hand.at.sub(upper.at).clampLength(0, (UPPER_ARM + FOREARM) * armMost(hand)).add(upper.at);
  slideShoulder(hand, toChest, dt);
  socket.at.add(_p.copy(hand.slid).applyQuaternion(chestTurn));
  upper.root.copy(_p).negate();
  if (hand.cap) poseCapArm(hand, upper, fore, socket, square, dt);
  else poseFreeArm(hand, upper, fore, elbowWish(hand, hanging, chestTurn, toChest), socket, toChest, dt);
  hand.apart = !!hand.grip || hand.elbow.distanceTo(natural) > P.elbowBack;
}
