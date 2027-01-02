/**
 * @module audio/ropeSounds
 * A rope creaking under a load, and how fast one rubs (docs/rope-design.md, Sound). One rule for weight that comes on, is hauled and that swings: it creaks each time what hangs from it
 * has climbed by enough since it was least. So it is silent with a light thing, and with a heavy one that hangs still. Settings: `ROPE_CREAK` and `ROPE_RUB` in `config/audio.js`.
 */

import { ROPE_CREAK, ROPE_RUB } from "../config/audio.js";
import { handState } from "../state/hands.js";
import { worldState } from "../state/world.js";
import { playSound } from "./impacts.js";

var GRAVITY = 9.81, loads = new Map();   // by tying place: { was, touches (it lies on something), since (s), borne (by something else than the rope), pull, least, quiet }, `pull` evened out and `least` since the last creak

/** What the thing at that knot pulls with, N: its weight and whatever else keeps it from falling freely. None while something else bears it. */
function pullOf(place, seen, dt) {
  var prop = place.prop, v = prop.body.linvel(), was = seen.was, am = prop.audioMotion;
  seen.was = { x: v.x, y: v.y, z: v.z };
  var held = [-1, 1].some(function (side) { return handState.hands[side] && handState.hands[side].prop === prop; });
  // Brushing past something, or rocking where it lies, is neither set down nor picked up.
  var touches = !!am && am.contactActive && am.liesOn, borne = held || prop.inWater || touches;
  seen.since = touches === seen.touches ? seen.since + dt : 0;
  seen.touches = touches;
  if (held || prop.inWater) seen.borne = true;
  else if (seen.since > ROPE_CREAK.rests) seen.borne = touches;
  if (!was || seen.borne) return 0;
  if (borne) return seen.pull;
  var g = Math.hypot((v.x - was.x) / dt, (v.y - was.y) / dt + GRAVITY, (v.z - was.z) / dt);
  return prop.body.mass() * Math.min(g, GRAVITY * ROPE_CREAK.jerk);
}
/** Where it bends, over the rail or in the hand: the highest of it. */
function topOf(segments) {
  return segments.reduce(function (a, seg) { return seg.audioMotion.localY > a.localY ? seg.audioMotion : a; }, segments[0].audioMotion);
}
/** Once per frame. */
export function updateRopeCreaks(dt) {
  if (!(dt > 0)) return;
  worldState.tyingPlaces.forEach(function (place) {
    if (!place.prop) return;
    if (!place.tied) { loads.delete(place); return; }
    var seen = loads.get(place), C = ROPE_CREAK;
    if (!seen) loads.set(place, seen = { was: null, touches: true, since: 0, borne: true, pull: 0, least: 0, quiet: 0 });
    var more = (pullOf(place, seen, dt) - seen.pull) * Math.min(1, dt / C.smooth);
    seen.pull += more;
    seen.least = Math.min(seen.least, seen.pull);
    seen.quiet -= dt;
    // At its highest, as only then it is known how heavy.
    if (seen.pull - seen.least < C.climb || more > C.climb * dt || seen.quiet > 0) return;
    var heavy = Math.max(0, Math.min(1, (seen.pull - C.climb) / (C.heavy - C.climb))), top = topOf(place.tied.whole);
    var heard = playSound("ropeCreak", { strength: heavy, rate: C.rate[0] + (C.rate[1] - C.rate[0]) * heavy, at: { x: top.localX, y: top.localY, z: top.localZ } });
    if (!heard) return;   // too much else to hear: in a moment
    seen.least = seen.pull;
    seen.quiet = C.quiet[0] + (C.quiet[1] - C.quiet[0]) * Math.random();
  });
}

/** How fast it rubs over what it lies on or hangs over, m/s, and where: by the fastest of it, as all of it has one voice. Running into the hand or out of it as it is coiled, it rubs in the hand. */
export function rubOf(rope) {
  var all = rope.coiled ? [rope.coil] : rope.segments;
  if (rope.roll) return { at: all[0].audioMotion, speed: ROPE_RUB.coiling };
  return all.reduce(function (a, seg) {
    var am = seg.audioMotion, speed = am.contactActive && !seg.inWater ? am.slideSpeed : 0;
    return speed > a.speed ? { at: am, speed: speed } : a;
  }, { at: all[0].audioMotion, speed: 0 });
}
