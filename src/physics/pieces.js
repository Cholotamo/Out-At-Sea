/**
 * @module physics/pieces
 * Anything in pieces laid end to end, as a rope is: `prop.whole` lists them, and the +y of each points to the one before it. Where a point on one is, which
 * are its two ends, and how far a joint between two stands open.
 */

import { THREE } from "../lib/three.js";
import { quatOf } from "../lib/pose.js";

/** A point on a piece, `along` m from its middle, in the world. */
export function pointOn(prop, along) { return new THREE.Vector3(0, along, 0).applyQuaternion(quatOf(prop.body)).add(prop.body.translation()); }
/** Which end of the whole a piece that can be tied is: 1 the first, its tip at its own +y, -1 the last, 0 neither. */
export function endOf(prop) {
  var all = prop.whole;
  if (!prop.tuning.ties || !all) return 0;
  return prop === all[0] ? 1 : prop === all[all.length - 1] ? -1 : 0;
}
/** The tip of that end, in its own space. */
export function tipOf(prop, end) { return new THREE.Vector3(0, end * prop.tuning.ties.tip, 0); }
/** How far the joint between two stands open, m; `half` is half the length of one. */
export function openAt(before, after, half) { return pointOn(before, -half).distanceTo(pointOn(after, half)); }
