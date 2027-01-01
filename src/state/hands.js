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
 * @property {{ way: number, faced: number|null, stood: any, again: any, turn: any, spread: number, wheelAt: number, wheel: number }} haul - Hauling hand over hand, see `interaction/haul.js`
 * @property {any} pay - Paying a rope out hand over hand, see `interaction/payOut.js`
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
  haul: { way: 0, faced: null, stood: null, again: null, turn: null, spread: 0, wheelAt: 0, wheel: 0 },
  pay: { way: 0, faced: 0, stood: null, out: null, made: null, inner: null, since: 0, offered: false, due: null, again: null, turn: null, net: 0, most: 0, least: 0 },
  wheelDepthGuardUntil: 0
};
