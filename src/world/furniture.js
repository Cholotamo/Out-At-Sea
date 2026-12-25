/**
 * @module world/furniture
 * Draws the fixed cabin furniture (bunk, galley counter, funnel casing, table,
 * shelf, drawer unit) and adds its walking blockers. Solid boxes come from
 * `config/furniture.js`; `physics/world.js` builds prop colliders from the same
 * list. Everything sharing a material is merged into one mesh. The chair
 * is a loose prop (`world/props.js`).
 */

import { THREE } from "../lib/three.js";
import { CABIN_FLOOR_Y } from "../config/cabin.js";
import {
  BUNK,
  BUNK_BASE_Y,
  CASING,
  COUNTER,
  COUNTER_TOP_Y,
  DRAWERS,
  DRAWERS_TOP_Y,
  FURNITURE_FOOTPRINTS,
  FURNITURE_SOLIDS
} from "../config/furniture.js";
import { sceneState } from "../state/scene.js";
import { addWorldCollider, mergeGeos, part } from "./buildHelpers.js";

export function buildFurniture() {
  var byMat = Object.create(null);
  function add(mat, x0, x1, y0, y1, z0, z1) {
    (byMat[mat] = byMat[mat] || []).push([
      new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0),
      new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    ]);
  }
  // Raised fronts with a brass pull, laid out along z on a face looking along
  // `out` (+1 to starboard, -1 to port).
  function fronts(faceX, out, z0, z1, cols, y0, y1, rows, mat, pullHigh) {
    var gap = 0.035, dz = (z1 - z0 - gap) / cols, dy = (y1 - y0 - gap) / rows;
    function slab(m, depth, ya, yb, za, zb) {
      var far = faceX + out * depth, near = faceX - out * 0.01;
      add(m, Math.min(near, far), Math.max(near, far), ya, yb, za, zb);
    }
    for (var i = 0; i < cols; i++) {
      for (var j = 0; j < rows; j++) {
        var za = z0 + gap + i * dz, zb = za + dz - gap;
        var ya = y0 + gap + j * dy, yb = ya + dy - gap;
        var zc = (za + zb) / 2, yc = pullHigh ? yb - 0.07 : (ya + yb) / 2;
        slab(mat, 0.014, ya, yb, za, zb);
        slab("brassMat", 0.04, yc - 0.014, yc + 0.014, zc - 0.05, zc + 0.05);
      }
    }
  }

  FURNITURE_SOLIDS.forEach(function (s) { add(s.mat, s.x0, s.x1, s.y0, s.y1, s.z0, s.z1); });

  var toe = CABIN_FLOOR_Y + 0.07;
  fronts(BUNK.x0, -1, BUNK.z0, BUNK.z1, 3, toe, BUNK_BASE_Y, 1, "cabinTrimMat", true);
  fronts(COUNTER.x1 - 0.03, 1, COUNTER.z0, COUNTER.z1 - 0.03, 3, toe, COUNTER_TOP_Y - 0.045, 1,
    "cupboardFrontMat", true);
  fronts(DRAWERS.x0 + 0.02, -1, DRAWERS.z0 + 0.02, DRAWERS.z1, 1, toe, DRAWERS_TOP_Y - 0.035, 3,
    "cabinTrimMat", false);

  // Riveted bands round the casing, and an inspection plate facing the room.
  [0.05, 1.12, 2.24].forEach(function (h) {
    var y = CABIN_FLOOR_Y + h, o = 0.014;
    add("casingBandMat", CASING.x0, CASING.x1 + o, y, y + 0.07, CASING.z0 - o, CASING.z1 + o);
  });
  add("casingBandMat", CASING.x1 - 0.01, CASING.x1 + 0.016,
    CABIN_FLOOR_Y + 0.42, CABIN_FLOOR_Y + 0.82, CASING.z0 + 0.25, CASING.z1 - 0.25);
  add("brassMat", CASING.x1, CASING.x1 + 0.04,
    CABIN_FLOOR_Y + 0.56, CABIN_FLOOR_Y + 0.68, CASING.z0 + 0.31, CASING.z0 + 0.34);

  Object.keys(byMat).forEach(function (mat) {
    part(sceneState.boatWorldParts, mergeGeos(byMat[mat]), sceneState.materials[mat], 0, 0, 0);
  });
  FURNITURE_FOOTPRINTS.forEach(function (f) { addWorldCollider(f.x0, f.x1, f.z0, f.z1, true); });
}
