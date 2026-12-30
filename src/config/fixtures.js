/**
 * @module config/fixtures
 * What is fixed to the boat and moves on a joint, by kind. `defineConstrained(name, kind, …)` (`world/interactables.js`) hangs the row on
 * the item as `item.fixture`; physics and audio ask it, never what the thing is called. A cupboard is one more `"door"`; what
 * moves or sounds like nothing here is one more row. A way in and out of the cabin also says `doorway`, and `pane` if it has a window, itself.
 *
 * - `joint`: "revolute" (radians) or "prismatic" (metres). All speeds and distances below are in those.
 * - `surface`: what it is to whatever hits it, as in config/propSounds.js.
 * - `clears`: does not touch the boat it is set in: "always", or "untilHeld", only until it is first let go of.
 * - `moves`: a voice (config/propSounds.js) for as long as it moves; `voice`: what its name starts with.
 * - `slam`: { clip, label, rate, mul, open: { rate, mul } } against either stop; from..to: speeds of a shut one, `open.from`..`open.to`
 *   of an open one; `near`: this close to the stop. `creaks`: from this strength the boat creaks with it.
 * - `latch`: the click: `seated`, `unseated`: how far open it shuts and lets go; `rate`; `hides`: a slam this fast covers it.
 */

import {
  DRAG_DRAWER_HIGHPASS_HZ, DRAG_DRAWER_MAX_SPEED, DRAG_DRAWER_MIN_SPEED, DRAG_DRAWER_MUL, DRAG_DRAWER_RATE_MUL, DRAG_WOOD_GAIN,
  DRAG_WOOD_RATE_MAX, DRAG_WOOD_RATE_MIN, HINGE_DOOR_GAIN, HINGE_DOOR_MAX_OMEGA, HINGE_DOOR_RATE_MAX, HINGE_DOOR_RATE_MIN,
  HINGE_HATCH_GAIN, HINGE_HATCH_MAX_OMEGA, HINGE_HATCH_RATE_MAX, HINGE_HATCH_RATE_MIN, HINGE_MIN_OMEGA, LATCH_DRAWER_RATE,
  LATCH_DRAWER_SEATED_M, LATCH_DRAWER_UNSEATED_M, LATCH_HARD_DOOR_OMEGA, LATCH_HARD_HATCH_OMEGA, LATCH_HATCH_RATE, LATCH_SEATED_RAD,
  LATCH_UNSEATED_RAD, SLAM_DOOR_CLOSE_MAX_OMEGA, SLAM_DOOR_CLOSE_MIN_OMEGA, SLAM_DRAWER_GAIN_MUL, SLAM_DRAWER_MAX_SPEED,
  SLAM_DRAWER_MIN_SPEED, SLAM_DRAWER_OPEN_GAIN_MUL, SLAM_DRAWER_OPEN_RATE, SLAM_DRAWER_RATE, SLAM_HATCH_CLOSE_MAX_OMEGA,
  SLAM_HATCH_CLOSE_MIN_OMEGA, SLAM_HATCH_CREAK_MIN_STRENGTH, SLAM_HATCH_RATE, SLAM_OPEN_GAIN_MUL, SLAM_OPEN_MAX_OMEGA,
  SLAM_OPEN_MIN_OMEGA, SLAM_OPEN_RATE_MUL, VALVE_GAIN, VALVE_MAX_OMEGA, VALVE_MIN_OMEGA, VALVE_RATE_MAX, VALVE_RATE_MIN
} from "./audio.js";

