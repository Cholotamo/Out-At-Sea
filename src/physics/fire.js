/**
 * @module physics/fire
 * The lantern's oil and flame, and the lighter that lights it. Once per physics
 * step: a lit lantern burns its oil, full, then low, then out; a lighter held near an
 * unlit one opens, strikes and is drawn against its base, and only touching it sets
 * it alight. Filling it is `physics/pour.js`. Drawn by `render/lampLight.js` and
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
  LIGHTER_CATCH_S,
  LIGHTER_FAR,
  LIGHTER_LID_S,
  LIGHTER_NEAR,
  LIGHTER_PULL,
  LIGHTER_STRIKE_S,
  LIGHTER_TOUCH
} from "../config/lighter.js";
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
/** From where the wick is to where it is when the lighter just touches the
    lantern's base, at the nearest point of it: the side, or the underside from below. */
function toBase(prop, lamp) {
  var quat = quatOf(prop.body), lampQuat = quatOf(lamp.body);
  var p = new THREE.Vector3(0, LIGHTER.wick, 0).applyQuaternion(quat)
    .add(prop.body.translation()).sub(lamp.body.translation()).applyQuaternion(lampQuat.clone().invert());
  var r = Math.hypot(p.x, p.z) || 1e-6;
  var reach = p.y < LANTERN.bottom ? Math.min(r, LANTERN.baseR) : LANTERN.baseR;
  var at = new THREE.Vector3(p.x / r * reach,
    Math.max(LANTERN.bottom, Math.min(LANTERN.bottom + LANTERN.baseH, p.y)), p.z / r * reach);
  var inside = r < LANTERN.baseR && p.y >= LANTERN.bottom;
  var out = inside ? new THREE.Vector3(p.x / r, 0, p.z / r) : p.clone().sub(at);
  if (out.lengthSq() < 1e-8) out.set(p.x, 0, p.z);
  out.normalize();
  // As far off as the lighter is thick that way, so it rests against the base, not in it.
  var own = out.clone().applyQuaternion(lampQuat).applyQuaternion(quat.clone().invert());
  var off = Math.abs(own.x) * LIGHTER.t / 2 + Math.abs(own.z) * LIGHTER.w / 2 +
    Math.max(0, -own.y) * LIGHTER.chimney + 0.001;
  return at.addScaledVector(out, off).sub(p).applyQuaternion(lampQuat);
}

function stepLighter(lighter, lantern) {
  var prop = lighter.prop, lamp = lantern.prop;
  var inHand = !!holdForProp(prop) && !prop.pocketedSide && !pocketAnimForProp(prop) && !prop.inWater;
  var gap = toBase(prop, lamp), dist = gap.length();
  // Open, it stays open beside the lantern it has just lit; a lit one never opens it.
  var wanted = inHand && !lamp.inWater && (lighter.open ? dist < LIGHTER_FAR : dist < LIGHTER_NEAR && !lantern.lit);
  if (wanted !== lighter.open) {
    lighter.open = wanted;
    lighter.openFor = 0;
    lighter.burning = false;
    click(lighter, wanted ? 0.55 : 0.4);
  }
  lighter.lid += ((lighter.open ? 1 : 0) - lighter.lid) * (1 - Math.exp(-PHYS_DT / LIGHTER_LID_S));
  lighter.touching = lighter.open && !lantern.lit && dist < LIGHTER_TOUCH;
  if (!lighter.open) return;
  lighter.openFor += PHYS_DT;
  if (!lighter.burning && lighter.openFor >= LIGHTER_STRIKE_S) {
    lighter.burning = true;
    lighter.heat = 0;
    click(lighter, 0.8);
  }
  if (!lantern.lit) drawTo(prop, lamp, gap, dist, LIGHTER_PULL);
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
