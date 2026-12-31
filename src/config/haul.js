/**
 * @module config/haul
 * Hauling (`interaction/haul.js`; docs/rope-design.md): metres, seconds, newtons.
 */

export var HAUL = {
  from: 0.6,           // pulled nearer than this the hand goes for the hip, and is there at the usual close stop
  out: 0.9,            // how far out the next hand has it, for a full pull of its own
  over: 0.32, rise: 0.2,   // it passes this high over the rail, and begins to rise that far outside of it
  clear: 0.12,         // hanging outside, it only comes inboard once the hand is about this far above the rail
  // The rope itself this near to its place at the hip is a full pull; or `nearly` there for `wait` s, as a heavy one catches on the rail with
  // each of its joints and comes free once the next hand has it.
  there: 0.15, nearly: 0.42, wait: 0.2,
  again: 0.25,         // s for one hand alone to let go and take hold further on
  rest: 0.25,          // s without scrolling before a wheel starts the next pull
  // A load that hangs back more than `lag` is pulled harder and harder, by `more` N a second for each metre, up to `most` N on top.
  heave: { lag: 0.12, more: 300, most: 110 }
};
