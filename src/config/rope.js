/**
 * @module config/rope
 * The rope (`world/rope.js`, `physics/rope.js`; docs/rope-design.md): a row of `segments` jointed end to end, metres and kilograms.
 */

export var ROPE = {
  // Fewer cost less and each folds less finely. For another number: `turn` goes with the cube of a segment's length, `bend.from` with
  // the length, `bend.stiff` and `thrown` against it.
  length: 6, segments: 20,
  r: 0.024,                 // of the rope as it touches things
  sides: 6, seenR: 0.028,   // of its skin, flat, and a little thicker
  round: 0.06,              // m to either side of a joint where its skin begins to turn, so that no bend is one hard corner
  tapR: 0.04,               // and as a ray or a finger finds it
  mass: 6,
  friction: 0.45,
  damp: 1.2, spin: 1.2,     // 1/s, of each segment
  // kg m²: as hard to turn about its own length as end over end, or a rail would set it spinning, as thin as it is, and all that hangs
  // shaking. And three times what it would be end over end, which calms it.
  turn: 0.00675,
  // Solver rounds on top of the world's 4, for whatever hangs together with it. With 9 kg on the rope its joints open 12 mm
  // at a hard pull with 8, 23 with 4, and with none it stretches by half a metre.
  rounds: 8,
  ahead: 0.1,               // m: contacts are looked for this far ahead, as it is thinner than a fast step
  // The hand on it is a spring to a point that goes where the hand does (N/m, N per m/s), never further ahead than gives `most`, N.
  // A force on the segment itself, as on other things, would shake: it weighs next to nothing beside what hangs from it.
  // That point itself follows as softly as the pillow does: `soft` as its handForceMul, `sag` what is left of its weight.
  hand: { spring: 1500, damp: 180, most: 400, soft: 0.9, sag: 0.55, load: 2.5 },   // `load`: how much pulling with all of that slows the walk
  apart: 0.13,              // m: each of two hands on it keeps so far to its own side
  // It folds freely up to `from` rad where two segments meet; past that it pushes back, N m per rad, or it would lie in hairpins.
  bend: { from: 0.75, stiff: 0.08, damp: 0.003 },
  // How much two neighbours rub off each other's turning in a step, against what they weigh. With none it is a row of hinges without
  // friction: once picked up, all of it whirls and whips about and will not stop.
  rub: 10,
  thrown: 3                 // so many segments to either side fly along with the one thrown, ever less
};
/** Where it lies at first, by its middle: one loose flat spiral on the deck, from the outside in. */
export var ROPE_SPAWN = { x: -2.25, z: 6.525, r0: 0.45, r1: 0.25 };
