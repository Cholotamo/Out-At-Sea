/**
 * @module player/silhouette
 * Where the player's feet and eyes are. The camera follows only these; the player's
 * figure (player/figure/), which casts the player's shadow, follows them as well.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y, EYE } from "../config/boat.js";
import { CAMERA_TILT_FOLLOW } from "../config/sea.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { boatState } from "../state/boat.js";
import { peekWorld } from "./peek.js";
import { sitTilt } from "./sit.js";
import { activeBoatQuat, boatLocalToWorldPoint } from "../physics/boatPhysics.js";

var _tiltEuler = new THREE.Euler(0, 0, 0, "YXZ");
var _tiltYawInv = new THREE.Quaternion();
var _tiltPure = new THREE.Quaternion();
var _tiltIdent = new THREE.Quaternion();
var _lookEuler = new THREE.Euler(0, 0, 0, "YXZ");
var _lookQuat = new THREE.Quaternion();
var _yAxis = new THREE.Vector3(0, 1, 0);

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

export function cameraOrientationQuat(out) {
  out = out || new THREE.Quaternion();
  _lookEuler.set(player.pitch, player.yaw, 0, "YXZ");
  _lookQuat.setFromEuler(_lookEuler);
  cameraTiltQuat(out);
  var seat = sitTilt();   // on a chair that tilts
  if (seat) out.premultiply(seat);
  return out.multiply(_lookQuat);
}

export function playerFeetY() {
  return player.feetY != null ? player.feetY : DECK_WORLD_Y;
}

export function playerFeetWorld(out) {
  return boatLocalToWorldPoint(
    { x: player.x, y: playerFeetY(), z: player.z }, out);
}

export function syncCameraAndShadow() {
  var feet = playerFeetWorld();
  if (sceneState.camera) {
    // Honest eye height over deck feet + soft 35% partial boat roll/pitch follow.
    // Peeking and sitting move it, not the feet.
    sceneState.camera.position.set(
      feet.x,
      feet.y + EYE + player.bobY,
      feet.z
    ).add(peekWorld());
    cameraOrientationQuat(sceneState.camera.quaternion);
    if ((boatState.seaCalm || CAMERA_TILT_FOLLOW <= 0) && !sitTilt()) {
      sceneState.camera.rotation.z = 0;
    }
  }
  if (sceneState.playerFigure) sceneState.playerFigure.position.copy(feet);
}
