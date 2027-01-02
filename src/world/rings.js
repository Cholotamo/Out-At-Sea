/**
 * @module world/rings
 * The iron rings inside the rail (`config/mooring.js`), one to a side.
 */

import { THREE } from "../lib/three.js";
import { RING } from "../config/mooring.js";
import { sceneState } from "../state/scene.js";
import { flatGeo, psxMaterial } from "../render/ps1Material.js";
import { part } from "./buildHelpers.js";
import { insideBulwark, railTopNear, WALL_HALF } from "./hull.js";

/** On that side, 1 or -1, at `z`. Gives the lowest part of it, in the boat's space: only the hull knows where the wood is there. */
export function buildRing(side, z) {
  var iron = psxMaterial({ color: 0x7c8486 }), top = railTopNear(side * 3, z);
  // Out from the wood, whose middle is found from a place well inside it.
  var face = side * (3 + insideBulwark(side * 3, z) - WALL_HALF);
  var at = new THREE.Vector3(face - side * RING.out, top - RING.below, z);
  var middle = at.y + RING.r, eye = middle + RING.r;
  part(sceneState.boatWorldParts, flatGeo(new THREE.TorusGeometry(RING.r, RING.thick, 6, 14)), iron, at.x, middle, at.z).rotation.y = Math.PI / 2;
  part(sceneState.boatWorldParts, flatGeo(new THREE.BoxGeometry(0.02, 0.16, 0.12)), iron, face - side * 0.01, eye, at.z);
  part(sceneState.boatWorldParts, flatGeo(new THREE.BoxGeometry(RING.out + 0.02, 0.04, 0.035)), iron, face - side * (RING.out + 0.02) / 2, eye, at.z);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
    part(sceneState.boatWorldParts, flatGeo(new THREE.SphereGeometry(0.012, 6, 4)), sceneState.materials.darkMat, face - side * 0.022, eye + c[1] * 0.058, at.z + c[0] * 0.04);
  });
  return at;
}
