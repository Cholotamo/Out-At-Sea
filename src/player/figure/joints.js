/**
 * @module player/figure/joints
 * What a shoulder can do, and where the chest is in the way. An arm reaching from shoulder to hand may still swing its elbow
 * round the line between them; whatever put the hand there, the elbow only goes where a real one could.
 * `socket` is the joint it hangs from: `side`, `chest` (a limb: where that is and how it is turned) and `at`, the joint itself.
 */

import { THREE } from "../../lib/three.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";

var V = THREE.Vector3, Q = THREE.Quaternion;
var DOWN = new V(0, -1, 0);
var _u = new V(), _f = new V(), _q = new Q(), _back = new Q();

/**
 * How far an upper arm is rolled about its own length, rad: 0 when, swung straight there from hanging down, its
 * forearm bends to the front; more towards the other arm, less away from it. From the joint, `elbow` and `hand`.
 */
export function shoulderRoll(socket, elbow, hand) {
  var side = socket.side;
  _back.copy(socket.chest.turn).invert();
  _u.copy(elbow).sub(socket.at).normalize().applyQuaternion(_back);
  _f.copy(hand).sub(elbow).normalize().applyQuaternion(_back);
  _f.applyQuaternion(_q.setFromUnitVectors(DOWN, _u).invert());
  return Math.atan2(-_f.x * side, -_f.z);
}
/** How far beyond what a shoulder can do that is, rad. */
export function beyondShoulder(roll) { return Math.max(0, roll - P.rollIn, -P.rollOut - roll); }

var _c = new V();
/** How deep in the trunk a place is, m, 0 outside. Less near its upper and lower end, so that nothing jumps there.
 * Leaves the place in `_c`, from the chest. */
function inTrunk(socket, at) {
  _c.copy(at).sub(socket.chest.at).applyQuaternion(_back.copy(socket.chest.turn).invert());
  var T = P.trunk;
  return Math.max(0, Math.min((1 - Math.hypot(_c.x / T.wide, _c.z / T.deep)) * T.deep, T.top - _c.y, _c.y - T.bottom));
}
/** The same of the neck and head above it, for the place in `_c`. */
function inHead() {
  var H = P.head;
  return Math.max(0, Math.min(H.round - Math.hypot(_c.x, _c.z - H.front), H.top - _c.y, _c.y - H.bottom));
}
/** Whether an arm goes through the trunk, by its elbow and hand. */
export function throughTrunk(socket, elbow, hand) { return trunkOnWay(socket, elbow, hand) > 0.005; }
var _s = new V();
/** The same as a measure: how deep its elbow is, and the arm on both sides of that. */
function trunkOnWay(socket, elbow, hand) {
  function at(from, u) { return Math.max(inTrunk(socket, _s.copy(elbow).lerp(from, u)), inHead()); }
  return Math.max(at(socket.at, 0), at(socket.at, 0.25), at(hand, 0.25), at(hand, 0.5));
}
/** Move a place out of the trunk, the shortest way sideways. The bones stretch for it: that shows less than an elbow in the chest. */
export function outOfTrunk(at, socket) {
  var deep = inTrunk(socket, at), T = P.trunk;
  if (!deep) return at;
  var r = Math.hypot(_c.x / T.wide, _c.z / T.deep), more = deep / T.deep;
  if (r < 0.05) { _c.x += socket.side * more * T.wide; } else { _c.x *= (r + more) / r; _c.z *= (r + more) / r; }
  return at.copy(_c.applyQuaternion(socket.chest.turn)).add(socket.chest.at);
}

/** An arm's possible elbows: on a circle round the line from the joint to `hand`, `along` it and `out` from it.
 * `inWall(at)`: how deep in a wall a place is, m; that, and the trunk,
 * count for more, should nothing be possible outside them. */
