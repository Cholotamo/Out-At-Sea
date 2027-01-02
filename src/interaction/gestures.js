/**
 * @module interaction/gestures
 * Which pull or push of the player's this is, for whoever counts one gesture as one: hauling and paying out, and untying.
 */

import { OVER_HAND } from "../config/handOverHand.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";

/** The same thing for as long as the fingers stay down, or the wheel does not rest. */
export function gestureOf(source, now) {
  var row = handState.overHand;
  if (source !== "wheel") return inputState.twoTouch;
  if (now - row.wheelAt > OVER_HAND.rest * 1000) row.wheel++;
  row.wheelAt = now;
  return row.wheel;
}
