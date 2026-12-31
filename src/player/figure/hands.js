/**
 * @module player/figure/hands
 * What the hands of the player's figure hold, and how far its body leans, turns and crouches to get
 * them there; the arms themselves are arm.js. It only follows: a held object is wherever physics and the player's reach have it, and
 * the figure makes do. Positions are world directions from the floor point the player stands at.
 *
 * A throw marks its hold `thrown` for the follow-through; until pocketing has finished, the hand stays with
 * `pocketAnims[side].hold`. Leaning stops at colliders not marked `low`.
 */

import { THREE } from "../../lib/three.js";
import { smooth, wrap } from "../../lib/maths.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { boatState } from "../../state/boat.js";
import { handState } from "../../state/hands.js";
import { player } from "../../state/player.js";
import { bodyPeek } from "../peek.js";
import { newJoint } from "./joints.js";
import { heldPoint } from "./nearFace.js";
import { HAUL } from "../../config/haul.js";
import { haulIn } from "../../interaction/haul.js";
import { leanBlocked } from "./steps.js";

var V = THREE.Vector3;
var UP = new V(0, 1, 0);

/** `hold`: what it holds; `grip`: where, or null; `t`: seconds since that changed; `from`: where it was then,
 * from its `shoulder`; `cap`: where it rests on the rail in a peek, its step along it, and `hang` 0..1: the arm over the outer edge; `goal`: what the body leans for; `took`: where the thing was taken from, `since` how many seconds ago;
 * `elbow`: where that is, from the feet, and `joint`: what it and the shoulder keep (joints.js); `on`: seconds it takes to get there;
 * `fromHip`: it came out of the pocket; `thrown`: the throw it follows through. `from`, `took` and `thrown.dir` are turned with the view. */
function newHand(side) {
  return { side: side, hold: null, spot: new V(), grip: null, onThigh: false, cap: null,
    t: 9, from: new V(), at: new V(), elbow: new V(), joint: newJoint(),
    shoulder: new V(), goal: null, took: new V(), since: 9, fromHip: false, on: P.handOn, thrown: null };
}
/** `reach`: how far the shoulders go for it, turned with the view; `turn`: chest; `rise`: how
 * far above them it is; `tip`, `crouch`, `hips`: what comes of it. */
export function newHands() {
  return { all: [newHand(1), newHand(-1)], reach: new V(), turn: 0, rise: 0,
    soon: { reach: new V(), turn: 0, rise: 0 },
    tip: 0, crouch: 0, hips: 0, dir: new V(0, 0, -1), brace: { side: 1, by: 0 } };
}

/** The natural place for a hand near where it took hold (`tuning.handSpots`), else right there; `tuning.handSpotOf(side, out)`: one that depends on the hand, and may move. With that goes `tuning.faceTo(out)`: what the chest turns to instead of the hand. */
function chooseSpot(hand, hold, taken) {
  var best = null, bestD = P.spotNear;
  (hold.prop.tuning.handSpots || []).forEach(function (at) {
    var d = hold.local.distanceTo(at);
    if (d < bestD && at !== taken) { best = at; bestD = d; }
  });
  hand.spotOf = best;
  hand.spot.copy(best || hold.local);
  followSpot(hand, hold);
}
function followSpot(hand, hold) { if (hold.prop.tuning.handSpotOf) hold.prop.tuning.handSpotOf(hand.side, hand.spot); }
/** The hand does something else from now on: it moves over from where it is. */
export function changed(hand) {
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
    hand.on = hold.tookOn ? HAUL.reach : !(anim && anim.dir === "out") ? P.handOn : Math.min(P.handOn, Math.max(P.handPocket,
      gripOf(hand.spot, hold.prop, feet, _p).distanceTo(hand.at) * P.handPocketFar));
  });
  all.forEach(function (hand) {
    if (hand.hold) followSpot(hand, hand.hold);
    hand.grip = hand.hold ? gripOf(hand.spot, hand.hold.prop, feet, hand.grip || new V()) : null;
    var faceTo = hand.hold && hand.hold.prop.tuning.faceTo;
    hand.beside = faceTo ? gripOf(faceTo(_p), hand.hold.prop, feet, hand.beside || new V()).sub(hand.grip) : null;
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
    else if (hand.hold && haulIn(hand.hold) > 0.3) hand.goal = null;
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
var _dir = new V(), _face = new V();
export function throwDir(hand) { return _dir.copy(hand.thrown.dir).applyAxisAngle(UP, player.yaw); }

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
    var facing = _face.copy(hand.goal);
    if (hand.beside) facing.add(hand.beside);   // a book, not the edge the hand has it by
    var round = wrap(Math.atan2(-facing.x, -facing.z) - player.yaw);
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
