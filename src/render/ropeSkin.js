/**
 * @module render/ropeSkin
 * Lays the rope's one skin (`world/rope.js`) over its segments, every frame, where they are drawn. A ring of corners stands where two
 * segments meet, square to both of them alike, and is carried on from one to the next without turning, so that the skin never twists
 * however its segments spin about themselves.
 */

import { THREE } from "../lib/three.js";
import { ROPE } from "../config/rope.js";
import { worldState } from "../state/world.js";

var points = [], rings = [], along = new THREE.Vector3(), next = new THREE.Vector3(), side = new THREE.Vector3(), other = new THREE.Vector3(), turn = new THREE.Quaternion();
for (var i = 0; i <= ROPE.segments; i++) {
  points.push(new THREE.Vector3());
  rings.push([]);
  for (var s = 0; s < ROPE.sides; s++) rings[i].push(new THREE.Vector3());
}

export function updateRopeSkin() {
  var rope = worldState.rope, segs = rope.segments, n = segs.length, k = ROPE.sides, v = new THREE.Vector3();
  points.forEach(function (p) { p.set(0, 0, 0); });
  segs.forEach(function (seg, i) {
    v.set(0, rope.half, 0).applyQuaternion(seg.group.quaternion);
    points[i].add(seg.group.position).add(v);
    points[i + 1].add(seg.group.position).sub(v);
  });
  for (var i = 1; i < n; i++) points[i].multiplyScalar(0.5);

  along.subVectors(points[1], points[0]).normalize();
  side.set(1, 0, 0).applyQuaternion(segs[0].group.quaternion);
  side.addScaledVector(along, -side.dot(along)).normalize();
  for (i = 0; i <= n; i++) {
    if (i < n) next.subVectors(points[i + 1], points[i]).normalize(); else next.copy(along);
    // Half way round the bend for this ring, the other half for the way on.
    v.addVectors(along, next);
    var level = v.lengthSq() > 1e-4 ? v.normalize() : v.copy(along);
    side.applyQuaternion(turn.setFromUnitVectors(along, level));
    side.addScaledVector(level, -side.dot(level)).normalize();
    other.crossVectors(level, side);
    for (var s = 0; s < k; s++) {
      var a = s / k * Math.PI * 2;
      rings[i][s].copy(points[i]).addScaledVector(side, Math.cos(a) * ROPE.seenR).addScaledVector(other, Math.sin(a) * ROPE.seenR);
    }
    side.applyQuaternion(turn.setFromUnitVectors(level, next));
    along.copy(next);
  }
  fill(rope.skin.geometry, n, k);
}

function fill(geo, n, k) {
  var attr = geo.attributes.position, out = attr.array, at = 0;
  function corner(p) { out[at++] = p.x; out[at++] = p.y; out[at++] = p.z; }
  for (var i = 0; i < n; i++) for (var s = 0; s < k; s++) {
    var a = rings[i][s], b = rings[i + 1][s], c = rings[i + 1][(s + 1) % k], d = rings[i][(s + 1) % k];
    corner(a); corner(c); corner(b); corner(a); corner(d); corner(c);
  }
  for (s = 0; s < k; s++) { corner(points[0]); corner(rings[0][(s + 1) % k]); corner(rings[0][s]); }
  for (s = 0; s < k; s++) { corner(points[n]); corner(rings[n][s]); corner(rings[n][(s + 1) % k]); }
  attr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}
