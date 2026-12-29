/**
 * @module physics/compass
 * The compass's lid and needle, once per physics step. The lid opens by itself
 * while it is held close with its face to the eye, and shuts otherwise. The needle
 * is a slow, lightly damped swing towards north, read as if the compass lay flat:
 * held up, the top of the dial is the way you look. Being held up is
 * `interaction/heldUp.js`.
 */

import { THREE } from "../lib/three.js";
import { COMPASS_LID, NEEDLE, NORTH } from "../config/compass.js";
import { PHYS_DT } from "../config/interaction.js";
import { worldState } from "../state/world.js";
import { eyePos } from "../player/eyes.js";
import { pocketHas } from "../interaction/pocket.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { notifyCompassLid } from "../audio/index.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";

var UP = new THREE.Vector3(0, 1, 0);
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

/** Is it close and facing the eye? A little less will do once it is open. */
function inView(compass, face) {
  var prop = compass.prop, L = COMPASS_LID;
  if (!holdForProp(prop) || pocketHas(prop)) return false;
  var to = eyePos().sub(prop.body.translation()), dist = to.length();
  return dist < (compass.open ? L.far : L.near) &&
    face.angleTo(to) < (compass.open ? L.away : L.facing);
}

function click(compass, strength) {
  var at = boatWorldToLocalPoint(compass.prop.body.translation());
  notifyCompassLid(strength, at.x, at.z, at.y);
}

/** Once per substep, before the step. */
export function stepCompass() {
  var compass = worldState.compass, r = compass.prop.body.rotation();
  var quat = new THREE.Quaternion(r.x, r.y, r.z, r.w), face = UP.clone().applyQuaternion(quat);

  var open = inView(compass, face), was = compass.lid;
  if (open && !compass.open) click(compass, COMPASS_LID.openClick);
  compass.open = open;
  compass.lid = Math.max(0, Math.min(1, was + (open ? 1 : -1) * PHYS_DT / COMPASS_LID.time));
  if (was > 0 && compass.lid === 0) click(compass, COMPASS_LID.shutClick);

  // The dial's N once the face is laid flat by the shortest turn. All angles are
  // clockwise from north, seen from above.
  var top = new THREE.Vector3(1, 0, 0).applyQuaternion(quat)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(face, UP));
  var heading = Math.atan2(NORTH.x * top.z - NORTH.z * top.x, NORTH.x * top.x + NORTH.z * top.z);
  var turning = compass.heading === null ? 0 : wrap(heading - compass.heading) / PHYS_DT;
  turning = Math.max(-NEEDLE.turnMost, Math.min(NEEDLE.turnMost, turning));
  compass.heading = heading;
  compass.speed += (-NEEDLE.pull * Math.sin(compass.points) - NEEDLE.drag * (compass.speed - turning)) * PHYS_DT;
  compass.points = wrap(compass.points + compass.speed * PHYS_DT);
}

/** Once per frame, lid and needle where they now are. */
export function poseCompass() {
  var compass = worldState.compass, t = compass.lid;
  compass.lidPart.rotation.z = -COMPASS_LID.angle * t * t * (3 - 2 * t);
  compass.needle.visible = t > 0;
  compass.needle.rotation.y = compass.heading - compass.points;
}
