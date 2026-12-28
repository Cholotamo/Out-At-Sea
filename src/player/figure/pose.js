/**
 * @module player/figure/pose
 * Poses the limbs of the player's figure round its feet (steps.js): its eyes are where the camera
 * is, its chest and arms move as recorded or reach for what is held (hands.js), and its legs reach
 * from the hips to the feet. World
 * directions, measured from the point on the floor the player stands at. Nothing here moves the player.
 */

import { THREE } from "../../lib/three.js";
import { EYE, NECK_TO_EYES } from "../../config/boat.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { PEEK } from "../../config/peek.js";
import { addLoop, LOOPS, ORDER } from "../../figure/recordings.js";
import { eachLimb } from "../../figure/shape.js";
import { player } from "../../state/player.js";
import { boatState } from "../../state/boat.js";
import { activeBoatQuat, boatLocalToWorldDir, boatLocalToWorldPoint } from "../../physics/boatPhysics.js";
import { bodyPeek, capElbow, capUnder, peekWorld } from "../peek.js";
import { armMost, findGrips, followFace, leanToGrips, placeHand, restOnCap, restOnThigh } from "./hands.js";
import { possibleElbow, swingElbow } from "./joints.js";
import { noteFace } from "./nearFace.js";
import { clearOfRail, overTheEdge } from "./rail.js";
import { bow, clearOfWalls, smooth, wrap } from "./steps.js";

var V = THREE.Vector3, Q = THREE.Quaternion;
var UP = new V(0, 1, 0), RIGHT = new V(1, 0, 0);
var _q = new Q(), _p = new V(), _v = new V(), _w = new V(), _m = new THREE.Matrix4();

// Lengths, from the joints in config/figure.js.
export var HIP = [0.09, -0.08], WAIST = 0.1, NECK = 0.4, SHOULDER = [0.215, 0.32];
export var UPPER_ARM = 0.29, FOREARM = 0.34,   // to the middle of the hand
   THIGH = 0.42, SHIN = 0.415, ANKLE = 0.085, BALL = 0.11, HEEL = 0.07;

