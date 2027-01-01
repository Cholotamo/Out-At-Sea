/**
 * @module interaction/haul
 * Hauling hand over hand, for anything in pieces with `tuning.hauled`: the rope (docs/rope-design.md). A full pull brings it to the hip, by the
 * pocket's way in, but in the hand and with its weight; a free hand then takes the next piece, and so it stays. The next spread is the other hand's:
 * the one at the hip lets go, and takes the piece after that in its turn. Pushed away, what was taken by itself is let go. With the other
 * hand busy the same one lets go and takes hold again. Paying out is the same the other way: pushed out as far as it goes, the free hand takes what
 * lies at its hip, and the next push is that hand's; it has the weight before the outer one lets go. Little else knows of it: a pull asks `pullsNow()`, `firmly()` takes
 * over from the hand's own force while it hauls, `updateHaul()` runs once per frame, and the figure's arm asks `haulIn()` and `tookOn`.
 *
 * On the hold: `pulled`, the player has pulled since it was taken; `tookOn`, hauling gave it to the hand; `along`, when (ms) that hand took it by itself:
 * it holds that up as anything else, until the player pulls with it; `seen`, `chosen` (ms), taken by hand
 * in the middle of a haul; `offered`, the other hand has had its chance at the next piece; `turn`, the
 * gesture that last moved it; `pushed`, the player has pushed it since it was last pulled; `behind`, what was taken `along` is at the hip, for paying
 * out, and held firmly; `pays`, one hand alone: it goes out from where it was taken and not from the hip; `goes`, it lets go as soon as the other hand has the weight; `firm`, see `firmly()`. In `handState.haul`: `way`, 1 or -1, to which end the pieces are still to come, or 0: to neither
 * (`wayAhead()`, `mindWay()`); `faced`, the player's yaw when that was settled, null while nothing is hauled;
 * `stood`: { x, z }, where they last pulled, or that was settled; `again`: { side, prop, mode, at, turn }, one hand on its way; `turn`, `spread` (m): of the gesture
 * now going on, how far it has spread with the hand at the hip already, or closed with the hand right out; `wheelAt`, `wheel`: the last scroll, and which one it was.
 */

import { THREE } from "../lib/three.js";
import { GRAB_REACH, PHYS_DT, PINCH_K } from "../config/interaction.js";
import { HAUL } from "../config/haul.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { clamp01, smooth, wrap } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { GROUPS_ROPE, GROUPS_ROPE_HAULED, GROUPS_ROPE_TAKEN, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { eyePos } from "../player/eyes.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { pocketMouth } from "../player/figure/places.js";
import { clampDepth, holdList, holdMaxDepth, holdMinDepth, sameThing } from "./holds.js";
import { grabProp, releaseGrab } from "./grab.js";
import { heldGrabWorld } from "./handHelpers.js";
import { handPlace } from "./handPlace.js";

var _step = new THREE.Vector3();

/** How far to the hip it has been pulled, 0..1. */
export function haulIn(hold) {
  if (!hold.prop.tuning.hauled) return 0;
  var min = holdMinDepth(hold.prop);
  return smooth((HAUL.from - hold.depth) / (HAUL.from - min));
}
/** Which gesture this is: the same thing for as long as the fingers stay down, or the wheel does not rest. */
function gestureOf(source, now) {
  var haul = handState.haul;
  if (source !== "wheel") return inputState.twoTouch;
  if (now - haul.wheelAt > HAUL.rest * 1000) haul.wheel++;
  haul.wheelAt = now;
  return haul.wheel;
}
/** The player sends the hand to depth `to`. Is that for the hand? Not a new spread with the rope at the hip already, or a new push with it right out:
 * that is the next pull, or the next push. */
