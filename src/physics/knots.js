/**
 * @module physics/knots
 * Tying a rope end to a tying place and untying it (docs/rope-design.md; `config/knots.js`). The end ties while a hand has that segment and is aimed at the place: it
 * is drawn there, and then a joint holds it, whoever lets go. Only a pull by the hand on that same segment unties it. It hears `carry` and `sent`, and nothing else in
 * the game knows of it but by `prop.tiedTo`, the place that segment is tied to, or null.
 *
 * On the hold of an end: `wasAway`, the hand has been aimed elsewhere since it took hold or untied. Without that it does not tie, or an end picked up beside a
 * bollard would be tied at once.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { KNOT } from "../config/knots.js";
import { smooth } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { eyePos, lookDir } from "../player/eyes.js";
import { isSentOut, stopLeading } from "./handLead.js";
import { handAim } from "../interaction/handPlace.js";
import { gestureOf } from "../interaction/gestures.js";
import { holdForProp, holdMinDepth } from "../interaction/holds.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { GROUPS_ROPE, GROUPS_ROPE_TIED, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { listen, tell } from "../state/events.js";
import { boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { placePoint, placeVelocity } from "./chain.js";

/** Which end of its rope a segment is: 1 the first, its tip at its own +y, -1 the last, 0 neither. */
function endOf(prop) {
  var all = prop.whole;
  if (!prop.tuning.ties || !all) return 0;
  return prop === all[0] ? 1 : prop === all[all.length - 1] ? -1 : 0;
}
function tipOf(prop, end) { return new THREE.Vector3(0, end * prop.tuning.ties.tip, 0); }

/* ----- Tying ----- */

/** How far the hand is aimed from that place, m. */
function aimedOff(hold, at) {
  var look = lookDir(), off = handAim(hold).sub(at);
  return off.addScaledVector(look, (KNOT.aim.deep - 1) * off.dot(look)).length() + Math.max(0, eyePos().distanceTo(at) - KNOT.aim.reach);
}
function nearestPlace(hold) {
  var best = null;
  worldState.tyingPlaces.forEach(function (place) {
    if (place.tied) return;
    var off = aimedOff(hold, placePoint(place));
    if (!best || off < best.off) best = { place: place, off: off };
  });
  return best;
}
/** For the knot recorder (`knotRecorder.js`, which puts it in words): what was made of the end in that hand, and why. */
function note(hold, why, place, amount, gap) { if (handState.knotting) handState.knotting.push({ hold: hold, why: why, place: place, amount: amount, gap: gap }); }
/** Each step, as the hand is about to act on the end it holds: near its place, the hand gives way to it. One that is at the hip or pulling, or that took it by itself, does not tie. */
listen("carry", function (ask) {
  var hold = ask.hold, prop = hold.prop, end = endOf(prop), A = KNOT.aim;
  if (!end) return;
  var place = prop.tiedTo, off;
  if (place && ask.done) return;
  // What is loose hangs from the hand, and is not where the hand should go; only a pull that is to undo it shows.
  if (place && place.prop) { if (place.pulled) ask.place.addScaledVector(eyePos().sub(ask.place).normalize(), place.pulled); return; }
  if (place) off = aimedOff(hold, placePoint(place));
  else {
    var near = nearestPlace(hold);
    if (!near) return;
    if (near.off > A.gone) { hold.wasAway = true; note(hold, "off", near.place); return; }
    var not = !hold.wasAway ? "picked" : hold.taken ? "taken" : hold.led && !isSentOut(hold, performance.now()) ? "leads" : hold.depthTarget <= holdMinDepth(prop) + 0.001 ? "close" : null;
    if (not) { note(hold, not, near.place); return; }
    place = near.place; off = near.off;
    if (hold.led) { stopLeading(hold); if (ask.done) return; }   // it went on leading after a haul, arm straight or not; from the next step it is as any other
  }
  var amount = 1 - smooth((off - A.full) / (A.gone - A.full));
  if (amount <= 0) return;
  var at = placePoint(place), from = eyePos().sub(at), level = Math.hypot(from.x, from.z);
  if (!place.prop) from.y = Math.min(from.y, KNOT.rise * level);
  // The hand has the middle of the piece, so it stays that much short of the place; a pull draws it further off.
  var goal = at.clone().addScaledVector(from.normalize(), prop.tuning.ties.tip + place.pulled);
  ask.place.lerp(goal, amount);
  if (prop.tiedTo) return;
  if (!place.prop) passBollards(prop.whole[prop.whole.indexOf(prop) + end], true);   // folded back beside it, the next one would keep it out
  prop.body.addForce(goal.sub(prop.body.translation()).multiplyScalar(KNOT.lift.stiff).clampLength(0, KNOT.lift.most).multiplyScalar(amount), true);
  if (!place.prop) passBollards(prop, true);
  var tip = tipOf(prop, end).applyQuaternion(quatOf(prop.body)), to = tip.clone().add(prop.body.translation()), gap = at.clone().sub(to);
  note(hold, amount > KNOT.drawn ? "comes" : "weak", place, amount, gap.length());
  if (gap.length() < KNOT.ties && amount > KNOT.drawn) { tie(place, prop, end); return; }
  var v = prop.body.linvel(), w = prop.body.angvel(), b = placeVelocity(place, to), vel = new THREE.Vector3(w.x, w.y, w.z).cross(tip).add(v).sub(b);
  // Pointing right away from it, it may turn round either way.
  var want = at.clone().sub(prop.body.translation()).normalize(), axis = tip.clone().normalize().cross(want), across = axis.length(), angle = Math.atan2(across, tip.dot(want) / prop.tuning.ties.tip);
  if (across < 0.01) axis.set(0, 1, 0).cross(want).normalize(); else axis.divideScalar(across);
  prop.body.addTorque(axis.multiplyScalar(KNOT.turn.most * Math.min(1, angle)).addScaledVector(w, -KNOT.turn.damp).multiplyScalar(amount), true);
  prop.body.addForceAtPoint(gap.multiplyScalar(KNOT.pull.stiff).clampLength(0, KNOT.pull.most).addScaledVector(vel, -KNOT.pull.damp).multiplyScalar(amount), to, true);
});

