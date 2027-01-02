/**
 * @module interaction/ropeInHands
 * What hauling and paying out both ask of a rope in the hands (docs/rope-design.md): its pieces, where the rest of it lies and so which way it goes, and
 * what a hand took by itself. Who of them does what, and when, is in `handOverHand.js`.
 */

import { THREE } from "../lib/three.js";
import { OVER_HAND } from "../config/handOverHand.js";
import { TETHER } from "../config/knots.js";
import { boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { ledPlace } from "../physics/handLead.js";
import { pulledOpen, straightTo, tethers, wayTo } from "../physics/tether.js";
import { insideBulwark } from "../world/hull.js";
import { wrap } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { handPlace } from "./handPlace.js";
import { clampDepth, holdList, sameThing } from "./holds.js";
import { releaseGrab } from "./grab.js";

/* ----- Its pieces ----- */

export function ropeHolds() { return holdList().filter(function (h) { return h.prop.tuning.hauled; }); }
/** The hold of the other hand, if that is on the same rope. */
export function otherOn(hold) {
  var other = handState.hands[-hold.handSide];
  return other && sameThing(other.prop, hold.prop) ? other : null;
}
/** The one a hand's span further to that end, or the end itself; none if that is in hand, nor if `way` is 0. */
export function pieceOn(hold, way) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop), last = way > 0 ? all.length - 1 : 0;
  if (!way || i === last) return null;
  var jump = Math.max(1, Math.round(OVER_HAND.span / hold.prop.tuning.hauled.piece));
  return all[way > 0 ? Math.min(last, i + jump) : Math.max(last, i - jump)];
}
/** From the one to the other, along the rope: in pieces, more than 0 if `hold` is nearer to its last end. */
export function piecesFrom(other, hold) { var all = hold.prop.whole; return all.indexOf(hold.prop) - all.indexOf(other.prop); }
/** A point on a piece, `along` m from its middle, in the world. */
export function pointOn(prop, along) { return new THREE.Vector3(0, along, 0).applyQuaternion(quatOf(prop.body)).add(prop.body.translation()); }

/* ----- Which way it goes ----- */

/** How far those parts lie ahead of the player's feet, and how far across, m, all added up. What is overboard, no more than `behind` m behind them, is 1 m ahead at least. */
export function lies(parts, behind) {
  var on = 0, across = 0, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  parts.forEach(function (part) {
    var at = boatWorldToLocalPoint(part.body.translation()), x = player.x - at.x, z = player.z - at.z, by = x * sin + z * cos;
    on += insideBulwark(at.x, at.z) < 0 && by > -behind ? Math.max(1, by) : by;
    across += x * cos - z * sin;
  });
  return { on: on, across: across };
}
/** To the end that is still to come: on the whole further ahead of the player's feet, and overboard counts for more; else overboard anywhere. 0 if
 * neither is: what is behind has been hauled. `least`: m ahead that counts; `lead`: m by which
 * the other side has to beat the one it goes to now. */
export function wayAhead(hold, least, lead) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop);
  // As if that side were drawn out straight: how far it leads the way the player faces; lying across, it leads nowhere. None: NaN, which is never more.
  function ahead(parts, behind) {
    var at = lies(parts, behind);
    return Math.abs(at.across) * OVER_HAND.across > at.on ? NaN : at.on / parts.length;
  }
  function pick(behind) {
    var back = ahead(all.slice(0, i), behind), on = ahead(all.slice(i + 1), behind);
    if (handState.overHand.way > 0) on += lead; else if (handState.overHand.way < 0) back += lead;
    if (on > least && !(back >= on)) return 1;
    return back > least ? -1 : 0;
  }
  return pick(OVER_HAND.beside) || pick(Infinity);
}
/** Which way it goes from here on, and how the player stood when that was settled. */
export function settleWay(way) { handState.overHand.way = way; handState.overHand.faced = player.yaw; handState.overHand.stood = { x: player.x, z: player.z }; }
/** Turned right round since then? */
export function hasTurned() { return Math.abs(wrap(player.yaw - handState.overHand.faced)) > OVER_HAND.turned; }