export function pullsNow(hold, to, source, now) {
  if (!hold.prop.tuning.hauled) return true;
  var haul = handState.haul, turn = gestureOf(source, now), by = hold.depthTarget - to, min = holdMinDepth(hold.prop);
  var other = otherOn(hold);
  if (haul.turn !== turn) { haul.turn = turn; haul.spread = 0; }
  if (by > 0) {
    hold.pulled = true;
    hold.pushed = hold.pays = false;
    if (!haul.way) settleWay(wayAhead(hold, HAUL.ahead, 0));
    haul.stood = { x: player.x, z: player.z };
  }
  if (other && other.along ? (other.behind ? to < HAUL.right : to > min + HAUL.away) : to > min + HAUL.away && to < HAUL.right) letAlongGo(hold);
  if (by < 0 && hold.depthTarget >= HAUL.right && hold.pushed && hold.turn !== turn && (other || backOf(hold))) {
    haul.spread -= by;
    if (haul.spread > HAUL.away) nextPush(hold, turn);
    return false;
  }
  if (by < 0 && !hold.pushed) startPush(hold);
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
    return least > 0 && Math.abs(across) * HAUL.across > on ? NaN : on / parts.length;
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
  if (fresh && !hold.tookOn && other && !other.pushed) {
    var all = hold.prop.whole;
    settleWay(Math.sign(all.indexOf(hold.prop) - all.indexOf(other.prop)) || haul.way);
    hold.chosen = now;
  } else if (handState.activeHand === hold.handSide && !hold.pushed) {   // paid out it keeps the way it has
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
var fists = { "-1": { hold: null, body: null, joint: null, groups: GROUPS_ROPE }, "1": { hold: null, body: null, joint: null, groups: GROUPS_ROPE } };

function tighten(fist, hold, at) {
  var RAPIER = globalThis.RAPIER, world = physicsState.world, body = hold.prop.body;
  if (!fist.body) fist.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  if (fist.hold) loosen(fist);
  fist.hold = hold;
  fist.body.setTranslation(at, true);
  fist.joint = world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, hold.local), fist.body, body, true);
}
/** What the held piece meets: not the rail while the hand moves it. */
function pass(fist, groups) {
  if (fist.groups === groups) return;
  fist.groups = groups;
  fist.hold.prop.colliders.forEach(function (c) { c.setCollisionGroups(groups); });
}
function loosen(fist) {
  physicsState.world.removeImpulseJoint(fist.joint, true);
  pass(fist, GROUPS_ROPE);
  fist.hold.firm = null;
  fist.hold = null;
}
/** How far the joints at the held piece stand open, m: the more, the harder the rope pulls. */
function strain(hold, fist) {
  var i = hold.prop.whole.indexOf(hold.prop);
  return Math.max(gap(hold.prop.whole, i - 1), gap(hold.prop.whole, i), heldGrabWorld(hold).distanceTo(fist.body.translation()));
}
/** How far the joint after piece `i` stands open, m. */
function gap(all, i) {
  var half = worldState.rope.half;
  function end(part, y) { return new THREE.Vector3(0, y, 0).applyQuaternion(quatOf(part.body)).add(part.body.translation()); }
  return all[i] && all[i + 1] ? end(all[i], -half).distanceTo(end(all[i + 1], half)) : 0;
}
/** The widest of those between the two hands. */
function gapTo(hold, other) {
  var all = hold.prop.whole, a = all.indexOf(hold.prop), b = all.indexOf(other.prop), most = 0;
  for (var i = Math.min(a, b); i < Math.max(a, b); i++) most = Math.max(most, gap(all, i));
  return most;
}
/** Where the hand of that side has the rope at the hip: by the pocket, but over the rail. */
function hipOf(side) {
  var hip = pocketMouth(side, new THREE.Vector3()), at = boatWorldToLocalPoint(hip);
  if (insideBulwark(at.x, at.z) >= HAUL.near) return hip;
  at.y = Math.max(at.y, railTopNear(at.x, at.z) + HAUL.over);
  return boatLocalToWorldPoint(at);
}
/**
 * Once per substep, `place` being where the hand would have it otherwise. Pulled in, or taken over from the other hand, it is held firmly:
 * the hand goes the pocket's way to the hip, and the rope with it, instead of the hand trailing after whatever the rope does. True if so.
 * `hold.firm`: { in 0..1, speed, off (from that way, turned with the player), w (how much of that is left), at (from the feet), since (s held back),
 * give (m nearer to the other hand, waiting there), grace (s), full }
 */
