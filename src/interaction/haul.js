/**
 * @module interaction/haul
 * Hauling hand over hand, for anything in pieces with `tuning.hauled`: the rope (docs/rope-design.md). A full pull brings it to the hip, by the
 * pocket's way in, but in the hand and with its weight. Then the other hand takes the next piece and the first lets go; if the other is
 * busy with something else, the same hand does both, one after the other. Little else knows of it: a pull asks `pullsNow()`, `firmly()` takes
 * over from the hand's own force while it hauls, `updateHaul()` runs once per frame, and the figure's arm asks `haulIn()` and `tookOn`.
 *
 * On the hold: `pulled`, the player has pulled since it was taken; `tookOn`, taken over from the other hand; `firm`, see `firmly()`; `leaves`, when it lets
 * go, the other hand having taken over; `restUntil`, a time. In `handState.haul`: `way`, 1 or -1, to which end the pieces are still to come, decided at the first pull and kept until it is let go
 * altogether; `again`: { side, prop, mode, at }, one hand on its way.
 */

import { THREE } from "../lib/three.js";
import { GRAB_REACH, PHYS_DT } from "../config/interaction.js";
import { HAUL } from "../config/haul.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { clamp01, smooth } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { GROUPS_ROPE, GROUPS_ROPE_HAULED, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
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
/** The player sends the hand to depth `to`. Does that count? Not the rest of the scroll that made the last pull. */
export function pullsNow(hold, to, source, now) {
  if (!hold.prop.tuning.hauled) return true;
  if (source === "wheel" && now < hold.restUntil) { hold.restUntil = now + HAUL.rest * 1000; return false; }
  if (to < hold.depthTarget) {
    hold.pulled = true;
    if (!handState.haul.way) handState.haul.way = wayAhead(hold);
  }
  return true;
}
/** To the end that lies further ahead of the player, on the whole. */
function wayAhead(hold) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop), sum = [0, 0], n = [0, 0], eye = eyePos();
  all.forEach(function (part, k) {
    if (k === i) return;
    var at = part.body.translation(), side = k > i ? 1 : 0;
    sum[side] -= (at.x - eye.x) * Math.sin(player.yaw) + (at.z - eye.z) * Math.cos(player.yaw);
    n[side]++;
  });
  return !n[0] || n[1] && sum[1] / n[1] > sum[0] / n[0] ? 1 : -1;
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
  // Until the other hand lets go this one only holds on: its arm is still on the way there.
  var other = handState.hands[-hold.handSide];
  var waits = !!other && !!other.leaves && !hold.leaves;
  pass(fist, !waits && !hold.leaves);   // both only wait: they rest on the rail
  if (waits) {
    // Outside the rail it takes the weight meanwhile: straight from hand to hand, the rope would be pulled into the wood.
    at = boatWorldToLocalPoint(fist.body.translation());
    if (insideBulwark(at.x, at.z) < 0 && at.y < railTopNear(at.x, at.z)) f.at.y += H.lift / H.reach * PHYS_DT;
    fist.body.setNextKinematicTranslation(playerFeetWorld().add(f.at));
    return true;
  }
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

/** Take hold of that piece where it is, if it can be reached; the hand then has it out in front. */
function takeOn(prop, side, mode) {
  var t = prop.body.translation(), point = new THREE.Vector3(t.x, t.y, t.z), dist = eyePos().distanceTo(point);
  if (dist > GRAB_REACH) return false;
  var hold = grabProp({ prop: prop, point: point, dist: dist }, mode, side);
  if (!hold) return false;
  hold.depthTarget = clampDepth(Math.max(dist, HAUL.out), prop);
  hold.depthSamples[0].d = hold.depthTarget;
  hold.restUntil = performance.now() + HAUL.rest * 1000;
  hold.tookOn = true;
  return true;
}
/** Once per frame: is a pull done, and is the one hand there again? */
export function updateHaul(now) {
  var haul = handState.haul, again = haul.again;
  if (again && now >= again.at) {
    haul.again = null;
    if (!handState.hands[again.side]) takeAgain(again);
  }
  [-1, 1].forEach(function (side) { if (fists[side].hold && handState.hands[side] !== fists[side].hold) loosen(fists[side]); });
  var held = holdList().filter(function (h) { return h.prop.tuning.hauled; });
  if (!held.length && !haul.again) haul.way = 0;
  held.forEach(function (hold) {
    if (hold.leaves) { if (now >= hold.leaves) releaseGrab(false, hold); return; }
    if (hold.pulled && handState.hands[hold.handSide] === hold && hold.firm && hold.firm.full) changeHands(hold, now);
  });
}
function changeHands(hold, now) {
  var all = hold.prop.whole, next = all[all.indexOf(hold.prop) + handState.haul.way], side = hold.handSide, other = handState.hands[-side];
  if (!next) return;   // that was the end of it
  if (other && !sameThing(other.prop, hold.prop)) {
    releaseGrab(false, hold);
    handState.activeHand = side;   // still busy: what the other holds is not to feel the rest of the scroll
    handState.wheelDepthGuardUntil = now + (HAUL.again + HAUL.rest) * 1000;
    handState.haul.again = { side: side, prop: next, mode: hold.mode, at: now + HAUL.again * 1000 };
    return;
  }
  // The other hand first, wherever on the rope it was, and only when its arm is there too does this one let go.
  if (other && other.prop === next) {
    other.depthTarget = clampDepth(HAUL.out, next);
    other.pulled = false;
    other.tookOn = true;
    other.restUntil = now + HAUL.rest * 1000;
    handState.activeHand = -side;
  } else {
    if (other) releaseGrab(false, other);
    if (!takeOn(next, -side, hold.mode)) { hold.pulled = false; return; }
    hold.leaves = now + HAUL.reach * 1000;
    return;
  }
  releaseGrab(false, hold);
}
/** The next piece if it is still in reach, else whichever is nearest; none, and the hand stays empty. */
function takeAgain(again) {
  if (takeOn(again.prop, again.side, again.mode)) return;
  var eye = eyePos(), near = again.prop.whole.slice().sort(function (a, b) {
    return eye.distanceTo(a.body.translation()) - eye.distanceTo(b.body.translation());
  });
  takeOn(near[0], again.side, again.mode);
}
