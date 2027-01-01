/**
 * @module player/figure/nearFace
 * What is held close is held before the face of the player's figure, not before the camera (docs/player-figure.md).
 * Mostly those are the same; but bent over a drawer the figure's head is far below the camera, and a book read
 * then went through it. How much it moves goes by what is measured, how far the head is off the camera and how far the thing
 * is from the eyes, never by what the body is doing: so it holds for any pose, and on the way between two. Only the body's hand, its shadow and the body view see it there: the first-person view,
 * and the thing itself, stay as they are.
 */

import { THREE } from "../../lib/three.js";
import { holdForProp, pocketAnimForProp } from "../../interaction/holds.js";
import { smooth } from "../../lib/maths.js";
import { NECK_TO_EYES } from "../../config/boat.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { player } from "../../state/player.js";
import { worldState } from "../../state/world.js";
import { cameraOrientationQuat, eyePos, viewPos } from "../eyes.js";
import { playerFeetWorld } from "../silhouette.js";

var V = THREE.Vector3, Q = THREE.Quaternion;
var _look = new THREE.Euler(0, 0, 0, "YXZ"), _q = new Q(), _p = new V();
/** From the camera to the figure's face: how far, and turned how. As it was last posed. */
var off = new V(), turn = new Q();

/** `head`: the limb, from the feet, in world directions. */
export function noteFace(head) {
  off.set(0, NECK_TO_EYES.up, -NECK_TO_EYES.ahead).applyQuaternion(head.turn).add(head.at).add(playerFeetWorld()).sub(viewPos());
  // The tilt of the boat in the view is no turn of the head: left out of both.
  var view = _q.setFromEuler(_look.set(player.pitch, player.yaw, 0, "YXZ")), tilt = cameraOrientationQuat().multiply(view.clone().invert());
  turn.copy(tilt).multiply(head.turn).multiply(view.invert()).multiply(tilt.invert());
}

/** How much this is held before its own face, 0..1. */
function close(prop) {
  var anim = prop.body && pocketAnimForProp(prop), hold = anim ? anim.hold : prop.body && holdForProp(prop);
  if (!hold || hold.pairPartner || prop.kind !== "free" || prop === lamp() || prop.pocketedSide && !anim) return 0;
  // The pocket is where it really is: on the way there it goes over to that; and rope paid out keeps to that way.
  if (hold.paid) return 0;
  var out = anim ? smooth(1 - anim.shownP) : 1;
  return out * smooth((P.faceFar - prop.group.position.distanceTo(eyePos())) / (P.faceFar - P.faceNear)) *
    smooth((off.length() - P.faceOff[0]) / (P.faceOff[1] - P.faceOff[0]));
}
/** The light in the room comes from where it really is. */
function lamp() { return worldState.lantern && worldState.lantern.prop; }

/** Where the body holds this: `at` and `turn` to be filled in. False: right where it is. */
function bodyPlace(prop, at, turned) {
  var by = close(prop), pen = worldState.pen;
  if (pen && prop === pen.prop && pen.up) by += (close(worldState.notebook.prop) - by) * smooth(pen.up);   // it stays on the page
  if (!by) return false;
  var eye = viewPos();
  at.copy(prop.group.position).sub(eye).applyQuaternion(turn).add(eye).add(off);
  at.lerp(prop.group.position, 1 - by);
  turned.copy(turn).multiply(prop.group.quaternion).slerp(prop.group.quaternion, 1 - by);
  return true;
}

/** A point of a prop, in its own space, in the world as the body has it. */
export function heldPoint(prop, local, out) {
  var held = bodyPlace(prop, _p, _q);
  return out.copy(local).multiply(prop.group.scale).applyQuaternion(held ? _q : prop.group.quaternion).add(held ? _p : prop.group.position);
}

/** Draw the scene as the body has it: its shadows, and the body view. */
export function drawAsHeld(draw) {
  var moved = [];
  [handItem(-1), handItem(1)].forEach(function (prop) {
    var at = new V(), turned = new Q(), group = prop && prop.group;
    if (!prop || !bodyPlace(prop, at, turned)) return;
    moved.push({ group: group, at: at, turned: turned, wasAt: group.position.clone(), was: group.quaternion.clone() });
  });
  moved.forEach(function (m) { m.group.position.copy(m.at); m.group.quaternion.copy(m.turned); });
  try { draw(); } finally {
    moved.forEach(function (m) { m.group.position.copy(m.wasAt); m.group.quaternion.copy(m.was); m.group.updateMatrixWorld(true); });
  }
}
function handItem(side) {
  var hand = player.figure && player.figure.hands.all.find(function (h) { return h.side === side; });
  return hand && hand.hold && hand.hold.prop;
}