export function firmly(hold, place) {
  if (!hold.prop.tuning.hauled) return false;
  if (hold.along && !hold.behind) return false;   // that hand holds it as anything else, till the player pulls with it
  var fist = fists[hold.handSide], want = hold.pays ? 0 : haulIn(hold), f = hold.firm, H = HAUL, up = new THREE.Vector3(0, 1, 0);
  if (!f && !hold.tookOn && !(hold.pulled && want > 0.01)) return false;
  // Pushed out again it stays so until it is over the rail, or it would have to go higher halfway.
  if (f && !hold.tookOn && want < 0.01 && f.in < 0.02 && (hold.outboard || !player.peek.by)) { loosen(fist); hold.pulled = false; return false; }
  var hip = hipOf(hold.handSide), at;
  var other = hold.along && otherOn(hold), out = other && handPlace(other).sub(playerFeetWorld());
  if (!f) {
    var from = heldGrabWorld(hold), off = from.clone().sub(place);
    f = hold.firm = { in: 0, speed: 0, w: 1, since: 0, give: 0, grace: 0, tau: H.settle * Math.max(1, off.length() / H.far), off: off.applyAxisAngle(up, -player.yaw), at: from.clone().sub(playerFeetWorld()), full: false };
    tighten(fist, hold, from);
  }
  var open = strain(hold, fist), ease = clamp01((H.stop - open) / (H.stop - H.ease));
  hold.pull += (1 - ease - hold.pull) * 0.12;
  f.since = ease < 0.05 && !hold.along ? f.since + PHYS_DT : 0;
  f.grace = hold.along ? H.reach : f.grace - PHYS_DT;   // the tug as it gets the weight is no slip
  if (f.grace <= 0 && (open > H.slip || f.since > H.slipAfter)) { releaseGrab(false, hold); return true; }
  pass(fist, f.full ? GROUPS_ROPE : hold.behind ? GROUPS_ROPE_TAKEN : GROUPS_ROPE_HAULED);   // at the hip it rests on the rail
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
  if (other) {   // it waits, no further from the one that is out than there is rope
    // Bent over the rail it is shorter than straight: as soon as it pulls the hand gives way.
    f.give = Math.max(0, f.give + (gapTo(hold, other) > H.ease ? H.gives : -H.gives / 4) * PHYS_DT);
    place = place.sub(out).clampLength(0, Math.max(0.1, ropeTo(hold, other) * H.taut - f.give)).add(out);
    ease = Math.max(ease, 0.5);
  }
  f.at.add(_step.subVectors(place, f.at).clampLength(0, H.fast * ease * PHYS_DT));
  f.full = f.in > H.full && f.at.distanceTo(place) < H.there;
  fist.body.setNextKinematicTranslation(feet.add(f.at));
  hold.prop.body.wakeUp();
  return true;
}

/* ----- Hand over hand ----- */

