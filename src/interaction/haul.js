/**
 * @module interaction/haul
 * Hauling hand over hand, for anything in pieces with `tuning.hauled`: the rope (docs/rope-design.md). A full pull brings it to the hip, by the
 * pocket's way in, but in the hand and with its weight. Then the other hand takes the next piece and the first lets go; if the other is
 * busy with something else, the same hand does both, one after the other. Nothing else knows of it but for four calls: a pull
 * asks `pullsNow()`, the hand's place goes through `toHip()`, its force through `heave()`, and `updateHaul()` runs once per frame.
 *
 * On the hold: `pulled`, the player has pulled since it was taken; `heave`, the force on top; `nearlySince`, `restUntil`: times. In `handState.haul`: `way`, 1 or -1, to which
 * end the pieces are still to come, decided at the first pull and kept until it is let go altogether; `again`: { side, prop, mode, at }, one hand on its way.
 */

import { THREE } from "../lib/three.js";
import { GRAB_REACH, PHYS_DT } from "../config/interaction.js";
import { HAUL } from "../config/haul.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { clamp01, smooth } from "../lib/maths.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { eyePos } from "../player/eyes.js";
import { pocketMouth } from "../player/figure/places.js";
import { clampDepth, holdList, holdMinDepth, sameThing } from "./holds.js";
import { grabProp, releaseGrab } from "./grab.js";
import { heldGrabWorld } from "./handHelpers.js";
import { atHandPlace } from "./handPlace.js";

var NONE = new THREE.Vector3();

/** How far to the hip it has been pulled, 0..1. */
export function haulIn(hold) {
  if (!hold.prop.tuning.hauled) return 0;
  var min = holdMinDepth(hold.prop);
  return smooth((HAUL.from - hold.depth) / (HAUL.from - min));
}
/** The hand's place, `target`, moved towards the hip by that much; from outside, over the rail. */
export function toHip(hold, target) {
  var by = haulIn(hold);
  if (!by) return target;
  target.lerp(pocketMouth(hold.handSide, new THREE.Vector3()), by);
  var at = boatWorldToLocalPoint(target);
  // Up first, so that the piece does not catch on the cap with its lower half, and down again on this side.
  var inside = insideBulwark(at.x, at.z), near = smooth(inside > 0 ? 1 - inside / CAP_HALF : 1 + (inside + CAP_HALF) / HAUL.rise);
  if (hold.outboard) {
    // Hanging below the cap, it goes up where it is and inboard by as much as it has come up, or it would be pulled against the side.
    var from = boatWorldToLocalPoint(heldGrabWorld(hold)), high = railTopNear(from.x, from.z) + HAUL.clear;
    var up = clamp01(1 - (high - from.y) / HAUL.clear), out = insideBulwark(from.x, from.z);
    if (up < 1 && inside > out) {
      at.x = from.x + (at.x - from.x) * up;
      at.z = from.z + (at.z - from.z) * up;
      at.y = Math.max(at.y, high + (HAUL.over - HAUL.clear) * by);
      return target.copy(boatLocalToWorldPoint(at));
    }
  }
  if (!near) return target;
  at.y = Math.max(at.y, at.y + (railTopNear(at.x, at.z) + HAUL.over - at.y) * near);
  return target.copy(boatLocalToWorldPoint(at));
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

/** Newtons on top of the hand's own pull, for what hangs back from it by `x`, `y`, `z`. Once per substep. */
export function heave(hold, x, y, z) {
  if (!hold.prop.tuning.hauled) return NONE;
  var H = HAUL.heave, far = Math.hypot(x, y, z), f = hold.heave || (hold.heave = new THREE.Vector3());
  if (far > H.lag) {
    var by = H.more * PHYS_DT * (1 - H.lag / far);
    f.set(f.x + x * by, f.y + y * by, f.z + z * by).clampLength(0, H.most);
  }
  return f;
}

/** Take hold of that piece where it is, if it can be reached; the hand then has it out in front. */
function takeOn(prop, side, mode, heft) {
  var t = prop.body.translation(), point = new THREE.Vector3(t.x, t.y, t.z), dist = eyePos().distanceTo(point);
  if (dist > GRAB_REACH) return false;
  var hold = grabProp({ prop: prop, point: point, dist: dist }, mode, side);
  if (!hold) return false;
  hold.depthTarget = clampDepth(Math.max(dist, HAUL.out), prop);
  hold.depthSamples[0].d = hold.depthTarget;
  hold.restUntil = performance.now() + HAUL.rest * 1000;
  if (heft) hold.heave = heft.clone();
  return true;
}
/** Once per frame: is a pull done, and is the one hand there again? */
export function updateHaul(now) {
  var haul = handState.haul, again = haul.again;
  if (again && now >= again.at) {
    haul.again = null;
    if (!handState.hands[again.side]) takeAgain(again);
  }
  var held = holdList().filter(function (h) { return h.prop.tuning.hauled; });
  if (!held.length && !haul.again) haul.way = 0;
  held.forEach(function (hold) {
    if (hold.pulled && handState.hands[hold.handSide] === hold && fullPull(hold, now)) changeHands(hold, now);
  });
}
/** Is the rope itself at the hip, or has it come nearly there and no further for a moment? */
function fullPull(hold, now) {
  var there = hold.depthTarget <= holdMinDepth(hold.prop) + 0.001 && haulIn(hold) > 0.98;
  if (!there || !atHandPlace(hold, HAUL.nearly)) { hold.nearlySince = 0; return false; }
  hold.nearlySince = hold.nearlySince || now;
  return atHandPlace(hold, HAUL.there) || now - hold.nearlySince > HAUL.wait * 1000;
}
function changeHands(hold, now) {
  var all = hold.prop.whole, next = all[all.indexOf(hold.prop) + handState.haul.way], side = hold.handSide, other = handState.hands[-side];
  if (!next) return;   // that was the end of it
  if (other && !sameThing(other.prop, hold.prop)) {
    releaseGrab(false, hold);
    handState.activeHand = side;   // still busy: what the other holds is not to feel the rest of the scroll
    handState.wheelDepthGuardUntil = now + (HAUL.again + HAUL.rest) * 1000;
    handState.haul.again = { side: side, prop: next, mode: hold.mode, heft: hold.heave, at: now + HAUL.again * 1000 };
    return;
  }
  // The other hand first, wherever on the rope it was, and only then does this one let go.
  if (other && other.prop === next) {
    other.depthTarget = clampDepth(HAUL.out, next);
    other.pulled = false;
    other.restUntil = now + HAUL.rest * 1000;
    handState.activeHand = -side;
  } else {
    if (other) releaseGrab(false, other);
    if (!takeOn(next, -side, hold.mode, hold.heave)) { hold.pulled = false; return; }
  }
  releaseGrab(false, hold);
}
/** The next piece if it is still in reach, else whichever is nearest; none, and the hand stays empty. */
function takeAgain(again) {
  if (takeOn(again.prop, again.side, again.mode, again.heft)) return;
  var eye = eyePos(), near = again.prop.whole.slice().sort(function (a, b) {
    return eye.distanceTo(a.body.translation()) - eye.distanceTo(b.body.translation());
  });
  takeOn(near[0], again.side, again.mode, again.heft);
}
