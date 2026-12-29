/**
 * @module interaction/use
 * Use: one tap on a held object (F on a keyboard) sets off its own special
 * function. An object has one if it is listed here; `ready` says whether it would
 * do anything now, so a tap on anything else stays an ordinary tap.
 */

import { worldState } from "../state/world.js";
import { putOut } from "../physics/fire.js";
import { handState } from "../state/hands.js";
import { holdForProp } from "./handHelpers.js";
import { pocketAnimatingHold } from "./pocket.js";
import { canSit, sitDown } from "../player/sit.js";
import { pickAtTap } from "./grab.js";

var USES = {
  lantern: {
    ready: function () { return worldState.lantern.lit; },
    run: function () { putOut(worldState.lantern); }
  },
  chair: { ready: canSit, run: sitDown }
};

export function canUse(hold) {
  var use = hold && USES[hold.prop.name];
  return !!use && handState.hands[hold.handSide] === hold && !pocketAnimatingHold(hold) && use.ready(hold);
}
export function useHeld(hold) {
  if (!canUse(hold)) return false;
  USES[hold.prop.name].run(hold);
  return true;
}
/** The hold tapped here, if a tap on it does something. */
export function usableAt(ndcX, ndcY) {
  var found = (handState.hands[-1] || handState.hands[1]) && pickAtTap(ndcX, ndcY);
  var hold = found ? holdForProp(found.pick.prop) : null;
  return canUse(hold) ? hold : null;
}
