/**
 * @module config/magnets
 * Special interactions: pairs of matching spots that pull together (see
 * `physics/magnets.js` and docs/special-interactions.md). To add one, list the
 * object, the fixture and spot it fits, how it rests there, and how hard it holds.
 * A `hook` in place of a fixture is a fixed place on the boat to hang from.
 */

import { LANTERN, LANTERN_HOOK } from "./lantern.js";

export var MAGNETS = [{
  name: "chair wedge",
  // The loose object: its spot (own space, metres from its middle), here the
  // centre of the top rail. Its back (-z) must face the fixture to connect.
  prop: "chair",
  spot: { x: 0, y: 0.465, z: -0.2125 },
  // The fixture: spot in its own space, just under the deck-side door handle,
  // and only while it is this close to shut (radians). Centred on the door,
  // clear of the mast base; the wide rail still reaches under the lever.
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
  // Feet for as long as they are connected (averaged with the deck's 0.85).
  // High on purpose: neither the door nor a shove or a thrown object slides the
  // chair out; it is taken away by hand.
  footFriction: 2.5,
  // The handle as something solid over the rail, there only while connected and
  // out of the hand: { centre, half } in the fixture's space.
  stop: { at: { x: 0.69, y: -0.05, z: 0.07 }, half: { x: 0.1, y: 0.0175, z: 0.035 } }
}, {
  name: "lantern hook",
  prop: "lantern",
  spot: { x: 0, y: LANTERN.handleTop, z: 0 },
  hook: LANTERN_HOOK,
  yaw: 0.5,                   // the handle hangs across the hook, this far round
  // Drawn in only while in the hand. Once on, it hangs from the hook whatever hits
  // it, and comes off when the hand has gone `handSlack` metres from the hook.
  draw: { range: 0.35, force: 26 },
  handSlack: 0.42
}];
export var MAGNET_CLICK_DIST = 0.05;     // m apart that counts as together
export var MAGNET_CLICK_ANGLE = 0.2;     // rad off the resting pose
export var HOOK_CATCH_DIST = 0.03;       // m from handle to hook that hangs it up
export var HOOK_YAW = { spring: 0.03, damp: 0.012 };   // N·m per rad and per rad/s
export var HOOK_SWING_DAMP = 7;          // angular damping while hanging: a swing dies in some seconds
export var MAGNET_DAMPING = 40;          // N per m/s
export var MAGNET_HAND_SLACK = 0.3;      // m the hand may drift before it pulls on a connected object
export var MAGNET_RATTLE_OMEGA = 0.06;   // rad/s of fixture shake that sounds
export var MAGNET_RATTLE_GAP_S = 0.16;
