/**
 * @module config/magnets
 * Special interactions: pairs of matching spots that pull together (see
 * `physics/magnets.js` and docs/special-interactions.md). To add one, list the
 * object, the fixture and spot it fits, how it rests there, and how hard it holds.
 */

export var MAGNETS = [{
  name: "chair wedge",
  // The loose object: its spot (own space, metres from its middle), here the
  // centre of the top rail. Its back (-z) must face the fixture to connect.
  prop: "chair",
  spot: { x: 0, y: 0.465, z: -0.2125 },
  // The fixture: spot in its own space, just under the deck-side door handle,
  // and only while it is this close to shut (radians). Centred on the door: the
  // wide rail still reaches under the lever, and a sideways shove has room to
  // carry it clear before the mast base braces it.
  fixture: "cabin door",
  fixtureSpot: { x: 0.43, y: -0.138, z: 0.088 },
  fixtureMaxAngle: 0.05,
  lean: 0.62,                 // how far the top leans in at rest, radians
  facing: Math.PI / 4,        // connects within this angle of square on
  // Drawing it in, with the hand's help: pull (N) and turn (N·m) that fade to
  // nothing at `range` metres.
  draw: { range: 0.55, force: 80, turn: 60 },
  // Holding it by itself: weaker and shorter, like a real magnet. Out of this
  // range they have parted.
  hold: { range: 0.085, force: 20, turn: 10 },
  // Feet while connected (averaged with the deck's 0.85, so about 0.9; the
  // lean needs roughly 0.65). Enough for the lean to bite harder the harder the
  // door pushes, but not so much that the chair cannot be shoved or dragged away.
  footFriction: 0.95,
  // Much higher while someone works the fixture (holding or throwing it), so
  // repeated tries cannot walk the chair along.
  workedFriction: 2.5,
  // You lean harder into something that grips: friction and force cap (N) of a
  // body shove while connected.
  shove: { mu: 1.0, maxForce: 160 },
  // The handle as something solid over the rail, there only while connected and
  // out of the hand: { centre, half } in the fixture's space.
  stop: { at: { x: 0.69, y: -0.05, z: 0.07 }, half: { x: 0.1, y: 0.0175, z: 0.035 } }
}];
export var MAGNET_CLICK_DIST = 0.05;     // m apart that counts as together
export var MAGNET_CLICK_ANGLE = 0.2;     // rad off the resting pose
export var MAGNET_DAMPING = 40;          // N per m/s
export var MAGNET_HAND_SLACK = 0.3;      // m the hand may drift before it pulls on a connected object
export var MAGNET_RATTLE_OMEGA = 0.06;   // rad/s of fixture shake that sounds
export var MAGNET_RATTLE_GAP_S = 0.16;
