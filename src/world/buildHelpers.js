/**
 * @module world/buildHelpers
 * Shared geometry and collider builders (world/local boxes, cylinders, tubes,
 * flat-shaded mesh attachment) used across all boat construction modules.
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo } from "../render/ps1Material.js";

export function addCollider(cx, cz, w, d) {
  // Callers pass local boat units; the player moves in world units.
  worldState.colliders.push({
    minX: (cx - w / 2) * BOAT_SCALE, maxX: (cx + w / 2) * BOAT_SCALE,
    minZ: (cz - d / 2) * BOAT_SCALE, maxZ: (cz + d / 2) * BOAT_SCALE
  });
}
export function addWorldCollider(minX, maxX, minZ, maxZ) {
  // For geometry already built in world units (the fore hatch).
  worldState.colliders.push({ minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ });
}
export function segCount(v) { return Math.max(1, Math.min(6, Math.round(v * 1.6))); }
export function boxGeo(w, h, d) {
  return new THREE.BoxGeometry(w, h, d, segCount(w), segCount(h), segCount(d));
}
export function part(parent, geo, mat, x, y, z) {
  var m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function box(w, h, d, mat, x, y, z) {
  return part(sceneState.boat, boxGeo(w, h, d), mat, x, y, z);
}
export function localBox(parent, w, h, d, mat, x, y, z) {
  return part(parent, boxGeo(w, h, d), mat, x, y, z);
}
export function cyl(rt, rb, h, mat, x, y, z, seg) {
  return part(sceneState.boat, flatGeo(new THREE.CylinderGeometry(rt, rb, h, seg || 12)), mat, x, y, z);
}
export function tubeBetween(a, b, r, mat) {
  var dir = new THREE.Vector3().subVectors(b, a);
  var len = dir.length();
  var m = new THREE.Mesh(flatGeo(new THREE.CylinderGeometry(r, r, len, 6)), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  sceneState.boat.add(m);
  return m;
}
export function segmentBox(x1, z1, x2, z2, y, h, thick, mat) {
  var len = Math.hypot(x2 - x1, z2 - z1);
  var m = box(thick, h, len + thick * 0.7, mat, (x1 + x2) / 2, y, (z1 + z2) / 2);
  m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  return m;
}
