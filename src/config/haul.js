/**
 * @module config/haul
 * Hauling (`interaction/haul.js`; docs/rope-design.md): metres, seconds, newtons.
 */

export var HAUL = {
  from: 0.6,           // pulled nearer than this the hand goes for the hip, and is there at the usual close stop
  ahead: 0.4,          // m ahead of the feet, on the whole, that rope has to lie to be still to come; what is overboard is too,
  across: 0.5,         // less far ahead than this much of what it is to the side (63 degrees off), it lies across
  beside: 0.3,         // before anything else unless it is more than so many m behind them
  before: 0.1,         // the same once they have turned round to it: the heap at the feet will do
  walked: 0.5,         // m from where they last pulled, for it to go the other way as well, if the rope there is `lead` m further ahead
  lead: 0.4,
  turned: 1.75,        // rad the player has to turn round for the haul to go the other way
  out: 0.9,            // how far out the other hand has it as its pull begins
  // Along the way in it follows the fingers like what is pocketed (rad/s), no faster than `fast` (m/s), and what it was off that way at
  // first is gone in about `settle` s, longer from more than `far` m.
  follow: 14, fast: 2.5, settle: 0.14, far: 0.35,
  over: 0.1,           // above the rail, as long as that is within `near` m
  near: 0.55,
  full: 0.96, there: 0.06,   // so much of the way in, and the hand that near to it, is a full pull
  // How far its joints stand open there tells how hard the rope pulls: from `ease` m the hand goes slower, at `stop` no further; held
  // back like that for `slipAfter` s, or `slip` m open, it slips.
  ease: 0.03, stop: 0.08, slip: 0.16, slipAfter: 1,
  nearly: 0.8,         // so much of the way in, the free hand reaches for the next piece
  slack: 0.3,          // m beyond a hand's reach before what it took is out of it again
  reach: 0.3,          // s the arm of the figure takes to get there; till then the hand at the hip does not let go
  away: 0.04,          // m of a new spread that is a next pull, and of a push that lets go what the free hand took
  again: 0.25,         // s for one hand alone to let go and take hold further on
  rest: 0.25           // s without scrolling makes the next scroll a new gesture
};

/** Paying out (`interaction/payOut.js`): the same in reverse. What is not here it has from HAUL. */
export var PAY = {
  meant: 0.04,         // m of a gesture that is a push or a pull; less is fingers touching or lifting
  right: 0.78,         // pushed this far is right out
  back: 0.15,          // m pulled in one gesture, a quarter of the stroke, and it is hauling again
  loose: 0.55,         // m more rope between the hands than it is from hand to hip: less, and it pulls the waiting one away from there
  within: 0.85,        // no nearer to the very end of a piece than this much of its half length
  least: 0.1,          // m the rope has to lead ahead, on the whole
  gives: 0.01,         // m per frame a hand gives way with the rope taut between the two
  near: 0.42,          // and the one at the hip no further out than this
  calm: 4, turns: 14,  // m/s and rad/s, the most of any piece meanwhile
  waits: 0.6           // s a push asked for waits until the other hand is there
};
