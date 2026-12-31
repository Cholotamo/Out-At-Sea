/**
 * @module physics/rope
 * The rope as it moves: its segments (`world/rope.js`) jointed end to end, and the hands on it. All else, floating, sinking, reach, letting go,
 * is as for any loose thing. Settings: `config/rope.js`.
 *
 * A hand has a segment by a spring joint to a body of its own, unseen, that goes ahead to where the hand wants it: solved together with
 * all that hangs from it, it stays steady with 9 kg on a segment of 0.2, where a force on that alone shakes it to pieces.
 */

import { THREE } from "../lib/three.js";
import { HAND_DAMP, HAND_SPRING, PHYS_DT } from "../config/interaction.js";
import { ROPE } from "../config/rope.js";
import { handState } from "../state/hands.js";
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";

var MIDDLE = { x: 0, y: 0, z: 0 };
var pull = new THREE.Vector3(), way = new THREE.Vector3(), fold = new THREE.Vector3(), axes = [], before = [], after = [], share = [];
for (var n = 0; n < ROPE.segments; n++) [axes, before, after].forEach(function (row) { row.push(new THREE.Vector3()); });

export function isRope(prop) { return !!worldState.rope && prop.whole === worldState.rope.segments; }

/** Once, as its bodies have just been made and lie as they start. */
export function initRope() {
  var RAPIER = globalThis.RAPIER, rope = worldState.rope, half = rope.half;
  rope.segments.forEach(function (seg, i) {
    seg.body.setAdditionalSolverIterations(ROPE.rounds);
    seg.body.setSoftCcdPrediction(ROPE.ahead);
    seg.colliders[0].setMassProperties(seg.mass, MIDDLE, { x: ROPE.turn, y: ROPE.turn, z: ROPE.turn }, { x: 0, y: 0, z: 0, w: 1 });
    if (!i) return;
    var joint = RAPIER.JointData.spherical({ x: 0, y: -half, z: 0 }, { x: 0, y: half, z: 0 });
    rope.hinges.push(physicsState.world.createImpulseJoint(joint, rope.segments[i - 1].body, seg.body, true));
  });
}

/** The hand pulls its segment towards `target`, in place of the force on other things. Once per substep. */
export function pullRope(hold, target) {
  var rope = worldState.rope, H = ROPE.hand, at = hold.prop.body.translation();
  var hand = rope.hands.find(function (h) { return h.hold === hold; });
  if (!hand) rope.hands.push(hand = { hold: hold, body: takeHold(hold.prop, at), at: new THREE.Vector3().copy(at), v: new THREE.Vector3().copy(hold.prop.body.linvel()) });
  // Drawn there by the same soft spring as anything else in the hand (applyHandForce()), sagging and swinging a little: that is what
  // makes a thing feel as if it weighed something.
  var boat = boatPointVelocityWorld(at);
  pull.subVectors(target, hand.at).multiplyScalar(HAND_SPRING * H.soft);
  pull.addScaledVector(way.subVectors(hand.v, boat), -HAND_DAMP * H.soft).clampLength(0, 9.81 * 5 * H.soft);
  pull.y -= 9.81 * H.sag;
  hand.v.addScaledVector(pull, PHYS_DT);
  hand.at.addScaledVector(hand.v, PHYS_DT);
  // Never far ahead of the segment: that is how what hangs from it, or holds it fast, is felt.
  way.subVectors(hand.at, at);
  var far = way.length(), lead = H.most / H.spring;
  if (far > lead) {
    way.multiplyScalar(lead / far);
    hand.at.addVectors(way, at);
    hand.v.copy(hold.prop.body.linvel());
  }
  hand.body.setNextKinematicTranslation(hand.at);
  hold.pull += (Math.min(1, far / lead) - hold.pull) * 0.12;
}
function takeHold(seg, at) {
  var RAPIER = globalThis.RAPIER, world = physicsState.world;
  var body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, at.z));
  world.createImpulseJoint(RAPIER.JointData.spring(0, ROPE.hand.spring, ROPE.hand.damp, MIDDLE, MIDDLE), body, seg.body, true);
  return body;
}

/** Each step, wherever it folds too sharply. What sleeps is left asleep. */
function unfold(segs) {
  var B = ROPE.bend;
  for (var i = 0; i < segs.length; i++) {
    axes[i].set(0, 1, 0).applyQuaternion(segs[i].currQuat);
    if (!i || segs[i].body.isSleeping()) continue;
    var cos = axes[i - 1].dot(axes[i]);
    if (cos > Math.cos(B.from)) continue;
    fold.crossVectors(axes[i - 1], axes[i]);
    var a = segs[i - 1].body, b = segs[i].body, size = fold.length();
    if (size < 1e-3) fold.set(1, 0, 0).cross(axes[i]).normalize(); else fold.divideScalar(size);
    var va = a.angvel(), vb = b.angvel(), opening = (vb.x - va.x) * fold.x + (vb.y - va.y) * fold.y + (vb.z - va.z) * fold.z;
    fold.multiplyScalar((B.stiff * (Math.acos(Math.max(-1, cos)) - B.from) + B.damp * opening) * PHYS_DT);
    a.applyTorqueImpulse(fold, false);
    b.applyTorqueImpulse(fold.negate(), false);
  }
}

/**
 * Neighbours take on each other's turning. Solved for the whole row at once, by what it will be after the step and not what it was
 * before, so that no amount of it can shake (Thomas's way through a matrix with three diagonals).
 */
function rub(segs) {
  var n = segs.length, k = ROPE.rub;
  if (segs[0].body.isSleeping()) return;
  for (var i = 0; i < n; i++) {
    var w = segs[i].body.angvel(), into = 1 + (i ? k : 0) + (i < n - 1 ? k : 0) - (i ? k * share[i - 1] : 0);
    share[i] = k / into;
    before[i].set(w.x, w.y, w.z);
    after[i].copy(before[i]);
    if (i) after[i].addScaledVector(after[i - 1], k);
    after[i].divideScalar(into);
  }
  for (i = n - 1; i >= 0; i--) {
    if (i < n - 1) after[i].addScaledVector(after[i + 1], share[i]);
    segs[i].body.applyTorqueImpulse(fold.subVectors(after[i], before[i]).multiplyScalar(ROPE.turn), false);
  }
}

/** Once per substep, after the hands have pulled: whichever has let go in any way at all has no hold on it any more. */
export function stepRope() {
  var rope = worldState.rope;
  unfold(rope.segments);
  rub(rope.segments);
  rope.hands = rope.hands.filter(function (h) {
    if (handState.hands[h.hold.handSide] === h.hold) return true;
    physicsState.world.removeRigidBody(h.body);   // and its joint with it
    return false;
  });
}

/** A segment thrown takes those near it along, or the rest of the rope would hold it back. `v`: its new velocity, world. */
export function flingRope(prop, v) {
  var segs = prop.whole, from = segs.indexOf(prop);
  for (var i = Math.max(0, from - ROPE.thrown); i <= Math.min(segs.length - 1, from + ROPE.thrown); i++) {
    var body = segs[i].body, k = 1 - Math.abs(i - from) / (ROPE.thrown + 1);
    if (i === from) continue;
    var b = boatPointVelocityWorld(body.translation()), now = body.linvel();
    body.setLinvel({ x: now.x + (v.x - b.x) * k, y: now.y + (v.y - b.y) * k, z: now.z + (v.z - b.z) * k }, true);
  }
}