export function tie(place, prop, end) {
  if (!place.prop) passBollards(prop, true);
  place.tied = prop;
  place.end = end;
  place.pulled = 0;
  place.turn = inputState.twoTouch;   // the gesture going on does not undo it again
  prop.tiedTo = place;
  place.joint = physicsState.world.createImpulseJoint(globalThis.RAPIER.JointData.spherical(place.at, tipOf(prop, end)), place.prop ? place.prop.body : physicsState.boatBody, prop.body, true);
  if (place.prop) place.joint.setContactsEnabled(false);   // it lies across the rim, and would shake
  place.mesh.visible = true;
  tell("sound", { name: "knot", at: boatWorldToLocalPoint(placePoint(place)) });
}
export function untie(place) {
  var prop = place.tied, hold = prop && holdForProp(prop);
  if (!prop) return;
  physicsState.world.removeImpulseJoint(place.joint, true);
  place.joint = place.tied = prop.tiedTo = null;
  place.pulled = 0;
  place.mesh.visible = false;
  if (hold) hold.wasAway = false;
}
listen("respawn", function (gone) { worldState.tyingPlaces.forEach(function (place) { if (place.tied && (place.tied === gone.prop || place.prop === gone.prop)) untie(place); }); });

/* ----- Untying ----- */

listen("sent", function (ask) {
  var place = ask.hold.prop.tiedTo, row = handState.overHand;
  if (!endOf(ask.hold.prop) && !ask.hold.prop.tuning.hauled) return;
  var by = ask.hold.depthTarget - ask.to, turn = gestureOf(ask.source, ask.now);
  if (row.began.turn !== turn || !turn) row.began = { turn: turn, hold: ask.hold };
  if (!place) return;
  if (by <= 0 && !place.pulled) return;
  ask.used = true;
  if (turn === place.turn && turn || row.began.hold !== ask.hold) return;   // nor one that began as hauling
  if (place.by !== turn) { place.by = turn; place.pulled = 0; }
  place.pulled = Math.max(0, place.pulled + by);
  place.pulledAt = ask.now;
  if (place.pulled < KNOT.undo) return;
  untie(place);
  tell("sound", { name: "unknot", at: boatWorldToLocalPoint(placePoint(place)) });
});

/* ----- Each step ----- */

/** An end at its place is in among the posts of a bollard, and must not be pushed out again by them. */
function passBollards(prop, yes) {
  var groups = yes ? GROUPS_ROPE_TIED : GROUPS_ROPE;
  if (prop.tuning.groups === groups) return;
  prop.tuning.groups = groups;
  prop.colliders.forEach(function (c) { c.setCollisionGroups(groups); });
}
/** What hangs from a rope goes up no faster than a hand can pull it: a jerk would throw it up past its own rope, and it came down on its side. */
function hangs(place) {
  var prop = place.tied && place.prop;
  if (!prop || prop.under || holdForProp(prop) || !place.tied.whole.some(function (part) { var h = holdForProp(part); return h && h.led; })) return;
  var v = prop.body.linvel(), most = boatPointVelocityWorld(new THREE.Vector3().copy(prop.body.translation())).y + KNOT.rises;
  if (v.y > most) prop.body.setLinvel({ x: v.x, y: most, z: v.z }, true);
}
/** Once per substep, after the hands. A pull that stopped is forgotten; an end that has come away meets the bollards again. */
export function stepKnots() {
  worldState.tyingPlaces.forEach(function (place) {
    if (place.pulled && (!holdForProp(place.tied) || performance.now() > place.pulledAt + KNOT.forget * 1000)) place.pulled = Math.max(0, place.pulled - PHYS_DT * 0.5);
  });
  worldState.tyingPlaces.forEach(hangs);
  worldState.ropes.forEach(function (rope) {
    rope.segments.forEach(function (prop) {
      if (prop.tuning.groups !== GROUPS_ROPE_TIED || prop.tiedTo) return;
      var at = prop.body.translation();
      if (worldState.tyingPlaces.every(function (place) { return place.prop || placePoint(place).distanceTo(at) > KNOT.clear; })) passBollards(prop, false);
    });
  });
}
