/**
 * @module render/vesselWater
 * What is seen of the water in and between vessels (`physics/vessels.js`): in each, a surface that stays level however it leans, its
 * edge where it meets the wall; and the streams with their splash, the tap's too. No shadows, and nothing to tap on.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { STREAM } from "../config/vessels.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { depthOf, tint } from "../physics/liquids.js";
import { levelIn } from "../physics/vessels.js";
import { fallTime } from "../world/puddles.js";
import { mergeGeos } from "../world/buildHelpers.js";
import { psxMaterial } from "./ps1Material.js";

function rgb(hex) { return [(hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; }
var STREAM_LOOK = [rgb(0xb4d2d6), rgb(0x2a4248)], SURFACE_LOOK = [rgb(0x54767c), rgb(0x0c181a)];
/** Of the mug in the bucket in the sea, from the inside out; the sea itself: `world/hull.js`. */
var ORDER = { mouth: 1, water: 2, wideMouth: 3 };
var SPOKES = 14, SIDES = 6, drawn = new Map(), up = new THREE.Vector3();
export function unseen(m) { m.layers.set(LAYER_NO_SHADOW); m.raycast = function () {}; m.visible = false; return m; }

/** The rings of a stream, joined into a thread; and the drops where it lands. */
export function buildStream(r) {
  var water = psxMaterial({ color: 0xb4d2d6, emissive: 0x2a4248 }), drops = [], i, k;
  for (i = 0; i < 7; i++) {
    var a = i * 2.4, d = 0.012 + 0.026 * ((i * 0.37) % 1);
    drops.push([new THREE.TetrahedronGeometry(0.0045), new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 0.004 + 0.02 * ((i * 0.61) % 1), Math.sin(a) * d)]);
  }
  var geo = new THREE.BufferGeometry(), normals = [], index = [];
  for (k = 0; k <= STREAM.rings; k++) for (i = 0; i < SIDES; i++) {
    normals.push(Math.cos(i / SIDES * Math.PI * 2), 0, Math.sin(i / SIDES * Math.PI * 2));
    if (k === STREAM.rings) continue;
    var at = k * SIDES + i, next = k * SIDES + (i + 1) % SIDES;
    index.push(at, next, at + SIDES, next, next + SIDES, at + SIDES);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(normals.length), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(index);
  var stream = { r: r, water: water, left: [], floor: 0, splash: false, thread: unseen(new THREE.Mesh(geo, water)), drops: unseen(new THREE.Mesh(mergeGeos(drops), water)) };
  stream.thread.frustumCulled = false;
  sceneState.scene.add(stream.thread, stream.drops);
  return stream;
}
/** Gives a material the colour of what is in a vessel; `of`: that of plain water, [its own, what it shines with]. */
function dye(material, of, v) {
  var u = material.uniforms;
  tint(u.uColor.value, of[0], v);
  u.uEmissive.value.setRGB(of[1][0], of[1][1], of[1][2]).multiplyScalar(1 - 0.8 * depthOf(v.strength));
}
export function dyeStream(stream, v) { if (v.litres > 0) dye(stream.water, STREAM_LOOK, v); }   // empty, the last of it is still falling
/** Water that has left falls on its own: each ring is what left the mouth so long ago, from where the mouth was then. So a stream
    has a front and an end that both come down, however short it runs. `left`: the last second or so of the mouth, newest last. */
export function showStream(stream, on, mouth, fall, splash) {
  var now = runtimeState.elapsed, left = stream.left, last = left[left.length - 1];
  if (last && now < last.t) left.length = 0;   // a new game
  if (on) { stream.floor = mouth.y - fall; stream.splash = splash; }
  if (on || left.length) left.push({ t: now, on: on, x: mouth.x, y: mouth.y, z: mouth.z });
  while (left.length && now - left[0].t > STREAM.keepS) left.shift();
  var any = left.some(function (m) { return m.on; });
  stream.thread.visible = any;
  stream.drops.visible = false;
  if (!any) { left.length = 0; return; }

  var t = runtimeState.reducedMotion ? 0 : now, pos = stream.thread.geometry.attributes.position, n = STREAM.rings, m = left.length - 1, landed = null;
  var top = left.reduce(function (y, p) { return p.on ? Math.max(y, p.y) : y; }, -Infinity);
  var whole = fallTime(top - stream.floor);
  var runs = 0, rings = [], k, i;
  for (k = 0; k <= n; k++) {
    var ago = whole * k / n, from = landed;
    if (!from) {
      while (m > 0 && left[m].t > now - ago + 1e-6) m--;
      var p = left[m], y = p.y - STREAM.leaves * ago - 4.905 * ago * ago, there = p.on && p.t <= now - ago + STREAM.gapS;
      from = { x: p.x, y: Math.max(y, stream.floor), z: p.z, r: there ? stream.r * (1 - 0.3 * k / n) : 0 };
      if (there) runs++;
      if (y <= stream.floor + 0.002) {
        landed = { x: p.x, y: stream.floor, z: p.z, r: 0 };
        if (there && stream.splash) {
          var d = stream.drops, tick = Math.floor(t * 14);   // hard steps, like the fire
          d.visible = true;
          d.position.set(p.x, stream.floor, p.z);
          d.rotation.y = tick * 1.9;
          d.scale.setScalar(0.7 + 0.7 * ((tick * 0.37) % 1));
        }
      }
    }
    // The lip has jumped to another side: two streams, with nothing between them.
    var above = rings[k - 1], aside = above ? Math.hypot(from.x - above.x, from.z - above.z) : 0;
    if (aside > 0.03 && aside > above.y - from.y) above.r = from.r = 0;
    rings.push(from);
  }
  for (k = 0; k <= n; k++) {
    from = rings[k];
    for (i = 0; i < SIDES; i++) {
      var a = i / SIDES * Math.PI * 2, r = from.r;
      pos.setXYZ(k * SIDES + i, from.x + Math.cos(a) * r * (1 + 0.12 * Math.sin(t * 23)), from.y, from.z + Math.sin(a) * r * (1 + 0.12 * Math.sin(t * 19 + 1)));
    }
  }
  pos.needsUpdate = true;
  stream.thread.visible = runs > 0;
}

