/**
 * @module player/figure/pose
 * Poses the limbs of the player's figure round its feet (steps.js), in the order of `poseBody()`: its eyes are where the camera
 * is, its chest moves as recorded and leans for what is held (hands.js), its legs reach from the hips to the feet, and
 * then its arms do what they have to (arm.js). To bend or move the body for something new, add a step there, with trunk.js. World directions, measured from the point on the floor the player stands at. Nothing here moves the player.
 */

import { THREE } from "../../lib/three.js";
import { smooth, wrap } from "../../lib/maths.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { addLoop, LOOPS, ORDER } from "../../figure/recordings.js";
import { eachLimb } from "../../figure/shape.js";
import { player } from "../../state/player.js";
import { boatState } from "../../state/boat.js";
import { activeBoatQuat, boatLocalToWorldDir, boatLocalToWorldPoint } from "../../physics/boatPhysics.js";
import { viewFromFeet } from "../eyes.js";
import { bodyPeek } from "../peek.js";
import { poseArm } from "./arm.js";
import { findGrips, followFace, leanToGrips } from "./hands.js";
import { ANKLE, BALL, HEEL, HIP, reach, SHIN, THIGH, UPPER_ARM } from "./limbs.js";
import { noteFace } from "./nearFace.js";
import { clearOfRail } from "./rail.js";
import { bow } from "./steps.js";
import { bendOver, eyesTo, join, moveTrunk, shoulderAt, turnChest } from "./trunk.js";

var V = THREE.Vector3, Q = THREE.Quaternion;
var UP = new V(0, 1, 0), RIGHT = new V(1, 0, 0);
var _q = new Q(), _p = new V(), _v = new V();

/** Each limb: where its upper joint is (`at`), how it is turned (`turn`), how far it is stretched (`long`), and where
 * from there its topmost end stays (`root`): an arm's on the chest, when its shoulder slides. */
export function newPose() {
  var limbs = {}, turns = {};
  eachLimb(function (limb, name) { limbs[name] = { at: new V(), turn: new Q(), long: 1, root: new V() }; });
  ORDER.forEach(function (name) { turns[name] = new Q(); });
  return { limbs: limbs, rec: { turns: turns, side: 0, tall: 0 }, stand: 0, sink: 0, railUp: 0, railBack: 0,
    ankles: [new V(), new V()], soles: [new Q(), new Q()] };
}

function recorded(pose, steps, dt) {
  var rec = pose.rec;
  ORDER.forEach(function (name) { rec.turns[name].set(0, 0, 0, 0); });
  pose.stand = (pose.stand + dt / LOOPS.stand.time) % 1;
  addLoop(rec, LOOPS.stand, pose.stand, 1 - steps.walk);
  // The recording's right foot lands at `P.landsAt`; backwards it plays in reverse.
  var round = player.bobPhase / Math.PI / 2 - 0.5, back = steps.backwards;
  [[round, 1 - back], [-round, back]].forEach(function (way) {
    var at = P.landsAt + way[0];
    addLoop(rec, LOOPS.walk, at - Math.floor(at), steps.walk * way[1]);
  });
  ORDER.forEach(function (name) { rec.turns[name].normalize(); });
}

/** Ankle and sole of a foot rolled `pitch` over its ball (or, toes up, its heel). Up on its toes in a peek, at least that far. */
function placeFoot(foot, feet, ankle, sole, heels) {
  var pitch = Math.max(foot.pitch, player.peek.toes, heels);
  var from = pitch > 0 ? -BALL : HEEL, c = Math.cos(pitch), s = Math.sin(pitch);
  var ahead = from * c + ANKLE * s - from, up = ANKLE * c - from * s;
  _v.set(foot.at.x - Math.sin(foot.yaw) * ahead, foot.at.y + up, foot.at.z - Math.cos(foot.yaw) * ahead);
  ankle.copy(boatLocalToWorldPoint(_v)).sub(feet);
  sole.copy(activeBoatQuat()).multiply(_q.setFromAxisAngle(UP, foot.yaw)).multiply(_q.setFromAxisAngle(RIGHT, -pitch));
}

/** A foot in the air does not trail further than its leg reaches; it is let go of the floor, and set down, gently. */
function bringAlong(foot, hip, ankle) {
  var s = foot.swing;
  if (!s) return;
  var u = s.start === null ? s.t / s.time : (player.bobPhase / Math.PI - (foot.side > 0 ? 1 : 0));
  if (s.start !== null) u = (u - 2 * Math.floor(u / 2) - s.start) / (2 - s.start);
  var most = P.airStretch + 0.15 * (1 - smooth(u / 0.35) + smooth((u - 0.75) / 0.25));
  ankle.sub(hip).clampLength(0, (THIGH + SHIN) * most).add(hip);
}

