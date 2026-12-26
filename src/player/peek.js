/**
 * @module player/peek
 * Peeking over the rail (docs/peek-design.md). The gaze alone does it: close to the rail, coming
 * down across the sea to the cap, the eyes go on out over it, further the further down it goes.
 * A gaze that was already down on the deck when it came to the rail leaves the player upright.
 *
 * `player.peek` holds where the eyes are from where they would be upright (boat-local `x`, `y`, `z`),
 * `by` (0..1) how much of a full peek that is, `tip` how far the figure bends, `toes` how far its feet tip up and `rail` which rail.
 * Everything that starts from the eyes adds `peekWorld()`; the feet and the solid body stay put.
 */

import { BOAT_SCALE, EYE } from "../config/boat.js";
import { PEEK as P } from "../config/peek.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { capEdges, deckHalfWidthWorld, railTopWorld } from "../world/hull.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { isDragged } from "../physics/dragHold.js";
import { holdList } from "../interaction/handHelpers.js";

function clamp01(t) { return Math.max(0, Math.min(1, t)); }
function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
function mix(pair, high) { return pair.low + (pair.high - pair.low) * high; }

/** The rail on one side (-1 port, 1 starboard) beside the player: which way is out, how far and how high it is. */
function railBeside(side) {
  // Over a metre, so that its corners do not turn the player.
  var slope = deckHalfWidthWorld(player.z + 0.5) - deckHalfWidthWorld(player.z - 0.5);
  var long = Math.hypot(1, slope), off = (deckHalfWidthWorld(player.z) - side * player.x) / long;
  return { x: side / long, y: 0, z: -slope / long,
    inner: off - capEdges.inner, outer: off + capEdges.outer,
    top: railTopWorld(player.z) - player.feetY };
}

/** Holding a door, hatch or drawer, or dragging the chair, the hands need the body where it is. */
function handsForbid() {
  return holdList().some(function (hold) { return hold.prop.kind === "constrained" || isDragged(hold); });
}

function wanted(rail, down, lx, lz) {
  var facing = lx * rail.x + lz * rail.z;
  rail.gate = smooth((P.far - rail.inner) / (P.far - P.near)) * smooth((facing - P.aside) / (P.facing - P.aside));
  rail.high = clamp01((rail.top - P.railLow) / (P.railHigh - P.railLow));
  rail.from = P.startShare * Math.atan2(Math.max(0, EYE - rail.top) * Math.max(P.facing, facing), rail.outer);
  rail.by = rail.gate * smooth((down - rail.from) / (mix(P.full, rail.high) - rail.from));
  return rail;
}

/** Once per frame, after the player has moved. */
export function updatePeek(dt) {
  var k = player.peek, yaw = player.yaw - boatState.yaw, down = -player.pitch;
  var lx = -Math.sin(yaw), lz = -Math.cos(yaw);
  if (!(Math.hypot(player.x - k.lastX, player.z - k.lastZ) < 0.5)) {   // put somewhere else
    k.x = k.y = k.z = k.vx = k.vy = k.vz = k.by = k.tip = k.toes = 0;
    k.over = false;
  }
  k.lastX = player.x; k.lastZ = player.z;
  var port = wanted(railBeside(-1), down, lx, lz), starboard = wanted(railBeside(1), down, lx, lz);
  var rail = port.gate > starboard.gate ? port : starboard;
  if (rail.gate <= 0 || handsForbid()) k.over = false;
  else if (down <= rail.from) k.over = true;      // out at sea, above the cap: from here it may go over
  var by = k.over ? rail.by : 0;
  if (by > 0) k.rail = rail;

  if (dt <= 0) return;
  var out = mix(P.out, rail.high) * by, w = runtimeState.reducedMotion ? P.springGentle : P.spring;
  // Down along an arc, as a back bends: hardly at first.
  spring("x", rail.x * out); spring("z", rail.z * out);
  spring("y", -mix(P.drop, rail.high) * by * (rail.high > 0.5 ? 1 : by));
  function spring(axis, to) {
    // Critically damped, solved exactly, so it is the same at any frame rate.
    var v = "v" + axis, off = k[axis] - to, c = k[v] + w * off, e = Math.exp(-w * dt);
    k[axis] = to + (off + c * dt) * e;
    k[v] = (k[v] - w * c * dt) * e;
    if (to === 0 && Math.abs(k[axis]) < 1e-4 && Math.abs(k[v]) < 1e-3) k[axis] = k[v] = 0;
  }
  k.by = k.rail ? clamp01((k.x * k.rail.x + k.z * k.rail.z) / mix(P.out, k.rail.high)) : 0;
  k.toes = k.by && k.rail.high > 0.5 ? k.by * P.toes * smooth(k.rail.high * 2 - 1) : 0;
  k.tip = k.by ? k.by * mix(P.tip, k.rail.high) : 0;
}

