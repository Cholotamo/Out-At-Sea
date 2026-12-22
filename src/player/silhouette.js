/**
 * @module player/silhouette
 * Player foot-height helper and shadow-only silhouette rig rendered exclusively
 * during the shadow-map pass so the player casts a grounded shadow.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y, EYE } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { flatGeo } from "../render/ps1Material.js";
import { boatLocalToWorldPoint } from "../physics/boatPhysics.js";

export function playerFeetY() {
  return player.feetY != null ? player.feetY : DECK_WORLD_Y;
}

export function playerFeetWorld(out) {
  return boatLocalToWorldPoint(
    { x: player.x, y: playerFeetY(), z: player.z }, out);
}

export function buildShadowBody() {
  sceneState.shadowBody = new THREE.Group();
  sceneState.shadowBody.visible = false;
  sceneState.scene.add(sceneState.shadowBody);
  var shadowBodyMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  function shadowPart(geo, x, y, z) {
    var m = new THREE.Mesh(geo, shadowBodyMat);
    m.position.set(x, y, z);
    m.frustumCulled = false;
    sceneState.shadowBody.add(m);
    return m;
  }
  // Tapered column body, shoulders down to 5cm below the deck
  // plane (top still at 1.42, so the figure's height and shadow
  // length are unchanged), with a rounded shoulder cap and a
  // slight flare where it meets the deck. Sinking the base
  // through the deck keeps the shadow planted at the feet
  // despite the shadow lookup's normal offset and bias, which
  // would otherwise open a small lit gap at the contact point.
  var column = shadowPart(
    flatGeo(new THREE.CylinderGeometry(0.2, 0.245, 1.47, 10)), 0, 0.685, 0);
  column.scale.set(1.15, 1, 0.72);
  var shoulderCap = shadowPart(
    flatGeo(new THREE.SphereGeometry(0.21, 10, 7)), 0, 1.42, 0);
  shoulderCap.scale.set(1.15, 0.55, 0.72);
  var baseFlare = shadowPart(
    flatGeo(new THREE.SphereGeometry(0.25, 10, 7)), 0, 0.05, 0);
  baseFlare.scale.set(1.12, 0.32, 0.74);
  shadowPart(flatGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 8)),
    0, 1.5, 0);   // neck
  var head = shadowPart(
    flatGeo(new THREE.SphereGeometry(0.13, 10, 8)), 0, 1.62, 0);
  head.scale.set(0.9, 1.05, 0.95);   // crown at about 1.75m
  updateShadowBody();
}

export function updateShadowBody() {
  if (!sceneState.shadowBody) return;
  var feet = playerFeetWorld();
  sceneState.shadowBody.position.set(
    feet.x,
    feet.y + player.bobY * 0.4,
    feet.z
  );
  sceneState.shadowBody.rotation.y = player.yaw;
}

export function syncCameraAndShadow() {
  var feet = playerFeetWorld();
  if (sceneState.camera) {
    // Strictly level comfort-stabilized horizon (0% roll/pitch tilt from boat).
    sceneState.camera.position.set(
      feet.x,
      feet.y + EYE + player.bobY,
      feet.z
    );
    sceneState.camera.rotation.y = player.yaw;
    sceneState.camera.rotation.x = player.pitch;
    sceneState.camera.rotation.z = 0;
  }
  if (sceneState.shadowBody) {
    sceneState.shadowBody.position.set(
      feet.x,
      feet.y + player.bobY * 0.4,
      feet.z
    );
    sceneState.shadowBody.rotation.y = player.yaw;
  }
}

