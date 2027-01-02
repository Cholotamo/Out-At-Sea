/**
 * @module physics/tether
 * How far a hand on a tied rope can go before the rope between it and the knot is taut (docs/rope-design.md, The end of a tied rope), and what hangs from it meanwhile. Who stops
 * for it is `interaction/ropeInHands.js` for a push or pull and `physics/handLead.js` for a hand that leads. None of it says anything of a rope that is not tied.
 */

import { THREE } from "../lib/three.js";
import { TETHER } from "../config/knots.js";
import { GROUPS_SIGHT, physicsState } from "../state/physics.js";
import { insideBulwark, railTopNear } from "../world/hull.js";
import { worldState } from "../state/world.js";
import { boatLocalToWorldPoint, boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { placePoint } from "./chain.js";
import { openAt } from "./pieces.js";
import { holdForProp } from "../interaction/holds.js";

/** The knots at the ends of the rope that piece is of, but for its own, as seen from the hand on it: `at`, `load` (it is on something loose), `long` (m of rope to there, a little less than all), `i` and `end` (its piece there, and which way). */
export function tethers(hold) {
  var all = hold.prop.whole, last = all ? all.length - 1 : 0, out = [];
  if (!last || !hold.prop.tuning.ties || hold.prop.tiedTo) return out;
  var i = all.indexOf(hold.prop), half = hold.prop.tuning.ties.tip;
  [0, last].forEach(function (e) {
    var place = all[e].tiedTo, load = place && place.prop;
    if (!place || load && holdForProp(load)) return;
    // What is loose comes along, but not over the rail: under that it hangs.
    out.push({ at: placePoint(place), load: !!load, long: (load ? -TETHER.hangs : 0) + Math.abs(i - e) * 2 * half + half - (e ? -1 : 1) * hold.local.y - TETHER.spare, i: i, end: e ? 1 : -1 });
  });
  return out;
}
/** Nothing of the boat between the two, so that the rope can go straight. */
export function straightTo(at, place) {
  var way = place.clone().sub(at), long = way.length() - 2 * TETHER.near;
  if (long <= 0) return true;
  way.normalize();
  return !physicsState.world.castRay(new globalThis.RAPIER.Ray(at.clone().addScaledVector(way, TETHER.near), way), long, true, undefined, GROUPS_SIGHT);
}
/** How far the joints between the hand and that knot stand open at the most, m: where the rope goes round something, that alone tells whether it is taut. */
export function pulledOpen(hold, tether) {
  var all = hold.prop.whole, most = 0, from = tether.end > 0 ? tether.i : 0, to = tether.end > 0 ? all.length - 1 : tether.i;
  for (var i = from; i < to; i++) most = Math.max(most, openAt(all[i], all[i + 1], hold.prop.tuning.ties.tip));
  return most;
}
/** The way of the rope from that one of `tethers()` to `place`: `from`, the last it bends round, the knot itself or the top of the rail where it crosses that, and `long`, all of it, m. Nothing else it goes round is counted.
 * With a load on it only what of it lies aboard counts, from the rail on. */
export function wayTo(tether, place) {
  var knot = tether.at, a = boatWorldToLocalPoint(knot), b = boatWorldToLocalPoint(place), from = knot;
  function inside(u) { return insideBulwark(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u); }
  if (inside(0) > 0 !== inside(1) > 0) {
    var lo = 0, hi = 1, first = inside(0) > 0;
    for (var i = 0; i < 12; i++) { var mid = (lo + hi) / 2; if (inside(mid) > 0 === first) lo = mid; else hi = mid; }
    var at = a.clone().lerp(b, lo), top = railTopNear(at.x, at.z);
    if (tether.load && first) return { from: knot, long: 0 };   // it lies aboard, and comes along
    if (tether.load) { at.y = top; from = boatLocalToWorldPoint(at); return { from: from, long: from.distanceTo(place) }; }
    if (at.y < top) { at.y = top; from = boatLocalToWorldPoint(at); }
  }
  if (tether.load) return { from: knot, long: 0 };
  return { from: from, long: knot.distanceTo(from) + from.distanceTo(place) };
}
/** Brings `place` back to where the rope reaches. Says by how much, m. */
export function keepToReach(hold, place) {
  var most = 0;
  tethers(hold).forEach(function (t) {
    var way = wayTo(t, place), over = way.long - t.long, left = place.distanceTo(way.from) - over;
    if (over <= 0) return;
    if (left > 0) place.sub(way.from).setLength(left).add(way.from);
    most = Math.max(most, over);
  });
  return most;
}
/** Once per substep, after the hands: what hangs from a rope that is hauled goes up no faster than a hand can pull it. A jerk would throw it up past its own rope, and it came down on its side. */
export function slowLoads() {
  worldState.tyingPlaces.forEach(function (place) {
    var prop = place.tied && place.prop;
    if (!prop || prop.under || holdForProp(prop) || !place.tied.whole.some(function (part) { var h = holdForProp(part); return h && h.led; })) return;
    var v = prop.body.linvel(), most = boatPointVelocityWorld(new THREE.Vector3().copy(prop.body.translation())).y + TETHER.rises;
    if (v.y > most) prop.body.setLinvel({ x: v.x, y: most, z: v.z }, true);
  });
}
