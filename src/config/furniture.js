/**
 * @module config/furniture
 * Fixed cabin furniture as one list of solid boxes (boat-local world metres),
 * so what is drawn, what props hit and what the player bumps into always agree.
 * Purely visual trim (panels, handles, bands) lives in `world/furniture.js`.
 */

import {
  CABIN_CEILING_Y,
  CABIN_FLOOR_Y,
  CABIN_X,
  CABIN_Z_AFT,
  CABIN_Z_FORE
} from "./cabin.js";

var F = CABIN_FLOOR_Y, W = CABIN_X, FORE = CABIN_Z_FORE, AFT = CABIN_Z_AFT;

/* ================= Footprints (x0, x1, z0, z1) =================
   Also the player's walking blockers. */
export var BUNK = { x0: 1.26, x1: W, z0: FORE, z1: FORE + 2.0 };
export var CASING = { x0: -W + 0.01, x1: -0.84, z0: 0.5, z1: 1.45 };
/** The stove (config/stove.js) stands between the counter and the casing, bolted to a low base. */
export var STOVE_BAY = { x0: -W, x1: -1.44, z0: CASING.z0 - 0.7, z1: CASING.z0 };
export var COUNTER = { x0: -W, x1: -1.49, z0: FORE, z1: STOVE_BAY.z0 };
/** The hole in the counter's top for the sink, and how deep that is. */
export var SINK = { x0: -1.9, x1: -1.585, z0: -1.17, z1: -0.83, deep: 0.15, wall: 0.01 };
export var TABLE = { x0: 0.45, x1: 1.15, z0: -0.15, z1: 0.95 };
export var SHELF = { x0: -W, x1: -1.74, z0: 1.45, z1: 3.1 };
export var DRAWERS = { x0: 1.52, x1: W, z0: AFT - 1.03, z1: AFT };
export var FURNITURE_FOOTPRINTS = [BUNK, COUNTER, STOVE_BAY, CASING, TABLE, SHELF, DRAWERS];

/* ================= Heights ================= */
export var BUNK_BASE_Y = F + 0.60;
export var BUNK_TOP_Y = F + 0.75;        // high enough to reach the wall side
export var COUNTER_TOP_Y = F + 0.85;
export var STOVE_BASE_Y = F + 0.36;
export var TABLE_TOP_Y = F + 0.75;
export var SHELF_LEVELS_Y = [F + 0.12, F + 0.62, F + 1.15];   // clear of the porthole above
export var DRAWERS_TOP_Y = F + 0.90;
export var DRAWER_ROWS = 3;
export var DRAWER_BASE_Y = F + 0.07;
export var DRAWER_RAIL = 0.035;          // thickness of the case round and between them
export var DRAWER_PITCH = (DRAWERS_TOP_Y - DRAWER_RAIL - DRAWER_BASE_Y - DRAWER_RAIL) / DRAWER_ROWS;

/* ================= Fiddles =================
   Low lips that keep things on a surface when the boat rolls. */
export var FIDDLE_H = 0.03;
export var FIDDLE_THICK = 0.025;
var LEEBOARD_H = 0.07, LEEBOARD_THICK = 0.04;

/* ================= Chair (loose prop) =================
   Its own front is local +z. It starts at the door end of the table, facing
   it, with the front of the seat just under the top. */
export var CHAIR = { width: 0.50, depth: 0.48, seatY: 0.46, seatThick: 0.045,
  height: 1.05, leg: 0.055, backThick: 0.04, mass: 6 };
export var CHAIR_SPAWN = { x: 0.8, z: 1.14, yaw: Math.PI };

/* ================= Mug and can (loose props) ================= */
export var MUG = { r: 0.048, h: 0.098, mass: 0.35 };
export var MUG_SPAWN = { x: -1.7, y: COUNTER_TOP_Y + MUG.h / 2, z: -1.42, yaw: 0.9 };
export var CAN = { r: 0.045, h: 0.118, mass: 0.45 };
export var CAN_SPAWN = { x: -1.86, y: SHELF_LEVELS_Y[2] + CAN.h / 2, z: 2.72, yaw: 0.4 };

