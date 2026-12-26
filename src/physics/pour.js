/**
 * @module physics/pour
 * The oil bottle over the lantern. Held near it, the bottle alone is drawn to the
 * tank, tips itself (`prop.tip`, followed by the grip servo in `physics/handPhysics.js`)
 * and fills the lantern for as long as it is held there. It never lights one.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { LANTERN } from "../config/lantern.js";
import { BOTTLE, FILL_S, POUR } from "../config/oilBottle.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { holdForProp, pocketAnimForProp } from "../interaction/handHelpers.js";
import { drawTo, quatOf } from "./fire.js";

/** Where the bottle's middle goes and where its neck points, for a hand on this side. */
function pourPose(prop, lamp, side) {
  var lampQuat = quatOf(lamp.body), at = new THREE.Vector3().copy(lamp.body.translation());
  // Level in the lantern's own space, whichever way the lantern is turned.
  var out = new THREE.Vector3().copy(prop.body.translation()).sub(at)
    .applyQuaternion(lampQuat.clone().invert()).setY(0);
  if (out.lengthSq() < 1e-6) out.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  out.normalize();
  var right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw))
    .applyQuaternion(lampQuat.clone().invert()).setY(0).normalize();
  out.addScaledVector(right, side * POUR.aside).normalize();
  var neck = out.clone().multiplyScalar(-Math.cos(POUR.down)).setY(-Math.sin(POUR.down));
  var middle = out.multiplyScalar(POUR.mouthR)
    .setY(LANTERN.bottom + LANTERN.tankH + POUR.mouthUp).addScaledVector(neck, -BOTTLE.h / 2);
  return { middle: middle.applyQuaternion(lampQuat).add(at), neck: neck.applyQuaternion(lampQuat) };
}

/** Once per substep, after the hands' forces and before the step. */
export function stepPour() {
  var bottle = worldState.oilBottle, lantern = worldState.lantern;
  var prop = bottle.prop, lamp = lantern.prop, hold = holdForProp(prop), tip = prop.tip;
  var ready = !!hold && !prop.pocketedSide && !pocketAnimForProp(prop) && !prop.inWater && !lamp.inWater;
  var dist = Infinity;
  if (ready) {
    var pose = pourPose(prop, lamp, hold.handSide);
    pose.middle.y += POUR.lift * (1 - tip.amount);
    var gap = pose.middle.sub(prop.body.translation());
    dist = gap.length();
    tip.neck.copy(pose.neck);
    drawTo(prop, lamp, gap, dist, POUR.draw);
  }
  bottle.tipping = dist < (bottle.tipping ? POUR.tipFar : POUR.tipNear);
  tip.amount += ((bottle.tipping ? 1 : 0) - tip.amount) * (1 - Math.exp(-PHYS_DT / POUR.tipS));
  if (!ready) tip.amount = 0;
  var neckY = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(prop.body)).y;
  bottle.pouring = bottle.tipping && dist < POUR.settled && neckY < -0.1;
  bottle.pourFor = bottle.pouring ? bottle.pourFor + PHYS_DT : 0;
  if (bottle.pouring) lantern.oil = Math.min(1, lantern.oil + PHYS_DT / FILL_S);
}
