/**
 * @module interaction/use
 * Use: one tap on a held object (F on a keyboard) sets off its own special
 * function: `use` in its tuning (`registerProp()`), { ready(hold), run(hold) }. `ready` says whether it would
 * do anything now, so a tap on anything else stays an ordinary tap.
 */

import { handState } from "../state/hands.js";
import { holdForProp } from "./handHelpers.js";
import { pocketAnimatingHold } from "./pocket.js";
import { pickAtTap } from "./grab.js";

export function canUse(hold) {
  var use = hold && hold.prop.tuning.use;
  return !!use && handState.hands[hold.handSide] === hold && !pocketAnimatingHold(hold) && use.ready(hold);
}
export function useHeld(hold) {
  if (!canUse(hold)) return false;
  hold.prop.tuning.use.run(hold);
  return true;
}
/** The hold tapped here, if a tap on it does something. */
export function usableAt(ndcX, ndcY) {
  var found = (handState.hands[-1] || handState.hands[1]) && pickAtTap(ndcX, ndcY);
  var hold = found ? holdForProp(found.pick.prop) : null;
  return canUse(hold) ? hold : null;
}
