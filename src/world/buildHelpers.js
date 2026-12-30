/**
 * @module world/buildHelpers
 * Shared geometry and collider builders (world/local boxes, cylinders, tubes,
 * holed wall slabs with thin shadow casters, flat-shaded mesh attachment) used across all boat construction modules.
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE, LAYER_NO_SHADOW, LAYER_SHADOW_ONLY } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo } from "../render/ps1Material.js";

export function addCollider(cx, cz, w, d) {
  // Callers pass local boat units; the player moves in world units.
  worldState.colliders.push({
    minX: (cx - w / 2) * BOAT_SCALE, maxX: (cx + w / 2) * BOAT_SCALE,
    minZ: (cz - d / 2) * BOAT_SCALE, maxZ: (cz + d / 2) * BOAT_SCALE
  });
}
export function addWorldCollider(minX, maxX, minZ, maxZ, low) {
  // For geometry already built in world units. `low`: a body can lean over it.
  worldState.colliders.push({ minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ, low: !!low });
}
export function segCount(v) { return Math.max(1, Math.min(6, Math.round(v * 1.6))); }
export function boxGeo(w, h, d) {
  return new THREE.BoxGeometry(w, h, d, segCount(w), segCount(h), segCount(d));
}
/**
 * Slab in the XY plane, `thick` deep about z = 0, with rectangular openings
 * ([x0, x1, y0, y1]) and planar UVs repeating every `tile` metres. Built as one
 * shared-vertex grid: separate panels round an opening would tear at their
 * T-junctions once the shader snaps vertices to the low-res pixel grid.
 */
export function holedSlabGeo(rect, thick, holes, tile) {
  function cuts(lo, hi, a, b) {
    var list = [lo, hi];
    holes.forEach(function (h) {
      [h[a], h[b]].forEach(function (v) { if (v > lo && v < hi) list.push(v); });
    });
    list.sort(function (p, q) { return p - q; });
    var out = [list[0]];
    for (var i = 1; i < list.length; i++) {
      var from = out[out.length - 1], span = list[i] - from;
      if (span < 1e-6) continue;
      var n = Math.max(1, Math.round(span / 0.8));
      for (var k = 1; k <= n; k++) out.push(from + span * k / n);
    }
    return out;
  }
  var xs = cuts(rect[0], rect[1], 0, 1), ys = cuts(rect[2], rect[3], 2, 3);
  var pos = [], uv = [], h = thick / 2;
  function solid(i, j) {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    var mx = (xs[i] + xs[i + 1]) / 2, my = (ys[j] + ys[j + 1]) / 2;
    return !holes.some(function (o) { return mx > o[0] && mx < o[1] && my > o[2] && my < o[3]; });
  }
  function quad(a, b, c, d) {   // counter-clockwise from outside
    [a, b, c, a, c, d].forEach(function (p) {
      pos.push(p[0], p[1], p[2]);
      // Edge faces run their texture through the thickness.
      uv.push((p[0] + p[2]) / tile[0], p[1] / tile[1]);
    });
  }
  for (var i = 0; i < xs.length - 1; i++) {
    for (var j = 0; j < ys.length - 1; j++) {
      if (!solid(i, j)) continue;
      var x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
      quad([x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]);
      quad([x1, y0, -h], [x0, y0, -h], [x0, y1, -h], [x1, y1, -h]);
      if (!solid(i - 1, j)) quad([x0, y0, -h], [x0, y0, h], [x0, y1, h], [x0, y1, -h]);
      if (!solid(i + 1, j)) quad([x1, y0, h], [x1, y0, -h], [x1, y1, -h], [x1, y1, h]);
      if (!solid(i, j - 1)) quad([x0, y0, -h], [x1, y0, -h], [x1, y0, h], [x0, y0, h]);
      if (!solid(i, j + 1)) quad([x0, y1, h], [x1, y1, h], [x1, y1, -h], [x0, y1, -h]);
    }
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
/** Holed slab that lets the sun through: drawn without casting, while a thin twin casts. */
export function holedSlab(parent, rect, thick, holes, tile, mat, x, y, z) {
  var m = part(parent, holedSlabGeo(rect, thick, holes, tile), mat, x, y, z);
  m.layers.set(LAYER_NO_SHADOW);
  part(m, holedSlabGeo(rect, 0.004, holes, tile), mat, 0, 0, 0).layers.set(LAYER_SHADOW_ONLY);
  return m;
}
/** Bake [geometry, matrix] pairs into one flat-shaded, position-only geometry (one draw). */
export function mergeGeos(list) {
  var pos = [], v = new THREE.Vector3();
  list.forEach(function (entry) {
    var g = entry[0].index ? entry[0].toNonIndexed() : entry[0];
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(entry[1]);
      pos.push(v.x, v.y, v.z);
    }
  });
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
/** Turned on a lathe: `points` are [radius, height] from one end to the other. */
export function lathe(points, segs) {
  return new THREE.LatheGeometry(points.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), segs);
}
export function part(parent, geo, mat, x, y, z) {
  var m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function box(w, h, d, mat, x, y, z) {
  return part(sceneState.boat, boxGeo(w, h, d), mat, x, y, z);
}
export function localBox(parent, w, h, d, mat, x, y, z) {
  return part(parent, boxGeo(w, h, d), mat, x, y, z);
}
export function cyl(rt, rb, h, mat, x, y, z, seg) {
  return part(sceneState.boat, flatGeo(new THREE.CylinderGeometry(rt, rb, h, seg || 12)), mat, x, y, z);
}
export function tubeBetween(a, b, r, mat) {
  var dir = new THREE.Vector3().subVectors(b, a);
  var len = dir.length();
  var m = new THREE.Mesh(flatGeo(new THREE.CylinderGeometry(r, r, len, 6)), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  sceneState.boat.add(m);
  return m;
}
export function segmentBox(x1, z1, x2, z2, y, h, thick, mat) {
  var len = Math.hypot(x2 - x1, z2 - z1);
  var m = box(thick, h, len + thick * 0.7, mat, (x1 + x2) / 2, y, (z1 + z2) / 2);
  m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  return m;
}
/** For what is only seen, water and steam and light: it casts no shadow, is not tapped, and is hidden until it is there. */
export function unseen(mesh) { mesh.layers.set(LAYER_NO_SHADOW); mesh.raycast = function () {}; mesh.visible = false; return mesh; }
