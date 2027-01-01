/**
 * @module interaction/haul
 * Hauling hand over hand, for anything in pieces with `tuning.hauled`: the rope (docs/rope-design.md). A full pull brings it to the hip, by the
 * pocket's way in, but in the hand and with its weight; a free hand then takes the next piece, and so it stays. The next spread is the other hand's:
 * the one at the hip lets go, and takes the piece after that in its turn. Pushed away, what was taken by itself is let go. With the other
 * hand busy the same one lets go and takes hold again. Little else knows of it: a pull asks `pullsNow()`, `firmly()` takes
 * over from the hand's own force while it hauls, `updateHaul()` runs once per frame, and the figure's arm asks `haulIn()` and `tookOn`.
 *
 * On the hold: `pulled`, the player has pulled since it was taken; `tookOn`, hauling gave it to the hand; `along`, when (ms) that hand took it by itself:
 * it holds that up as anything else, until the player pulls with it; `seen`, `chosen` (ms), taken by hand
 * in the middle of a haul; `offered`, the other hand has had its chance at the next piece; `turn`, the
 * gesture that last pulled it; `firm`, see `firmly()`. In `handState.haul`: `way`, 1 or -1, to which end the pieces are still to come, or 0: to neither
 * (`wayAhead()`, `mindWay()`); `faced`, the player's yaw when that was settled, null while nothing is hauled;
 * `stood`: { x, z }, where they last pulled, or that was settled; `again`: { side, prop, mode, at, turn }, one hand on its way; `turn`, `spread` (m): of the gesture
 * now going on, how far it has spread with the hand at the hip already; `wheelAt`, `wheel`: the last scroll, and which one it was.
 */

import { THREE } from "../lib/three.js";
import { GRAB_REACH, PHYS_DT, PINCH_K } from "../config/interaction.js";
import { HAUL } from "../config/haul.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { clamp01, smooth, wrap } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { GROUPS_ROPE, GROUPS_ROPE_HAULED, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { eyePos } from "../player/eyes.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { pocketMouth } from "../player/figure/places.js";
import { clampDepth, holdList, holdMinDepth, sameThing } from "./holds.js";
import { grabProp, releaseGrab } from "./grab.js";
import { heldGrabWorld } from "./handHelpers.js";

var _step = new THREE.Vector3();

/** How far to the hip it has been pulled, 0..1. */
export function haulIn(hold) {
  if (!hold.prop.tuning.hauled) return 0;
  var min = holdMinDepth(hold.prop);
  return smooth((HAUL.from - hold.depth) / (HAUL.from - min));
}
/** Which gesture this is: the same thing for as long as the fingers stay down, or the wheel does not rest. */
export function gestureOf(source, now) {
  var haul = handState.haul;
  if (source !== "wheel") return inputState.twoTouch;
  if (now - haul.wheelAt > HAUL.rest * 1000) haul.wheel++;
  haul.wheelAt = now;
  return haul.wheel;
}
/** The player sends the hand to depth `to`. Is that for the hand? Not a new spread with the rope at the hip already: that is the next pull. */
export function pullsNow(hold, to, source, now) {
  if (!hold.prop.tuning.hauled) return true;
  var haul = handState.haul, turn = gestureOf(source, now), by = hold.depthTarget - to, min = holdMinDepth(hold.prop);
  if (haul.turn !== turn) { haul.turn = turn; haul.spread = 0; }
  if (by > 0) {
    hold.pulled = true;
    if (!haul.way) settleWay(wayAhead(hold, HAUL.ahead, 0));
    haul.stood = { x: player.x, z: player.z };
  }
  if (to > min + HAUL.away) letAlongGo(hold);
  if (hold.depthTarget > min + 0.001) hold.turn = turn;
  else if (by <= 0) haul.spread = 0;
  else if (hold.turn !== turn) {
    haul.spread += by;
    if (haul.spread > HAUL.away) nextPull(hold, turn);
    return false;
  }
  return true;
}
/** To the end that is still to come: on the whole further ahead of the player's feet, and overboard counts for more; else overboard anywhere. 0 if
 * neither is: what is behind has been hauled. `least`: m ahead that counts; `lead`: m by which
 * the other side has to beat the one it goes to now. */
