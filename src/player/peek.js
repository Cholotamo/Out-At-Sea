/**
 * @module player/peek
 * Peeking over the rail (docs/peek-design.md). The gaze alone does it: close to the rail, coming
 * down across the sea to the cap, the eyes go on out over it, further the further down it goes.
 * A gaze that was already down on the deck when it came to the rail leaves the player upright.
 *
 * `player.peek` holds where the eyes are from where they would be upright (boat-local `x`, `y`, `z`),
 * `by` (0..1) how much of a full peek that is, `tip` how far the figure bends, `toes` how far its feet tip up and `rail` which rail.
 * Everything that starts from the eyes adds `peekWorld()`, which has the swing of the neck in it too (player/neck.js); the feet and the solid body stay put.
 *
 * On a hold: `outboard` and `beyond`, held out over the rail; `lean`, where the eyes were as something was taken.
 */

import { EYE } from "../config/boat.js";
import { PEEK as P } from "../config/peek.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { bulwarkAlong, bulwarkAt, bulwarkRound, CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { sitDrop, sittingOn } from "./sit.js";
import { updateDrawerPeek } from "./drawerPeek.js";
import { neckAboard, neckNow } from "./neck.js";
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

/** Where the eyes are from where they would be upright and looking level: neck, peeking and sitting, in world directions. */
export function peekWorld() {
  var k = player.peek, d = k.drawer, s = player.sit, n = neckAboard(neckNow());
  return boatLocalToWorldDir({ x: k.x + d.x + s.x + n.x, y: k.y + d.y - sitDrop() + n.y, z: k.z + d.z + s.z + n.z });
}
/** The peek the body bends for: into a drawer, or over the rail. They are never near each other. */
export function bodyPeek() { return player.peek.drawer.by ? player.peek.drawer : player.peek; }

/** How far aside it looks along the rail: -1 left .. 1 right. */
function lookAside() {
  var yaw = player.yaw - boatState.yaw, rail = player.peek.rail;
  return Math.sin(yaw) * rail.z - Math.cos(yaw) * rail.x;
}
/** Whether the arm on this side hangs over the outer edge: leaning right out and looking the other way. `was`: it does already. */
export function capOver(side, was) {
  var k = player.peek;
  return k.by > (was ? 0.7 : 0.85) && k.rail.high < 0.5 && -side * lookAside() > (was ? P.overFrom / 2 : P.overFrom);
}
/** Where along the rail (its `s`) an empty hand of the figure belongs on the cap, or null when it does not rest.
 * Of the same place counted once more round, the one nearest `near`. `over`: see capOver. */
export function capRest(side, near, over) {
  var k = player.peek, round = bulwarkRound();
  if (k.by < P.restFrom) return null;
  // Clear of the middle of the body, to that side of the way it faces the sea; wider, further out. Looking
  // aside, the one on that side reaches along on the cap, and the other, over the edge, grabs along that way too.
  var s = k.rail.s + side * (over ? P.overAlong
    : P.restAside + P.restWider * k.by * (1 - k.rail.high) + P.restAlong * Math.max(0, side * lookAside()));
  return s + Math.round((near - s) / round) * round;
}
/** That place on the cap in the world: the further out the body leans, the nearer its outer edge. `over` 0..1: round
 * that edge, against the outside of it. */
export function capPoint(s, over) {
  var k = player.peek, at = bulwarkAt(s), out = (CAP_HALF - P.restEdge) * k.by * (1 - k.rail.high), u = over || 0, h = smooth(u);
  out += (CAP_HALF + P.overOut - out) * h + P.overRound * Math.sin(Math.PI * u);
  return boatLocalToWorldPoint({ x: at.x + at.nx * out, y: at.top + 0.03 - P.overDown * h + P.overRound / 2 * Math.sin(Math.PI * u), z: at.z + at.nz * out });
}
/** How high the elbow of a hand on the cap must be, from the feet: over the cap, and past its outer edge ever lower. */
export function capUnder(at) {
  var feet = boatLocalToWorldPoint({ x: player.x, y: player.feetY, z: player.z }), p = boatWorldToLocalPoint(at.clone().add(feet));
  var past = -CAP_HALF - insideBulwark(p.x, p.z);
  return at.y + railTopNear(p.x, p.z) + P.elbowOver - p.y - 2 * Math.max(0, past);
}
/** Which way that elbow would rather point, seen facing the rail: inboard, a little outwards, and down onto the cap. */
export function capElbow(out, side) { return out.set(P.elbow.aside * side, P.elbow.up, P.elbow.back); }
/** Where the player is along the way the rail runs, m. */
export function alongRail() { return player.z * player.peek.rail.x - player.x * player.peek.rail.z; }
/** A hand's place `s` on the cap, brought back towards the body until `far(s)` says it is near enough. */
export function capWithin(s, far) {
  if (!far(s)) return s;
  var round = bulwarkRound(), near = player.peek.rail.s;
  near += Math.round((s - near) / round) * round;
  if (far(near)) return s;   // still on its way there
  for (var n = 0; n < 6; n++) { var mid = (s + near) / 2; if (far(mid)) s = mid; else near = mid; }
  return near;
}

/**
 * Where a hand can take a held thing during a peek. Changes `target` (world) for a grip point at `at`. Never further
 * from the shoulder than an arm reaches, so the arm need not stretch: past the rail and down where that is near
 * enough, else above the cap. And the bulwark is in the way between the thing and a target on its other side: up
 * first, then across. Upright again it only sees to that way back over the rail: the hand itself is where it always is.
 */