/** Which way hips and chest face, and `square`: the chest if it did not look aside, on a rail it leans on. World, rad. */
function facing(steps, peek) {
  var view = player.yaw, hips = steps.hips + boatState.yaw, chest = view + wrap(hips - view) * P.chestLag;
  // Leaning on the rail the chest stays nearly square to it, and the head does the turning.
  var square = peek.by ? Math.atan2(-peek.rail.x, -peek.rail.z) + boatState.yaw : view;
  chest += wrap(square + wrap(view - square) * P.peekTwist - chest) * smooth(peek.by * 1.5);
  // Seated, the hips stay as the seat has them, and chest and neck share a look aside.
  chest += wrap(hips + wrap(view - hips) * P.sitTwist - chest) * smooth(player.sit.low);
  return { hips: hips, chest: chest, square: square };
}
var _lean = new Q();
/** Turned `about` the mast and bent `forward`; a little uphill against the roll (`_lean`), like anyone keeping their feet. */
function turned(limb, about, forward) {
  return limb.copy(_lean).multiply(_q.setFromAxisAngle(UP, about)).multiply(_q.setFromAxisAngle(RIGHT, -forward));
}
/** How far it is bent already towards where the player looks, when bent over by `by` towards `way`. */
function aheadOf(way, by) { return -(way.x * Math.sin(player.yaw) + way.z * Math.cos(player.yaw)) * by; }

/** Hips, chest and head as they stand, lean on a rail or sit, with nothing held. */
function standTrunk(L, rec, face, peek) {
  var deckUp = _v.copy(UP).applyQuaternion(activeBoatQuat()), sit = player.sit, low = smooth(sit.low), ahead = 0;
  _lean.setFromUnitVectors(UP, new V(-deckUp.x * P.againstRoll, 1, -deckUp.z * P.againstRoll).normalize());
  var bend = -player.pitch * (player.pitch > 0 ? P.lookBack : P.lookDown) + P.bow * bow();
  turned(L.pelvis.turn, face.hips, bend * 0.3).multiply(rec.pelvis);
  turned(L.chest.turn, face.chest, bend).multiply(rec.chest);
  if (peek.tip) {   // over the rail, out towards the sea, or over a drawer
    var out = boatLocalToWorldDir(peek.rail, new V()).setY(0).normalize();
    ahead += aheadOf(out, peek.tip);
    bendOver(L, out, peek.tip, P.tipHips);
  }
  if (low) {
    // Bent as far as brings the eyes to where they are: over the table, or aside. And forward on the way down and up.
    var over = boatLocalToWorldDir({ x: sit.x, y: 0, z: sit.z }, new V()).setY(0), way = sit.face + boatState.yaw;
    var rise = P.sitRise * Math.sin(Math.PI * low) * P.sitTorso;
    over.x -= Math.sin(way) * rise; over.z -= Math.cos(way) * rise;
    var tip = Math.min(P.sitTip, Math.asin(Math.min(1, over.length() / P.sitTorso)));
    if (tip > 1e-4) { ahead += aheadOf(over.normalize(), tip); bendOver(L, over, tip, 0.4); }
  }
  L.head.turn.setFromAxisAngle(UP, player.yaw).multiply(_q.setFromAxisAngle(RIGHT,
    Math.max(player.pitch, -bend - Math.max(0, ahead) - P.neck)));
  eyesTo(L, viewFromFeet());
  if (low) {   // and its hips on the seat, wherever that puts its head
    // Over it well before they are down on it, or they would pass through its back.
    boatLocalToWorldDir({ x: Math.sin(sit.face) * P.sitBack, y: P.sitHip, z: Math.cos(sit.face) * P.sitBack }, _p);
    var high = L.pelvis.at.y + (_p.y - L.pelvis.at.y) * low;
    L.pelvis.at.lerp(_p, smooth(sit.low * 2.5)).y = high;
    join(L);
  }
}

/** Towards what is held. This may take the head off the camera: only the shadow shows it. */
function leanForHands(L, hands, feet, dt) {
  function shoulder(side, out) { return shoulderAt(L, side, out); }
  findGrips(hands, shoulder, feet, dt);
  leanToGrips(hands, shoulder, dt);
  turnChest(L, hands.turn);
  bendOver(L, hands.dir, hands.tip, P.tipHips);
  moveTrunk(L, _v.copy(hands.dir).multiplyScalar(hands.hips).addScaledVector(UP, -hands.crouch));
}

