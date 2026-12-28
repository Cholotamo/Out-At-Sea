/**
 * @module config/drawers
 * The three drawers of the drawer unit: size, how they slide, and where the
 * notebook starts. The case around them is in `config/furniture.js`. Positions
 * along a drawer's slide are metres out from shut.
 */

import { DRAWERS, DRAWER_BASE_Y, DRAWER_PITCH, DRAWER_RAIL, DRAWER_ROWS } from "./furniture.js";

/** Fronts fill the openings of the case, less a small gap. */
export var DRAWER = {
  width: DRAWERS.z1 - DRAWERS.z0 - 0.02 - 2 * DRAWER_RAIL - 0.006,
  height: DRAWER_PITCH - DRAWER_RAIL - 0.006,
  proud: 0.014,                    // how far the shut front stands out of the case
  front: 0.022,                    // thickness of the front
  wall: 0.012,
  depth: 0.46,                     // of the box behind the front
  side: 0.17, back: 0.195,         // the back is higher, so nothing is flung over it
  mass: 3
};
/** Middle of the front, shut, for row 0 (bottom) to 2 (top). */
export function drawerAt(row) {
  return {
    x: DRAWERS.x0 + 0.02 - DRAWER.proud + DRAWER.front / 2,
    y: DRAWER_BASE_Y + row * DRAWER_PITCH + DRAWER_RAIL + (DRAWER_PITCH - DRAWER_RAIL) / 2,
    z: (DRAWERS.z0 + 0.02 + DRAWERS.z1) / 2
  };
}
export var DRAWER_NAMES = ["bottom drawer", "middle drawer", "top drawer"];
if (DRAWER_NAMES.length !== DRAWER_ROWS) throw new Error("name every drawer");

export var DRAWER_TRAVEL = 0.35;           // about three quarters showing
/* Newtons. Friction holds it still while the swell tips the boat 2 degrees, and
   lets go in rough waves (5 degrees). The latch is stronger than either. */
export var DRAWER_FRICTION = 1.5;
export var DRAWER_LATCH = { angle: 0.02, torque: 9, autoAngle: 0.02 };
export var DRAWER_HAND = { kp: 200, kd: 32, maxForce: 45 };
export var DRAWER_THROW_FORCE = 75;
export var DRAWER_THROW_SPEED = 2.6;       // m/s at which the throwing hand lets go
/* The hand's depth (m), which pinch and scroll change, moves a drawer level, not up
   towards the eye. A shut one is always taken at `shut` and an open one that much
   nearer, so there is room both ways wherever you stand. */
export var DRAWER_DEPTH = { min: 0.4, shut: 1.05, max: 1.3 };

/** Walking against the front: N, N per m/s short of `pace` times your own speed. */
export var DRAWER_PUSH = { force: 70, gain: 60, pace: 0.85, margin: 0.04, minIntent: 0.04 };
/** Share of its motion a loose thing keeps each step inside a shut drawer: it soon lies still. */
export var DRAWER_SHUT_KEEP = 0.75;
export var DRAWER_SHUT_WAIT_S = 0.6;       // first a slam tumbles it about

/* ================= Notebook (loose prop) =================
   A closed pocket book, lying flat, its cover up: x tall (+x is the top), y thick, z across. */
export var NOTEBOOK = { w: 0.14, h: 0.022, d: 0.2, mass: 0.28 };
/** In the middle drawer, from the middle of its floor. */
export var NOTEBOOK_SPAWN = { drawer: "middle drawer", x: -0.06, z: 0.12, yaw: 1.75 + Math.PI / 2 };