export function overTheRail(hold, target, at) {
  var k = player.peek;
  var held = player.figure && player.figure.pose.railBack > 0.02;
  if (!k.by && !hold.outboard && !held || !k.rail && !held) return;
  var to = boatWorldToLocalPoint(target), arm = shoulderOf(hold);
  if (!k.by || !k.rail) {
    // Standing against a high rail the body cannot follow the hands: what they hold stays nearer.
    if (held && arm && insideBulwark(to.x, to.z) <= CAP_HALF) reachable(to, arm, P.armReach + P.armSpare, 0);
    if (!hold.outboard) { target.copy(boatLocalToWorldPoint(to)); return; }
    arm = null;
  }
  var from = boatWorldToLocalPoint(at);
  var body = hold.prop.body.translation(), half = hold.prop.pushHalf || { x: 0.1, y: 0.1, z: 0.1 };
  var was = hold.outboard = insideBulwark(from.x, from.z) < 0, out = -insideBulwark(to.x, to.z);
  var top = railTopNear(from.x, from.z), clear = top + Math.max(0, at.y - body.y + half.y) + P.overClear;
  var most = (hold.pairPartner ? P.armsReach : P.armReach) + P.armSpare * (1 - smooth(k.by * 2));
  if (arm) {
    // How far out the grip must be for the thing to hang clear of the cap. Two hands on it agree.
    var middle = boatWorldToLocalPoint(body), n = k.rail;
    var least = CAP_HALF + 0.03 + Math.max(0, (from.x - middle.x) * n.x + (from.z - middle.z) * n.z + Math.min(half.x, half.z));
    var lead = hold.pairPartner && hold.handSide < 0 ? hold.pairPartner : hold;
    if (lead === hold) hold.beyond = Math.hypot(least + insideBulwark(arm.x, arm.z), arm.y - top) < P.armReach + (hold.beyond ? 0.12 : 0.08);
    if (out > -CAP_HALF) {
      if (!lead.beyond) to.y = Math.max(to.y, clear);
      reachable(to, arm, most, lead.beyond ? 1 : 0);
      if (!lead.beyond) {
        // Up there it stays in front of the face.
        var eyes = -insideBulwark(player.x + k.x, player.z + k.z), wide = Math.max(half.x, half.z);
        var near = eyes + wide + P.faceClear + insideBulwark(to.x, to.z) - ((middle.x - from.x) * n.x + (middle.z - from.z) * n.z);
        if (near > 0) { to.x += n.x * near; to.z += n.z * near; reachable(to, arm, P.armReach + P.armSpare, 0); }
      }
      if (lead.beyond && (was || out > 0)) {
        var short = least + insideBulwark(to.x, to.z);
        if (short > 0) { to.x += n.x * short; to.z += n.z * short; reachable(to, arm, most, -1); }
        // The arm goes over the edge of the cap, not through it: the hand no lower than the line past that.
        var a = -insideBulwark(arm.x, arm.z), past = -insideBulwark(to.x, to.z);
        if (a < CAP_HALF) to.y = Math.max(to.y, arm.y + (top + P.armOver - arm.y) * (past - a) / (CAP_HALF - a));
      }
      out = -insideBulwark(to.x, to.z);
    }
  }
  if (was !== out > 0 && to.y < clear || arm && !lead.beyond && out > -CAP_HALF && from.y < clear - 0.12) {
    // Straight up beside it first, and over by as much as it is up.
    var up = clamp01(1 - (clear - from.y) / 0.12);
    to.x = from.x + (to.x - from.x) * up;
    to.z = from.z + (to.z - from.z) * up;
    to.y = Math.max(to.y, clear + 0.04);
  }
  target.copy(boatLocalToWorldPoint(to));
}
/** Leaning out, a place wanted in the wood of the rail, or right beside it, by a thing on the inside of it at `at`:
 * as near to there as that wood lets it. World; changes `target`. */
export function besideRail(target, at) {
  var k = player.peek;
  if (!k.by || !k.rail) return target;
  var to = boatWorldToLocalPoint(target), from = boatWorldToLocalPoint(at);
  var short = Math.min(insideBulwark(from.x, from.z), CAP_HALF + P.beside) - insideBulwark(to.x, to.z);
  if (short <= 0 || insideBulwark(to.x, to.z) < 0) return target;
  to.x -= k.rail.x * short; to.z -= k.rail.z * short;
  return target.copy(boatLocalToWorldPoint(to));
}
/** Boat-local, where the figure has the shoulder of the hand that holds this; null before there is one. */
function shoulderOf(hold) {
  var hand = player.figure && player.figure.hands.all.find(function (h) { return h.hold === hold; });
  if (!hand || !hand.shoulder.lengthSq()) return null;
  return boatWorldToLocalPoint(boatLocalToWorldPoint({ x: player.x, y: player.feetY, z: player.z }).add(hand.shoulder));
}
/** Bring `to` within `most` of the shoulder: straight in, or keeping its height (`way` 0) or its place (-1). */
function reachable(to, arm, most, way) {
  var x = to.x - arm.x, y = to.y - arm.y, z = to.z - arm.z, flat = Math.hypot(x, z), far = Math.hypot(flat, y);
  if (far <= most) return;
  if (way > 0) { x *= most / far; y *= most / far; z *= most / far; }
  else if (way < 0) y = Math.sign(y) * Math.sqrt(Math.max(0, most * most - flat * flat));
  else {
    y = Math.min(y, most * 0.95);
    var less = Math.min(1, Math.sqrt(most * most - y * y) / Math.max(1e-3, flat));
    x *= less; z *= less;
  }
  to.x = arm.x + x; to.y = arm.y + y; to.z = arm.z + z;
}