export var FIXTURES = {
  door: {
    joint: "revolute", surface: "wood",
    moves: { voice: "hinge", label: "door", clip: "hinge", from: HINGE_MIN_OMEGA, to: HINGE_DOOR_MAX_OMEGA, gain: HINGE_DOOR_GAIN, least: 0.18, bend: 0.72,
      rate: [HINGE_DOOR_RATE_MIN, HINGE_DOOR_RATE_MAX] },
    slam: { clip: "doorSlam", label: "door", from: SLAM_DOOR_CLOSE_MIN_OMEGA, to: SLAM_DOOR_CLOSE_MAX_OMEGA, near: 0.045, rate: 1, mul: 1,
      open: { from: SLAM_OPEN_MIN_OMEGA, to: SLAM_OPEN_MAX_OMEGA, near: 0.05, rate: SLAM_OPEN_RATE_MUL, mul: SLAM_OPEN_GAIN_MUL } },
    latch: { seated: LATCH_SEATED_RAD, unseated: LATCH_UNSEATED_RAD, rate: 1, hides: LATCH_HARD_DOOR_OMEGA }
  },
  hatch: {
    joint: "revolute", surface: "metal",
    moves: { voice: "hinge", label: "hatch", clip: "hinge", from: HINGE_MIN_OMEGA, to: HINGE_HATCH_MAX_OMEGA, gain: HINGE_HATCH_GAIN, least: 0.18, bend: 0.72,
      rate: [HINGE_HATCH_RATE_MIN, HINGE_HATCH_RATE_MAX] },
    slam: { clip: "hatchSlam", label: "hatch", from: SLAM_HATCH_CLOSE_MIN_OMEGA, to: SLAM_HATCH_CLOSE_MAX_OMEGA, near: 0.045, rate: SLAM_HATCH_RATE, mul: 1,
      creaks: SLAM_HATCH_CREAK_MIN_STRENGTH,
      open: { from: SLAM_OPEN_MIN_OMEGA, to: SLAM_OPEN_MAX_OMEGA, near: 0.05, rate: SLAM_HATCH_RATE * SLAM_OPEN_RATE_MUL, mul: SLAM_OPEN_GAIN_MUL } },
    latch: { seated: LATCH_SEATED_RAD, unseated: LATCH_UNSEATED_RAD, rate: LATCH_HATCH_RATE, hides: LATCH_HARD_HATCH_OMEGA }
  },
  // Its knock is short and light: the click is heard with it.
  drawer: {
    joint: "prismatic", surface: "wood", clears: "untilHeld",
    moves: { voice: "drag", label: "drawer", clip: "dragWood", from: DRAG_DRAWER_MIN_SPEED, to: DRAG_DRAWER_MAX_SPEED, gain: DRAG_WOOD_GAIN * DRAG_DRAWER_MUL,
      least: 0.16, bend: 0.78, rate: [DRAG_WOOD_RATE_MIN, DRAG_WOOD_RATE_MAX], rateMul: DRAG_DRAWER_RATE_MUL, highpass: DRAG_DRAWER_HIGHPASS_HZ },
    slam: { clip: "crate", label: "drawer", from: SLAM_DRAWER_MIN_SPEED, to: SLAM_DRAWER_MAX_SPEED, near: 0.01, rate: SLAM_DRAWER_RATE, mul: SLAM_DRAWER_GAIN_MUL,
      open: { from: SLAM_DRAWER_MIN_SPEED, to: SLAM_DRAWER_MAX_SPEED, near: 0.01, rate: SLAM_DRAWER_OPEN_RATE, mul: SLAM_DRAWER_OPEN_GAIN_MUL } },
    latch: { seated: LATCH_DRAWER_SEATED_M, unseated: LATCH_DRAWER_UNSEATED_M, rate: LATCH_DRAWER_RATE }
  },
  wheel: {
    joint: "revolute", surface: "metal", clears: "always",
    moves: { voice: "valve", label: "valve", clip: "valve", from: VALVE_MIN_OMEGA, to: VALVE_MAX_OMEGA, gain: VALVE_GAIN, least: 0.25, bend: 0.7,
      rate: [VALVE_RATE_MIN, VALVE_RATE_MAX] }
  },
  // Clicks at either end (`physics/water.js`).
  lever: { joint: "revolute", surface: "metal", clears: "always" }
};
