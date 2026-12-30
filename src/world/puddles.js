/**
 * @module world/puddles
 * Water lying on the boat where it was spilled (`spillOnto`): each puddle grows ragged from where it landed, stops at an edge or
 * a wall, and dries. It darkens what it lies on, which keeps its own light and shadow. What lands in the sink drains, over the
 * side is gone, and on a loose thing runs on down. Where puddles overlap only one is drawn (stencil), and the colour comes from
 * the place, not the puddle: a blend of all that touch, the same whichever draws it, so there is no seam. What is spilled into a
 * puddle mixes with it by amount, and touching ones slowly even out. Settings: `PUDDLE`, `LIQUIDS` in `config/water.js`.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { COUNTER_TOP_Y, SINK } from "../config/furniture.js";
import { STREAM } from "../config/vessels.js";
import { LIQUIDS, PUDDLE } from "../config/water.js";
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

/** The level it lies on is felt out along each spoke only as far as the water comes, a little every frame; `ends` where it stops. */
function feelOut(p, r) {
  var P = PUDDLE, down = null, up = 0.04;
  for (var i = 0; i < P.spokes; i++) {
    var a = i / P.spokes * Math.PI * 2, to = Math.min(P.far, r * p.shape[i]);
    while (!p.ends[i] && p.reach[i] < to) {
      down = down || new THREE.Vector3(0, -1, 0).applyQuaternion(boatState.quat);
      var d = p.reach[i] + P.step;
      var hit = surface(boatLocalToWorldPoint({ x: p.x + Math.cos(a) * d, y: p.y + up, z: p.z + Math.sin(a) * d }), down, up + 0.02);
      if (!hit || Math.abs(hit.timeOfImpact - up) > 0.006) p.ends[i] = true;
      else p.reach[i] = d;
    }
  }
}

/** The water's own vertices, not the glints', have no colour of their own (alpha 0): theirs is blended here from `uWhere` (x, z, how wide)
    and `uLook` (light added, share hidden) of every puddle it touches. */
function blended(shader) {
  Object.assign(shader.uniforms, this.userData.blend);
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vOn;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOn = position.xz;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vOn;\nuniform int uCount;\nuniform vec3 uWhere[" +
    PUDDLE.most + "];\nuniform vec4 uLook[" + PUDDLE.most + "];")
    .replace("#include <color_fragment>", [
      "if (vColor.a > 0.0) diffuseColor = vColor;",
      "else {",
      "  vec4 sum = vec4(0.0); float all = 0.0;",
      "  for (int i = 0; i < " + PUDDLE.most + "; i++) {",
      "    if (i >= uCount) break;",
      "    vec2 d = (vOn - uWhere[i].xy) / uWhere[i].z;",
      "    float w = exp(-2.0 * dot(d, d)) + 1e-6;",
      "    sum += w * uLook[i]; all += w;",
      "  }",
      "  diffuseColor = sum / all;",
      "}"].join("\n"));
}

