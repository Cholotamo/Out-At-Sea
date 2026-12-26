/**
 * @module config/cabin
 * Cabin and companionway dimensions (boat-local world metres), shared by the
 * cabin geometry, player footing, static colliders and audio muffling, plus the
 * porthole layout shared by the deckhouse walls and the cabin lining.
 */

import { BOAT_SCALE, DECK_WORLD_Y, RADIUS } from "./boat.js";

/* ================= Room =================
   Inner faces of the cabin lining. The deckhouse walls sit just outside. */
export var CABIN_X = 2.04;               // port / starboard, symmetric
export var CABIN_Z_FORE = -2.83;
export var CABIN_Z_AFT = 3.73;
export var CABIN_FLOOR_Y = DECK_WORLD_Y - 0.35;
export var CABIN_CEILING_Y = 3.65;     // 4.7cm under the roof, so the roof never snaps through
export var CABIN_WALL_X = 2.2125;        // deckhouse outer faces
export var CABIN_WALL_Z_FORE = -3.0;
export var CABIN_WALL_Z_AFT = 3.92;

/* ================= Doorway + companionway =================
   Two treads, so three equal drops from the deck to the cabin floor. */
export var DOORWAY_X_MIN = -1.4;
export var DOORWAY_X_MAX = -0.46;
export var DOORWAY_TOP_Y = 3.6;
export var DOOR_SILL = { z0: 3.83, z1: 4.05, h: 0.04 };
export var STEP_TREADS = 2;
export var STEP_DEPTH = 0.28;
export var STEP_RISE = (DECK_WORLD_Y - CABIN_FLOOR_Y) / (STEP_TREADS + 1);
export var STEPS_Z_END = CABIN_Z_AFT - STEP_TREADS * STEP_DEPTH;
export var STEP_BOARD_THICK = 0.05;      // side boards, just outside the doorway width
export var STEP_BOARD_TOP_Y = DECK_WORLD_Y + 0.3;
/* The player's slope runs one body radius past the side boards: that is the
   nearest point where you can leave the companionway sideways, so the slope
   and the cabin floor always meet at the same height. */
export var RAMP_Z_END = STEPS_Z_END - RADIUS;

/* ================= Portholes ================= */
export var PORTHOLE_Y = 1.92 * BOAT_SCALE;
export var PORTHOLE_R = 0.16 * BOAT_SCALE;        // ring centreline
export var PORTHOLE_TUBE = 0.035 * BOAT_SCALE;
export var PORTHOLE_HALF = 0.127 * BOAT_SCALE;    // square wall cut-out; the ring hides its corners
export var PORTHOLES_SIDE_Z = [-1.45, -0.35, 0.65, 1.5].map(function (z) { return z * BOAT_SCALE; });
export var PORTHOLES_FORE_X = [-0.75 * BOAT_SCALE, 0.75 * BOAT_SCALE];
export var PORTHOLES_AFT_X = [0.72 * BOAT_SCALE];

/** The door's own pane, from its hinge. */
export var DOOR_PANE = { x: 0.44, y: 0.43, r: 0.145 };

/** Is a boat-local point in the cabin? Omit y for sources known to be at deck level. */
export function isInsideCabin(x, z, y) {
  if (y != null && y > CABIN_CEILING_Y) return false;   // on the roof
  return Math.abs(x) <= CABIN_X && z >= CABIN_Z_FORE && z <= CABIN_WALL_Z_AFT;
}

/** Level a prop's foot meets in and around the companionway: real treads, not the slope. */
export function stepSurfaceY(x, z) {
  if (Math.abs(x) > CABIN_X || z < CABIN_Z_FORE) return DECK_WORLD_Y;
  var inDoorway = x > DOORWAY_X_MIN && x < DOORWAY_X_MAX;
  if (z >= CABIN_Z_AFT) {
    return DECK_WORLD_Y + (inDoorway && z > DOOR_SILL.z0 && z < DOOR_SILL.z1 ? DOOR_SILL.h : 0);
  }
  if (!inDoorway || z < STEPS_Z_END) return CABIN_FLOOR_Y;
  return DECK_WORLD_Y - Math.ceil((CABIN_Z_AFT - z) / STEP_DEPTH) * STEP_RISE;
}

/** Standing level under the player: deck, smooth companionway slope, or cabin floor. */
export function standingLevelY(x, z) {
  if (Math.abs(x) > CABIN_X || z < CABIN_Z_FORE || z >= CABIN_Z_AFT) return DECK_WORLD_Y;
  if (x < DOORWAY_X_MIN || x > DOORWAY_X_MAX || z <= RAMP_Z_END) return CABIN_FLOOR_Y;
  var t = (z - RAMP_Z_END) / (CABIN_Z_AFT - RAMP_Z_END);
  return CABIN_FLOOR_Y + (DECK_WORLD_Y - CABIN_FLOOR_Y) * t * t * (3 - 2 * t);
}

/* ================= The player on the steps =================
   Each tread is heard and felt, so there the player takes a short step per tread and
   goes a little slower. `STAIR_AHEAD` is how far a landing foot is ahead of the body. */
export var STAIR_SPEED = 1.2;            // m/s at most, going straight up or down
export var STAIR_AHEAD = 0.12;
export var STAIR_BOB_DOWN = 1;           // share of the full head bob: going down lands harder
export var STAIR_BOB_UP = 0.5;

/** Is the player where a step should land on each tread, from the last on deck to the first on the floor? */
export function onStairs(x, z) {
  return x > DOORWAY_X_MIN && x < DOORWAY_X_MAX && z > STEPS_Z_END - STEP_DEPTH && z < CABIN_Z_AFT + STEP_DEPTH;
}
/** How many steps along the stairs the player is; whole when a foot should be landing mid-tread. */
export function stairCount(z, down) {
  var first = CABIN_Z_AFT - STEP_DEPTH / 2;
  return down ? (first + STAIR_AHEAD - z) / STEP_DEPTH : (z - first + STAIR_AHEAD) / STEP_DEPTH;
}
