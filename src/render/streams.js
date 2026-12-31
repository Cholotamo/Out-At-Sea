/**
 * @module render/streams
 * What is seen of falling water, one row of `worldState.streams` (`physics/streams.js`) each: a thread of rings, and drops where it
 * lands on something. No shadows, and nothing to tap on.
 */

import { THREE } from "../lib/three.js";
import { STREAM } from "../config/vessels.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { depthOf, fallTime, tint } from "../physics/liquids.js";
import { mergeGeos, unseen } from "../world/buildHelpers.js";
import { psxMaterial } from "./ps1Material.js";

/** A colour as `dye()` takes it. */
export function rgb(hex) { return [(hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; }
var STREAM_LOOK = [rgb(0xb4d2d6), rgb(0x2a4248)], drawn = new Map();
/** How many corners a ring of a thread has. */
export var SIDES = 6;

/** Rings joined into a thread, for whoever places them. */
export function buildThread() {
  var geo = new THREE.BufferGeometry(), normals = [], index = [], i, k;
  for (k = 0; k <= STREAM.rings; k++) for (i = 0; i < SIDES; i++) {
    normals.push(Math.cos(i / SIDES * Math.PI * 2), 0, Math.sin(i / SIDES * Math.PI * 2));
    if (k === STREAM.rings) continue;
    var at = k * SIDES + i, next = k * SIDES + (i + 1) % SIDES;
    index.push(at, next, at + SIDES, next, next + SIDES, at + SIDES);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(normals.length), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(index);
  var mesh = unseen(new THREE.Mesh(geo, psxMaterial({ color: 0xb4d2d6, emissive: 0x2a4248 })));
  mesh.frustumCulled = false;
  return mesh;
}
/** The thread of a stream, and the drops where it lands. */
function build(r) {
  var thread = buildThread(), drops = [];
  for (var i = 0; i < 7; i++) {
    var a = i * 2.4, d = 0.012 + 0.026 * ((i * 0.37) % 1);
    drops.push([new THREE.TetrahedronGeometry(0.0045), new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 0.004 + 0.02 * ((i * 0.61) % 1), Math.sin(a) * d)]);
  }
  var stream = { r: r, left: [], floor: 0, splash: false, thread: thread, drops: unseen(new THREE.Mesh(mergeGeos(drops), thread.material)) };
  sceneState.scene.add(stream.thread, stream.drops);
  return stream;
}
/** Gives a material the colour of what is in a vessel; `of`: that of plain water, [its own, what it shines with]. */
export function dye(material, of, v) {
  var u = material.uniforms;
  tint(u.uColor.value, of[0], v);
  u.uEmissive.value.setRGB(of[1][0], of[1][1], of[1][2]).multiplyScalar(1 - 0.8 * depthOf(v.strength));
}
/** The same of running water. Empty, the last of it is still falling. */
export function dyeRunning(material, v) { if (v.litres > 0) dye(material, STREAM_LOOK, v); }
/** Water that has left falls on its own: each ring is what left the mouth so long ago, from where the mouth was then. So a stream
    has a front and an end that both come down, however short it runs. `left`: the last second or so of the mouth, newest last. */
function show(stream, on, mouth, fall, splash) {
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

/** As drawn: { thread, drops … }. */
export function drawnStream(row) { return drawn.get(row); }
/** After everything has been placed for this frame. */
export function updateStreams() {
  worldState.streams.forEach(function (row) {
    var d = drawn.get(row);
    if (!d) drawn.set(row, d = build(row.r));
    if (row.of) dyeRunning(d.thread.material, row.of);
    d.r = row.r;
    show(d, row.on && (!row.prop || row.prop.group.visible), row.at(), row.fall, !row.to);
  });
}