function wayAhead(hold, least, lead) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop);
  // As if that side were drawn out straight: how far it leads the way the player faces; lying across, it leads nowhere. None: NaN, which is never more.
  function ahead(parts, behind) {
    var on = 0, across = 0, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    parts.forEach(function (part) {
      var at = boatWorldToLocalPoint(part.body.translation()), x = player.x - at.x, z = player.z - at.z, by = x * sin + z * cos;
      on += insideBulwark(at.x, at.z) < 0 && by > -behind ? Math.max(1, by) : by;
      across += x * cos - z * sin;
    });
    return Math.abs(across) * HAUL.across > on ? NaN : on / parts.length;
  }
  function pick(behind) {
    var back = ahead(all.slice(0, i), behind), on = ahead(all.slice(i + 1), behind);
    if (handState.haul.way > 0) on += lead; else if (handState.haul.way < 0) back += lead;
    if (on > least && !(back >= on)) return 1;
    return back > least ? -1 : 0;
  }
  return pick(HAUL.beside) || pick(Infinity);
}
/** Which way it goes from here on, and how the player stood when that was settled. */
function settleWay(way) { handState.haul.way = way; handState.haul.faced = player.yaw; handState.haul.stood = { x: player.x, z: player.z }; }
/** While it goes on, the player may turn round to what lies there, or take hold on the other side by hand. */
function mindWay(hold, now) {
  var haul = handState.haul, other = otherOn(hold), fresh = !hold.seen;
  hold.seen = true;
  if (haul.faced === null) return;
  if (fresh && !hold.tookOn && other) {
    var all = hold.prop.whole;
    settleWay(Math.sign(all.indexOf(hold.prop) - all.indexOf(other.prop)) || haul.way);
    hold.chosen = now;
  } else if (handState.activeHand === hold.handSide) {
    // A walk is as good as a turn: it may lead to where the rope lies ahead without one. At the end of the rope it only matters where that lies.
    var turned = Math.abs(wrap(player.yaw - haul.faced)) > HAUL.turned, walked = Math.hypot(player.x - haul.stood.x, player.z - haul.stood.z) > HAUL.walked;
    var way = turned || walked || !nextOf(hold) ? wayAhead(hold, turned ? HAUL.before : HAUL.ahead, turned ? 0 : HAUL.lead) : 0;
    if (way && way !== haul.way) { settleWay(way); letAlongGo(hold); }   // and it takes the one on that side
  }
  // Pulling with what was taken by hand is the next pull: the hand at the hip has done its part.
  if (hold.chosen && hold.pulled && other && other.firm && other.firm.full && now > hold.chosen + HAUL.reach * 1000) {
    hold.chosen = 0;
    releaseGrab(false, other);
  }
}

/* ----- The hand leads ----- */

// What the hand is to the rope while it hauls, one for each side: a body that goes where the hand does, jointed to the held piece.
var fists = { "-1": { hold: null, body: null, joint: null, passes: false }, "1": { hold: null, body: null, joint: null, passes: false } };

function tighten(fist, hold, at) {
  var RAPIER = globalThis.RAPIER, world = physicsState.world, body = hold.prop.body;
  if (!fist.body) fist.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  if (fist.hold) loosen(fist);
  fist.hold = hold;
  fist.body.setTranslation(at, true);
  fist.joint = world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, hold.local), fist.body, body, true);
}
/** Whether the held piece passes the rail, as it does while the hand moves it. */
function pass(fist, yes) {
  if (fist.passes === yes) return;
  fist.passes = yes;
  fist.hold.prop.colliders.forEach(function (c) { c.setCollisionGroups(yes ? GROUPS_ROPE_HAULED : GROUPS_ROPE); });
}
function loosen(fist) {
  physicsState.world.removeImpulseJoint(fist.joint, true);
  pass(fist, false);
  fist.hold.firm = null;
  fist.hold = null;
}
/** How far the joints at the held piece stand open, m: the more, the harder the rope pulls. */
function strain(hold, fist) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop), half = worldState.rope.half, most = 0;
  function end(part, y) { return new THREE.Vector3(0, y, 0).applyQuaternion(quatOf(part.body)).add(part.body.translation()); }
  if (i) most = end(all[i - 1], -half).distanceTo(end(hold.prop, half));
  if (i < all.length - 1) most = Math.max(most, end(hold.prop, -half).distanceTo(end(all[i + 1], half)));
  return Math.max(most, heldGrabWorld(hold).distanceTo(fist.body.translation()));
}
/**
 * Once per substep, `place` being where the hand would have it otherwise. Pulled in, or taken over from the other hand, it is held firmly:
 * the hand goes the pocket's way to the hip, and the rope with it, instead of the hand trailing after whatever the rope does. True if so.
 * `hold.firm`: { in 0..1, speed, off (from that way, turned with the player), w (how much of that is left), at (from the feet), since (s held back), full }
 */