/* ================= Pillow (loose prop) =================
   Three rigid pieces in a row along local x, hinged (physics/floppy.js). It
   starts across the fore end of the bunk. */
export var PILLOW = { length: 0.54, width: 0.38, thick: 0.18, mass: 0.6,
  piece: 0.17,            // centre to centre
  stiffness: 500, damping: 25, maxBend: 1.7 };
export var PILLOW_SPAWN = { x: 1.67, y: BUNK_TOP_Y + 0.055, z: BUNK.z0 + 0.2 };

/**
 * Every solid box: x0..x1, y0..y1, z0..z1, `mat` (sceneState.materials key)
 * and `surface` (impact material; "bedding" thumps and brushes).
 */
export var FURNITURE_SOLIDS = [];
function solid(x0, x1, y0, y1, z0, z1, mat, surface) {
  FURNITURE_SOLIDS.push({ x0: x0, x1: x1, y0: y0, y1: y1, z0: z0, z1: z1,
    mat: mat, surface: surface || "wood" });
}
// Lips standing on a surface; `sides` picks the open edges by footprint key.
function fiddles(p, y, sides) {
  var t = FIDDLE_THICK, y1 = y + FIDDLE_H;
  sides.forEach(function (side) {
    solid(side === "x1" ? p.x1 - t : p.x0, side === "x0" ? p.x0 + t : p.x1, y - 0.01, y1,
      side === "z1" ? p.z1 - t : p.z0, side === "z0" ? p.z0 + t : p.z1, "cabinTrimMat");
  });
}

// Captain's bunk: solid base, mattress, leeboards on the two open sides.
solid(BUNK.x0, BUNK.x1, F, BUNK_BASE_Y, BUNK.z0, BUNK.z1, "furnitureMat");
solid(BUNK.x0 + LEEBOARD_THICK, BUNK.x1, BUNK_BASE_Y, BUNK_TOP_Y,
  BUNK.z0, BUNK.z1 - LEEBOARD_THICK, "mattressMat", "bedding");
solid(BUNK.x0, BUNK.x0 + LEEBOARD_THICK, BUNK_BASE_Y, BUNK_TOP_Y + LEEBOARD_H,
  BUNK.z0, BUNK.z1, "cabinTrimMat");
solid(BUNK.x0, BUNK.x1, BUNK_BASE_Y, BUNK_TOP_Y + LEEBOARD_H,
  BUNK.z1 - LEEBOARD_THICK, BUNK.z1, "cabinTrimMat");

// Galley counter: painted cupboards under a wooden top.
// Both are cut out for the sink, whose metal lines the hole.
(function () {
  var S = SINK, top = COUNTER_TOP_Y, low = top - S.deep - S.wall, w = S.wall;
  function round(x1, y0, y1, z1, mat) {   // four pieces round the hole
    solid(COUNTER.x0, x1, y0, y1, COUNTER.z0, S.z0, mat);
    solid(COUNTER.x0, x1, y0, y1, S.z1, z1, mat);
    solid(COUNTER.x0, S.x0, y0, y1, S.z0, S.z1, mat);
    solid(S.x1, x1, y0, y1, S.z0, S.z1, mat);
  }
  solid(COUNTER.x0, COUNTER.x1 - 0.03, F, low, COUNTER.z0, COUNTER.z1 - 0.03, "cupboardMat");
  round(COUNTER.x1 - 0.03, low, top - 0.04, COUNTER.z1 - 0.03, "cupboardMat");
  round(COUNTER.x1, top - 0.045, top, COUNTER.z1, "tableTopMat");
  solid(S.x0, S.x1, low, low + w, S.z0, S.z1, "sinkMat", "metal");
  // Its sides come up over the edge a little.
  [[S.x0, S.x0 + w, S.z0, S.z1], [S.x1 - w, S.x1, S.z0, S.z1], [S.x0, S.x1, S.z0, S.z0 + w], [S.x0, S.x1, S.z1 - w, S.z1]]
    .forEach(function (b) { solid(b[0], b[1], low, top + 0.004, b[2], b[3], "sinkSideMat", "metal"); });
})();
fiddles(COUNTER, COUNTER_TOP_Y, ["x1", "z1"]);
// The base under the stove.
solid(STOVE_BAY.x0, COUNTER.x1 - 0.03, F, STOVE_BASE_Y - 0.03, STOVE_BAY.z0, STOVE_BAY.z1, "furnitureMat");
solid(STOVE_BAY.x0, COUNTER.x1, STOVE_BASE_Y - 0.035, STOVE_BASE_Y, STOVE_BAY.z0, STOVE_BAY.z1, "tableTopMat");

