/**
 * @module config/rope
 * The ropes (`world/rope.js`, `physics/rope.js`; docs/rope-design.md), each a row of `segments` jointed end to end, metres and kilograms. Another one, a fishing line or
 * a lashing, is another row of `ROPES` and no code: `npm run test:ropes` adds one.
 */

var ROPE = {
  name: "rope",             // its segments are "rope 1" and on
  map: "ropeTex", made: "hemp", sound: "rope",
  hauled: true,             // hand over hand, in and out
  ties: true,               // by its ends, to the places of `config/knots.js`
  // Where it lies at first, by its middle: one loose flat spiral on the deck, from the outside in.
  lies: { x: -2.25, z: 6.525, r0: 0.68, r1: 0.52 },
  // Fewer cost less and each folds less finely. For another number: `turn` goes with the cube of a segment's length, `bend.from` with
  // the length, `bend.stiff` against it, and `hand` against its weight.
  length: 6, segments: 10,
  r: 0.024,                 // of the rope as it touches things
  sides: 6, seenR: 0.028,   // of its skin, flat, and a little thicker
  round: 0.15,              // m to either side of a joint where its skin begins to turn, so that no bend is one hard corner
  tapR: 0.04,               // and as a ray or a finger finds it
  mass: 6,
  friction: 0.45,
  damp: 0.3, spin: 0.8,     // 1/s, of each segment
  // kg m²: as hard to turn about its own length as end over end, or a rail would set it spinning, as thin as it is, and all that hangs
  // shaking.
  turn: 0.018,
  // Solver rounds on top of the world's 4, for whatever hangs together with it. With 9 kg on the rope its joints open 12 mm
  // at a hard pull with 8, 23 with 4, and with none it stretches by half a metre.
  rounds: 8,
  ahead: 0.1,               // m: contacts are looked for this far ahead, as it is thinner than a fast step
  // It is held and thrown as anything else is, by one segment, so much harder than for something of that weight alone, as all the rest
  // hangs from it. `load`: how much pulling with all of that slows the walk.
  hand: { force: 6, thrown: 2, load: 1.1 },
  // It folds freely up to `from` rad where two segments meet; past that it pushes back, N m per rad: here only when all but shut.
  bend: { from: 3.1, stiff: 0.02, damp: 0.003 },
  // Two neighbours take so much off each other's turning in a step (`by`, against what they weigh), but with `most` N m at the most. With
  // none, all of it whirls and whips about once picked up; with no end to it, the rope comes down as if through syrup. Its own weight
  // turns a joint with some 1.8.
  rub: { by: 10, most: 0.6 }
};
export var ROPES = [ROPE];