export function firmly(hold, place) {
  if (!hold.prop.tuning.hauled) return false;
  if (hold.along) return false;   // that hand holds it as anything else, till the player pulls with it
  var fist = fists[hold.handSide], want = haulIn(hold), f = hold.firm, H = HAUL, up = new THREE.Vector3(0, 1, 0);
  if (!f && !hold.tookOn && !(hold.pulled && want > 0.01)) return false;
  // Pushed out again it stays so until it is over the rail, or it would have to go higher halfway.
  if (f && !hold.tookOn && want < 0.01 && f.in < 0.02 && (hold.outboard || !player.peek.by)) { loosen(fist); hold.pulled = false; return false; }
  var hip = pocketMouth(hold.handSide, new THREE.Vector3()), at = boatWorldToLocalPoint(hip);
  if (insideBulwark(at.x, at.z) < H.near) { at.y = Math.max(at.y, railTopNear(at.x, at.z) + H.over); hip = boatLocalToWorldPoint(at); }
  if (!f) {
    var from = heldGrabWorld(hold), off = from.clone().sub(place);
    f = hold.firm = { in: 0, speed: 0, w: 1, since: 0, tau: H.settle * Math.max(1, off.length() / H.far), off: off.applyAxisAngle(up, -player.yaw), at: from.clone().sub(playerFeetWorld()), full: false };
    tighten(fist, hold, from);
  }
  var open = strain(hold, fist), ease = clamp01((H.stop - open) / (H.stop - H.ease));
  hold.pull += (1 - ease - hold.pull) * 0.12;
  f.since = ease < 0.05 ? f.since + PHYS_DT : 0;
  if (open > H.slip || f.since > H.slipAfter) { releaseGrab(false, hold); return true; }
  pass(fist, !f.full);   // at the hip it rests on the rail
  // Critically damped, as on the way into the pocket.
  f.speed += (H.follow * H.follow * (want - f.in) - 2 * H.follow * f.speed) * PHYS_DT;
  f.in = clamp01(f.in + f.speed * PHYS_DT);
  f.w *= Math.exp(-PHYS_DT / f.tau);
  place.lerp(hip, f.in).addScaledVector(f.off.clone().applyAxisAngle(up, player.yaw), f.w * (1 - f.in));
  // Over the wood of the rail and not through it.
  at = boatWorldToLocalPoint(place);
  var inside = insideBulwark(at.x, at.z), over = smooth(1 - (Math.abs(inside) - CAP_HALF) / 0.15);
  if (over) { at.y = Math.max(at.y, at.y + (railTopNear(at.x, at.z) + H.over - at.y) * over); place = boatLocalToWorldPoint(at); }
  // No faster than an arm, and slower the harder the rope pulls; walking comes on top of that.
  var feet = playerFeetWorld();
  place.sub(feet);
  f.at.add(_step.subVectors(place, f.at).clampLength(0, H.fast * ease * PHYS_DT));
  f.full = f.in > H.full && f.at.distanceTo(place) < H.there;
  fist.body.setNextKinematicTranslation(feet.add(f.at));
  hold.prop.body.wakeUp();
  return true;
}

/* ----- Hand over hand ----- */

