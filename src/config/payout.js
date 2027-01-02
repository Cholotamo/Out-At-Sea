/**
 * @module config/payout
 * Paying out (`interaction/payout.js`; docs/rope-design.md): metres, seconds. What it has in common with hauling is in `config/haul.js`.
 */

export var PAY_OUT = {
  slack: 0.08,         // so little short of straight, the arm is out all the same: fingers that lift spread a little, up to 3.5 cm of it. A real spread is 10 cm at least
  nearly: 0.1,         // so near to a straight arm, the free hand reaches for the next piece
  between: 0.56,       // straight from hand to hand, of the 60 cm of rope: taut, both hands would pull at it until it slips
  taut: 0.6,           // hand to hand, and the one that waits gives way to the rope
  there: 0.15, round: 1.5,   // after a turn that arm comes round first, to so near its place or for so many s, and then the free hand takes hold
  step: 0.01,          // how finely the free hand's place on the pocket's way is looked for
  grip: 0.25           // no nearer to the end of a piece than 5 cm
};
