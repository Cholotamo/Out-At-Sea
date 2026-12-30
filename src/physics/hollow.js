/**
 * @module physics/hollow
 * Where the hollow of a vessel is and how it leans, all in the world. For whoever pours into one, fills it or floats in it
 * (`physics/vessels.js`, `physics/floating.js`, `physics/overVessel.js`). Its sizes, `v.shape`: `config/vessels.js`.
 */

import { THREE } from "../lib/three.js";
import { quatOf } from "../lib/pose.js";

/** The way its rim points, 1 long. */
export function upOf(v) { return new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(v.prop.body)); }
/** How far off upright that is: 0 standing, 1 on its side or beyond. */
export function slantOf(up) { return Math.sqrt(Math.max(0, 1 - up.y * up.y)); }
/** Level across it and down its slope, by the sine of its lean. */
export function downSlope(up) { return new THREE.Vector3(0, -1, 0).addScaledVector(up, up.y); }
/** The middle of its rim. */
export function rimOf(v) {
  return new THREE.Vector3(0, v.shape.rim, 0).applyQuaternion(quatOf(v.prop.body)).add(v.prop.body.translation());
}
/** The lowest of its rim; standing as good as straight, the middle. */
export function lowestOfRim(v, up) {
  var s = v.shape;
  return downSlope(up).setLength(slantOf(up) < 0.03 ? 0 : s.r1).addScaledVector(up, s.rim).add(v.prop.body.translation());
}
/** Where a point is as the vessel has it: { high (along its up, from its middle), aside (from its axis) }. */
export function fromAxis(v, up, point) {
  var off = new THREE.Vector3().copy(point).sub(v.prop.body.translation()), high = off.dot(up);
  return { high: high, aside: off.addScaledVector(up, -high).length() };
}
