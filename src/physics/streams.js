/**
 * @module physics/streams
 * Water that falls: from the tap, a spout, over a rim. Each place it can run from is one row of `worldState.streams`, for as long as the game
 * runs; whoever lets it run says each step whether it does and what it lands in. Drawn (`render/streams.js`) and heard (`audio/continuous.js`)
 * from the rows alone, so that anything new that pours only adds one. A stream is a line straight down: nothing in it is simulated.
 */

import { THREE } from "../lib/three.js";
import { CATCH_UP, STREAM_REACH } from "../config/vessels.js";
import { pocketHas } from "../interaction/pocket.js";
import { GROUPS_PROP_RIM, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { toLips } from "./drinking.js";
import { fromAxis, upOf } from "./hollow.js";
import { levelIn } from "./liquids.js";

/**
 * `spec`: `at()`, where it leaves, in the world as drawn this frame; `r`: how thick, m; `prop` it comes out of and `of`, the vessel whose colour it has,
 * if any; `heard`: how low it sounds as running water, and `flow`, l/s: of several the widest is heard. Without `heard` it has a voice of its own.
 * Added to it: `on`, `fall` (m) and `to`, the open vessel it lands in or null.
 */
export function addStream(spec) {
  var stream = Object.assign({ on: false, fall: 0, to: null, prop: null, of: null, heard: null, flow: 0 }, spec);
  worldState.streams.push(stream);
  return stream;
}

var ray = null;
function below(from, not, groups) {
  ray = ray || new globalThis.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  ray.origin = { x: from.x, y: from.y, z: from.z };
  var hit = physicsState.world.castRay(ray, STREAM_REACH, true, undefined, groups, undefined, not);
  return hit ? hit.timeOfImpact : STREAM_REACH;
}
/** How far below `from` a stream comes to the mouth of `v`, 0 if it starts inside; Infinity if it misses. */
function toMouth(v, from) {
  var up = upOf(v), s = v.shape;
  if (up.y < CATCH_UP || pocketHas(v.prop)) return Infinity;
  var there = fromAxis(v, up, from);
  if (there.high <= s.rim) {
    var r = s.r0 + (s.r1 - s.r0) * (there.high - s.floor) / (s.rim - s.floor);
    return there.high > s.floor - 0.01 && there.aside < r + 0.01 ? 0 : Infinity;
  }
  var fall = (there.high - s.rim) / up.y, off = new THREE.Vector3().copy(from).sub(v.prop.body.translation());
  off.y -= fall;
  return off.addScaledVector(up, -s.rim).length() < s.r1 ? fall : Infinity;
}
/** What a stream from here runs into: { vessel (null for none), fall (m), mouth (the player's) }. Loose things in the way only get wet. */
export function streamFrom(from, source) {
  var best = null, least = below(from, undefined, GROUPS_PROP_RIM) + 0.01;
  worldState.vessels.forEach(function (v) {
    var fall = v === source ? Infinity : toMouth(v, from);
    if (fall < least) { best = v; least = fall; }
  });
  if (least > 0.03 && toLips(from)) return { vessel: null, mouth: true, fall: 0 };
  if (!best || best.shut) return { vessel: best, fall: below(from, source ? source.prop.body : undefined) };
  return { vessel: best, fall: least + (best.shape.rim - levelIn(best)) * (least > 0 ? 1 : 0.3) };
}
