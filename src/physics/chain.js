/**
 * @module physics/chain
 * What is tied together (docs/rope-design.md, Overboard): where a tying place is, on the boat or on something loose, and whether anything on the same chain
 * of ropes and tied things is still secured aboard. Only looks; `physics/knots.js` makes and undoes the knots. Where a
 * place is and what it is fast to, on the boat or on something loose, is asked here.
 */

import { THREE } from "../lib/three.js";
import { quatOf } from "../lib/pose.js";
import { physicsState } from "../state/physics.js";
import { holdForProp } from "../interaction/holds.js";
import { worldState } from "../state/world.js";
import { insideBulwark } from "../world/hull.js";
import { boatLocalToWorldPoint, boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";

/** What a knot there is fast to. */
export function bodyOf(place) { return place.prop ? place.prop.body : physicsState.boatBody; }
/** Where a rope's end comes to there, in the world. */
export function placePoint(place) {
  if (!place.prop) return boatLocalToWorldPoint(place.at);
  return place.at.clone().applyQuaternion(quatOf(place.prop.body)).add(place.prop.body.translation());
}
/** How fast that goes, m/s. */
export function placeVelocity(place, at) {
  if (!place.prop) return boatPointVelocityWorld(at);
  var body = place.prop.body, spin = new THREE.Vector3().copy(body.angvel());
  return spin.cross(at.clone().sub(body.worldCom())).add(body.linvel());
}

/** Where a hand takes something that a rope is tied to: there, as by its side the rope would turn it over. Null if none is. */
export function tiedAt(prop) {
  var place = worldState.tyingPlaces.find(function (p) { return p.tied && p.prop === prop; });
  return place ? place.at : null;
}
/** The knots a tap may find besides those that are part of something loose. */
export function knotsToTap() { return worldState.tyingPlaces.filter(function (p) { return p.tied && !p.prop; }).map(function (p) { return p.mesh; }); }
/** Anything tied to that, at either side of a knot? */
function isTied(prop) {
  return worldState.tyingPlaces.some(function (place) { return place.tied && (place.prop === prop || (prop.whole || [prop]).indexOf(place.tied) >= 0); });
}
function isSecured(part) {
  if (holdForProp(part)) return true;
  if (part.inWater) return false;
  var at = boatWorldToLocalPoint(part.body.translation());
  return insideBulwark(at.x, at.z) > 0;
}
/** Tied to something, and some of all that hangs together is tied to the boat, in a hand or lies aboard. Not tied to anything: false. */
export function isSecuredAboard(prop) {
  if (!isTied(prop)) return false;
  var chain = (prop.whole || [prop]).slice(), boat = false;
  for (var i = 0; i < chain.length; i++) {
    worldState.tyingPlaces.forEach(function (place) {
      if (!place.tied || place.tied !== chain[i] && place.prop !== chain[i]) return;
      if (!place.prop) boat = true;
      place.tied.whole.concat(place.prop || []).forEach(function (part) { if (chain.indexOf(part) < 0) chain.push(part); });
    });
    if (boat || isSecured(chain[i])) return true;
  }
  return false;
}
