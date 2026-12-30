/**
 * @module player/figure/joints
 * The shoulder and elbow of an arm: given where the hand is, where they go. The elbow swings round the line from shoulder to
 * hand, only as far as a real shoulder lets it, round the chest, head and walls, never in one frame; the shoulder slides after the
 * hand. What else an arm does is arm.js and capHand.js: those say where the hand is and which way the elbow would like to
 * point, and leave the rest, and its order, to this.
 *
 * An arm for one frame, `newArm()`: `side`; `chest`, `upper` and `fore`, its limbs; `at`, the joint it hangs from, slid or not; `natural`, its elbow
 * as it swings by itself. `hangs()`, or else `slideShoulder()` and then `swingArm()` or, with the hand on the rail, `plantArm()`.
 * What is kept from frame to frame is `hand.joint`; `hand.elbow` is where the elbow is, for others to read.
 */

import { THREE } from "../../lib/three.js";
import { smooth } from "../../lib/maths.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { PEEK } from "../../config/peek.js";
import { bend, FOREARM, reach, UPPER_ARM } from "./limbs.js";
import { inWall, keepOutOfWalls } from "./walls.js";

var V = THREE.Vector3, Q = THREE.Quaternion;
var DOWN = new V(0, -1, 0);
var _p = new V(), _u = new V(), _f = new V(), _q = new Q(), _back = new Q();

/** `pole`: which way the elbow points; `push`: how far it is pushed out of the chest; `slid`: the shoulder, from its place: all
 * three from the chest. (Never nought: an elbow that points nowhere cannot be turned.) `lift`: the elbow, still coming off the rail; `planted`: it was on there a frame ago; `apart`: it is not yet back where it swings by itself. */
export function newJoint() {
  return { pole: DOWN.clone(), push: new V(), slid: new V(), lift: new V(), planted: false, apart: false };
}
/** The arm of `side` as it swings by itself this frame. */
export function newArm(side, limbs) {
  var name = side > 0 ? "right " : "left ", upper = limbs[name + "upper arm"], fore = limbs[name + "forearm"];
  upper.root.set(0, 0, 0);
  return { side: side, chest: limbs.chest, upper: upper, fore: fore, at: upper.at.clone(), natural: fore.at.clone() };
}

/* ----- What a shoulder can do, and what is in the way ----- */

/**
 * How far an upper arm is rolled about its own length, rad: 0 when, swung straight there from hanging down, its
 * forearm bends to the front; more towards the other arm, less away from it. From the joint, `elbow` and `hand`.
 */
function shoulderRoll(arm, elbow, hand) {
  _back.copy(arm.chest.turn).invert();
  _u.copy(elbow).sub(arm.at).normalize().applyQuaternion(_back);
  _f.copy(hand).sub(elbow).normalize().applyQuaternion(_back);
  _f.applyQuaternion(_q.setFromUnitVectors(DOWN, _u).invert());
  return Math.atan2(-_f.x * arm.side, -_f.z);
}
/** How far beyond what a shoulder can do that is, rad. */
function beyondShoulder(roll) { return Math.max(0, roll - P.rollIn, -P.rollOut - roll); }

var _c = new V(), _s = new V();
/** A place, seen from the chest. */
function fromChest(arm, at, out) { return out.copy(at).sub(arm.chest.at).applyQuaternion(_back.copy(arm.chest.turn).invert()); }
/** How deep in the trunk a place is (from the chest), m, 0 outside. Less near its upper and lower end, so that nothing jumps there. */
function inTrunk(c) {
  var T = P.trunk;
  return Math.max(0, Math.min((1 - Math.hypot(c.x / T.wide, c.z / T.deep)) * T.deep, T.top - c.y, c.y - T.bottom));
}
/** The same of the neck and head above it. */
function inHead(c) {
  var H = P.head;
  return Math.max(0, Math.min(H.round - Math.hypot(c.x, c.z - H.front), H.top - c.y, c.y - H.bottom));
}
/** How deep in the body an arm is: its elbow, and the arm on both sides of that. */
function inBody(arm, elbow, hand) {
  function at(from, u) { fromChest(arm, _s.copy(elbow).lerp(from, u), _c); return Math.max(inTrunk(_c), inHead(_c)); }
  return Math.max(at(arm.at, 0), at(arm.at, 0.25), at(hand, 0.25), at(hand, 0.5));
}
/** Move a place out of the trunk, the shortest way sideways. The bones stretch for it: that shows less than an elbow in the chest. */
function outOfTrunk(arm, at) {
  var deep = inTrunk(fromChest(arm, at, _c)), T = P.trunk;
  if (!deep) return at;
  var r = Math.hypot(_c.x / T.wide, _c.z / T.deep), more = deep / T.deep;
  if (r < 0.05) { _c.x += arm.side * more * T.wide; } else { _c.x *= (r + more) / r; _c.z *= (r + more) / r; }
  return at.copy(_c.applyQuaternion(arm.chest.turn)).add(arm.chest.at);
}