/** Slower along the rail while leaning out; walking away is not held back. `x`, `z`: where to, boat-local. */
export function peekWalkFactor(x, z) {
  var k = player.peek;
  if (!k.by) return 1;
  return 1 - (1 - P.walk) * k.by * (1 - clamp01(-(x * k.rail.x + z * k.rail.z)));
}

/** Where the eyes are from where they would be upright, in world directions. */
export function peekWorld() {
  return boatLocalToWorldDir(player.peek);
}

/** How far along the boat (z) an empty hand of the figure belongs on the cap, or null when it does not rest. */
export function capRest(side) {
  var k = player.peek;
  if (k.by < P.restFrom) return null;
  // Clear of the middle of the body, to that side of the way it faces the sea; wider, further out.
  return player.z + k.rail.z * (k.rail.inner + k.rail.outer) / 2 + k.rail.x * side * (P.restAside + P.restWider * k.by * (1 - k.rail.high));
}
/** That place on the cap in the world: the further out the body leans, the nearer its outer edge. */
export function capPoint(z) {
  var k = player.peek, by = k.by * (1 - k.rail.high);
  var inboard = capEdges.middle - (capEdges.middle + capEdges.outer - P.restEdge) * by;
  return boatLocalToWorldPoint({ x: Math.sign(k.rail.x) * (deckHalfWidthWorld(z) - inboard), y: railTopWorld(z) + 0.03, z: z });
}
/** How high its elbow is from the hand: just clear of the cap; at the high rail it hangs. */
export function capElbow() { return P.elbowUp - P.elbowHang * player.peek.rail.high; }

/**
 * The bulwark is in the way between a held thing and the hand on its other side: up, then across.
 * Changes `target` (world) for a grip point at `at`. Only for what goes out during a peek, and until it is back.
 */
export function overTheRail(hold, target, at) {
  var k = player.peek;
  if (!k.by && !hold.outboard || !k.rail) return;
  var to = boatWorldToLocalPoint(target), from = boatWorldToLocalPoint(at);
  function beyond(p) { return Math.abs(p.x) - (deckHalfWidthWorld(p.z) - capEdges.middle); }
  var was = beyond(from), will = beyond(to);
  hold.outboard = was > 0;
  if (was > 0 === will > 0) return;
  var prop = hold.prop, half = prop.pushHalf || { x: 0.1, y: 0.1, z: 0.1 };
  var below = Math.max(0, at.y - prop.body.translation().y + half.y);
  var clear = railTopWorld(from.z) + below + P.overClear;
  if (to.y >= clear) return;
  // Straight up beside it first, and over by as much as it is up.
  var up = clamp01(1 - (clear - from.y) / 0.12);
  to.x = from.x + (to.x - from.x) * up;
  to.z = from.z + (to.z - from.z) * up;
  to.y = clear + 0.04;
  target.copy(boatLocalToWorldPoint(to));
}
