/**
 * @module lib/maths
 * Small sums used all over. Settings have none here. A smooth step that is part of a longer product stays written out where it
 * is (`standingLevelY()`, `strideNow()`): in another order it rounds differently.
 */

/** Kept from 0 to 1. */
export function clamp01(t) { return Math.max(0, Math.min(1, t)); }
/** From `a` to `b`, `t` of the way. */
export function lerp(a, b, t) { return a + (b - a) * t; }
/** The same between two pitches or cutoffs, Hz: by steps that sound even. */
export function logLerp(a, b, t) {
  var safeA = Math.max(20, a), safeB = Math.max(20, b);
  return Math.exp(Math.log(safeA) + (Math.log(safeB) - Math.log(safeA)) * t);
}
/** 0 to 1, slow at both ends. */
export function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
/** An angle as the shortest turn, -PI to PI. */
export function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
/** From where it is towards `goal`: `seconds` until about a third of the way is left. */
export function easeTo(now, goal, seconds, dt) { return now + (goal - now) * (1 - Math.exp(-dt / seconds)); }
