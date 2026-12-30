/**
 * @module physics/pour
 * The oil bottle over the lantern. Held near it, the bottle alone is drawn to the
 * filler, tips itself (`prop.tip`, followed by the grip servo in `physics/handPhysics.js`)
 * and fills the lantern. Full, it lets the bottle go, until a tenth has burned away. It
 * never lights one.
 */

import { THREE } from "../lib/three.js";
import { easeTo } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { PHYS_DT } from "../config/interaction.js";
import { DRAW } from "../config/drawing.js";
import { FILLER, LANTERN } from "../config/lantern.js";
import { BOTTLE, FILL_S, POUR, REFILL_BELOW } from "../config/oilBottle.js";
import { worldState } from "../state/world.js";
import { pocketHas } from "../interaction/pocket.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { drawAt, drawTo, handOff } from "./drawing.js";
import { wayOut } from "./fire.js";

/** Where the bottle's middle goes and where its neck points. */
function pourPose(lamp) {
  var lampQuat = quatOf(lamp.body), at = new THREE.Vector3().copy(lamp.body.translation());
  var out = wayOut(FILLER);
  var neck = out.clone().multiplyScalar(-Math.cos(POUR.down)).setY(-Math.sin(POUR.down));
  var middle = out.multiplyScalar(POUR.mouthR)
    .setY(LANTERN.bottom + LANTERN.tankH + POUR.mouthUp).addScaledVector(neck, -BOTTLE.h / 2);
  return { middle: middle.applyQuaternion(lampQuat).add(at), neck: neck.applyQuaternion(lampQuat) };
}

/** The next point on the way to `goal`, round the lantern and not through it: out from under
    the rim first, then up, and round to the filler. */
function goRound(prop, lamp, goal) {
  var lampQuat = quatOf(lamp.body), back = lampQuat.clone().invert();
  function inLamp(p) { return new THREE.Vector3().copy(p).sub(lamp.body.translation()).applyQuaternion(back); }
  var p = inLamp(prop.body.translation()), g = inLamp(goal);
  var r = Math.hypot(p.x, p.z), far = Math.hypot(g.x, g.z), angle = Math.atan2(p.z, p.x);
  var turn = Math.atan2(g.z, g.x) - angle;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  var under = p.y < g.y - POUR.under && r < far - POUR.under;
  if (!under && Math.abs(turn) < POUR.stride) return goal;
  if (!under) angle += Math.max(-POUR.stride, Math.min(POUR.stride, turn));
  return new THREE.Vector3(Math.cos(angle) * far, under ? p.y : g.y, Math.sin(angle) * far)
    .applyQuaternion(lampQuat).add(lamp.body.translation());
}

/** Once per substep, after the hands' forces and before the step. */
export function stepPour() {
  var bottle = worldState.oilBottle, lantern = worldState.lantern;
  var prop = bottle.prop, lamp = lantern.prop, hold = holdForProp(prop), tip = prop.tip;
  var ready = !!hold && !pocketHas(prop) && !prop.inWater && !lamp.inWater;
  var dist = Infinity, pull = 0;
  if (ready) {
    var pose = pourPose(lamp);
    pose.middle.y += POUR.lift * (1 - tip.amount);
    pull = drawAt(handOff(prop, lamp.body.translation(), hold, pose.middle));
    // Taken away, or full: over, until there is room for more.
    bottle.filling = pull > 0 && (bottle.filling || lantern.oil < REFILL_BELOW);
    // Let go gently, so it does not knock the lantern on its way back to the hand.
    bottle.drawn = bottle.filling ? 1 : Math.max(0, bottle.drawn - PHYS_DT / POUR.letGoS);
    if (bottle.drawn > 0) drawTo(prop, lamp.body, hold, goRound(prop, lamp, pose.middle), pull * bottle.drawn);
    if (bottle.filling) {
      dist = pose.middle.distanceTo(prop.body.translation());
      tip.neck.copy(pose.neck);
    }
  } else { bottle.filling = false; bottle.drawn = 0; }
  bottle.tipping = pull > DRAW.lean && dist < (bottle.tipping ? POUR.tipFar : POUR.tipNear);
  tip.amount = easeTo(tip.amount, bottle.tipping ? 1 : 0, POUR.tipS, PHYS_DT);
  if (!ready) tip.amount = 0;
  var neckY = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(prop.body)).y;
  // Once begun, the swell may shake it a little further off.
  bottle.pouring = bottle.tipping && dist < (bottle.pouring ? 2 : 1) * POUR.settled && neckY < -0.1;
  bottle.pourFor = bottle.pouring ? bottle.pourFor + PHYS_DT : 0;
  if (!bottle.pouring) return;
  lantern.oil = Math.min(1, lantern.oil + PHYS_DT / FILL_S);
  if (lantern.oil >= 1) bottle.filling = bottle.pouring = false;
}
