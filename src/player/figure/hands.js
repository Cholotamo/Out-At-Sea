/**
 * @module player/figure/hands
 * Where the hands of the player's figure go, and how far its body leans, turns and crouches to get
 * them there. It only follows: a held object is wherever physics and the player's reach have it, and
 * the figure makes do. Positions are world directions from the floor point the player stands at.
 *
 * A throw marks its hold `thrown` for the follow-through; until pocketing has finished, the hand stays with
 * `pocketAnims[side].hold`. Leaning stops at colliders not marked `low`.
 */

import { THREE } from "../../lib/three.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { PEEK as C } from "../../config/peek.js";
import { boatState } from "../../state/boat.js";
import { handState } from "../../state/hands.js";
import { player } from "../../state/player.js";
import { alongRail, bodyPeek, capOver, capPoint, capRest, capWithin } from "../peek.js";
import { heldPoint } from "./nearFace.js";
import { leanBlocked, smooth, wrap } from "./steps.js";

var V = THREE.Vector3;
var UP = new V(0, 1, 0);

/** `hold`: what it holds; `grip`: where, or null; `t`: seconds since that changed; `from`: where it was then,
 * from its `shoulder`; `cap`: where it rests on the rail in a peek, its step along it, and `hang` 0..1: the arm over the outer edge; `lift`: its elbow, still coming off the rail; `capped`: it rested there a frame ago; `goal`: what the body leans for; `took`: where the thing was taken from, `since` how many seconds ago;
 * `pole`: which way its elbow points, from the chest, `elbow`: where it is, from the feet; `on`: seconds it takes to get there;
 * `fromHip`: it came out of the pocket; `thrown`: the throw it follows through. `from`, `took` and `thrown.dir` are turned with the view. */
function newHand(side) {
  return { side: side, hold: null, spot: new V(), grip: null, onThigh: false, cap: null,
    t: 9, from: new V(), at: new V(), pole: new V(), elbow: new V(), lift: new V(), capped: false,
    shoulder: new V(), goal: null, took: new V(), since: 9, fromHip: false, on: P.handOn, thrown: null };
}
/** `reach`: how far the shoulders go for it, turned with the view; `turn`: chest; `rise`: how
 * far above them it is; `tip`, `crouch`, `hips`: what comes of it. */
export function newHands() {
  return { all: [newHand(1), newHand(-1)], reach: new V(), turn: 0, rise: 0,
    soon: { reach: new V(), turn: 0, rise: 0 },
    tip: 0, crouch: 0, hips: 0, dir: new V(0, 0, -1), brace: { side: 1, by: 0 } };
}

/** The natural place for a hand near where it took hold (`tuning.handSpots`), else right there. */
function chooseSpot(hand, hold, taken) {
  var best = null, bestD = P.spotNear;
  (hold.prop.tuning.handSpots || []).forEach(function (at) {
    var d = hold.local.distanceTo(at);
    if (d < bestD && at !== taken) { best = at; bestD = d; }
  });
  hand.spotOf = best;
  hand.spot.copy(best || hold.local);
}
function changed(hand) {
  hand.t = 0;
  hand.from.copy(hand.at).sub(hand.shoulder).applyAxisAngle(UP, -player.yaw);   // keeps to the body while it moves off
}
var _p = new V();
function gripOf(spot, prop, feet, out) {
  return heldPoint(prop, spot, out).sub(feet);
}

/** What is in this hand, up to the moment it has gone all the way into the pocket. */
function holdOf(side) {
  var anim = handState.pocketAnims[side];
  return handState.hands[side] || (anim && anim.hold) || null;
}