function circle(socket, hand, along, out, slack, inWall) {
  var line = hand.clone().sub(socket.at).normalize(), at = new V();
  return {
    line: line,
    square: function (way) { return way.addScaledVector(line, -way.dot(line)).normalize(); },
    /** How far beyond what is possible, or in a wall, with the elbow that way, turned `a` further round. */
    off: function (way, a) {
      at.copy(way).applyAxisAngle(line, a).multiplyScalar(out).addScaledVector(line, along).add(socket.at);
      return Math.max(0, beyondShoulder(shoulderRoll(socket, at, hand)) - (slack || 0)) + (inWall ? 20 * inWall(at) : 0)
        + P.trunkCounts * trunkOnWay(socket, at, hand);
    }
  };
}
var STEPS = 24;
/** The smallest turn from `way` to what is possible. */
function turnBack(c, way) {
  if (!c.off(way, 0)) return 0;
  var step = Math.PI / STEPS, best = 0, least = Infinity;
  for (var i = 1; i <= STEPS && least > 0; i++) for (var a = i * step, n = 0; n < 2; n++, a = -a) {
    var o = c.off(way, a);
    if (o < least - 1e-6) { least = o; best = a; }
  }
  // To the very edge of it, so that nothing jumps.
  if (!least) for (var from = best - Math.sign(best) * step, k = 0; k < 7; k++) {
    var mid = (from + best) / 2;
    if (c.off(way, mid)) from = mid; else best = mid;
  }
  return best;
}

/**
 * Swing the elbow from `way` (where it points; changed) towards `want`, by `share` of what is left but at most `most`
 * rad. It goes round through what is possible, the long way if need be. `upper`, `lower`: lengths of the arm.
 */
export function swingElbow(way, want, share, most, socket, hand, upper, lower, inWall) {
  var d = Math.max(0.05, socket.at.distanceTo(hand)), long = Math.max(1, d / ((upper + lower) * 0.999));
  var along = ((upper * upper - lower * lower) * long * long + d * d) / (2 * d);
  var c = circle(socket, hand, along, Math.sqrt(Math.max(1e-6, upper * upper * long * long - along * along)), 0, inWall);
  c.square(way);
  var to = c.square(want.clone()), start = way.clone();
  to.applyAxisAngle(c.line, turnBack(c, to));
  // What moved the hand may have left it where it cannot be.
  way.applyAxisAngle(c.line, Math.max(-most, Math.min(most, turnBack(c, way))));
  var turn = Math.atan2(_u.crossVectors(way, to).dot(c.line), way.dot(to));
  /** How much of a turn of `a` it gets before something is in the way. */
  function free(a) {
    for (var i = 1; i < 8; i++) if (c.off(way, a * i / 8) > 0.02) return a * (i - 1) / 8;
    return a;
  }
  if (Math.abs(turn) > 0.3 && free(turn) !== turn) {
    var round = turn - Math.sign(turn) * 2 * Math.PI;
    // Neither way: as far as it gets. Pushing on, it would hang there twisted.
    turn = free(round) === round ? round : free(turn);
  }
  way.applyAxisAngle(c.line, Math.max(-most, Math.min(most, turn * share)));
  // On its way it may brush what is not possible: just past that.
  var past = turnBack(c, way);
  if (Math.abs(past) < most) way.applyAxisAngle(c.line, past);
  // All of that together is no faster either.
  var all = Math.atan2(_u.crossVectors(start, way).dot(c.line), start.dot(way));
  return Math.abs(all) > most ? way.copy(start).applyAxisAngle(c.line, Math.sign(all) * most) : way;
}

/** Move an elbow that was put somewhere itself just as far round as makes it possible, by at most `most` rad. `slack`: rad beyond
 * the usual that will do. */
export function possibleElbow(elbow, most, socket, hand, slack) {
  var way = elbow.clone().sub(socket.at), line = hand.clone().sub(socket.at).normalize(), along = way.dot(line);
  way.addScaledVector(line, -along);
  var out = way.length();
  if (out < 1e-3) return elbow;
  var c = circle(socket, hand, along, out, slack);
  c.square(way);
  way.applyAxisAngle(c.line, Math.max(-most, Math.min(most, turnBack(c, way))));
  return elbow.copy(socket.at).addScaledVector(line, along).addScaledVector(way, out);
}