/* ----- Where it ends, tied ----- */

/** Where that hand comes to rest at that depth. */
function placeAt(hold, depth, inward) {
  var at = Object.create(hold);
  at.depth = clampDepth(depth, hold.prop);
  var place = handPlace(at);
  return inward || hold.led || hold.leads || hold.pulled ? ledPlace(at, place) : place;
}
/** Round something other than the rail, and pulling there: only so is it known to be taut. Not if the other hand has it nearer the knot, as then it is that one that pulls. */
function pullsRound(hold, k, place) {
  var other = otherOn(hold), nearer = other && piecesFrom(hold, other) * k.end > 0;
  return !nearer && pulledOpen(hold, k) > TETHER.open && !straightTo(wayTo(k.at, place).from, place);
}
/**
 * How far to `to` a push or pull can send that hand before the rope is taut between it and a knot: that is the end of the rope, wherever the arm is by then. Nearer to the knot it
 * always may go. Not tied, `to` itself.
 */
export function goesTo(hold, to) {
  var knots = tethers(hold), from = hold.depthTarget, sign = Math.sign(to - from), inward = sign < 0;
  if (!knots.length || !sign) return to;
  var place = placeAt(hold, from, inward), end = clampDepth(to, hold.prop);
  knots.forEach(function (k) { k.was = wayTo(k.at, place).long; k.round = pullsRound(hold, k, place); });
  for (var d = from; d !== end; ) {
    var next = Math.abs(end - d) <= TETHER.step ? end : d + sign * TETHER.step;
    place = placeAt(hold, next, inward);
    if (knots.some(function (k) { var far = wayTo(k.at, place).long, stop = far > k.was && (k.round || far > k.long); k.was = far; return stop; })) return d;
    d = next;
  }
  return to;
}
/** Is there a push or pull in it, `sign` 1 or -1, for that hand from where it waits at `depth`? Not if it is out of reach of a knot there already. */
export function hasRoom(hold, depth, sign) {
  var knots = tethers(hold);
  if (!knots.length) return true;
  var at = Object.create(hold);
  at.depth = at.depthTarget = depth;
  var place = placeAt(at, depth, sign < 0);
  if (knots.some(function (k) { return wayTo(k.at, place).long > k.long; })) return false;
  return Math.abs(clampDepth(goesTo(at, depth + sign), hold.prop) - depth) > TETHER.worth;
}
/** Where the rope goes round something it is only known to be taut as it pulls: then the hand goes back until it no longer does. Once per frame. */
export function easeOff(hold, now, dt) {
  if (!hold.sent || now > hold.sent.at + TETHER.after * 1000) return;
  var at = pointOn(hold.prop, hold.local.y);
  if (!tethers(hold).some(function (k) { return pullsRound(hold, k, at); })) return;
  var back = hold.sent.sign > 0 ? Math.min(hold.depthTarget, hold.depth) : Math.max(hold.depthTarget, hold.depth);
  hold.depthTarget = clampDepth(back - hold.sent.sign * dt * 0.3, hold.prop);
  hold.sent.at = now;
}

/* ----- What a hand took by itself ----- */

/** For that `job`, hauling or paying out, the other hand lets go of it again, and may be offered the next. */
export function letTakenGo(hold, job) {
  var other = otherOn(hold);
  if (hold.offered === job) hold.offered = null;
  if (other && other.taken && other.taken.by === job) releaseGrab(false, other);
}
/** Took hold, but the figure's arm is not really there yet: nothing changes hands before that. */
export function arriving(hold, now) { return !!hold && !!hold.taken && now < hold.taken.at + OVER_HAND.reach * 1000; }
/** For the pinch recorder (`pinchRecorder.js`, which puts it in words): what was made of a gesture, and why. */
export function note(job, what) { if (handState.overHand.notes) handState.overHand.notes.push({ by: job, what: what }); }
