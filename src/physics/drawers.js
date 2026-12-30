/**
 * @module physics/drawers
 * What only a drawer does: pushed shut by walking against its front, in the
 * player's way while open, carrying what starts inside it, and letting what is
 * in it come to rest once shut. How it slides is in `physics/jointForces.js`.
 *
 * A drawer is a constrained thing on a slide (`config/fixtures.js`); `slides(it)` tells it from a hinged one, and its angle and
 * speed are then metres and m/s. `colliderSpecs` are the boxes of it. Friction holds it in the swell. It meets loose
 * things only, never the case. A prop with `tuning.startsIn` is put back in that drawer.
 */

import { THREE } from "../lib/three.js";
import { DRAWERS } from "../config/furniture.js";
import { RADIUS } from "../config/boat.js";
import { DRAWER, DRAWER_PUSH, DRAWER_SHUT_KEEP, DRAWER_SHUT_WAIT_S } from "../config/drawers.js";
import { PHYS_DT } from "../config/interaction.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { addJointEffort, jointAngle, jointOmega, slides } from "./jointForces.js";

function drawers() { return worldState.constrainedInteractables.filter(slides); }

/** Where an open drawer stands in the player's way ({minX, maxX, minZ, maxZ}), or null while shut. */
export function drawerFootprint(item) {
  if (!item.body) return null;
  var out = jointAngle(item), at = item.joint.anchor;
  if (out < 0.01) return null;
  return { minX: at.x - DRAWER.front / 2 - out, maxX: DRAWERS.x1,
    minZ: at.z - DRAWER.width / 2, maxZ: at.z + DRAWER.width / 2 };
}

/** Leaning into the front of an open drawer shoves it shut at walking pace. */
export function applyDrawerBodyPush(item, px, pz) {
  var at = drawerFootprint(item), P = DRAWER_PUSH;
  if (!at || holdForProp(item)) return;
  if (pz < at.minZ || pz > at.maxZ || px > at.minX || at.minX - px > RADIUS + P.margin) return;
  if (player.vx < P.minIntent) return;
  var short = player.vx * P.pace + jointOmega(item);   // shutting is negative
  if (short > 0) addJointEffort(item, -Math.min(P.force, P.gain * short));
}

/** Once per step: loose things in a drawer that has been shut a moment soon lie still. */
export function settleDrawers() {
  drawers().forEach(function (item) {
    item.shutFor = jointAngle(item) < 0.01 ? (item.shutFor || 0) + PHYS_DT : 0;
    if (item.shutFor < DRAWER_SHUT_WAIT_S) return;
    worldState.props.forEach(function (prop) {
      if (!prop.body || prop.pocketedSide || prop.body.isSleeping() || holdForProp(prop)) return;
      var at = prop.body.translation(), p = boatWorldToLocalPoint(at), c = item.joint.anchor;
      if (p.x < c.x || p.x > c.x + DRAWER.depth || Math.abs(p.y - c.y) > DRAWER.height / 2 ||
          Math.abs(p.z - c.z) > DRAWER.width / 2) return;
      var v = prop.body.linvel(), w = prop.body.angvel(), b = boatPointVelocityWorld(at), k = DRAWER_SHUT_KEEP;
      prop.body.setLinvel({ x: b.x + (v.x - b.x) * k, y: b.y + (v.y - b.y) * k, z: b.z + (v.z - b.z) * k }, false);
      prop.body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, false);
    });
  });
}

/** How far its drawer has carried the place where a prop starts (`tuning.startsIn`), aboard. */
export function startShift(prop) {
  var item = drawers().find(function (d) { return d.name === prop.tuning.startsIn; });
  return item ? item.joint.axis.clone().multiplyScalar(jointAngle(item)) : new THREE.Vector3();
}
