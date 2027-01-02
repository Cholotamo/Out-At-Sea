/**
 * @module config/handOverHand
 * Hauling and paying out, of anything in pieces with `tuning.hauled` (docs/rope-design.md): metres, seconds, radians. What goes by the length of a
 * piece is reckoned from that, so that another rope needs nothing here.
 */

/** What the two have in common (`interaction/handOverHand.js`, `interaction/ropeInHands.js`). */
export var OVER_HAND = {
  span: 0.6,           // of rope from hand to hand, as near as its pieces allow: so much goes in or out at a time
  ahead: 0.4,          // ahead of the feet, on the whole, that rope has to lie to be still to come; what is overboard is too,
  across: 0.5,         // less far ahead than this much of what it is to the side (63 degrees off), it lies across
  beside: 0.3,         // before anything else unless it is more than so many m behind them
  before: 0.1,         // the same once they have turned round to it: the heap at the feet will do
  walked: 0.5,         // from where they last pulled or pushed, for it to go the other way as well, if the rope there is `lead` further ahead
  lead: 0.4,
  turned: 1.75,        // the player has to turn round for it to go the other way
  reach: 0.3,          // the arm of the figure takes to get there; till then the other hand does not let go
  away: 0.04,          // of a new spread or pinch that is the next pull or push
  rest: 0.25           // without scrolling makes the next scroll a new gesture
};

/** The hand leads, and the rope follows (`physics/handLead.js`). */
export var LEAD = {
  from: 0.6,           // pulled nearer than this the hand goes for the hip, and is there at the usual close stop
  // Along the way in it follows the fingers like what is pocketed (rad/s), no faster than `fast` (m/s), and what it was off that way at
  // first is gone in about `settle` s, longer from more than `far` m.
  follow: 14, fast: 2.5, settle: 0.14, far: 0.35,
  over: 0.1,           // above the rail, as long as that is within `near` m
  near: 0.55,
  pulls: 0.4,          // s after the last of a pull it may still go on
  full: 0.96, there: 0.06,   // so much of the way in, and the hand that near to it, is a full pull
  // How far its joints stand open there tells how hard the rope pulls: from `ease` m the hand goes slower, at `stop` no further; held
  // back like that for `slipAfter` s, or `slip` m open, it slips.
  ease: 0.03, stop: 0.08, slip: 0.16, slipAfter: 1
};

/** Of hauling alone (`interaction/haul.js`). */
export var HAUL = {
  out: 0.9,            // how far out the other hand has it as its pull begins
  nearly: 0.8,         // so much of the way in, the free hand reaches for the next piece
  slack: 0.3           // beyond a hand's reach before what it took is out of it again
};

/** Of paying out alone (`interaction/payout.js`). */
export var PAY_OUT = {
  slack: 0.08,         // so little short of straight, the arm is out all the same: fingers that lift spread a little, up to 3.5 cm of it. A real spread is 10 cm at least
  nearly: 0.1,         // so near to a straight arm, the free hand reaches for the next piece
  slacker: 0.04,       // the hands are this much nearer than the rope between them is long: taut, both would pull at it until it slips
  there: 0.15, round: 1.5,   // after a turn that arm comes round first, to so near its place or for so many s, and then the free hand takes hold
  step: 0.01,          // how finely the free hand's place on the pocket's way is looked for
  grip: 0.05           // no nearer to the end of a piece
};