/** Note what each hand holds this frame, and where. */
export function findGrips(hands, shoulder, feet, dt) {
  var all = hands.all;
  all.forEach(function (hand, i) {
    var hold = holdOf(hand.side);
    hand.t += dt; hand.since += dt;
    if (hold === hand.hold) return;
    changed(hand);
    hand.thrown = null;
    var thrown = !hold && hand.hold.thrown;
    if (thrown) {
      var dir = thrown.dir.clone().applyAxisAngle(UP, -player.yaw);
      if (dir.z < 0.2) hand.thrown = { by: thrown.strength, dir: dir };   // not a door flung open towards it
    }
    hand.hold = hold; hand.fromHip = false;
    if (!hold) return;
    chooseSpot(hand, hold, hold.pairPartner && all[1 - i].hold === hold.pairPartner ? all[1 - i].spotOf : null);
    gripOf(hand.spot, hold.prop, feet, hand.took).applyAxisAngle(UP, -player.yaw);
    hand.since = 0;
    var anim = handState.pocketAnims[hand.side];
    // It hangs right by the pocket; bent over, further off.
    hand.on = !(anim && anim.dir === "out") ? P.handOn : Math.min(P.handOn, Math.max(P.handPocket,
      gripOf(hand.spot, hold.prop, feet, _p).distanceTo(hand.at) * P.handPocketFar));
  });
  all.forEach(function (hand) {
    hand.grip = hand.hold ? gripOf(hand.spot, hand.hold.prop, feet, hand.grip || new V()) : null;
  });
  // Something held in both hands may turn right round: the arms do not stay crossed.
  var r = all[0], l = all[1];
  if (r.hold && r.hold.pairPartner && r.hold.pairPartner === l.hold) {
    if (_p.copy(r.grip).sub(l.grip).dot(new V(Math.cos(player.yaw), 0, -Math.sin(player.yaw))) < -P.uncross) {
      var spot = r.spot, grip = r.grip;
      r.spot = l.spot; l.spot = spot; r.grip = l.grip; l.grip = grip;
      changed(r); changed(l);
    }
  }
  all.forEach(function (hand) {
    var pocketing = handState.pocketAnims[hand.side];
    // Its pocket is on the body: that never bends for it, or it would run after its own hip.
    if (pocketing) { hand.goal = null; hand.fromHip = pocketing.dir === "out"; }
    else if (hand.grip && hand.fromHip) hand.goal = (hand.goal || new V()).copy(hand.grip);
    else if (hand.grip) {
      // Down to where the thing was, then up along with it: it is in the hand long before that.
      hand.goal = (hand.goal || new V()).copy(hand.took).applyAxisAngle(UP, player.yaw)
        .lerp(hand.grip, 1 - P.dipShare * (1 - smooth((hand.since - P.dipTime) / P.riseTime)));
    } else if (hand.thrown && hand.t < P.throwLean) {
      hand.goal = shoulder(hand.side).addScaledVector(throwDir(hand), P.armEasy + P.throwBody * (0.4 + 0.6 * hand.thrown.by));
    } else hand.goal = null;
  });
}
var _dir = new V();
function throwDir(hand) { return _dir.copy(hand.thrown.dir).applyAxisAngle(UP, player.yaw); }

/** Its head is where it will be this frame: what is held near the face goes along. */
export function followFace(hands, feet) {
  hands.all.forEach(function (hand) { if (hand.grip && hand.hold) gripOf(hand.spot, hand.hold.prop, feet, hand.grip); });
}

