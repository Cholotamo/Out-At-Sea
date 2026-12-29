/**
 * @module physics/fire
 * The lantern's oil and flame, and the lighter that lights it. Once per physics
 * step: a lit lantern burns its oil, full, then low, then out; a lighter held near an
 * unlit one opens, strikes, is drawn to its fuse and leans in, and only there
 * sets it alight. Filling it is `physics/pour.js`. Drawn by `render/lampLight.js` and
 * `render/lighterFlame.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  DRAW,
  LAMP_BURN_S,
  LAMP_CATCH_LOW_S,
  LAMP_LOW,
  LAMP_LOW_OIL,
  FUSE,
  LANTERN
} from "../config/lantern.js";
import {
  LIGHTER,
  LIGHTER_AT_FUSE,
  LIGHTER_CATCH_S,
  LIGHTER_FAR,
  LIGHTER_LID_S,
  LIGHTER_NEAR,
  LIGHTER_STRIKE_S,
  LIGHTER_TOUCH
} from "../config/lighter.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { pocketHas } from "../interaction/pocket.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { notifyLighterClick } from "../audio/index.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { lookDir } from "../player/eyes.js";
import { handAim, handPlace } from "../interaction/handPlace.js";
import { HAND_SPRING } from "./handPhysics.js";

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
/** The way out from the lantern through one of its fittings, in its own space. */
export function wayOut(fitting) {
  return new THREE.Vector3(Math.cos(fitting.angle), 0, Math.sin(fitting.angle));
}
/** The lighter leaning in at the fuse, its thin side to the lantern: where its middle
    goes and how it is turned. */
function fusePose(lighter, lamp) {
  var prop = lighter.prop, B = LIGHTER_AT_FUSE, lampQuat = quatOf(lamp.body), out = wayOut(FUSE);
  var y = out.clone().multiplyScalar(-Math.sin(B.lean)).setY(Math.cos(B.lean));
  var x = out.clone().multiplyScalar(Math.cos(B.lean)).setY(Math.sin(B.lean));
  // Either thin side will do: the one that leaves the open lid behind the flame, or seen
  // straight on, the one that takes less turning. Settled before it starts to turn.
  if (prop.tip.amount < 0.02) {
    var back = lampQuat.clone().invert(), z = new THREE.Vector3().crossVectors(x, y);
    var toYou = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).applyQuaternion(back);
    var now = new THREE.Vector3(0, 0, 1).applyQuaternion(quatOf(prop.body)).applyQuaternion(back);
    lighter.flip = z.dot(toYou) + 0.4 * z.dot(now) < 0;
  }
  if (lighter.flip) x.negate();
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
  var inHand = !!hold && !pocketHas(prop) && !prop.inWater;
  var pose = inHand && fusePose(lighter, lamp);
  if (pose) tip.quat.copy(pose.quat);
  var dist = pose ? pose.middle.distanceTo(prop.body.translation()) : Infinity;
  var off = pose ? handOff(prop, lamp, hold, pose.middle) : Infinity, pull = drawAt(off);
  // Open, it stays open beside the lantern it has just lit; a lit one never opens it.
  var wanted = inHand && !lamp.inWater && off < (lighter.open ? LIGHTER_FAR : lantern.lit ? 0 : LIGHTER_NEAR);
  if (wanted !== lighter.open) {
    lighter.open = wanted;
    lighter.openFor = 0;
    lighter.burning = false;
    click(lighter, wanted ? 0.55 : 0.4);
  }
  lighter.lid += ((lighter.open ? 1 : 0) - lighter.lid) * (1 - Math.exp(-PHYS_DT / LIGHTER_LID_S));
  var B = LIGHTER_AT_FUSE, drawn = lighter.open && !lantern.lit;
  lighter.leaning = drawn && pull > DRAW.lean;
  tip.amount = inHand ? tip.amount + ((lighter.leaning ? 1 : 0) - tip.amount) * (1 - Math.exp(-PHYS_DT / B.leanS)) : 0;
  lighter.touching = drawn && dist < (lighter.touching ? 2.5 : 1) * LIGHTER_TOUCH && tip.quat.angleTo(quatOf(prop.body)) < B.waitTurn;
  if (!lighter.open) return;
  lighter.openFor += PHYS_DT;
  if (!lighter.burning && lighter.openFor >= LIGHTER_STRIKE_S) {
    lighter.burning = true;
    lighter.heat = 0;
    click(lighter, 0.8);
  }
  if (drawn) drawTo(prop, lamp, hold, pose.middle, pull);
  if (!lighter.touching) lighter.heat = 0;
  else if (lighter.burning) {
    lighter.heat += PHYS_DT;
    if (lighter.heat >= LIGHTER_CATCH_S) { lighter.heat = 0; setAlight(lantern); }
  }
}

/** How far the hand wants a held thing's middle from the lantern or from `place` beside it,
    or anywhere between, in m: looking at either will do. Too near or too far counts less
    than to the side, so that looking away is what parts them. */
export function handOff(prop, lamp, hold, place) {
  var look = lookDir(), goal = middleWith(handAim(hold), prop, hold), to = new THREE.Vector3().copy(lamp.body.translation());
  function flat(v) { return v.addScaledVector(look, (DRAW.deep - 1) * v.dot(look)); }
  var off = flat(goal.sub(place)), across = flat(to.sub(place));
  var along = Math.max(0, Math.min(1, off.dot(across) / (across.lengthSq() || 1)));
  return off.addScaledVector(across, -along).length();
}
/** Where its middle is with the grip at `grip`, which it changes. */
function middleWith(grip, prop, hold) {
  return grip.sub(hold.local.clone().applyQuaternion(quatOf(prop.body)));
}

/** How much of a held thing the lantern has, 0..1, for a hand `off` from its place. It goes
    by where the hand is, not the thing, so it lets go as readily as it takes hold. */
export function drawAt(off) {
  var t = Math.max(0, Math.min(1, (off - DRAW.full) / (DRAW.gone - DRAW.full)));
  return 1 - t * t * (3 - 2 * t);
}

/** Move the hand's own spring over to `place` by `amount`, by way of `via`. No pull of
    its own is added, so nothing snaps. Never pulls the lantern. */
export function drawTo(prop, lamp, hold, via, amount) {
  if (amount <= 0) return;
  var v = prop.body.linvel(), w = lamp.body.linvel(), m = prop.mass * amount;
  prop.body.addForceAtPoint(via.clone().sub(middleWith(handPlace(hold), prop, hold)).multiplyScalar(m * HAND_SPRING)
    .add(new THREE.Vector3(w.x - v.x, w.y - v.y, w.z - v.z).multiplyScalar(m * DRAW.damp)),
    prop.body.translation(), true);
}

/** Once per substep, after the hands' forces and before the step. */
export function stepFire() {
  stepLantern(worldState.lantern);
  stepLighter(worldState.lighter, worldState.lantern);
}
