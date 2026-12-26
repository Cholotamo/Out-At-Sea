/**
 * @module physics/pour
 * The oil bottle over the lantern. Held near it, the bottle alone is drawn to the
 * filler, tips itself (`prop.tip`, followed by the grip servo in `physics/handPhysics.js`)
 * and fills the lantern for as long as it is held there. It never lights one.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { FILLER, LANTERN } from "../config/lantern.js";
import { BOTTLE, FILL_S, POUR } from "../config/oilBottle.js";
import { worldState } from "../state/world.js";
import { holdForProp, pocketAnimForProp } from "../interaction/handHelpers.js";
import { drawTo, quatOf, wayOut } from "./fire.js";

/** Where the bottle's middle goes and where its neck points. */
function pourPose(lamp) {
  var lampQuat = quatOf(lamp.body), at = new THREE.Vector3().copy(lamp.body.translation());
  var out = wayOut(FILLER);
  var neck = out.clone().multiplyScalar(-Math.cos(POUR.down)).setY(-Math.sin(POUR.down));
  var middle = out.multiplyScalar(POUR.mouthR)
    .setY(LANTERN.bottom + LANTERN.tankH + POUR.mouthUp).addScaledVector(neck, -BOTTLE.h / 2);
  return { middle: middle.applyQuaternion(lampQuat).add(at), neck: neck.applyQuaternion(lampQuat) };
}

/** Turn the pull to go round the lantern, not through it: out from under the rim first,
    then up, and round to the filler. As long as the straight way, so just as strong. */
function goRound(prop, lamp, goal, gap) {
  var lampQuat = quatOf(lamp.body), back = lampQuat.clone().invert(), dist = gap.length();
  function inLamp(p) { return new THREE.Vector3().copy(p).sub(lamp.body.translation()).applyQuaternion(back); }
  var p = inLamp(prop.body.translation()), g = inLamp(goal);
  var r = Math.hypot(p.x, p.z), far = Math.hypot(g.x, g.z), angle = Math.atan2(p.z, p.x);
  var turn = Math.atan2(g.z, g.x) - angle;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  var under = p.y < g.y - POUR.under && r < far - POUR.under;
  if (!under && Math.abs(turn) < POUR.stride) return;
  if (!under) angle += Math.max(-POUR.stride, Math.min(POUR.stride, turn));
  gap.set(Math.cos(angle) * far, under ? p.y : g.y, Math.sin(angle) * far).sub(p)
    .applyQuaternion(lampQuat).setLength(dist);
}

/** Once per substep, after the hands' forces and before the step. */
export function stepPour() {
  var bottle = worldState.oilBottle, lantern = worldState.lantern;
  var prop = bottle.prop, lamp = lantern.prop, hold = holdForProp(prop), tip = prop.tip;
  var ready = !!hold && !prop.pocketedSide && !pocketAnimForProp(prop) && !prop.inWater && !lamp.inWater;
  var dist = Infinity;
  if (ready) {
    var pose = pourPose(lamp);
    pose.middle.y += POUR.lift * (1 - tip.amount);
    var gap = pose.middle.clone().sub(prop.body.translation());
    dist = gap.length();
    goRound(prop, lamp, pose.middle, gap);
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
