/**
 * @module player/eyes
 * Where the player's eyes are and which way they look: the one place where all that moves them is added up. The neck
 * (player/neck.js), a peek over the rail (player/peek.js) or into a drawer (player/drawerPeek.js) and the seat
 * (player/sit.js) each keep how far they take the eyes; something new that moves them is added to `offset()`, and the
 * camera, the hands and the figure all follow.
 *
 * Two answers, that differ only by the bob of walking: `viewPos()` is where the camera is, and the figure's face;
 * `eyePos()` is steady, for the hands and for all that is measured, so that what is held does not bob along.
 */

import { THREE } from "../lib/three.js";
import { EYE } from "../config/boat.js";
import { CAMERA_TILT_FOLLOW } from "../config/sea.js";
import { DRINK } from "../config/vessels.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { sceneState } from "../state/scene.js";
import { activeBoatQuat, boatLocalToWorldDir } from "../physics/boatPhysics.js";
import { neckAboard, neckNow, neckSwing } from "./neck.js";
import { playerFeetWorld } from "./silhouette.js";
import { sitDrop, sitTilt } from "./sit.js";

var _tiltEuler = new THREE.Euler(0, 0, 0, "YXZ");
var _tiltYawInv = new THREE.Quaternion();
var _tiltPure = new THREE.Quaternion();
var _tiltIdent = new THREE.Quaternion();
var _lookEuler = new THREE.Euler(0, 0, 0, "YXZ");
var _lookQuat = new THREE.Quaternion();
var _yAxis = new THREE.Vector3(0, 1, 0);

/** How far the eyes are from where they are standing upright and looking level, boat-local. */
function offset() {
  var k = player.peek, d = k.drawer, s = player.sit, n = neckAboard(neckNow());
  return { x: k.x + d.x + s.x + n.x, y: k.y + d.y - sitDrop() + n.y, z: k.z + d.z + s.z + n.z };
}

/* ----- Where ----- */

/** The eyes in the world, without the bob of walking. */
export function eyePos() {
  var at = playerFeetWorld();
  at.y += EYE;
  return at.add(boatLocalToWorldDir(offset()));
}
/** The camera in the world: the eyes, bobbing. */
export function viewPos() {
  var at = eyePos();
  at.y += player.bobY;
  return at;
}
/** The camera from the feet, in world directions. */
export function viewFromFeet() {
  var at = boatLocalToWorldDir(offset());
  at.y += EYE + player.bobY;
  return at;
}
/** How high the eyes are above the feet, on the boat's own upright. */
export function eyeHeight() { return EYE + offset().y; }
/** The eyes aboard (boat-local). `upright`: as if the player stood there only looking, not peeking. */
export function eyesAboard(upright) {
  var o = upright ? neckAboard(neckSwing()) : offset();
  return { x: player.x + o.x, y: player.feetY + EYE + o.y, z: player.z + o.z };
}

/** The mouth in the world, or so many m in front of it: it goes with the head. */
export function mouthPos(before) {
  return eyePos().add(new THREE.Vector3(0, -DRINK.down, -DRINK.ahead - (before || 0)).applyQuaternion(cameraOrientationQuat()));
}

/* ----- Since a door or drawer was taken ----- */

/** For a hand taking something now: how far a drawer peek and the neck have the eyes from upright. */
export function eyesMark() {
  var d = player.peek.drawer;
  return { x: d.x, y: d.y, z: d.z, neck: neckNow() };
}
/** From the eyes back to that mark, in world directions: without it, coming up from the drawer or a nod would pull at
 * what is held. Not sitting or the rail: holding a door or drawer you cannot sit down or peek there, and getting up
 * with one it was tested not to move by itself (docs/player-figure.md). */
export function backToMark(mark) {
  var d = player.peek.drawer, now = neckNow();
  var neck = neckAboard({ ahead: mark.neck.ahead - now.ahead, up: mark.neck.up - now.up });
  return boatLocalToWorldDir({ x: mark.x - d.x + neck.x, y: mark.y - d.y + neck.y, z: mark.z - d.z + neck.z });
}

/* ----- Which way ----- */

/** How much of the boat's roll and pitch the view takes on. */
export function cameraTiltQuat(out) {
  out = out || new THREE.Quaternion();
  if (boatState.seaCalm || CAMERA_TILT_FOLLOW <= 0) {
    return out.identity();
  }
  var bq = activeBoatQuat();
  _tiltEuler.setFromQuaternion(bq, "YXZ");
  _tiltYawInv.setFromAxisAngle(_yAxis, -_tiltEuler.y);
  _tiltPure.copy(_tiltYawInv).multiply(bq).normalize();
  if (_tiltPure.w < 0) {
    _tiltPure.set(-_tiltPure.x, -_tiltPure.y, -_tiltPure.z, -_tiltPure.w);
  }
  return out.copy(_tiltIdent).slerp(_tiltPure, CAMERA_TILT_FOLLOW);
}

/** How the view is turned. */
export function cameraOrientationQuat(out) {
  out = out || new THREE.Quaternion();
  _lookEuler.set(player.pitch, player.yaw, 0, "YXZ");
  _lookQuat.setFromEuler(_lookEuler);
  cameraTiltQuat(out);
  var seat = sitTilt();   // on a chair that tilts
  if (seat) out.premultiply(seat);
  return out.multiply(_lookQuat);
}
export function lookDir() {
  return new THREE.Vector3(0, 0, -1).applyQuaternion(cameraOrientationQuat());
}

/** Once per frame: the camera to the eyes, and the figure to the feet. */
export function syncCameraAndShadow() {
  if (sceneState.camera) {
    sceneState.camera.position.copy(viewPos());
    cameraOrientationQuat(sceneState.camera.quaternion);
    if ((boatState.seaCalm || CAMERA_TILT_FOLLOW <= 0) && !sitTilt()) {
      sceneState.camera.rotation.z = 0;
    }
  }
  if (sceneState.playerFigure) playerFeetWorld(sceneState.playerFigure.position);
}
