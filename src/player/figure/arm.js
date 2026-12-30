/**
 * @module player/figure/arm
 * One arm of the player's figure, once its body stands. `poseArm()` tells what the hand does now, and so where it goes and
 * which way its elbow would like to point: it holds something, follows a throw, rests on the rail (capHand.js), a thigh or
 * the table, or just swings. Shoulder and elbow follow from that (joints.js).
 *
 * To add something for it to do: give `hand.grip` a place, call `changed()` when that begins and ends, and
 * give `elbowWish()` a direction if the usual one will not do. All else follows.
 */

import { THREE } from "../../lib/three.js";
import { smooth } from "../../lib/maths.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { player } from "../../state/player.js";
import { boatLocalToWorldDir } from "../../physics/boatPhysics.js";
import { poseCapArm, restOnCap } from "./capHand.js";
import { changed, throwDir } from "./hands.js";
import { handClear, hangs, newArm, slideShoulder, swingArm } from "./joints.js";
import { FOREARM, THIGH, UPPER_ARM } from "./limbs.js";
import { overTheEdge } from "./rail.js";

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
function elbowWish(hand, hanging, chestTurn) {
  if (!hand.grip) return hanging;
  var toChest = chestTurn.clone().invert();
  // From the chest, not the world: bent over, straight down would be in front of it.
  return hanging.set(P.elbowHeld[0] * hand.side, P.elbowHeld[1], P.elbowHeld[2])
    // Up before the face that is the way away from the hand: what is left of it would be across the chest, or behind.
    .lerp(_v.set(P.elbowUp[0] * hand.side, P.elbowUp[1], P.elbowUp[2]), handUp(_w.copy(hand.at).sub(hand.shoulder).applyQuaternion(toChest)))
    // Reaching out over the rail the elbow comes out to its side, over the cap. From the chest that too: from the rail, looking
    // across, it was behind the arm, as far one way round as the other.
    .lerp(_p.set(P.elbowOverRail[0] * hand.side, P.elbowOverRail[1], 0), overTheEdge(hand.shoulder, hand.at))
    .applyQuaternion(chestTurn);
}

/**
 * Pose the arm of `hand`. `limbs` has the body and the legs where they are this frame, and this arm as it swings by itself.
 * `square`: the way the chest faces a rail it leans on, else the view; `walk`: 0..1, how much it walks.
 */
export function poseArm(hands, hand, limbs, feet, square, walk, dt) {
  var arm = newArm(hand.side, limbs), thigh = limbs[(hand.side > 0 ? "right " : "left ") + "thigh"], sit = player.sit;
  var chestTurn = limbs.chest.turn, swinging = new V(0, -FOREARM, 0).applyQuaternion(arm.fore.turn).add(arm.fore.at);
  restOnThigh(hands, hand, sit.phase && sit.by > P.sitHands ? restSeated(hand.side, thigh)
    : new V(0, -THIGH * 0.72, -0.1).applyQuaternion(thigh.turn).add(thigh.at), walk);
  restOnCap(hands, hand, feet, dt);
  // The elbow hangs down, out and back; it comes over from where it swung, and trails a little.
  var hanging = arm.natural.clone().sub(arm.at).addScaledVector(_v.copy(swinging).sub(arm.at), -0.46);
  if (!placeHand(hand, swinging, arm.at, chestTurn)) {
    if (hangs(arm, hand, hanging, swinging)) return;
    hand.at.copy(swinging);
  } else if (!hand.grip) handClear(arm, hand.at);
  hand.at.sub(arm.at).clampLength(0, (UPPER_ARM + FOREARM) * armMost(hand)).add(arm.at);
  slideShoulder(arm, hand, dt);
  if (hand.cap) poseCapArm(hand, arm, square, dt);
  else swingArm(arm, hand, elbowWish(hand, hanging, chestTurn), dt);
}
