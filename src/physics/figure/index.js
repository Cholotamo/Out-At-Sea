/**
 * @module physics/figure
 * The one way into the figure (active ragdoll) for the rest of the game. Its limbs are ordinary props
 * that belong to one whole; what follows here is only what other props do not have. Each call does nothing
 * for a prop that is not part of it, or when the figure is not aboard (world/figure.js).
 *
 * Files in here use only the ones above them:
 *   body                          looking at it: how it is turned, its weight, the floor below
 *   motion, steps, walk           recordings to follow, feet, orders
 *   state                         what it remembers; limp, standing, back to its start
 *   hits, pain, hands, fall       what blows do to it, what hurts, which hand holds it, going down
 *   nurse, wriggle, rise          holding what hurts, getting free, getting up
 *   arms, joints, blows, balance  its muscles, taking a blow, and what it does each step
 */

import { worldState } from "../../state/world.js";
import { stepBalance } from "./balance.js";
import { takeBlow } from "./blows.js";
import { joinFigure, stepJoints } from "./joints.js";
import { layDown } from "./state.js";

export { newFigure } from "./state.js";
export { orderFigure } from "./walk.js";

/** Joint its limbs together, once their bodies stand in their starting pose. */
export function initFigure() {
  if (worldState.figure) joinFigure(worldState.figure);
}

/** Before each physics step: what it does, and what every joint pulls towards. */
export function stepFigure() {
  var figure = worldState.figure;
  if (!figure) return;
  stepBalance(figure);
  stepJoints(figure);
}

/** `prop` took a blow of so many N·s, from `part` of the loose object `by` or, without one, the boat. */
export function knockFigure(prop, blow, by, part) {
  if (prop.figure) takeBlow(prop, blow, by, part);
}

/** Its limbs are being put back where they started. */
export function resetFigure(prop) {
  if (prop.figure) layDown(prop.figure);
}
