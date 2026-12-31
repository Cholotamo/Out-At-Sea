/**
 * @module config/rope
 * The rope (`world/rope.js`, `physics/rope.js`; docs/rope-design.md): a row of `segments` jointed end to end, metres and kilograms.
 */

export var ROPE = {
  // Fewer cost less and each folds less finely. For another number: `turn` goes with the cube of a segment's length, `bend.from` with
  // the length, `bend.stiff` against it, and `hand` against its weight.
  length: 6, segments: 10,
  r: 0.024,                 // of the rope as it touches things
  sides: 6, seenR: 0.028,   // of its skin, flat, and a little thicker
  // m to either side of a joint where its skin begins to turn, so that no bend is one hard corner; less where it folds sharply, for the
  // skin never to cut a corner by more than `cuts`: a hand has it by the joint.
  round: 0.15, cuts: 0.03,
  tapR: 0.04,               // and as a ray or a finger finds it
  mass: 6,
  friction: 0.45,
  damp: 0.5, spin: 0.6,     // 1/s, of each segment
  // kg m²: as hard to turn about its own length as end over end, or a rail would set it spinning, as thin as it is, and all that hangs
  // shaking. And nearly twice what it would be end over end, which calms it.
  turn: 0.03,
  // Solver rounds on top of the world's 4, for whatever hangs together with it. With 9 kg on the rope its joints open 12 mm
  // at a hard pull with 8, 23 with 4, and with none it stretches by half a metre.
  rounds: 8,
  ahead: 0.1,               // m: contacts are looked for this far ahead, as it is thinner than a fast step
  // It is held and thrown as anything else is, by one segment, so much harder than for something of that weight alone, as all the rest
  // hangs from it. `load`: how much pulling with all of that slows the walk.
  hand: { force: 6, thrown: 2, load: 1.1 },
  // It folds freely up to `from` rad where two segments meet; past that it pushes back, N m per rad, or it would lie in hairpins.
  bend: { from: 2.2, stiff: 0.04, damp: 0.003 },
  // How much two neighbours rub off each other's turning in a step, against what they weigh. With none it is a row of hinges without
  // friction: once picked up, all of it whirls and whips about and will not stop.
  rub: 1
};
/** Where it lies at first, by its middle: one loose flat spiral on the deck, from the outside in. */
export var ROPE_SPAWN = { x: -2.25, z: 6.525, r0: 0.68, r1: 0.52 };
