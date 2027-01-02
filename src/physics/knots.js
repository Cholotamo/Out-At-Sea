/**
 * @module physics/knots
 * A knot: what joins a rope end to a tying place, whoever made it (docs/rope-design.md, Tying and untying). Here is only the knot. How a hand makes and undoes one is
 * `interaction/tying.js`, what hangs together by them `physics/chain.js`, where there can be one `config/knots.js`.
 *
 * An end is any piece with `tuning.ties`: { tip (from its middle to its end, m), groups (what it meets), among (what it meets while it lies in among the posts of a
 * place) }. A place is a record of `worldState.tyingPlaces`, on the boat or on something loose. All the rest of the game sees of a knot is `prop.tiedTo` on the
 * end, the place, or null; `place.tied`, the end, or null; and `untied`, which tells that one has gone.
 */

import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { listen, tell } from "../state/events.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { bodyOf, placePoint } from "./chain.js";
import { tipOf } from "./pieces.js";

function heard(name, place) { tell("sound", { name: name, at: boatWorldToLocalPoint(placePoint(place)) }); }

/** Joins them where they are; `end`: which end of its rope that is, 1 or -1. */
export function tie(place, prop, end) {
  layAmong(place, prop);
  place.tied = prop;
  place.end = end;
  prop.tiedTo = place;
  place.joint = physicsState.world.createImpulseJoint(globalThis.RAPIER.JointData.spherical(place.at, tipOf(prop, end)), bodyOf(place), prop.body, true);
  if (place.prop) place.joint.setContactsEnabled(false);   // it lies across what it is tied to, and would shake
  place.mesh.userData.prop = place.prop || prop;   // what a tap on it takes
  place.mesh.visible = true;
  heard("knot", place);
}
/** `quietly`: not as something anyone did. */
export function untie(place, quietly) {
  var prop = place.tied;
  if (!prop) return;
  physicsState.world.removeImpulseJoint(place.joint, true);
  place.joint = place.tied = prop.tiedTo = null;
  place.mesh.visible = false;
  tell("untied", { place: place, prop: prop });
  if (!quietly) heard("unknot", place);
}
listen("respawn", function (gone) {
  worldState.tyingPlaces.forEach(function (place) { if (place.tied === gone.prop || place.prop === gone.prop) untie(place, true); });
});

/* ----- In among the posts ----- */

var among = [];   // the pieces that now pass the posts

function passPosts(prop, yes) {
  var groups = yes ? prop.tuning.ties.among : prop.tuning.ties.groups;
  if (prop.tuning.groups === groups) return;
  prop.tuning.groups = groups;
  prop.colliders.forEach(function (c) { c.setCollisionGroups(groups); });
  if (yes) among.push(prop); else among.splice(among.indexOf(prop), 1);
}
/** At a place with posts that piece is not to be pushed out again by them. */
export function layAmong(place, prop) { if (place.spec.posts) passPosts(prop, true); }
/** Once per substep, after the hands: one that has come away meets the posts again. */
export function stepKnots() {
  among.slice().forEach(function (prop) {
    if (prop.tiedTo) return;
    var at = prop.body.translation();
    if (worldState.tyingPlaces.every(function (place) { return !place.spec.posts || placePoint(place).distanceTo(at) > place.spec.posts; })) passPosts(prop, false);
  });
}