/** Where the hip joint of that side is. */
function hipAt(L, side) { return new V(HIP[0] * side, HIP[1], 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at); }

/** The feet where they stand, and the hips down as far as the legs need to reach both. */
function sinkToFeet(pose, steps, crouch, feet, dt) {
  var need = 0, full = (THIGH + SHIN) * P.legStretch;
  steps.feet.forEach(function (foot, i) {
    var a = pose.ankles[i], hip = hipAt(pose.limbs, foot.side);
    placeFoot(foot, feet, a, pose.soles[i], Math.min(P.toeOff, pose.railUp * P.railHeels));
    var flat = Math.hypot(hip.x - a.x, hip.z - a.z), top = a.y + Math.sqrt(Math.max(0.1, full * full - flat * flat));
    // A foot in the air only counts as it comes down.
    var s = foot.swing, u = !s ? 1 : s.start === null ? s.t / s.time : 0.6;
    need = Math.max(need, hip.y - top - 0.25 * (1 - smooth((u - 0.3) / 0.7)));
  });
  pose.sink += (Math.min(need, P.sinkMost, P.lowMost - crouch) - pose.sink) * (dt > 0 ? 1 - Math.exp(-dt * (need > pose.sink ? 15 : 9)) : 1);
  moveTrunk(pose.limbs, _v.set(0, -pose.sink, 0));
}

/** Lying on the rail, or against it, not in it. */
function keepOffRail(pose, dt) {
  var clear = clearOfRail(pose.limbs), k = dt > 0 ? 1 - Math.exp(-dt * P.railRate) : 1;
  pose.railUp += (clear.up - pose.railUp) * k; pose.railBack += (clear.back - pose.railBack) * k;
  _v.set(0, pose.railUp, 0);
  if (clear.out) _v.addScaledVector(clear.out, -pose.railBack);
  moveTrunk(pose.limbs, _v);
}

/** From the hip to a foot that stands, or swings. */
function poseLeg(pose, steps, foot, i) {
  var L = pose.limbs, side = foot.side > 0 ? "right " : "left ", hip = hipAt(L, foot.side), ankle = pose.ankles[i];
  bringAlong(foot, hip, ankle);
  var knee = new V(0, 0, -1).applyAxisAngle(UP, boatState.yaw + steps.hips + wrap(foot.yaw - steps.hips) * 0.6);
  reach(L[side + "thigh"], L[side + "shin"], hip, ankle, THIGH, SHIN, knee);
  L[side + "foot"].at.copy(ankle);
  L[side + "foot"].turn.copy(pose.soles[i]);
}
/** Each arm as it swings by itself, with the other leg, on top of what was recorded. */
function hangArm(L, rec, steps, side, chest) {
  var name = side > 0 ? "right " : "left ", upper = L[name + "upper arm"], fore = L[name + "forearm"];
  var swing = Math.cos(player.bobPhase - (side > 0 ? 0 : Math.PI)) * steps.walk * player.stride * (1 - 2 * steps.backwards);
  turned(upper.turn, chest, -swing * P.armSwing).multiply(rec[name + "upper arm"]);
  turned(fore.turn, chest, -swing * P.foreSwing).multiply(rec[name + "forearm"]);
  shoulderAt(L, side, upper.at);
  fore.at.set(0, -UPPER_ARM, 0).applyQuaternion(upper.turn).add(upper.at);
  upper.long = fore.long = 1;
}

/** Pose every limb for this frame. `feet`: where the player stands, in the world. */
export function poseBody(pose, steps, hands, feet, dt) {
  recorded(pose, steps, dt);
  var L = pose.limbs, rec = pose.rec.turns, peek = bodyPeek(), face = facing(steps, peek);
  standTrunk(L, rec, face, peek);
  leanForHands(L, hands, feet, dt);
  sinkToFeet(pose, steps, hands.crouch, feet, dt);
  keepOffRail(pose, dt);
  // The body is where it stays: its face, its legs, and last the arms, which go by where all else is.
  noteFace(L.head);
  followFace(hands, feet);
  steps.feet.forEach(function (foot, i) { poseLeg(pose, steps, foot, i); });
  hands.all.forEach(function (hand) {
    hangArm(L, rec, steps, hand.side, face.chest);
    poseArm(hands, hand, L, feet, face.square, steps.walk, dt);
  });
}
