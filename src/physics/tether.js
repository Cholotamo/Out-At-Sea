/**
 * @module physics/tether
 * How far a hand on a tied rope can go before the rope between it and the knot is taut (docs/rope-design.md, The end of a tied rope). Only geometry: who stops
 * for it is `interaction/ropeInHands.js` for a push or pull and `physics/handLead.js` for a hand that leads. None of it says anything of a rope that is not tied.
 */

import { THREE } from "../lib/three.js";
import { TETHER } from "../config/knots.js";
import { quatOf } from "../lib/pose.js";
import { GROUPS_SIGHT, physicsState } from "../state/physics.js";
import { insideBulwark, railTopNear } from "../world/hull.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { placePoint } from "./chain.js";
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
  var all = hold.prop.whole, half = hold.prop.tuning.ties.tip, most = 0;
  function end(part, y) { return new THREE.Vector3(0, y, 0).applyQuaternion(quatOf(part.body)).add(part.body.translation()); }
  for (var i = tether.i; i !== (tether.end > 0 ? all.length - 1 : 0); i += tether.end) {
    most = Math.max(most, end(all[i], -tether.end * half).distanceTo(end(all[i + tether.end], tether.end * half)));
  }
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
