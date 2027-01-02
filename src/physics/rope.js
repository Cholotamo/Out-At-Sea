/**
 * @module physics/rope
 * Ropes as they move, each of `worldState.ropes` by its own row of `config/rope.js`: the segments (`world/rope.js`) jointed end to end, springing back when all but folded shut and rubbing at their joints.
 * All else, the hand, a throw, floating, sinking, letting go, is as for any loose thing. Settings: `config/rope.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { putInPlay } from "./coil.js";

var MIDDLE = { x: 0, y: 0, z: 0 };
var fold = new THREE.Vector3(), axes = [], after = [], share = [];   // as many as the longest has segments

/** Once, as its bodies have just been made and lie as they start. */
export function initRopes() { worldState.ropes.forEach(initRope); }
function initRope(rope) {
  var RAPIER = globalThis.RAPIER, ROPE = rope.spec, half = rope.half;
  while (axes.length < rope.segments.length) { axes.push(new THREE.Vector3()); after.push(new THREE.Vector3()); }
  rope.segments.forEach(function (seg, i) {
    seg.body.setAdditionalSolverIterations(ROPE.rounds);
    seg.body.setSoftCcdPrediction(ROPE.ahead);
    seg.colliders[0].setMassProperties(seg.mass, MIDDLE, { x: ROPE.turn, y: ROPE.turn, z: ROPE.turn }, { x: 0, y: 0, z: 0, w: 1 });
    if (!i) return;
    var joint = RAPIER.JointData.spherical({ x: 0, y: -half, z: 0 }, { x: 0, y: half, z: 0 });
    rope.hinges.push(physicsState.world.createImpulseJoint(joint, rope.segments[i - 1].body, seg.body, true));
  });
  if (rope.coil) putInPlay(rope, !!ROPE.startsCoiled);
}

/** Each step, wherever it folds too sharply. What sleeps is left asleep. */
function unfold(segs, B) {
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
 * Neighbours take on each other's turning, by no more than `rub.most`: dry, as in a real rope, not as if in syrup, so that its weight
 * folds it freely as it falls, and yet it does not whirl or sway for long. Solved for the whole row at once, by what it will be after the
 * step and not what it was before, so that no amount of it can shake (Thomas's way through a matrix with three diagonals).
 */
function rub(segs, ROPE) {
  var n = segs.length, k = ROPE.rub.by, most = ROPE.rub.most * PHYS_DT;
  if (segs[0].body.isSleeping()) return;
  for (var i = 0; i < n; i++) {
    var w = segs[i].body.angvel(), into = 1 + (i ? k : 0) + (i < n - 1 ? k : 0) - (i ? k * share[i - 1] : 0);
    share[i] = k / into;
    after[i].set(w.x, w.y, w.z);
    if (i) after[i].addScaledVector(after[i - 1], k);
    after[i].divideScalar(into);
  }
  for (i = n - 2; i >= 0; i--) after[i].addScaledVector(after[i + 1], share[i]);
  for (i = 1; i < n; i++) {
    fold.subVectors(after[i], after[i - 1]).multiplyScalar(k * ROPE.turn).clampLength(0, most);
    segs[i - 1].body.applyTorqueImpulse(fold, false);
    segs[i].body.applyTorqueImpulse(fold.negate(), false);
  }
}

/** Once per substep. */
export function stepRopes() {
  worldState.ropes.forEach(function (rope) {
    if (rope.coiled) return;
    unfold(rope.segments, rope.spec.bend);
    rub(rope.segments, rope.spec);
  });
}
