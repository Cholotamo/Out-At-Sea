/**
 * @module world/cabin
 * Deckhouse walls with real porthole openings, and the cabin inside them:
 * lining, sunken floor, ceiling, companionway steps with side boards, and the
 * player's wall blockers. Dimensions live in `config/cabin.js`; the matching
 * prop colliders are created in `physics/world.js`.
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y, LAYER_NO_SHADOW } from "../config/boat.js";
import {
  CABIN_CEILING_Y,
  CABIN_FLOOR_Y,
  CABIN_WALL_X,
  CABIN_WALL_Z_AFT,
  CABIN_WALL_Z_FORE,
  CABIN_X,
  CABIN_Z_AFT,
  CABIN_Z_FORE,
  DOORWAY_TOP_Y,
  DOORWAY_X_MAX,
  DOORWAY_X_MIN,
  PORTHOLE_HALF,
  PORTHOLE_R,
  PORTHOLE_TUBE,
  PORTHOLE_Y,
  PORTHOLES_AFT_X,
  PORTHOLES_FORE_X,
  PORTHOLES_SIDE_Z,
  STEP_BOARD_THICK,
  STEP_BOARD_TOP_Y,
  STEP_DEPTH,
  STEP_RISE,
  STEP_TREADS,
  STEPS_Z_END
} from "../config/cabin.js";
import { sceneState } from "../state/scene.js";
import { flatGeo } from "../render/ps1Material.js";
import { addWorldCollider, boxGeo, holedSlab, part } from "./buildHelpers.js";

var LINING_THICK = 0.036;
var WAINSCOT_TOP_Y = CABIN_FLOOR_Y + 1.0;

function wbox(w, h, d, mat, x, y, z) {
  return part(sceneState.boatWorldParts, boxGeo(w, h, d), mat, x, y, z);
}
function portholeCut(along) {
  return [along - PORTHOLE_HALF, along + PORTHOLE_HALF,
          PORTHOLE_Y - PORTHOLE_HALF, PORTHOLE_Y + PORTHOLE_HALF];
}
// Slabs are modelled facing +Z with `along` on X. Side walls turn a quarter
// about Y, which maps along -> -z, so their cuts are listed at -z.
function wall(rect, thick, holes, mat, tile, x, z, sideways) {
  var m = holedSlab(sceneState.boatWorldParts, rect, thick, holes, tile, mat, x, 0, z);
  if (sideways) m.rotation.y = Math.PI / 2;
  return m;
}

function buildDeckhouseWalls() {
  var s = BOAT_SCALE, mat = sceneState.materials.rustMat;
  var y0 = DECK_Y * s, y1 = 2.5 * s, thick = 0.09 * s;
  // One texture repeat across each wall, as on the original solid panels.
  var sideRect = [-2.6 * s, 2.0 * s, y0, y1];
  var sideTile = [4.6 * s, y1 - y0], endTile = [2.95 * s, y1 - y0];
  var sideCuts = PORTHOLES_SIDE_Z.map(function (z) { return portholeCut(-z); });
  wall(sideRect, thick, sideCuts, mat, sideTile, -1.43 * s, 0, true);
  wall(sideRect, thick, sideCuts, mat, sideTile, 1.43 * s, 0, true);
  var endRect = [-1.475 * s, 1.475 * s, y0, y1];
  wall(endRect, thick, PORTHOLES_FORE_X.map(portholeCut), mat, endTile, 0, -1.955 * s);
  wall(endRect, thick,
    [[DOORWAY_X_MIN, DOORWAY_X_MAX, y0, DOORWAY_TOP_Y]].concat(PORTHOLES_AFT_X.map(portholeCut)),
    mat, endTile, 0, 2.555 * s);
}

// Brass ring on both faces, clear glass marked only by two pale glints, and an
// unseen pane: the grab ray ignores visibility, so no hand reaches through.
function porthole(x, z, rotY, depth) {
  var g = new THREE.Group();
  g.position.set(x, PORTHOLE_Y, z);
  g.rotation.y = rotY;
  sceneState.boatWorldParts.add(g);
  [depth / 2 + 0.01, -depth / 2 - 0.01].forEach(function (off) {
    part(g, flatGeo(new THREE.TorusGeometry(PORTHOLE_R, PORTHOLE_TUBE, 6, 16)),
      sceneState.materials.brassMat, 0, 0, off).layers.set(LAYER_NO_SHADOW);
  });
  var pane = part(g, new THREE.BoxGeometry(PORTHOLE_R * 2, PORTHOLE_R * 2, 0.03),
    sceneState.materials.glassMat, 0, 0, 0);
  pane.visible = false;
  addGlints(g, PORTHOLE_R - PORTHOLE_TUBE, 0);
}
export function addGlints(parent, r, y, x) {
  [[-0.34, 0.3, 0.62], [-0.08, 0.36, 0.34]].forEach(function (s) {
    var glint = part(parent, new THREE.BoxGeometry(r * 0.09, r * s[2], 0.006),
      sceneState.materials.glintMat, (x || 0) + r * s[0], y + r * s[1], 0);
    glint.layers.set(LAYER_NO_SHADOW);
    glint.rotation.z = -0.7;
  });
}

function buildPortholes() {
  var depthSide = CABIN_WALL_X - CABIN_X;
  var midX = (CABIN_WALL_X + CABIN_X) / 2;
  PORTHOLES_SIDE_Z.forEach(function (z) {
    porthole(midX, z, Math.PI / 2, depthSide);
    porthole(-midX, z, -Math.PI / 2, depthSide);
  });
  PORTHOLES_FORE_X.forEach(function (x) {
    porthole(x, (CABIN_WALL_Z_FORE + CABIN_Z_FORE) / 2, Math.PI, CABIN_Z_FORE - CABIN_WALL_Z_FORE);
  });
  var aftOuter = 2.6 * BOAT_SCALE;
  PORTHOLES_AFT_X.forEach(function (x) {
    porthole(x, (aftOuter + CABIN_Z_AFT) / 2, 0, aftOuter - CABIN_Z_AFT);
  });
}

function buildLining() {
  var half = LINING_THICK / 2;
  // Wainscot below, painted boards above; both share column cuts so the
  // vertex snap cannot open a seam between them.
  function lining(x0, x1, holes, x, z, sideways) {
    [[CABIN_FLOOR_Y, WAINSCOT_TOP_Y, sceneState.materials.wainscotMat],
     [WAINSCOT_TOP_Y, CABIN_CEILING_Y + 0.04, sceneState.materials.cabinWallMat]].forEach(function (band) {
      wall([x0, x1, band[0], band[1]], LINING_THICK, holes, band[2], [1.3, 1.3], x, z, sideways);
    });
  }
  var sideCuts = PORTHOLES_SIDE_Z.map(function (z) { return portholeCut(-z); });
  lining(-CABIN_Z_AFT, -CABIN_Z_FORE, sideCuts, -CABIN_X - half, 0, true);
  lining(-CABIN_Z_AFT, -CABIN_Z_FORE, sideCuts, CABIN_X + half, 0, true);
  lining(-CABIN_X - half, CABIN_X + half, PORTHOLES_FORE_X.map(portholeCut), 0, CABIN_Z_FORE - half);
  lining(-CABIN_X - half, CABIN_X + half,
    [[DOORWAY_X_MIN, DOORWAY_X_MAX, DECK_WORLD_Y, DOORWAY_TOP_Y]].concat(PORTHOLES_AFT_X.map(portholeCut)),
    0, CABIN_Z_AFT + half);

  // Door stops: close the hairline gaps either side of the shut door.
  [DOORWAY_X_MIN + 0.022, DOORWAY_X_MAX - 0.022].forEach(function (x) {
    wbox(0.044, DOORWAY_TOP_Y - DECK_WORLD_Y, 0.03, sceneState.materials.cabinTrimMat,
      x, (DOORWAY_TOP_Y + DECK_WORLD_Y) / 2, 3.855);
  });

  // Dado rail over the joint, broken at the companionway.
  var rail = sceneState.materials.cabinTrimMat, ry = WAINSCOT_TOP_Y;
  var zMid = (CABIN_Z_AFT + CABIN_Z_FORE) / 2, zLen = CABIN_Z_AFT - CABIN_Z_FORE;
  [-1, 1].forEach(function (sx) {
    wbox(0.03, 0.06, zLen, rail, sx * (CABIN_X - 0.01), ry, zMid);
    wbox(0.03, 0.09, zLen, rail, sx * (CABIN_X - 0.01), CABIN_FLOOR_Y + 0.045, zMid);
  });
  wbox(CABIN_X * 2, 0.06, 0.03, rail, 0, ry, CABIN_Z_FORE + 0.01);
  wbox(CABIN_X * 2, 0.09, 0.03, rail, 0, CABIN_FLOOR_Y + 0.045, CABIN_Z_FORE + 0.01);
  [[-CABIN_X, DOORWAY_X_MIN], [DOORWAY_X_MAX, CABIN_X]].forEach(function (s) {
    wbox(s[1] - s[0], 0.06, 0.03, rail, (s[0] + s[1]) / 2, ry, CABIN_Z_AFT - 0.01);
  });

  var floor = wbox(CABIN_X * 2 + 0.04, 0.04, zLen + 0.04, sceneState.materials.cabinFloorMat,
    0, CABIN_FLOOR_Y - 0.02, zMid);
  var pos = floor.geometry.attributes.position, uv = floor.geometry.attributes.uv;
  for (var i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.5, -pos.getZ(i) / 1.5);
  wbox(CABIN_X * 2 + 0.04, 0.012, zLen + 0.04, sceneState.materials.creamMat,
    0, CABIN_CEILING_Y + 0.006, zMid);
}

function buildCompanionway() {
  var w = DOORWAY_X_MAX - DOORWAY_X_MIN, cx = (DOORWAY_X_MIN + DOORWAY_X_MAX) / 2;
  var wood = sceneState.materials.cabinStepMat, nosing = sceneState.materials.cabinTrimMat;
  for (var i = 0; i <= STEP_TREADS; i++) {
    var top = DECK_WORLD_Y - i * STEP_RISE;
    var zEdge = CABIN_Z_AFT - i * STEP_DEPTH;
    // Pale nosing on every edge, the deck's included, so each drop reads.
    wbox(w, 0.03, 0.03, nosing, cx, top - 0.0145, zEdge - 0.01);
    if (i === 0) continue;
    var h = top - CABIN_FLOOR_Y;
    wbox(w, h, STEP_DEPTH, wood, cx, CABIN_FLOOR_Y + h / 2, zEdge + STEP_DEPTH / 2);
  }
  var bh = STEP_BOARD_TOP_Y - CABIN_FLOOR_Y, bLen = CABIN_Z_AFT - STEPS_Z_END;
  [DOORWAY_X_MIN - STEP_BOARD_THICK / 2, DOORWAY_X_MAX + STEP_BOARD_THICK / 2].forEach(function (x) {
    wbox(STEP_BOARD_THICK, bh, bLen, sceneState.materials.wainscotMat,
      x, CABIN_FLOOR_Y + bh / 2, STEPS_Z_END + bLen / 2);
    wbox(STEP_BOARD_THICK + 0.03, 0.03, bLen + 0.02, nosing,
      x, STEP_BOARD_TOP_Y, STEPS_Z_END + bLen / 2 - 0.01);
  });
}

function addPlayerBlockers() {
  addWorldCollider(-CABIN_WALL_X, -CABIN_X, CABIN_WALL_Z_FORE, CABIN_WALL_Z_AFT);
  addWorldCollider(CABIN_X, CABIN_WALL_X, CABIN_WALL_Z_FORE, CABIN_WALL_Z_AFT);
  addWorldCollider(-CABIN_WALL_X, CABIN_WALL_X, CABIN_WALL_Z_FORE, CABIN_Z_FORE);
  // The doorway gap itself is guarded by the door's swinging segment blocker.
  addWorldCollider(-CABIN_WALL_X, DOORWAY_X_MIN, CABIN_Z_AFT, CABIN_WALL_Z_AFT);
  addWorldCollider(DOORWAY_X_MAX, CABIN_WALL_X, CABIN_Z_AFT, CABIN_WALL_Z_AFT);
  addWorldCollider(DOORWAY_X_MIN - STEP_BOARD_THICK, DOORWAY_X_MIN, STEPS_Z_END, CABIN_Z_AFT);
  addWorldCollider(DOORWAY_X_MAX, DOORWAY_X_MAX + STEP_BOARD_THICK, STEPS_Z_END, CABIN_Z_AFT);
}

export function buildDeckhouseAndCabin() {
  buildDeckhouseWalls();
  buildLining();
  buildPortholes();
  buildCompanionway();
  addPlayerBlockers();
}
