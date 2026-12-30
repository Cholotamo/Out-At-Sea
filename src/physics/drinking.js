/**
 * @module physics/drinking
 * Water at the player's mouth: is a vessel held there, how fast does it run, does it reach the lips, and how much has been drunk.
 * Without a sound. How it comes up and leans is `interaction/heldUp.js`. Settings: `DRINK` in `config/vessels.js`.
 */

import { THREE } from "../lib/three.js";
import { DRINK } from "../config/vessels.js";
import { MUGFUL } from "../config/water.js";
import { heldUpBy, sipLean } from "../interaction/heldUp.js";
import { mouthPos } from "../player/eyes.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";

/** Until it is level again: after a quick look down the mug is still on its way there. */
export function atMouth(v, hold, slant) {
  return !!hold && (sipLean(hold) > 0.05 || v.sips && slant > 0.15 && heldUpBy(hold) > 0.5);
}
/** l/s, by how much more there is in it than it keeps at that lean. */
export function sipFlow(v, keeps) {
  return DRINK.flow[0] + (DRINK.flow[1] - DRINK.flow[0]) * Math.min(1, Math.max(0, v.litres - keeps) / v.shape.litres / DRINK.well);
}
/** Is it at the player's mouth, or does it fall past it, with the head back? */
export function toLips(from) {
  if (player.pitch < DRINK.from) return false;
  var off = new THREE.Vector3().copy(from).sub(mouthPos());
  return off.y > -DRINK.near && off.y < 0.5 && Math.hypot(off.x, off.z) < DRINK.near;
}
/** Counted by the amount, however many mugs it was; water is only water. */
export function drink(litres, liquid) {
  var d = worldState.drinks;
  d.litres += litres;
  if (liquid.strength > 0.1) d.brewed += litres;
  d.finished = Math.floor(d.brewed / MUGFUL + 1e-6);
}