/** The hold of the other hand, if that is on the same rope. */
function otherOn(hold) {
  var other = handState.hands[-hold.handSide];
  return other && sameThing(other.prop, hold.prop) ? other : null;
}
/** None at the end of the rope, nor if there is none to come. */
function nextOf(hold) { var all = hold.prop.whole; return handState.haul.way && all[all.indexOf(hold.prop) + handState.haul.way]; }
/** How much rope there is between the two hands, m. */
function ropeTo(hold, other) { return Math.abs(alongRope(hold) - alongRope(other)); }
/** How far along the rope it is held, m from the middle of its first piece. */
function alongRope(hold) { return hold.prop.whole.indexOf(hold.prop) * worldState.rope.half * 2 - hold.local.y; }
/** What lies at the hip of the free hand when the rope leads straight there from the one that is out: { prop, y }, y along that piece. */
function atHip(hold) {
  var all = hold.prop.whole, half = worldState.rope.half, long = half * 2, way = handState.haul.way;
  var depth = hold.depth;
  hold.depth = holdMaxDepth(hold.prop);   // where that hand is going
  var far = handPlace(hold).distanceTo(hipOf(-hold.handSide)) + HAUL.loose;
  hold.depth = depth;
  var along = alongRope(hold) - way * far, i = Math.max(0, Math.min(all.length - 1, Math.round(along / long)));
  var y = Math.max(-half, Math.min(half, i * long - along)) * HAUL.within, prop = all[i];
  return prop === hold.prop ? null : { prop: prop, y: y };
}
/** The piece on the other side, to pay out. */
function backOf(hold) { var all = hold.prop.whole; return handState.haul.way && all[all.indexOf(hold.prop) - handState.haul.way]; }
function eyeTo(prop) { return eyePos().distanceTo(prop.body.translation()); }
/** What the other hand took by itself it lets go again. */
function letAlongGo(hold) {
  var other = otherOn(hold);
  hold.offered = false;
  if (other && other.along) releaseGrab(false, other);
}
/** Take hold of that piece where it is, if it can be reached; the hand then has it out in front. */
function takeOn(prop, side, mode) {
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
  if (!hold.behind) hold.depthTarget = clampDepth(HAUL.out, hold.prop);   // the one behind comes to the hip with it
  hold.behind = false;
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
  } else if (next) letGoFor(hold, next, turn, false);
}
function outside(part) { var at = boatWorldToLocalPoint(part.body.translation()); return insideBulwark(at.x, at.z) < 0; }
/** Pushed, some way is always out: an end goes first, wherever on board the rest lies; else it is the side that is more ahead. */
function startPush(hold) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop);
  hold.pushed = true;
  hold.offered = false;
  if (hold.tookOn) hold.depthSamples = [{ t: performance.now(), d: hold.depthTarget, src: "grab" }];   // in the middle of a haul it is no throw
  if ((i === 0 || i === all.length - 1) && !all.some(function (part) { return part !== hold.prop && outside(part); })) settleWay(i ? 1 : -1);
  else if (!handState.haul.way) settleWay(wayAhead(hold, HAUL.ahead, 0) || wayAhead(hold, -Infinity, 0) || 1);
}
/** That hand carries it out. */
function payOut(hold, turn, by) {
  hold.tookOn = hold.pushed = true;
  hold.along = 0;
  hold.behind = hold.offered = false;
  hold.depthSamples = [{ t: performance.now(), d: hold.depthTarget, src: "grab" }];
  giveTurn(hold, turn, -by);
}
/** A new push with the rope right out: the other hand takes the weight and carries on, and only then that one lets go. */
function nextPush(hold, turn) {
  var other = otherOn(hold), back = backOf(hold), now = performance.now(), haul = handState.haul;
  if (other) {
    if (now < other.along + HAUL.reach * 1000) return;
    hold.goes = true;
    payOut(other, turn, haul.spread);
  } else if (back) letGoFor(hold, back, turn, true);
}
/** One hand alone: it lets go, and is there again in a moment. */
function letGoFor(hold, prop, turn, out) {
  var now = performance.now();
  releaseGrab(false, hold);
  handState.activeHand = hold.handSide;   // what the other hand is busy with is not to feel the rest of it
  handState.wheelDepthGuardUntil = now + HAUL.again * 1000;
  handState.haul.again = { side: hold.handSide, prop: prop, mode: hold.mode, at: now + HAUL.again * 1000, turn: turn, out: out };
}
/** The free hand takes that piece by itself. */
function takeAlong(hold, behind) {
  var next = nextOf(hold), at = behind && backOf(hold) && atHip(hold);
  var took = behind ? at && takeOn(at.prop, -hold.handSide, hold.mode) || backOf(hold) && takeOn(backOf(hold), -hold.handSide, hold.mode)
    : next && takeOn(next, -hold.handSide, hold.mode);
  if (!took) return;
  took.along = performance.now();
  if (at && took.prop === at.prop) took.local.set(0, at.y, 0);   // whatever is there, and not the middle of a piece
  took.behind = behind;
  if (behind) {
    took.depth = took.depthTarget = holdMinDepth(took.prop);
    hold.depthTarget = holdMaxDepth(hold.prop);   // and the other finishes its stroke, as firmly held
    hold.tookOn = true;
  }
  hold.depthSamples = [{ t: took.along, d: hold.depthTarget, src: "grab" }];   // that far in or out, what follows is no throw
  hold.offered = true;
  handState.activeHand = hold.handSide;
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
    var other = otherOn(hold), free = !handState.hands[-hold.handSide] && !handState.pocketAnims[-hold.handSide];
    if (hold.goes) {
      if (!other || other.firm) releaseGrab(false, hold);
    } else if (hold.along) {
      if (!other || handState.activeHand === hold.handSide) sendOut(hold);   // the player's own now
      else if (eyeTo(hold.prop) > GRAB_REACH + HAUL.slack) letAlongGo(other);
    } else if (handState.activeHand === hold.handSide && hold.pulled && !hold.offered && hold.firm && hold.firm.in > HAUL.nearly
      && hold.depthTarget <= holdMinDepth(hold.prop) + 0.001 && free) takeAlong(hold, false);
    else if (handState.activeHand === hold.handSide && hold.pushed && !hold.offered && free
      && hold.depthTarget >= HAUL.right && hold.depth > HAUL.right - HAUL.there) takeAlong(hold, true);
  });
}
/** The next piece if it is still in reach, else whichever is nearest; none, and the hand stays empty. The fingers may have gone on meanwhile. */
function takeAgain(again) {
  var near = again.prop.whole.slice().sort(function (a, b) { return eyeTo(a) - eyeTo(b); })[0], turn = again.turn;
  var hold = takeOn(again.prop, again.side, again.mode) || takeOn(near, again.side, again.mode);
  var by = turn && turn === inputState.twoTouch ? (turn.lastDist - turn.startDist) * PINCH_K : 0;
  if (!hold) return;
  if (!again.out) return giveTurn(hold, turn, Math.max(0, by));
  hold.depthTarget = clampDepth(HAUL.wait, hold.prop);
  hold.pays = true;
  payOut(hold, turn, Math.max(0, -by));
}
