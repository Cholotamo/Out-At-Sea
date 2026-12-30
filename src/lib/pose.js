/**
 * @module lib/pose
 * What Rapier says of a body, as Three.js has it.
 */

import { THREE } from "./three.js";

/** How a body is turned, as a new quaternion. */
export function quatOf(body) {
  var r = body.rotation();
  return new THREE.Quaternion(r.x, r.y, r.z, r.w);
}
