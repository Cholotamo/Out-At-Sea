/**
 * @module world/puddles
 * Water lying on the boat where it was spilled (`spillOnto`): each puddle grows ragged from where it landed, stops at an edge or
 * a wall, and dries. It darkens what it lies on, which keeps its own light and shadow. What lands in the sink drains, over the
 * side is gone, and on a loose thing runs on down. Settings: `PUDDLE` in `config/water.js`.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { COUNTER_TOP_Y, SINK } from "../config/furniture.js";
import { STREAM } from "../config/vessels.js";
import { PUDDLE } from "../config/water.js";
import { boatState } from "../state/boat.js";
import { GROUPS_PROP_RIM, physicsState } from "../state/physics.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";

/** The boat's own surface under a point of the world along `down`: how far, and is it level. */
function surface(from, down, reach) {
  var ray = new globalThis.RAPIER.Ray({ x: from.x, y: from.y, z: from.z }, { x: down.x, y: down.y, z: down.z });
  return physicsState.world.castRayAndGetNormal(ray, reach, true, undefined, GROUPS_PROP_RIM);
}

/** How far out along each spoke the same level goes on. */
function reaches(p) {
  var P = PUDDLE, down = new THREE.Vector3(0, -1, 0).applyQuaternion(boatState.quat), up = 0.04, out = [];
  for (var i = 0; i < P.spokes; i++) {
    var a = i / P.spokes * Math.PI * 2, r = 0, far = P.far;
    for (; r < far; r += P.step) {
      var hit = surface(boatLocalToWorldPoint({ x: p.x + Math.cos(a) * (r + P.step), y: p.y + up, z: p.z + Math.sin(a) * (r + P.step) }), down, up + 0.02);
      if (!hit || Math.abs(hit.timeOfImpact - up) > 0.006) break;
    }
    out.push(r);
  }
  return out;
}

function buildMesh() {
  var P = PUDDLE, n = P.spokes, geo = new THREE.BufferGeometry(), index = [], colors = [], i;
  for (i = 0; i <= n; i++) colors.push.apply(colors, P.wet);
  for (i = 0; i < n; i++) index.push(0, 1 + (i + 1) % n, 1 + i);
  // Two slivers of light, each four corners.
  for (i = 0; i < 8; i++) colors.push.apply(colors, P.glint);
  [n + 1, n + 5].forEach(function (o) { index.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((n + 9) * 3), 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(index);
  var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
  }));
  mesh.layers.set(LAYER_NO_SHADOW);
  mesh.raycast = function () {};
  mesh.frustumCulled = false;
  sceneState.boatRoot.add(mesh);
  return mesh;
}

/** How wide so much water lies. */
function width(litres) { return PUDDLE.r * Math.sqrt(litres / PUDDLE.litres); }

/** How long water takes to fall so far, s. */
export function fallTime(fall) { return (Math.sqrt(STREAM.leaves * STREAM.leaves + 2 * 9.81 * Math.max(0.01, fall)) - STREAM.leaves) / 9.81; }
/** `litres` fall from a point in the world. A new puddle shows once the first of it is down. */
export function spillOnto(from, litres) {
  var hit = surface(from, { x: 0, y: -1, z: 0 }, 3), P = PUDDLE, all = worldState.puddles;
  if (!hit || hit.normal.y < 0.9) return;
  var at = boatWorldToLocalPoint({ x: from.x, y: from.y - hit.timeOfImpact, z: from.z });
  if (at.x > SINK.x0 && at.x < SINK.x1 && at.z > SINK.z0 && at.z < SINK.z1 && at.y < COUNTER_TOP_Y + 0.01) return;
  var p = all.find(function (q) {
    return q.wet > 0 && Math.abs(q.y - at.y) < 0.02 && Math.hypot(q.x - at.x, q.z - at.z) < Math.max(P.join, Math.min(P.far, width(q.wet)));
  });
  if (!p) {
    p = all.find(function (q) { return q.wet <= 0; });
    if (!p && all.length < P.most) all.push(p = { mesh: buildMesh() });
    if (!p) p = all.reduce(function (a, b) { return b.wet < a.wet ? b : a; });
    var turn = Math.random() * 7;
    p.x = at.x; p.y = at.y; p.z = at.z; p.wet = p.shown = 0; p.comes = fallTime(hit.timeOfImpact);
    p.reach = reaches(p);
    p.shape = p.reach.map(function (_, i) {
      var a = i / P.spokes * Math.PI * 2;
      return 1 + P.ragged * (0.55 * Math.sin(2 * a + turn) + 0.3 * Math.sin(3 * a + 2 * turn) + 0.15 * Math.sin(7 * a + turn));
    });
  }
  p.wet += litres;
}

/** Once per frame: spreading, and drying. */
export function updatePuddles(dt) {
  var P = PUDDLE;
  worldState.puddles.forEach(function (p) {
    p.wet = Math.max(0, p.wet - dt / P.dry * Math.max(P.litres, p.wet));
    if (p.comes > 0) { p.comes -= dt; p.mesh.visible = false; return; }
    p.shown += (p.wet - p.shown) * (1 - Math.exp(-dt / P.spread));
    var r = width(p.shown);
    p.mesh.visible = p.wet > 0 && r > 0.012;
    if (!p.mesh.visible) return;
    var pos = p.mesh.geometry.attributes.position, n = P.spokes, y = p.y + P.lift;
    function edge(i, share) { i = (i + n) % n; return Math.min(r * p.shape[i], p.reach[i]) * share; }
    function put(at, i, share) {
      var a = i / n * Math.PI * 2, d = edge(Math.round(i), share);
      pos.setXYZ(at, p.x + Math.cos(a) * d, y, p.z + Math.sin(a) * d);
    }
    pos.setXYZ(0, p.x, y, p.z);
    for (var i = 0; i < n; i++) put(1 + i, i, 1);
    [[3, 0.72, 0.62], [14, 0.5, 0.42]].forEach(function (g, k) {
      var o = n + 1 + k * 4;
      put(o, g[0], g[1]); put(o + 1, g[0] + 2.5, g[1]); put(o + 2, g[0] + 2, g[2]); put(o + 3, g[0] + 0.5, g[2]);
    });
    pos.needsUpdate = true;
  });
}
