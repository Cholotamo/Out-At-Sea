/**
 * @module physics/stove
 * The stove on its pivots: heavy and hung low, so that it stays level by itself while the boat rolls round it. What
 * stands on it, knocks it or hauls on its wheel rocks it. It cannot be taken hold of. Its wheel is an ordinary hinged
 * fixture (`world/stove.js`) whose hinge is on the stove (`mount`).
 *
 * Its pivots are not a joint: a thing standing on a body that is jointed to the moving boat creeps, whatever the friction,
 * as the solver pulls the joint together in the middle of a step. It is a body that turns freely about the pivots' line and
 * is otherwise carried exactly along with the boat.
 */

import { getRapier } from "../lib/rapier.js";
import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { RING, STOVE, STOVE_PIVOT, STOVE_STILL, STOVE_TOP, WHEEL } from "../config/stove.js";
import { GROUPS_ON_STOVE, GROUPS_WORLD, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint } from "./boatPhysics.js";

/** So heavy in all but its own turning that nothing aboard moves it off its pivots. */
var FAST = 1e5;

/** Once, after the boat's own body and before the fixtures. */
export function createStove() {
  var R = getRapier(), world = physicsState.world, stove = worldState.stove, S = STOVE, at = STOVE_PIVOT;
  function box(b, groups, body, dx, dy, dz) {
    var c = world.createCollider(R.ColliderDesc.cuboid((b[1] - b[0]) / 2, (b[3] - b[2]) / 2, (b[5] - b[4]) / 2)
      .setTranslation((b[0] + b[1]) / 2 + dx, (b[2] + b[3]) / 2 + dy, (b[4] + b[5]) / 2 + dz)
      .setDensity(0).setFriction(0.8).setRestitution(0.05).setCollisionGroups(groups), body);
    physicsState.colliderMeta.set(c.handle, { kind: "static", material: "metal" });
  }
  STOVE_STILL.forEach(function (b) { box(b, GROUPS_WORLD, physicsState.boatBody, at.x, at.y, at.z); });

  var body = stove.body = world.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(at.x, at.y, at.z).setAngularDamping(S.damping).setCanSleep(false).setGravityScale(0)
    .setAdditionalMassProperties(FAST, { x: 0, y: 0, z: 0 }, { x: FAST, y: FAST, z: S.inertia }, { x: 0, y: 0, z: 0, w: 1 }));
  var o = S.over, x0 = S.back - o, x1 = S.front + o, z = S.side + o, t = 0.02, top = STOVE_TOP + S.rail;
  [
    [S.back, S.front, S.low, S.high, -S.side, S.side],
    [x0, x1, S.high, STOVE_TOP, -z, z],
    [x1 - 0.02 - t / 2, x1 - 0.02 + t / 2, STOVE_TOP, top, -z, z],     // the rail, as solid as a fiddle
    [x0 + 0.02 - t / 2, x0 + 0.02 + t / 2, STOVE_TOP, top, -z, z],
    [x0, x1, STOVE_TOP, top, -z + 0.01, -z + 0.03],
    [x0, x1, STOVE_TOP, top, z - 0.03, z - 0.01]
  ].forEach(function (b) { box(b, GROUPS_ON_STOVE, body, 0, 0, 0); });
  // The ring stands up a little.
  var ring = world.createCollider(R.ColliderDesc.cylinder(RING.up / 2, RING.r)
    .setTranslation(RING.x, STOVE_TOP + RING.up / 2, RING.z).setDensity(0).setFriction(0.8).setCollisionGroups(GROUPS_ON_STOVE), body);
  physicsState.colliderMeta.set(ring.handle, { kind: "static", material: "metal" });
}

/** Before each step, once the boat knows where that takes it. */
export function stepStove() {
  var stove = worldState.stove, body = stove.body, S = STOVE, t = body.translation(), r = body.rotation();
  var to = boatLocalToWorldPoint(STOVE_PIVOT);
  body.setLinvel({ x: (to.x - t.x) / PHYS_DT, y: (to.y - t.y) / PHYS_DT, z: (to.z - t.z) / PHYS_DT }, true);
  // Its line keeps to the boat's; round it, it is on its own.
  var q = new THREE.Quaternion(r.x, r.y, r.z, r.w), side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  var along = new THREE.Vector3(0, 0, 1).applyQuaternion(q), line = boatLocalToWorldDir(new THREE.Vector3(0, 0, 1));
  var turn = along.cross(line), spin = body.angvel().z;
  // As far as it can go against the boat.
  var across = boatLocalToWorldDir(new THREE.Vector3(1, 0, 0)), up = boatLocalToWorldDir(new THREE.Vector3(0, 1, 0));
  var swung = Math.atan2(side.dot(up), side.dot(across));
  if (Math.abs(swung) > S.swing) {
    var back = (Math.sign(swung) * S.swing - swung) / PHYS_DT * 0.2;
    spin = swung > 0 ? Math.min(spin, back) : Math.max(spin, back);
  }
  body.setAngvel({ x: turn.x / PHYS_DT, y: turn.y / PHYS_DT, z: spin }, true);
  // Its weight rights it, and its back weighs up the wheel.
  body.resetTorques(true);
  body.addTorque({ x: 0, y: 0, z: 9.81 * (WHEEL.mass * WHEEL.x * side.x - S.mass * S.sunk * side.y) }, true);
}

/** Once per substep, after it, as for loose things. */
export function snapshotStove() {
  var s = worldState.stove, t = s.body.translation(), r = s.body.rotation();
  s.prevPos.copy(s.currPos); s.prevQuat.copy(s.currQuat);
  s.currPos.set(t.x, t.y, t.z); s.currQuat.set(r.x, r.y, r.z, r.w);
}
export function syncStove(alpha) {
  var s = worldState.stove;
  s.group.position.lerpVectors(s.prevPos, s.currPos, alpha);
  s.group.quaternion.copy(s.prevQuat).slerp(s.currQuat, alpha);
}