/** The hold of the other hand, if that is on the same rope. */
export function otherOn(hold) {
  var other = handState.hands[-hold.handSide];
  return other && sameThing(other.prop, hold.prop) ? other : null;
}
/** None at the end of the rope, nor if there is none to come. */
function nextOf(hold) { var all = hold.prop.whole; return handState.haul.way && all[all.indexOf(hold.prop) + handState.haul.way]; }
export function eyeTo(prop) { return eyePos().distanceTo(prop.body.translation()); }
/** What the other hand took by itself it lets go again. */
function letAlongGo(hold) {
  var other = otherOn(hold);
  hold.offered = false;
  if (other && other.along) releaseGrab(false, other);
}
/** Take hold of that piece where it is, if it can be reached; the hand then has it out in front. */
export function takeOn(prop, side, mode) {
  var t = prop.body.translation(), point = new THREE.Vector3(t.x, t.y, t.z), dist = eyeTo(prop);
  if (dist > GRAB_REACH) return null;
  var hold = grabProp({ prop: prop, point: point, dist: dist }, mode, side);
  if (hold) sendOut(hold);
  return hold;
}
/** From there a full pull of its own brings it in. */
function sendOut(hold) {
  hold.tookOn = true;
  hold.along = 0;
  hold.depthTarget = clampDepth(HAUL.out, hold.prop);
  hold.depthSamples = [{ t: performance.now(), d: hold.depthTarget, src: "grab" }];
}
/** The rest of this gesture is for `hold`, and so is the `by` m it has already spread. */
function giveTurn(hold, turn, by) {
  handState.activeHand = hold.handSide;
  hold.pulled = true;
  hold.turn = turn;
  if (turn && turn === inputState.twoTouch) turn.holdRef = hold;
  hold.depthTarget = clampDepth(hold.depthTarget - by, hold.prop);
}
/** A new spread with the rope at the hip: that hand lets go, and the other one pulls. */
function nextPull(hold, turn) {
  var other = otherOn(hold), next = nextOf(hold), now = performance.now(), haul = handState.haul;
  if (!hold.firm || !hold.firm.full) return;
  if (other) {
    if (now < other.along + HAUL.reach * 1000) return;   // not before that arm is really there
    releaseGrab(false, hold);
    sendOut(other);
    giveTurn(other, turn, haul.spread);
  } else if (next) {
    releaseGrab(false, hold);
    handState.activeHand = hold.handSide;   // what the other hand is busy with is not to feel the rest of it
    handState.wheelDepthGuardUntil = now + HAUL.again * 1000;
    haul.again = { side: hold.handSide, prop: next, mode: hold.mode, at: now + HAUL.again * 1000, turn: turn };
  }
}
/** Once per frame: does the free hand take the next piece, and is the one hand there again? */
export function updateHaul(now) {
  var haul = handState.haul, again = haul.again;
  if (again && now >= again.at) {
    haul.again = null;
    if (!handState.hands[again.side]) takeAgain(again);
  }
  [-1, 1].forEach(function (side) { if (fists[side].hold && handState.hands[side] !== fists[side].hold) loosen(fists[side]); });
  var held = holdList().filter(function (h) { return h.prop.tuning.hauled; });
  if (!held.length && !haul.again) { haul.way = 0; haul.faced = haul.stood = null; }
  held.forEach(function (hold) { if (handState.hands[hold.handSide] === hold) mindWay(hold, now); });
  held.forEach(function (hold) {
    if (handState.hands[hold.handSide] !== hold) return;
    var other = otherOn(hold);
    if (hold.along) {
      if (!other || handState.activeHand === hold.handSide) sendOut(hold);   // the player's own now
      else if (eyeTo(hold.prop) > GRAB_REACH + HAUL.slack) letAlongGo(other);
    } else if (handState.activeHand === hold.handSide && hold.pulled && !hold.offered && hold.firm && hold.firm.in > HAUL.nearly
      && hold.depthTarget <= holdMinDepth(hold.prop) + 0.001 && !handState.hands[-hold.handSide] && !handState.pocketAnims[-hold.handSide]) {
      var next = nextOf(hold), took = next && takeOn(next, -hold.handSide, hold.mode);
      if (!took) return;
      took.along = now;
      hold.offered = true;
      handState.activeHand = hold.handSide;
    }
  });
}
/** The next piece if it is still in reach, else whichever is nearest; none, and the hand stays empty. The fingers may have gone on meanwhile. */
function takeAgain(again) {
  var near = again.prop.whole.slice().sort(function (a, b) { return eyeTo(a) - eyeTo(b); })[0], turn = again.turn;
  var hold = takeOn(again.prop, again.side, again.mode) || takeOn(near, again.side, again.mode);
  if (hold) giveTurn(hold, turn, turn && turn === inputState.twoTouch ? Math.max(0, turn.lastDist - turn.startDist) * PINCH_K : 0);
}