/** Move an empty hand out of a wall, and out of the trunk. */
export function handClear(arm, at) { keepOutOfWalls(at); outOfTrunk(arm, at); }

/* ----- Round the line from shoulder to hand ----- */

/** An arm's possible elbows: on a circle round the line from the joint to `hand`, `along` it and `out` from it.
 * `slack`: rad beyond the usual that will do. `walls`: they count too; that, and the body, count for more, should nothing be possible outside them. */
function circle(arm, hand, along, out, slack, walls) {
  var line = hand.clone().sub(arm.at).normalize(), at = new V();
  return {
    line: line,
    square: function (way) { return way.addScaledVector(line, -way.dot(line)).normalize(); },
    /** How far beyond what is possible, or in a wall, with the elbow that way, turned `a` further round. */
    off: function (way, a) {
      at.copy(way).applyAxisAngle(line, a).multiplyScalar(out).addScaledVector(line, along).add(arm.at);
      return Math.max(0, beyondShoulder(shoulderRoll(arm, at, hand)) - (slack || 0)) + (walls ? 20 * inWall(at) : 0)
        + P.trunkCounts * inBody(arm, at, hand);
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
 * rad. It goes round through what is possible, the long way if need be.
 */
function swing(way, want, share, most, arm, hand) {
  var d = Math.max(0.05, arm.at.distanceTo(hand)), long = Math.max(1, d / ((UPPER_ARM + FOREARM) * 0.999));
  var along = ((UPPER_ARM * UPPER_ARM - FOREARM * FOREARM) * long * long + d * d) / (2 * d);
  var c = circle(arm, hand, along, Math.sqrt(Math.max(1e-6, UPPER_ARM * UPPER_ARM * long * long - along * along)), 0, true);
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

/** Move an elbow that was put somewhere itself just as far round as makes it possible, by at most `most` rad. `slack`: see `circle`. */
function makePossible(elbow, most, arm, hand, slack) {
  var way = elbow.clone().sub(arm.at), line = hand.clone().sub(arm.at).normalize(), along = way.dot(line);
  way.addScaledVector(line, -along);
  var out = way.length();
  if (out < 1e-3) return elbow;
  var c = circle(arm, hand, along, out, slack);
  c.square(way);
  way.applyAxisAngle(c.line, Math.max(-most, Math.min(most, turnBack(c, way))));
  return elbow.copy(arm.at).addScaledVector(line, along).addScaledVector(way, out);
}

/* ----- An arm, frame by frame ----- */

/** Whether an arm with nothing to do just swings: nothing is in its way, and it is back from what it did. Otherwise its hand
 * still goes to `swinging`, moved out of walls. `hanging`: the way its elbow points by itself. */
export function hangs(arm, hand, hanging, swinging) {
  var joint = hand.joint;
  if (!joint.apart) joint.pole.copy(hanging).normalize().applyQuaternion(_back.copy(arm.chest.turn).invert());
  var free = !keepOutOfWalls(arm.fore.at.clone()) && inBody(arm, arm.fore.at, swinging) <= 0.005;
  if (keepOutOfWalls(swinging) || !free || joint.apart || joint.slid.lengthSq()) return false;
  hand.elbow.copy(arm.fore.at);
  joint.lift.set(0, 0, 0); joint.push.set(0, 0, 0); joint.planted = false;
  return true;
}

/**
 * The shoulder itself slides after the hand: up and forward, never down.
 * Only of an arm that holds something or follows a throw. It sets off before the arm is quite straight, and never gets
 * all the way: so nothing jumps. `hand.shoulder` stays where it is without this, for what is held goes by that (handPlace.js).
 */
export function slideShoulder(arm, hand, dt) {
  var want = new V(), S = P.slide, slid = hand.joint.slid;
  if (hand.hold || hand.thrown) {
    want.copy(hand.at).sub(hand.shoulder).applyQuaternion(_back.copy(arm.chest.turn).invert());
    var far = want.length(), over = Math.max(0, far - S.from);
    // Not for a hand on the other side: that would only fold the upper arm across the chest.
    var across = smooth(-want.x * arm.side / Math.max(0.01, far) / S.across);
    want.multiplyScalar((1 - across) * S.most * (1 - Math.exp(-over / S.most)) / Math.max(0.01, far));
    want.set(arm.side * Math.max(0, Math.min(S.out, want.x * arm.side)), Math.max(0, want.y), Math.min(S.back, want.z));
  }
  slid.lerp(want, dt > 0 ? 1 - Math.exp(-dt * S.rate) : 1);
  if (slid.lengthSq() < 1e-7 && !want.lengthSq()) slid.set(0, 0, 0);
  want.copy(slid).applyQuaternion(arm.chest.turn);
  arm.at.add(want);
  arm.upper.root.copy(want).negate();
}

/** An arm that reaches for something, or swings where a wall is: its elbow goes towards `wish`. */
export function swingArm(arm, hand, wish, dt) {
  var joint = hand.joint, turn = arm.chest.turn, toChest = turn.clone().invert(), upper = arm.upper, fore = arm.fore;
  // Whatever moved the hand there, the shoulder only does what a shoulder can.
  var pole = joint.pole.clone().applyQuaternion(turn), most = P.elbowSpin * dt;
  if (joint.planted) pole.copy(hand.elbow).sub(arm.at);   // from where it lay
  swing(pole, wish, 1 - Math.exp(-dt * P.elbowRate), most, arm, hand.at);
  joint.pole.copy(pole).applyQuaternion(toChest);   // kept from the chest, and turns with it
  var away = pole.clone().negate();   // the thumb away from the elbow
  reach(upper, fore, arm.at, hand.at, UPPER_ARM, FOREARM, pole, away);
  // The elbow comes off the cap in a moment; and out of the chest, should there have been no way round it.
  if (joint.planted) joint.lift.copy(hand.elbow).sub(fore.at);
  hand.elbow.copy(fore.at);
  joint.lift.multiplyScalar(dt > 0 ? Math.exp(-dt * PEEK.elbowEase) : 0);
  if (joint.lift.lengthSq() > 1e-6) makePossible(hand.elbow.add(joint.lift), most, arm, hand.at);
  // That push changes only so fast: from before the chest to behind it the elbow goes, and does not leap.
  outOfTrunk(arm, _p.copy(hand.elbow)).sub(hand.elbow).applyQuaternion(toChest).sub(joint.push);
  joint.push.add(dt > 0 ? _p.clampLength(0, P.elbowPush * dt) : _p);
  hand.elbow.add(_p.copy(joint.push).applyQuaternion(turn));
  if (hand.elbow.distanceToSquared(fore.at) > 1e-8) bend(upper, fore, arm.at, hand.elbow, hand.at, UPPER_ARM, FOREARM, away, away);
  joint.planted = false;
  joint.apart = !!hand.grip || hand.elbow.distanceTo(arm.natural) > P.elbowBack;
}

/** An arm whose elbow was put somewhere itself, `hand.elbow`, on the rail: only as far round as makes it possible. `slack`: rad beyond the
 * usual that will do; `front`, `thumb`: the way its upper arm's front and its thumb face. */
export function plantArm(arm, hand, slack, front, thumb, dt) {
  makePossible(hand.elbow, P.elbowSpin * dt, arm, hand.at, slack);
  outOfTrunk(arm, hand.elbow);
  bend(arm.upper, arm.fore, arm.at, hand.elbow, hand.at, UPPER_ARM, FOREARM, front, thumb);
  hand.joint.planted = hand.joint.apart = true;
}
