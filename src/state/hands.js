/**
 * @module state/hands
 * Dual-hand hold state, active hand selection, hip pockets, pocket scrub/settle
 * animations, and post-release/retrieval timing guards.
 */

/**
 * @typedef {Object} HandState
 * @property {{ "-1": any, "1": any }} hands - Left (-1) and right (1) active hold objects
 * @property {number} activeHand - Currently active hand side (-1 or 1)
 * @property {{ "-1": any, "1": any }} pockets - Pocketed prop per side (-1 or 1)
 * @property {{ "-1": any, "1": any }} pocketAnims - Active pocket scrub/settle animation per side
 * @property {number} pocketScaleLastT - Last timestamp used for residual pocket scale recovery
 * @property {number} pocketRetrieveGuardUntil - Timestamp guard preventing immediate re-pocket
 * @property {number} grabCooldownUntil - Timestamp preventing immediate accidental re-grab
 * @property {any} overHand - Hauling and paying out (`interaction/handOverHand.js`), whichever is going on. `way`: 1 or -1, to which end of the rope the rest of it lies ahead: from
 *   there it is hauled, and to there paid out; 0, to neither, or none in hand. `faced`: the player's yaw when that was settled, null while none is in hand; `stood`: { x, z }, where they last
 *   pulled or pushed, or that was settled. Of the gesture now going on: `turn`, which one it is; `past` (m), how far it has gone on with the hand there already; `wheelAt`, `wheel`: the last scroll, and which one it was.
 *   `began`: { turn, hold }, that gesture, and the hand it was for at first.
 *   `at`: when (ms) the place of a hand that waits was last seen to. `notes`: null but for the pinch recorder, { by, what } for all that was made of a gesture
 * @property {any} knotting - Null but for the knot recorder (`knotRecorder.js`): { hold, why, place, amount, gap }, what tying made of the end in hand in each step since the last frame
 * @property {number} wheelDepthGuardUntil - Timestamp guarding wheel depth after throw
 */

/** @type {HandState} */
export var handState = {
  hands: { "-1": null, "1": null },
  activeHand: 1,
  pockets: { "-1": null, "1": null },
  pocketAnims: { "-1": null, "1": null },
  pocketScaleLastT: 0,
  pocketRetrieveGuardUntil: 0,
  grabCooldownUntil: 0,
  overHand: { way: 0, faced: null, stood: null, turn: null, past: 0, wheelAt: 0, wheel: 0, began: { turn: null, hold: null }, at: 0, notes: null },
  knotting: null,
  wheelDepthGuardUntil: 0
};