/** Each limb: where its upper joint is (`at`), how it is turned (`turn`), and how far it is stretched. */
export function newPose() {
  var limbs = {}, turns = {};
  eachLimb(function (limb, name) { limbs[name] = { at: new V(), turn: new Q(), long: 1 }; });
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

/** Turn a hanging limb so it points from `a` to `b`, its front towards `front`. */
function point(limb, a, b, front) {
  var y = _v.copy(a).sub(b).normalize(), z = _w.copy(front).addScaledVector(y, -front.dot(y)).normalize().negate();
  _m.makeBasis(new V().crossVectors(y, z), y, z);
  limb.at.copy(a);
  limb.turn.setFromRotationMatrix(_m);
}
/** Two limbs reaching from `a` to `b`, bending towards `front`, stretched if that is too far. Their own fronts face
 * that way too, as on a leg, unless given: `faces`. */
export function reach(upper, lower, a, b, l1, l2, front, faces) {
  var d = Math.max(0.05, a.distanceTo(b)), long = Math.max(1, d / ((l1 + l2) * 0.999));
  l1 *= long; l2 *= long;
  var along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  var dir = b.clone().sub(a).normalize();
  var side = front.clone().addScaledVector(dir, -front.dot(dir)).normalize();
  var joint = a.clone().addScaledVector(dir, along).addScaledVector(side, out);
  point(upper, a, joint, faces || front); point(lower, joint, b, faces || front);
  upper.long = lower.long = long;
}

/**
 * The elbow of an arm whose hand holds the cap. Its angles come first and the bones stretch to fit. Planted on
 * top, it bends towards `ease`, over the cap and inboard of the hand (`sea`: the way out). With the arm over the
 * edge, `hang` 0..1, it is down outside, under its own shoulder, the inner arm against the ship; on its way there
 * it swings round to its side (`aside`) and up, not through the body.
 */
function settleElbow(e, shoulder, hand, ease, sea, aside, hang, onto, dt) {
  var line = hand.clone().sub(shoulder), d = line.length(), firm = smooth(d / PEEK.elbowFirm);
  var bend = ease.clone().addScaledVector(line, -firm * ease.dot(line) / Math.max(1e-4, d * d)).normalize();
  var to = shoulder.clone().addScaledVector(line, 0.5).addScaledVector(bend, Math.sqrt(Math.max(0.004, UPPER_ARM * FOREARM - d * d / 4)));
  to.addScaledVector(sea, Math.min(0, _p.copy(hand).sub(to).dot(sea) - PEEK.elbowInside));
  if (hang) {
    var down = shoulder.clone().addScaledVector(aside, PEEK.overAside);
    down.addScaledVector(sea, player.peek.rail.outer + PEEK.overElbow - down.dot(sea)).y = player.peek.rail.top - PEEK.overHang;
    to.lerp(down, hang).addScaledVector(aside, PEEK.overRound * Math.sin(Math.PI * hang)).y += 0.12 * Math.sin(Math.PI * hang);
  }
  e.lerp(to, 1 - Math.exp(-dt * PEEK.elbowEase));
  keepClear(e);
  // Up onto the cap no sooner than the hand is.
  e.y += Math.max(0, capUnder(e) - e.y) * onto * smooth(1 - (capUnder(hand) - PEEK.elbowOver - hand.y) / 0.15);
}

/** Out of the wall it may be in (see clearOfWalls), for a point from the feet in world directions. */
function keepClear(at) {
  _w.copy(at).applyQuaternion(_q.copy(activeBoatQuat()).invert());
  if (!clearOfWalls(_w)) return false;
  at.copy(_w.applyQuaternion(activeBoatQuat()));
  return true;
}
var _in = new V();
/** How deep in a wall such a point is, m. */
function inWall(at) { return keepClear(_in.copy(at)) ? _in.distanceTo(at) : 0; }
/** A foot in the air does not trail further than its leg reaches; it is let go of the floor, and set down, gently. */
function bringAlong(foot, hip, ankle) {
  var s = foot.swing;
  if (!s) return;
  var u = s.start === null ? s.t / s.time : (player.bobPhase / Math.PI - (foot.side > 0 ? 1 : 0));
  if (s.start !== null) u = (u - 2 * Math.floor(u / 2) - s.start) / (2 - s.start);
  var most = P.airStretch + 0.15 * (1 - smooth(u / 0.35) + smooth((u - 0.75) / 0.25));
  ankle.sub(hip).clampLength(0, (THIGH + SHIN) * most).add(hip);
}

/** Where an empty hand rests on this side when seated: on the table, or else on the thigh. */
function restSeated(side, thigh) {
  var sit = player.sit, T = P.sitTable, s = Math.sin(sit.face), c = Math.cos(sit.face);
  if (!sit.plan.table) return new V(0, -THIGH * P.sitThigh, -P.sitThighUp).applyQuaternion(thigh.turn).add(thigh.at);
  return boatLocalToWorldDir({ x: -s * T.ahead + c * side * T.aside, y: T.up, z: -c * T.ahead - s * side * T.aside });
}

/** How far a hand is up close before the face, 0..1: from its shoulder, in the chest's own directions. */
function handUp(from) {
  return smooth((from.y - P.elbowUpFrom) / (P.elbowUpBy - P.elbowUpFrom)) * smooth((P.elbowUpFar - from.length()) / (P.elbowUpFar - P.elbowUpNear));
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
  shift.y += EYE + player.bobY;
  shift.add(peekWorld());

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
    var hand = hands.all[i], thigh = L[side + "thigh"];
    var swinging = new V(0, -FOREARM, 0).applyQuaternion(fore.turn).add(fore.at);
    restOnThigh(hands, hand, sit.phase && sit.by > P.sitHands ? restSeated(foot.side, thigh)
      : new V(0, -THIGH * 0.72, -0.1).applyQuaternion(thigh.turn).add(thigh.at), steps.walk);
    restOnCap(hands, hand, feet, dt);
    // The elbow hangs down, out and back; it comes over from where it swung, and trails a little.
    var elbow = fore.at.clone().sub(upper.at).addScaledVector(_v.copy(swinging).sub(upper.at), -0.46);
    var at = placeHand(hand, swinging, upper.at), toChest = L.chest.turn.clone().invert();   // the pole is kept from the chest, and turns with it
    if (!at) {
      hand.pole.copy(elbow).normalize().applyQuaternion(toChest);
      var bent = fore.at.clone(), walled = keepClear(bent);
      if (!keepClear(swinging) && !walled) { hand.elbow.copy(fore.at); hand.lift.set(0, 0, 0); hand.capped = false; return; }
      at = hand.at.copy(swinging);
    } else if (!hand.grip) keepClear(at);
    var sea = new V(0, 0, -1).applyAxisAngle(UP, square);
    at.sub(upper.at).clampLength(0, (UPPER_ARM + FOREARM) * armMost(hand)).add(upper.at);
    if (hand.cap) capElbow(elbow, foot.side).applyAxisAngle(UP, square);
    // From the chest, not the world: bent over, straight down would be in front of it.
    else if (hand.grip) elbow.set(P.elbowHeld[0] * foot.side, P.elbowHeld[1], P.elbowHeld[2])
      // Up before the face that is the way away from the hand: what is left of it would be across the chest, or behind.
      .lerp(_v.set(P.elbowUp[0] * foot.side, P.elbowUp[1], P.elbowUp[2]), handUp(_w.copy(at).sub(upper.at).applyQuaternion(toChest)))
      .applyQuaternion(L.chest.turn)
      // Reaching out over the rail the elbow comes up and out to its side.
      .lerp(_p.set(P.elbowOver[0] * foot.side, P.elbowOver[1], 0).applyAxisAngle(UP, square), overTheEdge(upper.at, at));
    var top = upper.at.clone(), end = at.clone(), share = 1 - Math.exp(-dt * P.elbowRate * (hand.cap ? 4 : 1));
    // Whatever moved the hand there, the shoulder only does what a shoulder can.
    hand.pole.applyQuaternion(L.chest.turn);
    if (hand.capped && !hand.cap) hand.pole.copy(hand.elbow).sub(top);   // from where it lay
    if (hand.cap) hand.pole.lerp(elbow.normalize(), share);
    else swingElbow(hand.pole, elbow, share, P.elbowSpin * dt, L.chest.turn, foot.side, top, end, UPPER_ARM, FOREARM, inWall);
    var pole = hand.pole.clone();
    hand.pole.applyQuaternion(toChest);
    reach(upper, fore, top, end, UPPER_ARM, FOREARM, pole, pole.clone().negate());   // the thumb away from the elbow
    if (hand.cap) {
      hand.capped = true;
      var hang = smooth(hand.cap.hang), aside = new V(foot.side, 0, 0).applyAxisAngle(UP, square);
      settleElbow(hand.elbow, top, end, elbow, sea, aside, hang, smooth(hand.t / P.ontoCap), dt);
      // On top, palm down whichever way the arm lies: the thumb towards the other hand, ahead on an arm out to its
      // side. Over the edge, palm against the ship: the thumb up.
      var thumb = new V().crossVectors(UP, _v.copy(end).sub(hand.elbow).normalize()).multiplyScalar(foot.side)
        .addScaledVector(aside, -0.3).lerp(UP, hang);
      possibleElbow(hand.elbow, P.elbowSpin * dt, L.chest.turn, foot.side, top, end, P.rollPlanted * smooth(peek.by * 2 - 1));
      point(upper, top, hand.elbow, _p.copy(elbow).negate()); point(fore, hand.elbow, end, thumb);
      upper.long = hand.elbow.distanceTo(top) / UPPER_ARM; fore.long = hand.elbow.distanceTo(end) / FOREARM;
    } else {
      // The elbow comes off the cap in a moment.
      if (hand.capped) hand.lift.copy(hand.elbow).sub(fore.at);
      hand.elbow.copy(fore.at);
      hand.lift.multiplyScalar(dt > 0 ? Math.exp(-dt * PEEK.elbowEase) : 0);
      hand.capped = false;
      if (hand.lift.lengthSq() > 1e-6) {
        possibleElbow(hand.elbow.add(hand.lift), P.elbowSpin * dt, L.chest.turn, foot.side, top, end);
        point(upper, top, hand.elbow, _p.copy(pole).negate()); point(fore, hand.elbow, end, _p.copy(pole).negate());
        upper.long = hand.elbow.distanceTo(top) / UPPER_ARM; fore.long = hand.elbow.distanceTo(end) / FOREARM;
      }
    }
  });
}
