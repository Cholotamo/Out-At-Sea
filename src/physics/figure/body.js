/**
 * @module physics/figure/body
 * What there is to know about the figure's body at this moment: how it is turned, where its
 * weight and its feet are, what is below it and around it. Only looks, changes nothing.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_STEADY } from "../../config/figure.js";
import { physicsState } from "../../state/physics.js";
import { boatPointVelocityWorld, boatWorldToLocalDir } from "../boatPhysics.js";

var DOWN = { x: 0, y: -1, z: 0 }, UP = new THREE.Vector3(0, 1, 0);
var _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3();
var _ray = null;   // made once, used for every look

/** How a limb is turned from how it hangs standing up, facing -z. */
export function bodyTurn(prop, out) {
  var r = prop.body.rotation();
  return out.set(r.x, r.y, r.z, r.w).multiply(prop.limb.hang);
}

export function upOf(prop, out) {
  var r = prop.body.rotation();
  return out.copy(UP).applyQuaternion(_q.set(r.x, r.y, r.z, r.w));
}

/** Which way it faces over the deck, as a yaw in the boat's own frame. */
export function facingOf(figure) {
  var r = figure.byName.pelvis.body.rotation();
  boatWorldToLocalDir(_v.set(0, 0, -1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)), _v);
  return Math.atan2(-_v.x, -_v.z);
}

/** Where its weight is, and how it moves over the deck. */
export function weightOf(figure, pelvis) {
  var w = { x: 0, z: 0, vx: 0, vy: 0, vz: 0 }, mass = 0;
  figure.limbs.forEach(function (limb) {
    var c = limb.body.translation(), v = limb.body.linvel(), m = limb.mass;
    w.x += c.x * m; w.z += c.z * m; w.vx += v.x * m; w.vy += v.y * m; w.vz += v.z * m; mass += m;
  });
  for (var key in w) w[key] /= mass;
  var deck = boatPointVelocityWorld(pelvis.body.translation());
  w.vx -= deck.x; w.vy -= deck.y; w.vz -= deck.z;
  return w;
}

/** Where a foot carries the weight: under its ankle, not in the middle of its sole. */
export function standsAt(foot) {
  var r = foot.body.rotation(), c = foot.body.translation();
  _up.set(0, 0, 1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).setY(0).setLength(FIGURE_STEADY.heel);
  return { x: c.x + _up.x, y: c.y, z: c.z + _up.z };
}

/** How far straight below a point the nearest thing that is not the figure is. */
export function floorBelow(from, reach) { return clearance(from, DOWN, reach); }

/** How far from a point the nearest solid thing that is not the figure is, along a direction. */
export function clearance(from, dir, reach) {
  _ray = _ray || new globalThis.RAPIER.Ray(from, dir);
  _ray.origin = from; _ray.dir = dir;
  var hit = physicsState.world.castRay(_ray, reach, true, undefined, undefined, undefined, undefined, isSolid);
  return hit ? hit.timeOfImpact : Infinity;
}
function isSolid(collider) {
  var meta = physicsState.colliderMeta.get(collider.handle);
  return !!meta && !(meta.prop && meta.prop.figure);
}