// Funnel casing: floor to ceiling round the pipe from the engine below.
solid(CASING.x0, CASING.x1, F, CABIN_CEILING_Y + 0.01, CASING.z0, CASING.z1, "casingMat", "metal");

// Table: one pedestal, so things roll under it and can still be reached.
(function () {
  var cx = (TABLE.x0 + TABLE.x1) / 2, cz = (TABLE.z0 + TABLE.z1) / 2;
  solid(TABLE.x0, TABLE.x1, TABLE_TOP_Y - 0.045, TABLE_TOP_Y, TABLE.z0, TABLE.z1, "tableTopMat");
  solid(cx - 0.06, cx + 0.06, F, TABLE_TOP_Y - 0.04, cz - 0.06, cz + 0.06, "furnitureMat");
  solid(cx - 0.17, cx + 0.17, F, F + 0.05, cz - 0.24, cz + 0.24, "furnitureMat");
  fiddles(TABLE, TABLE_TOP_Y, ["x0", "x1", "z0", "z1"]);
})();

// Open bookcase: two shelves and a top between three uprights.
(function () {
  var top = SHELF_LEVELS_Y[SHELF_LEVELS_Y.length - 1], t = 0.03;
  SHELF_LEVELS_Y.forEach(function (y) {
    solid(SHELF.x0, SHELF.x1, y - t, y, SHELF.z0, SHELF.z1, "tableTopMat");
    fiddles(SHELF, y, y === top ? ["x1", "z1"] : ["x1"]);
  });
  solid(SHELF.x0, SHELF.x1 - 0.01, F, SHELF_LEVELS_Y[0] - 0.02, SHELF.z0, SHELF.z1, "furnitureMat");   // plinth
  [SHELF.z0, (SHELF.z0 + SHELF.z1 - t) / 2, SHELF.z1 - t].forEach(function (z) {
    solid(SHELF.x0, SHELF.x1 - 0.005, F, top - 0.01, z, z + t, "furnitureMat");
  });
})();

// Drawer unit: a hollow case for the drawers (config/drawers.js), with a usable top.
(function () {
  var x0 = DRAWERS.x0 + 0.02, z0 = DRAWERS.z0 + 0.02, z1 = DRAWERS.z1, r = DRAWER_RAIL;
  solid(x0, DRAWERS.x1, F, DRAWER_BASE_Y + 0.001, z0, z1, "furnitureMat");                    // toe
  solid(x0, DRAWERS.x1, DRAWER_BASE_Y, DRAWERS_TOP_Y - 0.03, z0, z0 + r, "furnitureMat");     // sides
  solid(x0, DRAWERS.x1, DRAWER_BASE_Y, DRAWERS_TOP_Y - 0.03, z1 - r, z1, "furnitureMat");
  solid(DRAWERS.x1 - 0.015, DRAWERS.x1, DRAWER_BASE_Y, DRAWERS_TOP_Y - 0.03, z0 + r, z1 - r, "furnitureMat");
  for (var i = 0; i <= DRAWER_ROWS; i++) {   // a board under each drawer, and one over the last
    solid(x0, DRAWERS.x1, DRAWER_BASE_Y + i * DRAWER_PITCH, DRAWER_BASE_Y + i * DRAWER_PITCH + r,
      z0 + r, z1 - r, "furnitureMat");
  }
})();
solid(DRAWERS.x0, DRAWERS.x1, DRAWERS_TOP_Y - 0.035, DRAWERS_TOP_Y, DRAWERS.z0, DRAWERS.z1, "tableTopMat");
fiddles(DRAWERS, DRAWERS_TOP_Y, ["x0", "z0"]);
