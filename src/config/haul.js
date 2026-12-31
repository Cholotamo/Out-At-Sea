/**
 * @module config/haul
 * Hauling (`interaction/haul.js`; docs/rope-design.md): metres, seconds, newtons.
 */

export var HAUL = {
  from: 0.6,           // pulled nearer than this the hand goes for the hip, and is there at the usual close stop
  out: 0.9,            // how far out the next hand has it, for a full pull of its own
  // Along the way in it follows the fingers like what is pocketed (rad/s), no faster than `fast` (m/s), and what it was off that way at
  // first is gone in about `settle` s, longer from more than `far` m.
  follow: 14, fast: 2.5, settle: 0.14, far: 0.35,
  over: 0.1,           // above the rail, as long as that is within `near` m
  near: 0.55,
  full: 0.96, there: 0.06,   // so much of the way in, and the hand that near to it, is a full pull
  // How far its joints stand open there tells how hard the rope pulls: from `ease` m the hand goes slower, at `stop` no further; held
  // back like that for `slipAfter` s, or `slip` m open, it slips.
  ease: 0.03, stop: 0.08, slip: 0.16, slipAfter: 1,
  reach: 0.3,          // s the arm of the figure takes to the next piece; till then the other hand holds on
  lift: 0.12,          // m it lifts the rope meanwhile, outside the rail
  again: 0.25,         // s for one hand alone to let go and take hold further on
  rest: 0.25           // s without scrolling before a wheel starts the next pull
};
