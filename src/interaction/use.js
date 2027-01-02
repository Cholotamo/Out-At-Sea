/**
 * @module interaction/use
 * Use: one tap on a held object (F on a keyboard) sets off its own special
 * function: `use` in its tuning (`registerProp()`), { ready(hold), run(hold) }. `ready` says whether it would
 * do anything now, so a tap on anything else stays an ordinary tap. A rope may be tapped anywhere along it: that is for the hand nearest.
 */

import { holdForProp, holdList, pocketAnimatingHold, sameThing } from "./holds.js";
import { handState } from "../state/hands.js";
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
  var hold = found ? holdForProp(found.pick.prop) || alongIt(found.pick.prop) : null;
  return canUse(hold) ? hold : null;
}
function alongIt(prop) {
  if (!prop.tuning.oneSkin) return null;
  function away(hold) { return Math.abs(prop.whole.indexOf(hold.prop) - prop.whole.indexOf(prop)); }
  return holdList().filter(function (h) { return sameThing(h.prop, prop); }).sort(function (a, b) { return away(a) - away(b); })[0] || null;
}
