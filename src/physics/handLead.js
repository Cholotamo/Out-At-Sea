/**
 * @module physics/handLead
 * A piece of rope (anything with `tuning.hauled`) in a hand that leads it: brought to the hip, or out from it, by the pocket's way, in the hand and with
 * the rope's weight on it, where other things hang on the hand's own force (docs/rope-design.md). It hears `carry`. It knows of no hauling or
 * paying out, only of what is on the hold: `leads`, the hand leads from the start; `pulled`, once it is pulled in. A third way to bring a rope along
 * sets those and needs nothing here.
 *
 * It keeps `hold.led`, null while the hand does not lead: { in 0..1, speed, off (from that way, turned with the player), w (how much of that is left), at
 * (from the feet), since (s held back by the rope), beyond (s the player has been well out of reach of its knot), full (at the hip, rope and all) }.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { LEAD } from "../config/handOverHand.js";
import { TETHER } from "../config/knots.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { keepToReach } from "./tether.js";
import { CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { clamp01, smooth } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { GROUPS_ROPE_HAULED, physicsState } from "../state/physics.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { listen } from "../state/events.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { pocketMouth } from "../player/figure/places.js";
import { holdMinDepth } from "../interaction/holds.js";
import { releaseGrab } from "../interaction/grab.js";
import { heldGrabWorld } from "../interaction/handHelpers.js";

var _step = new THREE.Vector3();

listen("carry", function (ask) { if (leads(ask.hold, ask.place)) ask.done = true; });

/** How far to the hip that depth brings it, 0..1. */
export function hipShare(hold) { return smooth((LEAD.from - hold.depth) / (LEAD.from - holdMinDepth(hold.prop))); }

/** The hip, or over the rail beside it. */
function hipPlace(side) {
  var hip = pocketMouth(side, new THREE.Vector3()), at = boatWorldToLocalPoint(hip);
  if (insideBulwark(at.x, at.z) < LEAD.near) { at.y = Math.max(at.y, railTopNear(at.x, at.z) + LEAD.over); hip = boatLocalToWorldPoint(at); }
  return hip;
}
/** Over the wood of the rail and not through it. */
function overWood(place) {
  var at = boatWorldToLocalPoint(place), inside = insideBulwark(at.x, at.z), over = smooth(1 - (Math.abs(inside) - CAP_HALF) / 0.15);
  if (!over) return place;
  at.y = Math.max(at.y, at.y + (railTopNear(at.x, at.z) + LEAD.over - at.y) * over);
  return boatLocalToWorldPoint(at);
}
/** Where a hand that leads comes to rest at that depth, `place` being where it would be if it did not lead. */
export function ledPlace(hold, place) { return overWood(place.lerp(hipPlace(hold.handSide), hipShare(hold))); }

/** Once per frame: what is no longer in that hand it no longer leads. */
export function endLeads() {
  [-1, 1].forEach(function (side) { if (fists[side].hold && handState.hands[side] !== fists[side].hold) loosen(fists[side]); });
}

/** Held back by the rope the hand stops. This sends it on to `to` all the same, for `dt` s. */
export function leadOn(hold, to, dt) {
  hold.led.at.add(to.clone().sub(playerFeetWorld()).sub(hold.led.at).clampLength(0, LEAD.fast * dt));
}

/** Sent out from the hip again and left there, not half-way through a pull: the hand may have another use than leading, and then holds the rope as if just taken up. */
export function isSentOut(hold, now) {
  var sent = hold.sent, pulls = sent && sent.sign < 0 && now - sent.at < LEAD.pulls * 1000, to = Object.create(hold);
  to.depth = hold.depthTarget;
  return !pulls && hipShare(to) < 0.5 && (!hold.led || hold.led.in < 0.5);
}
export function stopLeading(hold) {
  var fist = fists[hold.handSide];
  if (fist.hold === hold) loosen(fist);
  hold.leads = hold.pulled = false;
}

// What the hand is to the rope while it leads, one for each side: a body that goes where the hand does, jointed to the held piece.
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
  fist.hold.prop.colliders.forEach(function (c) { c.setCollisionGroups(yes ? GROUPS_ROPE_HAULED : fist.hold.prop.tuning.groups); });
}
function loosen(fist) {
  physicsState.world.removeImpulseJoint(fist.joint, true);
  pass(fist, false);
  fist.hold.led = null;
  fist.hold = null;
}
/** How far the joints at the held piece stand open, m: the more, the harder the rope pulls. */
function strain(hold, fist) {
  var all = hold.prop.whole, i = all.indexOf(hold.prop), half = hold.prop.tuning.hauled.piece / 2, most = 0;
  function end(part, y) { return new THREE.Vector3(0, y, 0).applyQuaternion(quatOf(part.body)).add(part.body.translation()); }
  if (i) most = end(all[i - 1], -half).distanceTo(end(hold.prop, half));
  if (i < all.length - 1) most = Math.max(most, end(hold.prop, -half).distanceTo(end(all[i + 1], half)));
  return Math.max(most, heldGrabWorld(hold).distanceTo(fist.body.translation()));
}
/** Tied, the rope holds the player back as they go further off than it reaches, and slips from the hand in the end. */
function tooFar(hold, place) {
  var over = keepToReach(hold, place.clone()), f = hold.led;
  if (!over) { f.beyond = 0; return false; }
  hold.pull = Math.max(hold.pull, clamp01(over / TETHER.slows));
  f.beyond = over > TETHER.off ? f.beyond + PHYS_DT : 0;
  return over > TETHER.gone || f.beyond > TETHER.slipAfter;
}
/**
 * Pulled in, or taken over from the other hand, it is held firmly: the hand goes the pocket's way to the hip, and the rope with it, instead of
 * the hand trailing after whatever the rope does. `place`: where the hand would have it otherwise. True if so.
 */
function leads(hold, place) {
  if (!hold.prop.tuning.hauled) return false;
  var fist = fists[hold.handSide], want = hipShare(hold), f = hold.led, H = LEAD, up = new THREE.Vector3(0, 1, 0);
  if (!f && !hold.leads && !(hold.pulled && want > 0.01)) return false;
  // Pushed out again it stays so until it is over the rail, or it would have to go higher halfway.
  if (f && !hold.leads && want < 0.01 && f.in < 0.02 && (hold.outboard || !player.peek.by)) { loosen(fist); hold.pulled = false; return false; }
  var hip = hipPlace(hold.handSide);
  if (!f) {
    var from = heldGrabWorld(hold), off = from.clone().sub(place);
    f = hold.led = { in: 0, speed: 0, w: 1, since: 0, tau: H.settle * Math.max(1, off.length() / H.far), off: off.applyAxisAngle(up, -player.yaw), at: from.clone().sub(playerFeetWorld()), full: false, beyond: 0 };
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
  place = overWood(place);
  if (tooFar(hold, place)) { releaseGrab(false, hold); return true; }
  // No faster than an arm, and slower the harder the rope pulls; walking comes on top of that.
  var feet = playerFeetWorld();
  place.sub(feet);
  f.at.add(_step.subVectors(place, f.at).clampLength(0, H.fast * ease * PHYS_DT));
  f.full = f.in > H.full && f.at.distanceTo(place) < H.there;
  var to = feet.clone().add(f.at);
  if (keepToReach(hold, to)) f.at.subVectors(to, feet);   // a tied rope does not stretch after the hand
  fist.body.setNextKinematicTranslation(to);
  hold.prop.body.wakeUp();
  return true;
}
