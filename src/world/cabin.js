/**
 * @module world/cabin
 * Deckhouse walls with real porthole openings, and the cabin inside them:
 * lining, sunken floor, ceiling, companionway steps with side boards, and the
 * player's wall blockers. Dimensions live in `config/cabin.js`; the matching
 * prop colliders are created in `physics/world.js`.
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y, LAYER_NO_SHADOW, LAYER_SHADOW_ONLY } from "../config/boat.js";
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
import { addWorldCollider, boxGeo, holedSlab, holedSlabGeo, mergeGeos, part } from "./buildHelpers.js";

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
  return turn(holedSlab(sceneState.boatWorldParts, rect, thick, holes, tile, mat, x, 0, z), sideways);
}
function turn(m, sideways) {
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

/* ================= Portholes =================
   Each is a round brass fitting (a ring on both faces joined by a sleeve that
   hides the square wall cut-out) and clear glass marked only by two pale
   glints. A flat shadow-only mask rounds off the cut-out for the sun. All the
   windows in one call share a single mesh per material. */
var RING_SEGS = 16;
function sleeveGeo(r, depth) {
  // Slightly wider than the rings' inner edge, so it tucks in behind them.
  var geo = new THREE.CylinderGeometry(r + 0.0008, r + 0.0008, depth, RING_SEGS, 1, true).toNonIndexed();
  geo.rotateX(Math.PI / 2);
  var p = geo.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (var i = 0; i < p.count; i += 3) {   // face inward
    a.fromBufferAttribute(p, i + 1); b.fromBufferAttribute(p, i + 2);
    p.setXYZ(i + 1, b.x, b.y, b.z); p.setXYZ(i + 2, a.x, a.y, a.z);
  }
  return geo;
}
function sunMaskGeo(r, half) {   // square plate with a round hole
  var pos = [];
  function ends(i) {
    var c = Math.cos(i * 2 * Math.PI / RING_SEGS), s = Math.sin(i * 2 * Math.PI / RING_SEGS);
    var out = half / Math.max(Math.abs(c), Math.abs(s));
    return [[c * r, s * r, 0], [c * out, s * out, 0]];
  }
  for (var i = 0; i < RING_SEGS; i++) {
    var a = ends(i), b = ends(i + 1);
    [a[0], a[1], b[1], a[0], b[1], b[0]].forEach(function (p) { pos.push(p[0], p[1], p[2]); });
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return geo;
}
/**
 * size: ringR, tube, half (of the square cut-out).
 * places: { matrix (+Z points out through the wall), ringZ (rings at +/- this),
 * maskZ (the wall's shadow plane) }.
 */
export function buildPortholeFittings(parent, places, size, brassMat) {
  var brass = [], glints = [], masks = [];
  var r = size.ringR - size.tube;
  var torus = new THREE.TorusGeometry(size.ringR, size.tube, 6, RING_SEGS);
  var mask = sunMaskGeo(r, size.half + 0.01);
  function at(place, x, y, z, rotZ) {
    return place.matrix.clone().multiply(new THREE.Matrix4().makeRotationZ(rotZ || 0).setPosition(x, y, z));
  }
  places.forEach(function (place) {
    brass.push([torus, at(place, 0, 0, place.ringZ)], [torus, at(place, 0, 0, -place.ringZ)],
      [sleeveGeo(r, place.ringZ * 2), place.matrix]);
    masks.push([mask, at(place, 0, 0, place.maskZ)]);
    [[-0.34, 0.3, 0.62], [-0.08, 0.36, 0.34]].forEach(function (s) {
      glints.push([new THREE.BoxGeometry(r * 0.09, r * s[2], 0.006), at(place, r * s[0], r * s[1], 0, -0.7)]);
    });
  });
  part(parent, mergeGeos(brass), brassMat, 0, 0, 0).layers.set(LAYER_NO_SHADOW);
  part(parent, mergeGeos(glints), sceneState.materials.glintMat, 0, 0, 0).layers.set(LAYER_NO_SHADOW);
  part(parent, mergeGeos(masks), sceneState.materials.glintMat, 0, 0, 0).layers.set(LAYER_SHADOW_ONLY);
}

function buildPortholes() {
  var s = BOAT_SCALE;
  // outer: deckhouse face; inner: lining face; cast: the wall's shadow plane.
  function place(x, z, rotY, outer, inner, cast) {
    return {
      matrix: new THREE.Matrix4().makeRotationY(rotY).setPosition(x, PORTHOLE_Y, z),
      ringZ: (outer - inner) / 2 + 0.01, maskZ: cast - (outer + inner) / 2
    };
  }
  var places = [], midX = (CABIN_WALL_X + CABIN_X) / 2, aftOuter = 2.6 * s;
  PORTHOLES_SIDE_Z.forEach(function (z) {
    [1, -1].forEach(function (sign) {
      places.push(place(sign * midX, z, sign * Math.PI / 2, CABIN_WALL_X, CABIN_X, 1.43 * s));
    });
  });
  PORTHOLES_FORE_X.forEach(function (x) {
    places.push(place(x, (CABIN_WALL_Z_FORE + CABIN_Z_FORE) / 2, Math.PI,
      -CABIN_WALL_Z_FORE, -CABIN_Z_FORE, 1.955 * s));
  });
  PORTHOLES_AFT_X.forEach(function (x) {
    places.push(place(x, (aftOuter + CABIN_Z_AFT) / 2, 0, aftOuter, CABIN_Z_AFT, 2.555 * s));
  });
  buildPortholeFittings(sceneState.boatWorldParts, places,
    { ringR: PORTHOLE_R, tube: PORTHOLE_TUBE, half: PORTHOLE_HALF }, sceneState.materials.brassMat);
  // Unseen panes: the grab ray ignores visibility, so no hand reaches through.
  places.forEach(function (p) {
    part(sceneState.boatWorldParts,
      new THREE.BoxGeometry(PORTHOLE_R * 2, PORTHOLE_R * 2, 0.03).applyMatrix4(p.matrix),
      sceneState.materials.glassMat, 0, 0, 0).visible = false;
  });
}

function buildLining() {
  var half = LINING_THICK / 2;
  // Wainscot below, painted boards above; both share column cuts so the
  // vertex snap cannot open a seam between them.
  function lining(x0, x1, holes, x, z, sideways) {
    [[CABIN_FLOOR_Y, WAINSCOT_TOP_Y, sceneState.materials.wainscotMat],
     [WAINSCOT_TOP_Y, CABIN_CEILING_Y + 0.04, sceneState.materials.cabinWallMat]].forEach(function (band) {
      // The deckhouse wall just outside already casts for the lining.
      var m = part(sceneState.boatWorldParts,
        holedSlabGeo([x0, x1, band[0], band[1]], LINING_THICK, holes, [1.3, 1.3]), band[2], x, 0, z);
      m.layers.set(LAYER_NO_SHADOW);
      turn(m, sideways);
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
  [DOORWAY_X_MIN + 0.031, DOORWAY_X_MAX - 0.031].forEach(function (x) {
    wbox(0.062, DOORWAY_TOP_Y - DECK_WORLD_Y, 0.03, sceneState.materials.cabinTrimMat,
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
