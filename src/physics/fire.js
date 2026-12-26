/**
 * @module physics/fire
 * The lantern's oil and flame, and the lighter that lights it. Once per physics
 * step: a lit lantern burns its oil, full, then low, then out; a lighter held near an
 * unlit one opens, strikes and, held there, sets it alight. Drawn by
 * `render/lampLight.js` and `render/lighterFlame.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  LAMP_BURN_S,
  LAMP_CATCH_LOW_S,
  LAMP_EASE_S,
  LAMP_LOW,
  LAMP_LOW_OIL,
  LIGHTING_FILLS
} from "../config/lantern.js";
import {
  LIGHTER,
  LIGHTER_CATCH_S,
  LIGHTER_FAR,
  LIGHTER_LID_S,
  LIGHTER_NEAR,
  LIGHTER_PULL,
  LIGHTER_STRIKE_S
} from "../config/lighter.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { holdForProp, pocketAnimForProp } from "../interaction/handHelpers.js";
import { notifyLighterClick } from "../audio/index.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";

/** Out, from a hand or the sea. The oil stays as it was. */
export function putOut(lantern) { lantern.lit = false; }

function setAlight(lantern) {
  if (LIGHTING_FILLS) lantern.oil = 1;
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
  var want = !lantern.lit ? 0 : low ? LAMP_LOW : 1;
  lantern.glow += (want - lantern.glow) * (1 - Math.exp(-PHYS_DT / LAMP_EASE_S));
  if (Math.abs(want - lantern.glow) < 0.01) lantern.glow = want;
}

function click(lighter, strength) {
  var at = boatWorldToLocalPoint(lighter.prop.body.translation());
  notifyLighterClick(strength, at.x, at.z, at.y);
}

function stepLighter(lighter, lantern) {
  var prop = lighter.prop, body = prop.body, lamp = lantern.prop;
  var inHand = !!holdForProp(prop) && !prop.pocketedSide && !pocketAnimForProp(prop) && !prop.inWater;
  var r = body.rotation(), at = body.translation();
  var wick = new THREE.Vector3(0, LIGHTER.wick, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(new THREE.Vector3(at.x, at.y, at.z));
  var gap = new THREE.Vector3().copy(lamp.body.translation()).sub(wick), dist = gap.length();
  // Open, it stays open beside the lantern it has just lit; a lit one never opens it.
  var wanted = inHand && !lamp.inWater && (lighter.open ? dist < LIGHTER_FAR : dist < LIGHTER_NEAR && !lantern.lit);
  if (wanted !== lighter.open) {
    lighter.open = wanted;
    lighter.openFor = 0;
    lighter.burning = false;
    click(lighter, wanted ? 0.55 : 0.4);
  }
  lighter.lid += ((lighter.open ? 1 : 0) - lighter.lid) * (1 - Math.exp(-PHYS_DT / LIGHTER_LID_S));
  if (!lighter.open) return;
  lighter.openFor += PHYS_DT;
  if (!lighter.burning && lighter.openFor >= LIGHTER_STRIKE_S) {
    lighter.burning = true;
    lighter.heat = 0;
    click(lighter, 0.8);
  }
  if (lantern.lit) lighter.heat = 0;
  else if (lighter.burning && dist < LIGHTER_NEAR) {
    lighter.heat += PHYS_DT;
    if (lighter.heat >= LIGHTER_CATCH_S) { lighter.heat = 0; setAlight(lantern); }
  }
}

/** The lantern feels nothing of it. Held bodies have their forces cleared after each step. */
function pull(lighter, lantern) {
  var prop = lighter.prop, P = LIGHTER_PULL;
  if (lantern.lit || !holdForProp(prop) || pocketAnimForProp(prop) || lantern.prop.inWater) return;
  var gap = new THREE.Vector3().copy(lantern.prop.body.translation()).sub(prop.body.translation());
  var dist = gap.length();
  if (dist <= P.rest || dist >= P.range) return;
  var fade = Math.min(1, (dist - P.rest) / 0.04) * (1 - (dist / P.range) * (dist / P.range));
  prop.body.addForce(gap.multiplyScalar(P.force * fade / dist), true);
}

/** Once per substep, after the hands' forces and before the step. */
export function stepFire() {
  var lantern = worldState.lantern, lighter = worldState.lighter;
  stepLantern(lantern);
  pull(lighter, lantern);
  stepLighter(lighter, lantern);
}
