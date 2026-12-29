/**
 * @module player/figure/walls
 * Keeps a free hand and any elbow of the player's figure out of walls. Points are from the feet, in world directions.
 */

import { THREE } from "../../lib/three.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { player } from "../../state/player.js";
import { worldState } from "../../state/world.js";
import { activeBoatQuat } from "../../physics/boatPhysics.js";

var _w = new THREE.Vector3(), _q = new THREE.Quaternion();

/** Move a point (boat-local, from the player) out of any wall, to the side the player is on. True if it was in one. */
function clearOfWalls(at) {
  var x = player.x + at.x, z = player.z + at.z, c = P.armClear, moved = false;
  worldState.colliders.forEach(function (w) {
    if (w.low) return;
    var x0 = w.minX - c, x1 = w.maxX + c, z0 = w.minZ - c, z1 = w.maxZ + c;
    if (x <= x0 || x >= x1 || z <= z0 || z >= z1) return;
    var dx = player.x < x0 ? x0 - x : player.x > x1 ? x1 - x : Infinity;
    var dz = player.z < z0 ? z0 - z : player.z > z1 ? z1 - z : Infinity;
    if (dx === Infinity && dz === Infinity) return;
    if (Math.abs(dx) < Math.abs(dz)) x += dx; else z += dz;
    moved = true;
  });
  at.x = x - player.x; at.z = z - player.z;
  return moved;
}

/** Out of the wall it may be in ; true if it was in one. */
export function keepOutOfWalls(at) {
  _w.copy(at).applyQuaternion(_q.copy(activeBoatQuat()).invert());
  if (!clearOfWalls(_w)) return false;
  at.copy(_w.applyQuaternion(activeBoatQuat()));
  return true;
}
var _in = new THREE.Vector3();
/** How deep in a wall such a point is, m. */
export function inWall(at) { return keepOutOfWalls(_in.copy(at)) ? _in.distanceTo(at) : 0; }
