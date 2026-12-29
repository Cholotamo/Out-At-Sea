/**
 * @module player/figure/pose
 * Poses the limbs of the player's figure round its feet (steps.js): its eyes are where the camera
 * is, its chest moves as recorded and leans for what is held (hands.js), its legs reach from the hips to the feet, and
 * then its arms do what they have to (arm.js). World directions, measured from the point on the floor the player stands at. Nothing here moves the player.
 */

import { THREE } from "../../lib/three.js";
import { NECK_TO_EYES } from "../../config/boat.js";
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
import { ANKLE, BALL, HEEL, HIP, NECK, reach, SHIN, SHOULDER, THIGH, UPPER_ARM, WAIST } from "./limbs.js";
import { noteFace } from "./nearFace.js";
import { clearOfRail } from "./rail.js";
import { bow, smooth, wrap } from "./steps.js";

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

/** Pose every limb for this frame. `feet`: where the player stands, in the world. */
export function poseBody(pose, steps, hands, feet, dt) {
  recorded(pose, steps, dt);
  var L = pose.limbs, rec = pose.rec.turns, yaw = boatState.yaw, view = player.yaw;
  var hips = steps.hips + yaw, chest = view + wrap(hips - view) * P.chestLag, peek = bodyPeek();
  // Leaning on the rail the chest stays nearly square to it, and the head does the turning.
  var square = peek.by ? Math.atan2(-peek.rail.x, -peek.rail.z) + yaw : view;
  chest += wrap(square + wrap(view - square) * P.peekTwist - chest) * smooth(peek.by * 1.5);
  // Seated, the hips stay as the seat has them, and chest and neck share a look aside.
  var sit = player.sit, w = smooth(sit.low);
  chest += wrap(hips + wrap(view - hips) * P.sitTwist - chest) * w;
  var bend = -player.pitch * (player.pitch > 0 ? P.lookBack : P.lookDown) + P.bow * bow();

  // A little uphill against the roll, like anyone keeping their feet.
  var deckUp = _v.copy(UP).applyQuaternion(activeBoatQuat());
  var lean = new Q().setFromUnitVectors(UP, new V(-deckUp.x * P.againstRoll, 1, -deckUp.z * P.againstRoll).normalize());
  function turned(limb, about, forward) {
    return limb.copy(lean).multiply(_q.setFromAxisAngle(UP, about)).multiply(_q.setFromAxisAngle(RIGHT, -forward));
  }
  turned(L.pelvis.turn, hips, bend * 0.3).multiply(rec.pelvis);
  turned(L.chest.turn, chest, bend).multiply(rec.chest);
  // Bent over the rail, out towards the sea, or over a drawer.
  var over = new V(), ahead = 0, face = sit.face + yaw;
  if (peek.tip) {
    boatLocalToWorldDir(peek.rail, over).setY(0).normalize();
    ahead = -(over.x * Math.sin(view) + over.z * Math.cos(view)) * peek.tip;
    over.crossVectors(UP, over);
    L.pelvis.turn.premultiply(_q.setFromAxisAngle(over, peek.tip * P.tipHips));
    L.chest.turn.premultiply(_q.setFromAxisAngle(over, peek.tip));
  }
  if (w) {
    // Bent as far as brings the eyes to where they are: over the table, or aside. And forward on the way down and up.
    boatLocalToWorldDir({ x: sit.x, y: 0, z: sit.z }, over).setY(0);
    var rise = P.sitRise * Math.sin(Math.PI * w) * P.sitTorso;
    over.x -= Math.sin(face) * rise; over.z -= Math.cos(face) * rise;
    var tip = Math.min(P.sitTip, Math.asin(Math.min(1, over.length() / P.sitTorso)));
    if (tip > 1e-4) {
      over.normalize();
      ahead -= (over.x * Math.sin(view) + over.z * Math.cos(view)) * tip;
      over.crossVectors(UP, over);
      L.pelvis.turn.premultiply(_q.setFromAxisAngle(over, tip * 0.4));
      L.chest.turn.premultiply(_q.setFromAxisAngle(over, tip));
    }
  }
  L.head.turn.setFromAxisAngle(UP, view).multiply(_q.setFromAxisAngle(RIGHT,
    Math.max(player.pitch, -bend - Math.max(0, ahead) - P.neck)));

  // From the hips up, then all of it moved so the eyes are where the camera is.
  L.pelvis.at.set(0, 0, 0);
  L.chest.at.set(0, WAIST, 0).applyQuaternion(L.pelvis.turn);
  L.head.at.set(0, NECK, 0).applyQuaternion(L.chest.turn).add(L.chest.at);
  var shift = new V(0, NECK_TO_EYES.up, -NECK_TO_EYES.ahead).applyQuaternion(L.head.turn).add(L.head.at).negate();
  shift.add(viewFromFeet());

  // Towards what is held. This may take the head off the camera: only the shadow shows it.
  [L.pelvis, L.chest, L.head].forEach(function (limb) { limb.at.add(shift); });
  if (w) {   // and its hips on the seat, wherever that puts its head
    // Over it well before they are down on it, or they would pass through its back.
    boatLocalToWorldDir({ x: Math.sin(sit.face) * P.sitBack, y: P.sitHip, z: Math.cos(sit.face) * P.sitBack }, _p);
    var above = smooth(sit.low * 2.5), high = L.pelvis.at.y + (_p.y - L.pelvis.at.y) * w;
    L.pelvis.at.lerp(_p, above).y = high;
    L.chest.at.set(0, WAIST, 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
    L.head.at.set(0, NECK, 0).applyQuaternion(L.chest.turn).add(L.chest.at);
  }
  function shoulder(side, out) {
    return (out || new V()).set(SHOULDER[0] * side, SHOULDER[1], 0).applyQuaternion(L.chest.turn).add(L.chest.at);
  }
  findGrips(hands, shoulder, feet, dt);
  leanToGrips(hands, shoulder, dt);
  L.chest.turn.premultiply(_q.setFromAxisAngle(UP, hands.turn));
  var across = new V().crossVectors(UP, hands.dir);
  L.pelvis.turn.premultiply(_q.setFromAxisAngle(across, hands.tip * P.tipHips));
  L.chest.turn.premultiply(_q.setFromAxisAngle(across, hands.tip));
  L.pelvis.at.addScaledVector(hands.dir, hands.hips);
  L.pelvis.at.y -= hands.crouch;

  // Hips sink as far as the legs need to reach both feet.
  var hip = steps.feet.map(function (foot, i) {
    placeFoot(foot, feet, pose.ankles[i], pose.soles[i], Math.min(P.toeOff, pose.railUp * P.railHeels));
    return new V(HIP[0] * foot.side, HIP[1], 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
  });
  var need = 0, full = (THIGH + SHIN) * P.legStretch;
  steps.feet.forEach(function (foot, i) {
    var a = pose.ankles[i], flat = Math.hypot(hip[i].x - a.x, hip[i].z - a.z);
    var top = a.y + Math.sqrt(Math.max(0.1, full * full - flat * flat));
    // A foot in the air only counts as it comes down.
    var s = foot.swing, u = !s ? 1 : s.start === null ? s.t / s.time : 0.6;
    need = Math.max(need, hip[i].y - top - 0.25 * (1 - smooth((u - 0.3) / 0.7)));
  });
  pose.sink += (Math.min(need, P.sinkMost, P.lowMost - hands.crouch) - pose.sink) * (dt > 0 ? 1 - Math.exp(-dt * (need > pose.sink ? 15 : 9)) : 1);
  L.pelvis.at.y -= pose.sink;
  L.chest.at.set(0, WAIST, 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
  // Lying on the rail, or against it, not in it.
  var clear = clearOfRail(L), k = dt > 0 ? 1 - Math.exp(-dt * P.railRate) : 1;
  pose.railUp += (clear.up - pose.railUp) * k; pose.railBack += (clear.back - pose.railBack) * k;
  var rise = new V(0, pose.railUp, 0);
  if (clear.out) rise.addScaledVector(clear.out, -pose.railBack);
  L.pelvis.at.add(rise);
  L.chest.at.set(0, WAIST, 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
  L.head.at.set(0, NECK, 0).applyQuaternion(L.chest.turn).add(L.chest.at);
  noteFace(L.head);
  followFace(hands, feet);

  steps.feet.forEach(function (foot, i) {
    var side = foot.side > 0 ? "right " : "left ";
    hip[i].y -= pose.sink; hip[i].add(rise);
    bringAlong(foot, hip[i], pose.ankles[i]);
    var knee = new V(0, 0, -1).applyAxisAngle(UP, yaw + steps.hips + wrap(foot.yaw - steps.hips) * 0.6);
    reach(L[side + "thigh"], L[side + "shin"], hip[i], pose.ankles[i], THIGH, SHIN, knee);
    L[side + "foot"].at.copy(pose.ankles[i]);
    L[side + "foot"].turn.copy(pose.soles[i]);
    // Each arm swings with the other leg, on top of what was recorded.
    var swing = Math.cos(player.bobPhase - (foot.side > 0 ? 0 : Math.PI)) * steps.walk * player.stride * (1 - 2 * steps.backwards);
    var upper = L[side + "upper arm"], fore = L[side + "forearm"];
    turned(upper.turn, chest, -swing * P.armSwing).multiply(rec[side + "upper arm"]);
    turned(fore.turn, chest, -swing * P.foreSwing).multiply(rec[side + "forearm"]);
    shoulder(foot.side, upper.at);
    fore.at.set(0, -UPPER_ARM, 0).applyQuaternion(upper.turn).add(upper.at);
    upper.long = fore.long = 1;
  });
  // The arms last: they go by where all else is.
  hands.all.forEach(function (hand) { poseArm(hands, hand, L, feet, square, steps.walk, dt); });
}