/** How the body helps the hands along. `shoulder(side)`: where it would be without that. */
export function leanToGrips(hands, shoulder, dt) {
  var want = new V(), turn = 0, count = 0, side = 0, rise = 0, steady = 1, quick = false;
  hands.all.forEach(function (hand) {
    if (!hand.goal) return;
    var to = _p.copy(hand.goal).sub(shoulder(hand.side)), far = Math.max(0, to.length() - P.armEasy);
    rise += to.y;
    // That shoulder comes forward, and the chest turns a little towards the thing.
    var round = wrap(Math.atan2(-hand.goal.x, -hand.goal.z) - player.yaw);
    turn += hand.side * Math.min(P.shoulderTurn, far) + Math.max(-0.8, Math.min(0.8, round)) * P.turnTowards;
    want.add(to.setLength(Math.max(0, far - 0.15 * Math.min(1, far * 3))));
    count++; side += hand.side;
    steady = Math.min(steady, hand.grip ? smooth((hand.since - P.dipTime - P.riseTime) / 0.2) : 0);
    quick = quick || !hand.grip || hand.since < P.dipTime;
  });
  if (count) { want.divideScalar(count); turn /= count; rise /= count; }
  // No more than it can do, or it would drop like a stone and then be slow to come up again.
  want.y = Math.max(-P.crouchMost - P.torso * (1 - Math.cos(P.tipMost)), Math.min(0, want.y));
  var most = Math.hypot(want.x, want.z) / (P.hipsAhead + P.torso);
  if (most > 1) { want.x /= most; want.z /= most; }
  // Not into a wall or out over the rail.
  var flat = Math.hypot(want.x, want.z), room = 1;
  if (flat > 0.02) {
    var a = Math.atan2(-want.x, -want.z) - boatState.yaw;
    while (room > 0 && leanBlocked(-Math.sin(a) * (flat * room + P.headRoom), -Math.cos(a) * (flat * room + P.headRoom))) room -= 0.25;
    want.x *= Math.max(0, room); want.z *= Math.max(0, room);
  }
  // A little late, like the rest of a body behind its hand.
  // Sets off gently and arrives gently: `soon` runs ahead, and the body follows that.
  var k = dt > 0 ? 1 - Math.exp(-dt * (quick ? P.quickRate : P.leanRate)) : 1, soon = hands.soon;
  soon.reach.lerp(want.applyAxisAngle(UP, -player.yaw), k); hands.reach.lerp(soon.reach, k);
  soon.turn += (turn - soon.turn) * k; hands.turn += (soon.turn - hands.turn) * k;
  soon.rise += (rise - soon.rise) * k; hands.rise += (soon.rise - hands.rise) * k;

  var reach = _p.copy(hands.reach).applyAxisAngle(UP, player.yaw), down = -reach.y;
  flat = Math.hypot(reach.x, reach.z);
  if (flat > 0.01) hands.dir.set(reach.x / flat, 0, reach.z / flat);
  // The hips go along first, then it bends forward: only so far as the thing is low, for bending
  // takes the shoulders down. The knees do the rest.
  var bent = Math.max(0, flat - Math.min(P.hipsAhead, flat * P.hipsFirst));
  hands.tip = Math.max(Math.asin(Math.min(1, bent / P.torso)), Math.min(P.tipDown, down * 1.2));
  hands.tip = Math.min(P.tipMost, Math.max(P.tipLeast, P.tipLevel - hands.rise * P.tipLow), hands.tip);
  hands.crouch = Math.max(0, Math.min(P.crouchMost, down - P.torso * (1 - Math.cos(hands.tip))));
  hands.hips = Math.max(-P.hipsBack, Math.min(P.hipsAhead, flat - P.torso * Math.sin(hands.tip)));
  // Out over the rail, or a drawer, it is bent already: the arm does the rest.
  var upright = 1 - bodyPeek().by;
  // Seated, it bends over but stays on the seat.
  var free = upright * (1 - smooth(player.sit.low * 1.5));
  hands.tip *= upright; hands.crouch *= free; hands.hips *= free;
  // At the end of its reach the other foot goes ahead, unless that is only for a moment.
  if (side) hands.brace.side = -side;
  hands.brace.by = smooth((flat + hands.crouch - 0.14) / 0.25) * steady;
}

/** In a crouch for what the other hand holds, a free hand leans on its thigh; and seated, there or on the table.
 * `thigh`: where that would be. */
export function restOnThigh(hands, hand, thigh, walk) {
  var busy = hands.all.some(function (other) { return other.hold; });
  var on = !hand.hold && (player.sit.phase && player.sit.by > P.sitHands ||
    busy && walk < 0.4 && hands.crouch > (hand.onThigh ? 0.08 : 0.14));
  if (on !== hand.onThigh) { if (!hand.hold) changed(hand); hand.onThigh = on; }
  if (on) hand.grip = (hand.grip || new V()).copy(thigh);
}

/** Peeking, an empty hand rests on the rail's cap; a full one never does. Along the rail the hands
 * go one after the other, each staying where it is in between. */
