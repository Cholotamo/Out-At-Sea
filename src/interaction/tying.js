/**
 * @module interaction/tying
 * How a hand ties a rope end to a tying place, and unties it (docs/rope-design.md, Tying and untying). Aimed at the place, the hand that has the end is drawn there, and then
 * the two are tied; only a pull by the hand on that same end unties them. It hears `carry` and `sent`. The knot itself is `physics/knots.js`, and lasts without any hand.
 * What the place is, a bollard or a bucket, is not asked here: where the two differ is in its row of `config/knots.js`.
 *
 * On the hold of an end: `wasAway`, the hand has been aimed elsewhere since it took hold or untied. Without that it does not tie, or an end picked up beside a
 * place would be tied at once. On the place, of the pull that is to undo it: `pulled`, `by`, `pulledAt`, and `turn` (`state/world.js`).
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { KNOT } from "../config/knots.js";
import { smooth } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { eyePos, lookDir } from "../player/eyes.js";
import { placePoint, placeVelocity } from "../physics/chain.js";
import { isSentOut, stopLeading } from "../physics/handLead.js";
import { layAmong, tie, untie } from "../physics/knots.js";
import { endOf, tipOf } from "../physics/pieces.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { worldState } from "../state/world.js";
import { listen } from "../state/events.js";
import { gestureOf } from "./gestures.js";
import { handAim } from "./handPlace.js";
import { holdForProp, holdMinDepth } from "./holds.js";

/* ----- Tying ----- */

/** How far the hand is aimed from that place, m. */
export function aimedOff(hold, at) {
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
  // Tied to something loose, that hangs from the hand, and is not where the hand should go; only a pull that is to undo it shows.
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
  if (place.spec.rise != null) from.y = Math.min(from.y, place.spec.rise * level);
  // The hand has the middle of the piece, so it stays that much short of the place; a pull draws it further off.
  var goal = at.clone().addScaledVector(from.normalize(), prop.tuning.ties.tip + place.pulled);
  ask.place.lerp(goal, amount);
  if (prop.tiedTo) return;
  layAmong(place, prop.whole[prop.whole.indexOf(prop) + end]);   // folded back beside it, the next one would keep it out
  prop.body.addForce(goal.sub(prop.body.translation()).multiplyScalar(KNOT.lift.stiff).clampLength(0, KNOT.lift.most).multiplyScalar(amount), true);
  layAmong(place, prop);
  var tip = tipOf(prop, end).applyQuaternion(quatOf(prop.body)), to = tip.clone().add(prop.body.translation()), gap = at.clone().sub(to);
  note(hold, amount > KNOT.drawn ? "comes" : "weak", place, amount, gap.length());
  if (gap.length() < KNOT.ties && amount > KNOT.drawn) {
    tie(place, prop, end);
    place.pulled = 0;
    place.turn = inputState.twoTouch;   // the gesture going on does not undo it again
    return;
  }
  var v = prop.body.linvel(), w = prop.body.angvel(), b = placeVelocity(place, to), vel = new THREE.Vector3(w.x, w.y, w.z).cross(tip).add(v).sub(b);
  // Pointing right away from it, it may turn round either way.
  var want = at.clone().sub(prop.body.translation()).normalize(), axis = tip.clone().normalize().cross(want), across = axis.length(), angle = Math.atan2(across, tip.dot(want) / prop.tuning.ties.tip);
  if (across < 0.01) axis.set(0, 1, 0).cross(want).normalize(); else axis.divideScalar(across);
  prop.body.addTorque(axis.multiplyScalar(KNOT.turn.most * Math.min(1, angle)).addScaledVector(w, -KNOT.turn.damp).multiplyScalar(amount), true);
  prop.body.addForceAtPoint(gap.multiplyScalar(KNOT.pull.stiff).clampLength(0, KNOT.pull.most).addScaledVector(vel, -KNOT.pull.damp).multiplyScalar(amount), to, true);
});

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
});

listen("untied", function (gone) {
  var hold = holdForProp(gone.prop);
  gone.place.pulled = 0;
  if (hold) hold.wasAway = false;
});
/** Once per substep, after the hands: a pull that stopped is forgotten. */
export function stepTying() {
  worldState.tyingPlaces.forEach(function (place) {
    if (place.pulled && (!holdForProp(place.tied) || performance.now() > place.pulledAt + KNOT.forget * 1000)) place.pulled = Math.max(0, place.pulled - PHYS_DT * 0.5);
  });
}
