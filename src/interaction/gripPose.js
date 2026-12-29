/**
 * @module interaction/gripPose
 * How a gripped thing sits in the hand: by the look, the hand that holds it, how far it is wiped aside, whether it is held up
 * to the eyes, and how the player has turned it. The hand turns it that way (physics/handPhysics.js), and it goes into the
 * pocket and comes out of it from there (interaction/pocket.js), so the two must never differ.
 *
 * `tipOver()` comes on top for the hand alone. The lighter and the oil bottle stop tipping the moment they are on their way
 * to the pocket: with the tipping in its pose there, they would snap upright in one frame.
 */

import { THREE } from "../lib/three.js";
import { player } from "../state/player.js";
import { faceTheEye } from "./heldUp.js";

/** How far it tips up: a tool follows the look, a mug stays level. */
function gripPitch(hold) {
  var grip = hold.prop.grip;
  if (grip.level) return 0;
  return Math.max(-1.0, Math.min(1.1,
    player.pitch * grip.pitchFollow + grip.headPitch + hold.offsetVert * 0.25));
}

/** World. Its local axes: +X head, +Y flat-face normal, +Z width. */
export function gripPose(hold) {
  var grip = hold.prop.grip, pitch = gripPitch(hold), cp = Math.cos(pitch);
  var yaw = player.yaw - hold.handBlend * grip.outward - Math.max(-0.8, Math.min(0.8, hold.offsetLat)) * 0.3;
  var head = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  var z = new THREE.Vector3().crossVectors(head, new THREE.Vector3(0, 1, 0)).normalize();
  var y = new THREE.Vector3().crossVectors(z, head);
  var pose = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(head, y, z));
  // Slight roll toward the holding hand's side.
  pose.premultiply(new THREE.Quaternion().setFromAxisAngle(head, hold.handBlend * grip.roll));
  faceTheEye(hold, pose);
  // How the player turned it is kept as seen by the player, so that it goes along when they turn.
  var ahead = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  return pose.premultiply(ahead.clone().multiply(hold.gripClutchQuat).multiply(ahead.invert()));
}

/** Tip `pose` over by as much as the thing does so by itself; changes it. */
export function tipOver(prop, pose) {
  var tip = prop.tip;
  if (tip && tip.quat) pose.slerp(tip.quat, tip.amount);   // the lighter, leaning in to the burner (physics/fire.js)
  else if (tip && tip.amount > 0.001) {   // the oil bottle, tipped over the lantern (physics/pour.js)
    var up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose);
    pose.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(up, tip.neck), tip.amount));
  }
  return pose;
}
