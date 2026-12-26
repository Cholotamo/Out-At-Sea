/**
 * @module physics/fire
 * The lantern's oil and flame, and the lighter that lights it. Once per physics
 * step: a lit lantern burns its oil, full, then low, then out; a lighter held near an
 * unlit one opens, strikes, is drawn to its burner and leans in, and only there
 * sets it alight. Filling it is `physics/pour.js`. Drawn by `render/lampLight.js` and
 * `render/lighterFlame.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  LAMP_BURN_S,
  LAMP_CATCH_LOW_S,
  LAMP_LOW,
  LAMP_LOW_OIL,
  LANTERN
} from "../config/lantern.js";
import {
  LIGHTER,
  LIGHTER_AT_BURNER,
  LIGHTER_CATCH_S,
  LIGHTER_FAR,
  LIGHTER_LID_S,
  LIGHTER_NEAR,
  LIGHTER_PULL,
  LIGHTER_STRIKE_S,
  LIGHTER_TOUCH
} from "../config/lighter.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { holdForProp, pocketAnimForProp } from "../interaction/handHelpers.js";
import { notifyLighterClick } from "../audio/index.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";

/** Out, from a hand or the sea. The oil stays as it was. */
export function putOut(lantern) {
  lantern.lit = false;
  lantern.glow = 0;
}

function setAlight(lantern) {
  if (lantern.oil <= 0) return;
  lantern.lit = true;
  lantern.litFor = 0;
}

function stepLantern(lantern) {
  if (lantern.lit) {
    if (runtimeState.started) lantern.oil = Math.max(0, lantern.oil - PHYS_DT / LAMP_BURN_S);
    lantern.litFor += PHYS_DT;
    if (lantern.oil <= 0) putOut(lantern);
  }
  var low = lantern.oil < LAMP_LOW_OIL || lantern.litFor < LAMP_CATCH_LOW_S;
  lantern.glow = !lantern.lit ? 0 : low ? LAMP_LOW : 1;   // steps, never a fade
}

function click(lighter, strength) {
  var at = boatWorldToLocalPoint(lighter.prop.body.translation());
  notifyLighterClick(strength, at.x, at.z, at.y);
}

export function quatOf(body) {
  var r = body.rotation();
  return new THREE.Quaternion(r.x, r.y, r.z, r.w);
}
/** The way out from the lantern, level in its own space, to a thing held near it. It
    comes round to the holding hand's side (`aside`), or it would hide what it does. */
export function besideLantern(prop, lamp, side, aside) {
  var back = quatOf(lamp.body).invert();
  var out = new THREE.Vector3().copy(prop.body.translation()).sub(lamp.body.translation()).applyQuaternion(back).setY(0);
  if (out.lengthSq() < 1e-6) out.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  var right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).applyQuaternion(back).setY(0).normalize();
  return out.normalize().addScaledVector(right, side * aside).normalize();
}
/** The lighter leaning in at the burner, its thin side to the lantern: where its middle
    goes and how it is turned. */
function burnerPose(prop, lamp, side) {
  var B = LIGHTER_AT_BURNER, lampQuat = quatOf(lamp.body), out = besideLantern(prop, lamp, side, B.aside);
  var y = out.clone().multiplyScalar(-Math.sin(B.lean)).setY(Math.cos(B.lean));
  var x = out.clone().multiplyScalar(Math.cos(B.lean)).setY(Math.sin(B.lean));
  // Either thin side will do: the one that leaves the open lid behind the flame.
  var toYou = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).applyQuaternion(lampQuat.clone().invert());
  if (new THREE.Vector3().crossVectors(x, y).dot(toYou) < 0) x.negate();
  var turn = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  var quat = lampQuat.clone().multiply(turn);
  // Not yet turned, it waits a little way out, clear of the rim and the cage.
  var off = Math.min(1, quat.angleTo(quatOf(prop.body)) / B.waitTurn);
  var middle = out.multiplyScalar(B.wickR + B.waitOut * off).setY(LANTERN.bottom + LANTERN.tankH + B.wickUp + B.waitUp * off).addScaledVector(y, -LIGHTER.wick);
  return { middle: middle.applyQuaternion(lampQuat).add(lamp.body.translation()), quat: quat };
}

function stepLighter(lighter, lantern) {
  var prop = lighter.prop, lamp = lantern.prop;
  var hold = holdForProp(prop), tip = prop.tip;
  var inHand = !!hold && !prop.pocketedSide && !pocketAnimForProp(prop) && !prop.inWater;
  var pose = inHand && burnerPose(prop, lamp, hold.handSide);
  if (pose) tip.quat.copy(pose.quat);
  var gap = pose && pose.middle.sub(prop.body.translation()), dist = pose ? gap.length() : Infinity;
  // Open, it stays open beside the lantern it has just lit; a lit one never opens it.
  var wanted = inHand && !lamp.inWater && (lighter.open ? dist < LIGHTER_FAR : dist < LIGHTER_NEAR && !lantern.lit);
  if (wanted !== lighter.open) {
    lighter.open = wanted;
    lighter.openFor = 0;
    lighter.burning = false;
    click(lighter, wanted ? 0.55 : 0.4);
  }
  lighter.lid += ((lighter.open ? 1 : 0) - lighter.lid) * (1 - Math.exp(-PHYS_DT / LIGHTER_LID_S));
  var B = LIGHTER_AT_BURNER, drawn = lighter.open && !lantern.lit;
  lighter.leaning = drawn && dist < LIGHTER_PULL.range;
  tip.amount = inHand ? tip.amount + ((lighter.leaning ? 1 : 0) - tip.amount) * (1 - Math.exp(-PHYS_DT / B.leanS)) : 0;
  lighter.touching = drawn && dist < (lighter.touching ? 2.5 : 1) * LIGHTER_TOUCH && tip.quat.angleTo(quatOf(prop.body)) < B.waitTurn;
  if (!lighter.open) return;
  lighter.openFor += PHYS_DT;
  if (!lighter.burning && lighter.openFor >= LIGHTER_STRIKE_S) {
    lighter.burning = true;
    lighter.heat = 0;
    click(lighter, 0.8);
  }
  if (drawn) drawTo(prop, lamp, gap, dist, LIGHTER_PULL);
  if (!lighter.touching) lighter.heat = 0;
  else if (lighter.burning) {
    lighter.heat += PHYS_DT;
    if (lighter.heat >= LIGHTER_CATCH_S) { lighter.heat = 0; setAlight(lantern); }
  }
}

/** Draw a held thing across `gap` to its place at the lantern, with a pull `P` (force,
    range, damp). The lantern feels nothing of it. Held bodies have their forces cleared
    after each step. */
export function drawTo(prop, lamp, gap, dist, P) {
  if (dist >= P.range) return;
  var v = prop.body.linvel(), w = lamp.body.linvel();
  var fade = 1 - (dist / P.range) * (dist / P.range);
  prop.body.addForceAtPoint(gap.multiplyScalar(P.force * Math.min(1, dist / 0.01) / (dist || 1))
    .add(new THREE.Vector3(w.x - v.x, w.y - v.y, w.z - v.z).multiplyScalar(P.damp))
    .clampLength(0, P.force).multiplyScalar(fade), prop.body.translation(), true);
}

/** Once per substep, after the hands' forces and before the step. */
export function stepFire() {
  stepLantern(worldState.lantern);
  stepLighter(worldState.lighter, worldState.lantern);
}
