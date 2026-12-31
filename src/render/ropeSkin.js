/**
 * @module render/ropeSkin
 * Lays the rope's one skin (`world/rope.js`) over its segments, every frame, where they are drawn. A ring of corners stands a little to
 * either side of where two segments meet, so that the skin turns there in two steps, square to both of its neighbours alike. Each ring
 * keeps the way it was turned the frame before, and only eases towards its neighbour's: worked out anew from one end, the far one would
 * leap round whenever the rope changes shape, and its light flicker.
 */

import { THREE } from "../lib/three.js";
import { ROPE } from "../config/rope.js";
import { worldState } from "../state/world.js";

var EASE = 0.15, MOST = 0.04;   // of the turn to its neighbour in a frame, and never more, rad
var WIDEST = 1.6;
var points = [], rings = [], sides = [], along = new THREE.Vector3(), next = new THREE.Vector3(), side = new THREE.Vector3(), other = new THREE.Vector3(), bend = new THREE.Vector3(), corner = new THREE.Vector3(), turn = new THREE.Quaternion();
/** Rows of facets along it: one for each segment and one for each joint. */
export var SKIN_ROWS = 2 * ROPE.segments - 1;
var ends = [], rounds = [];   // of the segments, and how far from each its skin begins to turn, m
for (var i = 0; i <= ROPE.segments; i++) ends.push(new THREE.Vector3());
for (i = 0; i <= SKIN_ROWS; i++) {
  points.push(new THREE.Vector3());
  rings.push([]);
  sides.push(new THREE.Vector3());   // where the first corner of its ring is; none yet
  for (var s = 0; s < ROPE.sides; s++) rings[i].push(new THREE.Vector3());
}

export function updateRopeSkin() {
  var rope = worldState.rope, segs = rope.segments, n = segs.length, k = ROPE.sides, v = new THREE.Vector3();
  ends.forEach(function (p) { p.set(0, 0, 0); });
  segs.forEach(function (seg, i) {
    v.set(0, rope.half, 0).applyQuaternion(seg.group.quaternion);
    ends[i].add(seg.group.position).add(v);
    ends[i + 1].add(seg.group.position).sub(v);
  });
  for (var i = 1; i < n; i++) ends[i].multiplyScalar(0.5);
  for (i = 1; i < n; i++) {
    along.subVectors(ends[i], ends[i - 1]).normalize();
    // The middle of the bend lies so far off the joint, for each metre that it is rounded by.
    var cut = next.subVectors(ends[i + 1], ends[i]).normalize().sub(along).length() / 2;
    rounds[i] = Math.min(ROPE.round, ROPE.cuts / Math.max(cut, 1e-3));
  }
  for (i = 0; i < n; i++) {
    points[2 * i].lerpVectors(ends[i], ends[i + 1], i ? rounds[i] / (2 * rope.half) : 0);
    points[2 * i + 1].lerpVectors(ends[i], ends[i + 1], i < n - 1 ? 1 - rounds[i + 1] / (2 * rope.half) : 1);
  }
  n = SKIN_ROWS;

  along.subVectors(points[1], points[0]).normalize();
  square(side.set(1, 0, 0).applyQuaternion(segs[0].group.quaternion), along);
  for (i = 0; i <= n; i++) {
    if (i < n) next.subVectors(points[i + 1], points[i]).normalize(); else next.copy(along);
    // Half way round the bend for this ring, the other half for the way on. The row over a joint counts for as much as it is long: folded
    // back on itself the rope leaves it next to nothing, which points anywhere, and the ring would leap round with it.
    var before = i ? weight(i - 1) : 0, after = i < n ? weight(i) : 0;
    var level = v.copy(along).multiplyScalar(before).addScaledVector(next, after).normalize();
    square(side.applyQuaternion(turn.setFromUnitVectors(along, level)), level);   // as its neighbour has it
    var own = sides[i];
    if (!own.lengthSq() || !square(own, level)) own.copy(side);
    else if (i) {
      var off = Math.atan2(other.crossVectors(own, side).dot(level), own.dot(side)) * EASE;
      own.applyAxisAngle(level, Math.max(-MOST, Math.min(MOST, off)));
    }
    side.copy(own);
    other.crossVectors(level, side);
    // Across a bend the ring is as much wider as it stands askew, or the rope would be pinched there.
    var wider = Math.min(WIDEST, 1 / Math.max(0.1, along.dot(level))) - 1;
    if (wider > 1e-3) bend.crossVectors(along, next).cross(level).normalize(); else bend.set(0, 0, 0);
    for (var s = 0; s < k; s++) {
      var a = s / k * Math.PI * 2;
      rings[i][s].copy(points[i]).addScaledVector(side, Math.cos(a) * ROPE.seenR).addScaledVector(other, Math.sin(a) * ROPE.seenR);
      rings[i][s].addScaledVector(bend, corner.subVectors(rings[i][s], points[i]).dot(bend) * wider);
    }
    side.applyQuaternion(turn.setFromUnitVectors(level, next));
    along.copy(next);
  }
  fill(rope.skin.geometry, n, k);
}

/** Of row `i`: 1 for a segment, and for a joint 1 when straight and 0 when folded shut. */
function weight(i) { return i % 2 ? points[i].distanceTo(points[i + 1]) / (2 * rounds[(i + 1) / 2]) : 1; }

/** Makes `v` square to `axis`, 1 long; false if it lay along it. */
function square(v, axis) {
  v.addScaledVector(axis, -v.dot(axis));
  if (v.lengthSq() < 1e-4) return false;
  v.normalize();
  return true;
}

function fill(geo, n, k) {
  var attr = geo.attributes.position, out = attr.array, at = 0;
  function put(p) { out[at++] = p.x; out[at++] = p.y; out[at++] = p.z; }
  for (var i = 0; i < n; i++) for (var s = 0; s < k; s++) {
    var a = rings[i][s], b = rings[i + 1][s], c = rings[i + 1][(s + 1) % k], d = rings[i][(s + 1) % k];
    put(a); put(c); put(b); put(a); put(d); put(c);
  }
  for (s = 0; s < k; s++) { put(points[0]); put(rings[0][(s + 1) % k]); put(rings[0][s]); }
  for (s = 0; s < k; s++) { put(points[n]); put(rings[n][s]); put(rings[n][(s + 1) % k]); }
  attr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}
