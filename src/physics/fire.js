/**
 * @module physics/fire
 * What burns, once per physics step: a lit lantern burns its oil, full, then low, then out; the stove burns as its wheel lets it. Lighting them
 * is `physics/lighter.js`, filling the lantern `physics/pour.js`, what the stove heats `physics/heat.js`. Drawn by `render/lampLight.js` and `render/stoveFire.js`.
 */

import { THREE } from "../lib/three.js";
import { tell } from "../state/events.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  LAMP_BURN_S,
  LAMP_CATCH_LOW_S,
  LAMP_LOW,
  LAMP_LOW_OIL
} from "../config/lantern.js";
import {
  FUEL_HIGH,
  FUEL_LOW,
  FUEL_SLACK,
  STOVE_CATCH_LOW_S,
  STOVE_GLOW
} from "../config/stove.js";
import { ON_RING } from "../config/water.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { stepLighter } from "./lighter.js";
import { jointAngle } from "./jointForces.js";

/** Out, from a hand or the sea. The oil stays as it was. */
export function putOut(lantern) {
  lantern.lit = false;
  lantern.glow = 0;
}

export function lightLantern(lantern) {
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

function stepStove(stove) {
  // Each level goes on at its mark and off a little before it, so that it does not flutter there.
  var open = jointAngle(stove.wheel);
  function past(mark, on) { return open > mark - (on ? FUEL_SLACK : 0); }
  stove.fuel = past(FUEL_HIGH, stove.fuel > 1) ? 2 : past(FUEL_LOW, stove.fuel > 0) ? 1 : 0;
  if (!stove.fuel) stove.lit = false;
  if (stove.lit) stove.litFor += PHYS_DT;
  stove.glow = STOVE_GLOW[!stove.lit ? 0 : stove.litFor < STOVE_CATCH_LOW_S ? 1 : stove.fuel];
}

/** With fuel it catches from the lighter; without, nothing. */
export function lightStove(stove) {
  if (!stove.fuel) return;
  stove.lit = true;
  stove.litFor = 0;
  tell("sound", { name: "burner", at: ON_RING });
}

/** The way out from the lantern through one of its fittings, in its own space. */
export function wayOut(fitting) {
  return new THREE.Vector3(Math.cos(fitting.angle), 0, Math.sin(fitting.angle));
}
/** Once per substep, after the hands' forces and before the step. */
export function stepFire() {
  stepLantern(worldState.lantern);
  stepStove(worldState.stove);
  stepLighter(worldState.lighter);
}