function buildMesh() {
  var P = PUDDLE, n = P.spokes, geo = new THREE.BufferGeometry(), index = [], colors = [], i;
  for (i = 0; i <= n; i++) colors.push(0, 0, 0, 0);
  for (i = 0; i < n; i++) index.push(0, 1 + (i + 1) % n, 1 + i);
  // Two slivers of light, each four corners.
  for (i = 0; i < 8; i++) colors.push.apply(colors, P.glint);
  [n + 1, n + 5].forEach(function (o) { index.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((n + 9) * 3), 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(index);
  // The first to be drawn, the highest number, has the pixel: any below it is refused there.
  var number = worldState.puddles.length + 1, looks = [], wheres = [];
  for (i = 0; i < P.most; i++) { wheres.push(new THREE.Vector3(0, 0, 1)); looks.push(new THREE.Vector4()); }
  var material = new THREE.MeshBasicMaterial({
    vertexColors: true, stencilWrite: true, stencilRef: number, stencilFunc: THREE.GreaterEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
  });
  material.userData.blend = { uCount: { value: 0 }, uWhere: { value: wheres }, uLook: { value: looks } };
  material.onBeforeCompile = blended;
  var mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -number / 100;
  mesh.layers.set(LAYER_NO_SHADOW);
  mesh.raycast = function () {};
  mesh.frustumCulled = false;
  sceneState.boatRoot.add(mesh);
  return mesh;
}

/** All there will ever be, hidden until there is water for them. */
export function buildPuddles() {
  while (worldState.puddles.length < PUDDLE.most) worldState.puddles.push({ mesh: buildMesh(), wet: 0, shown: 0 });
}

/** How wide so much water lies. */
function width(litres) { return PUDDLE.r * Math.sqrt(litres / PUDDLE.litres); }

/** How long water takes to fall so far, s. */
export function fallTime(fall) { return (Math.sqrt(STREAM.leaves * STREAM.leaves + 2 * 9.81 * Math.max(0.01, fall)) - STREAM.leaves) / 9.81; }
/** Let `litres` of a liquid, { color, strength }, into a puddle: strength by amount, colour by how much of what colours it there is. */
function mixInto(p, litres, liquid) {
  var had = p.wet * p.strength, comes = litres * liquid.strength;
  if (had + comes > 0) p.color = p.color.map(function (c, i) { return (c * had + liquid.color[i] * comes) / (had + comes); });
  p.wet += litres;
  p.strength = (had + comes) / p.wet;
}

/** `litres` of a liquid, water unless told, fall from a point in the world. A new puddle shows once the first of it is down. */
export function spillOnto(from, litres, liquid) {
  var hit = surface(from, { x: 0, y: -1, z: 0 }, 3), P = PUDDLE, all = worldState.puddles;
  if (!hit || hit.normal.y < 0.9) return;
  var at = boatWorldToLocalPoint({ x: from.x, y: from.y - hit.timeOfImpact, z: from.z });
  if (at.x > SINK.x0 && at.x < SINK.x1 && at.z > SINK.z0 && at.z < SINK.z1 && at.y < COUNTER_TOP_Y + 0.01) return;
  var p = all.find(function (q) {
    return q.wet > 0 && Math.abs(q.y - at.y) < 0.02 && Math.hypot(q.x - at.x, q.z - at.z) < Math.max(P.join, Math.min(P.far, width(q.wet)));
  });
  if (!p) {
    p = all.find(function (q) { return q.wet <= 0; });
    if (!p) p = all.reduce(function (a, b) { return b.wet < a.wet ? b : a; });
    var turn = Math.random() * 7;
    p.x = at.x; p.y = at.y; p.z = at.z; p.wet = p.shown = p.strength = 0; p.color = [0, 0, 0]; p.comes = fallTime(hit.timeOfImpact);
    p.reach = new Array(P.spokes).fill(0);
    p.ends = new Array(P.spokes).fill(false);
    p.shape = p.reach.map(function (_, i) {
      var a = i / P.spokes * Math.PI * 2;
      return 1 + P.ragged * (0.55 * Math.sin(2 * a + turn) + 0.3 * Math.sin(3 * a + 2 * turn) + 0.15 * Math.sin(7 * a + turn));
    });
  }
  mixInto(p, litres, liquid || LIQUIDS.water);
}

/** How far it reaches towards a point beside it. */
function towards(p, q) {
  var i = Math.round(Math.atan2(q.z - p.z, q.x - p.x) / (Math.PI * 2) * PUDDLE.spokes + PUDDLE.spokes) % PUDDLE.spokes;
  return Math.min(width(p.shown) * p.shape[i], p.reach[i]);
}
function touch(p, q) {
  return Math.abs(p.y - q.y) < 0.02 && Math.hypot(p.x - q.x, p.z - q.z) < towards(p, q) + towards(q, p);
}
/** Colour goes from one to the other until both are alike; what there is of it stays the same. */
function evenOut(p, q, dt) {
  var both = p.wet + q.wet, k = 1 - Math.exp(-dt / PUDDLE.even), dyeP = p.wet * p.strength, dyeQ = q.wet * q.strength;
  if (dyeP + dyeQ <= 0) return;
  var share = p.wet / both;
  [0, 1, 2].forEach(function (i) {
    var a = p.color[i] * dyeP, b = q.color[i] * dyeQ, all = a + b;
    p.color[i] = a + (all * share - a) * k;
    q.color[i] = b + (all * (1 - share) - b) * k;
  });
  var nowP = dyeP + ((dyeP + dyeQ) * share - dyeP) * k, nowQ = dyeP + dyeQ - nowP;
  p.color = p.color.map(function (c) { return nowP > 0 ? c / nowP : 0; });
  q.color = q.color.map(function (c) { return nowQ > 0 ? c / nowQ : 0; });
  p.strength = nowP / p.wet;
  q.strength = nowQ / q.wet;
}
/** Every puddle is told of all it is joined to, near or by way of others, in the same order. */
function blend(dt) {
  var P = PUDDLE, seen = worldState.puddles.filter(function (p) { return p.mesh.visible; }), left = seen.slice();
  seen.forEach(function (p, i) { seen.slice(i + 1).forEach(function (q) { if (touch(p, q)) evenOut(p, q, dt); }); });
  while (left.length) {
    var group = [left.shift()];
    for (var i = 0; i < group.length; i++) left = left.filter(function (q) { return !touch(group[i], q) || !group.push(q); });
    group.forEach(function (p) {
      var u = p.mesh.material.userData.blend;
      u.uCount.value = group.length;
      group.forEach(function (q, k) {
        var s = q.strength;
        u.uWhere.value[k].set(q.x, q.z, width(q.shown));
        u.uLook.value[k].set(P.wet[0] + (q.color[0] - P.wet[0]) * s, P.wet[1] + (q.color[1] - P.wet[1]) * s, P.wet[2] + (q.color[2] - P.wet[2]) * s, P.wet[3] + (P.strong - P.wet[3]) * s);
      });
    });
  }
}

/** Once per frame: spreading, drying, and blending. */
export function updatePuddles(dt) {
  var P = PUDDLE;
  worldState.puddles.forEach(function (p) {
    if (!p.wet && !p.mesh.visible) return;
    p.wet = Math.max(0, p.wet - dt / P.dry * Math.max(P.litres, p.wet));
    if (p.comes > 0) { p.comes -= dt; p.mesh.visible = false; return; }
    p.shown += (p.wet - p.shown) * (1 - Math.exp(-dt / P.spread));
    var r = width(p.shown);
    p.mesh.visible = p.wet > 0 && r > 0.012;
    if (!p.mesh.visible) return;
    feelOut(p, r);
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
  blend(dt);
}