function buildSurface(group) {
  var n = SPOKES, geo = new THREE.BufferGeometry(), index = [];
  for (var i = 0; i < n; i++) index.push(0, 1 + (i + 1) % n, 1 + i);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 3), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 3), 3));
  geo.setIndex(index);
  var mesh = unseen(new THREE.Mesh(geo, psxMaterial({ color: 0x54767c, emissive: 0x0c181a })));
  mesh.frustumCulled = false;
  mesh.renderOrder = ORDER.water;
  group.add(mesh);
  return mesh;
}
/** Afloat, its inside lies lower than the water round it, which would be seen in there. This disc across its mouth is drawn after what is in
    it and before that water, and leaves no colour, only that nothing behind it is drawn any more. */
function buildMouth(group, s, wide) {
  var material = psxMaterial({ color: 0 });
  material.colorWrite = false;
  var mesh = unseen(new THREE.Mesh(new THREE.CircleGeometry(s.r1, SPOKES).rotateX(-Math.PI / 2).translate(0, s.rim - 0.002, 0), material));
  mesh.renderOrder = wide ? ORDER.wideMouth : ORDER.mouth;
  group.add(mesh);
  return mesh;
}
function showSurface(v, mesh) {
  up.set(0, 1, 0).applyQuaternion(v.prop.group.quaternion.clone().invert());   // the world's up, as the vessel has it
  mesh.visible = v.litres > 0 && up.y > 0.35;
  if (!mesh.visible) return;
  dye(mesh.material, SURFACE_LOOK, v);
  var s = v.shape, level = levelIn(v), widens = (s.r1 - s.r0) / (s.rim - s.floor);
  var pos = mesh.geometry.attributes.position, normal = mesh.geometry.attributes.normal;
  pos.setXYZ(0, 0, level, 0);
  normal.setXYZ(0, up.x, up.y, up.z);
  for (var i = 0; i < SPOKES; i++) {
    var a = i / SPOKES * Math.PI * 2, slope = Math.cos(a) * up.x + Math.sin(a) * up.z;
    var y = (level * up.y - slope * (s.r0 - widens * s.floor)) / (up.y + widens * slope);
    y = Math.max(s.floor, Math.min(s.rim, y));
    var r = (s.r0 + widens * (y - s.floor)) * 0.985;
    pos.setXYZ(1 + i, Math.cos(a) * r, y, Math.sin(a) * r);
    normal.setXYZ(1 + i, up.x, up.y, up.z);
  }
  pos.needsUpdate = normal.needsUpdate = true;
}

/** The water on its way from the hole down the outside, to where it falls: a thread half sunk in the wall. */
function buildRun(group, r) {
  var stream = buildStream(r), mesh = stream.thread;   // the same rings, laid otherwise
  sceneState.scene.remove(stream.thread, stream.drops);
  group.add(mesh);
  return mesh;
}
function showRun(v, mesh) {
  mesh.visible = v.spilling && v.runs.length > 0;
  if (!mesh.visible) return;
  if (v.litres > 0) dye(mesh.material, STREAM_LOOK, v);
  // In the vessel's own space, y is its up.
  var out = v.rim.clone().applyQuaternion(v.prop.group.quaternion.clone().invert()).setY(0).normalize(), pos = mesh.geometry.attributes.position;
  var line = [[v.shape.r1 - 0.012, v.shape.rim - 0.004]].concat(v.runs), last = line.length - 1, r = v.shape.stream;
  for (var k = 0; k <= STREAM.rings; k++) {
    var p = line[Math.min(k, last)], a = line[Math.max(0, Math.min(k, last) - 1)], b = line[Math.min(last, k + 1)];
    var along = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = -(b[1] - a[1]) / along, ny = (b[0] - a[0]) / along;   // out of the wall
    for (var i = 0; i < SIDES; i++) {
      var c = Math.cos(i / SIDES * Math.PI * 2) * r * 0.7, s = Math.sin(i / SIDES * Math.PI * 2) * r * 1.2;
      var d = p[0] + nr * c;
      pos.setXYZ(k * SIDES + i, out.x * d - out.z * s, p[1] + ny * c, out.z * d + out.x * s);
    }
  }
  pos.needsUpdate = true;
}

export function streamOf(v) { return drawn.get(v).stream; }
/** After everything has been placed for this frame. */
export function updateVessels() {
  worldState.vessels.forEach(function (v) {
    var d = drawn.get(v);
    if (!d) drawn.set(v, d = { surface: buildSurface(v.prop.group), mouth: buildMouth(v.prop.group, v.shape, v.shape.r0 > 0.1), stream: buildStream(v.shape.stream), run: v.shape.outline && buildRun(v.prop.group, v.shape.stream) });
    showSurface(v, d.surface);
    d.mouth.visible = !!(v.prop.inWater || v.prop.afloatIn) && !v.shut;
    if (d.run) showRun(v, d.run);
    dyeStream(d.stream, v);
    showStream(d.stream, v.spilling && !v.drunk && v.prop.group.visible, v.rim.clone().add(v.prop.group.position), v.spillFall, !v.spillTo);
  });
}
