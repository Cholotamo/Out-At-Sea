/**
 * @module character/idle
 * How the character stands on the Character screen: hands in the jacket pockets, swaying a little
 * as in the recorded standing. Nothing to do with how the player's figure stands in play.
 */

import { THREE } from "../lib/three.js";
import { addLoop, LOOPS, ORDER } from "../figure/recordings.js";
import { FOREARM, HIP, NECK, reach, SHIN, SHOULDER, THIGH, UPPER_ARM, WAIST } from "../player/figure/limbs.js";
import { newPose } from "../player/figure/pose.js";
import { JOINT_Y } from "./model.js";

var V = THREE.Vector3;
var STANCE = 0.115, SPLAY = 0.2, SINK = 0.012;
var POCKET = [0.1, -0.055, -0.07];    // the hand's middle, from the pelvis joint
var ELBOW = [0.75, 0, 0.7];           // out and back
var UP = new V(0, 1, 0), still = new THREE.Quaternion();

export function newIdle() {
  var turns = {};
  ORDER.forEach(function (name) { turns[name] = new THREE.Quaternion(); });
  return { pose: newPose(), rec: { turns: turns, side: 0, tall: 0 }, phase: 0 };
}

/** Pose it `dt` seconds on. Its limbs are measured from the floor between its feet. */
export function poseIdle(idle, dt) {
  var L = idle.pose.limbs, rec = idle.rec;
  idle.phase = (idle.phase + dt / LOOPS.stand.time) % 1;
  ORDER.forEach(function (name) { rec.turns[name].set(0, 0, 0, 0); });
  rec.side = rec.tall = 0;
  addLoop(rec, LOOPS.stand, idle.phase, 1);
  ["pelvis", "chest", "head"].forEach(function (name, i) {
    L[name].turn.copy(rec.turns[name].normalize()).slerp(still, i === 2 ? 0.5 : 0.25);
  });
  L.pelvis.at.set(0, JOINT_Y.pelvis - SINK, 0);
  L.chest.at.set(0, WAIST, 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
  L.head.at.set(0, NECK, 0).applyQuaternion(L.chest.turn).add(L.chest.at);
  [["right ", 1], ["left ", -1]].forEach(function (way) {
    var name = way[0], side = way[1], foot = L[name + "foot"];
    foot.at.set(STANCE * side, JOINT_Y.foot, 0.02);
    foot.turn.setFromAxisAngle(UP, -SPLAY * side);
    var hip = new V(HIP[0] * side, HIP[1], 0).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
    reach(L[name + "thigh"], L[name + "shin"], hip, foot.at, THIGH, SHIN, new V(Math.sin(SPLAY) * side, 0, -1));
    var shoulder = new V(SHOULDER[0] * side, SHOULDER[1], 0).applyQuaternion(L.chest.turn).add(L.chest.at);
    var hand = new V(POCKET[0] * side, POCKET[1], POCKET[2]).applyQuaternion(L.pelvis.turn).add(L.pelvis.at);
    reach(L[name + "upper arm"], L[name + "forearm"], shoulder, hand, UPPER_ARM, FOREARM, new V(ELBOW[0] * side, ELBOW[1], ELBOW[2]));
  });
  return L;
}
