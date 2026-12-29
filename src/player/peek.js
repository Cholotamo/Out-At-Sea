/**
 * @module player/peek
 * Peeking over the rail (docs/peek-design.md). The gaze alone does it: close to the rail, coming
 * down across the sea to the cap, the eyes go on out over it, further the further down it goes.
 * A gaze that was already down on the deck when it came to the rail leaves the player upright.
 *
 * `player.peek` holds where the eyes are from where they would be upright (boat-local `x`, `y`, `z`),
 * `by` (0..1) how much of a full peek that is, `tip` how far the figure bends, `toes` how far its feet tip up and `rail` which rail.
 * player/eyes.js adds it to all else that moves the eyes; the feet and the solid body stay put.
 * What it does to a held thing: interaction/handPlace.js.
 */

import { EYE } from "../config/boat.js";
import { PEEK as P } from "../config/peek.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { bulwarkAlong, bulwarkAt, CAP_HALF } from "../world/hull.js";
import { sittingOn } from "./sit.js";
import { updateDrawerPeek } from "./drawerPeek.js";
import { isDragged } from "../physics/dragHold.js";
import { holdList } from "../interaction/handHelpers.js";

function clamp01(t) { return Math.max(0, Math.min(1, t)); }
function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
function mix(pair, high) { return pair.low + (pair.high - pair.low) * high; }

/** How much the rail around `s` is like the high one, 0..1. Its cap goes up in steps; this does not. */
export function railHigh(s) {
  var top = 0;
  for (var i = -4; i <= 4; i++) top += bulwarkAt(s + i * P.railBlur / 4).top / 9;
  return clamp01((top - player.feetY - P.railLow) / (P.railHigh - P.railLow));
}

/** The rail where the gaze meets it: which way is out, how far and how high it is, and where along it the player is. */
function railAhead(lx, lz) {
  var at = bulwarkAt(bulwarkAlong(player.x, player.z, lx, lz));
  var off = (at.x - player.x) * at.nx + (at.z - player.z) * at.nz;
  return { x: at.nx, y: 0, z: at.nz, s: bulwarkAlong(player.x, player.z, at.nx, at.nz),
    inner: off - CAP_HALF, outer: off + CAP_HALF, top: at.top - player.feetY,
    // Right over the stem the forestay is in the way of the face.
    free: at.z > P.stem.z ? 1 : smooth((Math.abs(at.x) - P.stem.none) / (P.stem.all - P.stem.none)) };
}

/** Holding a door, hatch or drawer, or dragging the chair, the hands need the body where it is; and so does sitting,
 * until up again, even if still over the chair. */
function handsForbid() {
  return !!sittingOn() || holdList().some(function (hold) { return hold.prop.kind === "constrained" || isDragged(hold); });
}

function wanted(rail, down, lx, lz) {
  var facing = lx * rail.x + lz * rail.z;
  rail.gate = smooth((P.far - rail.inner) / (P.far - P.near)) * smooth((facing - P.aside) / (P.facing - P.aside)) * rail.free;
  rail.high = railHigh(rail.s);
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
    var d = k.drawer;
    d.x = d.y = d.z = d.vx = d.vy = d.vz = d.by = d.tip = 0; d.into = null;
  }
  k.lastX = player.x; k.lastZ = player.z;
  var rail = wanted(railAhead(lx, lz), down, lx, lz);
  if (rail.gate <= 0 || handsForbid()) k.over = false;
  else if (down <= rail.from) k.over = true;      // out at sea, above the cap: from here it may go over
  var by = k.over ? rail.by : 0;
  if (by > 0) k.rail = rail;

  if (dt <= 0) return;
  var out = mix(P.out, rail.high) * by, w = runtimeState.reducedMotion ? P.springGentle : P.spring;
  // Down along an arc, as a back bends: hardly at first.
  spring(k, "x", rail.x * out); spring(k, "z", rail.z * out);
  spring(k, "y", -mix(P.drop, rail.high) * by * (rail.high > 0.5 ? 1 : by));
  updateDrawerPeek(spring);
  function spring(k, axis, to) {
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

/** The peek the body bends for: into a drawer, or over the rail. They are never near each other. */
export function bodyPeek() { return player.peek.drawer.by ? player.peek.drawer : player.peek; }