export function restOnCap(hands, hand, feet, dt) {
  var cap = hand.cap, was = !!cap && cap.over;
  // Over the edge and back it goes in one move with a step along, without waiting for the other hand.
  var over = cap && cap.t >= 0 ? was : capOver(hand.side, was);
  var want = hand.hold ? null : capRest(hand.side, cap ? cap.s : 0, over);
  if (want === null) {
    if (cap) { if (!hand.hold) changed(hand); hand.cap = null; }
    return;
  }
  // Where the arm really reaches.
  want = capWithin(want, function (s) { return capPoint(s, over ? 1 : 0).sub(feet).distanceTo(hand.shoulder) > C.restReach; });
  if (!cap) { changed(hand); cap = hand.cap = { s: want, want: want, walked: alongRail(), over: false, hang: 0, speed: 0, from: 0, t: -1, time: C.handTime }; }
  // How fast the body goes along the rail; a hand lands ahead by that. A turn of the head is no reason to.
  var walked = alongRail();
  if (dt > 0) cap.speed += (Math.max(-3, Math.min(3, (walked - cap.walked) / dt)) - cap.speed) * (1 - Math.exp(-dt * 12));
  cap.walked = walked;
  cap.want = want; cap.over = over;
  cap.hang = Math.max(0, Math.min(1, cap.hang + (over ? dt : -dt) / C.overTime));
  var up = 0;
  if (cap.t < 0) {
    var off = Math.abs(want - cap.s), other = hands.all[hand.side > 0 ? 1 : 0].cap;
    // The one further off goes first.
    if (over !== was || off > C.handOff && !(other && (other.t >= 0 || Math.abs(other.want - other.s) > off + 0.02))) {
      cap.t = 0; cap.from = cap.s;
      cap.time = C.handTime * (1 + C.handLong * Math.max(0, off - 0.2));
    }
  }
  if (cap.t >= 0) {
    cap.t += dt / cap.time;
    var ahead = Math.max(-C.handOff, Math.min(C.handOff, cap.speed * C.handTime * 0.6)), u = Math.min(1, cap.t);
    cap.s = cap.from + (want + ahead - cap.from) * smooth(u);
    up = C.handLift * Math.sin(Math.PI * u);
    if (u >= 1) cap.t = -1;
  }
  hand.grip = (hand.grip || new V()).copy(capPoint(cap.s, cap.hang)).sub(feet);
  hand.grip.y += up;
}

/** Where the hand is now: `swinging` when free, else on its grip, moving over in between. Null: just swing. */
export function placeHand(hand, swinging, shoulder) {
  hand.shoulder.copy(shoulder);
  if (hand.thrown && !hand.grip) {
    if (hand.t < P.throwOut + P.throwBack) return followThrough(hand, swinging, shoulder);
    hand.thrown = null;
  }
  // Further away, it takes a little longer, and meets what comes flying.
  var far = hand.hold ? Math.max(0, Math.min(1, hand.took.length() - 1.4)) : 0;
  var u = smooth(hand.t / (hand.hold ? hand.on + P.handFar * far : P.handOff));
  if (!hand.grip && u >= 1) { hand.at.copy(swinging); return null; }
  _p.copy(hand.from).applyAxisAngle(UP, player.yaw).add(shoulder);
  hand.at.copy(_p.lerp(hand.grip || swinging, u));
  return hand.at;
}
/** Out along the throw to the arm's full length, then down across the body and back to its side. */
function followThrough(hand, swinging, shoulder) {
  var out = new V().copy(shoulder).addScaledVector(throwDir(hand), P.throwArm);
  if (hand.t < P.throwOut) {
    var u = hand.t / P.throwOut;
    _p.copy(hand.from).applyAxisAngle(UP, player.yaw).add(shoulder);
    return hand.at.copy(_p.lerp(out, u * (2 - u)));   // as fast as the throw, then slower
  }
  var down = new V(-hand.side * 0.12, 0.98, -0.34).applyAxisAngle(UP, player.yaw), w = smooth((hand.t - P.throwOut) / P.throwBack);
  return hand.at.copy(out.lerp(down, w).lerp(down.lerp(swinging, w), w));
}
/** How long this arm may get, in arm lengths. What is still on its way to the hand is met, not run after. */
export function armMost(hand) {
  var coming = hand.hold && hand.hold.prop.kind === "free" ? 1 - smooth((hand.since - 0.3) / 0.3) : 0;
  return P.armMost + (P.armMeets - P.armMost) * coming;
}
