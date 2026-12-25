/**
 * @module character/sculpt
 * Low-poly shapes for character models: tubes of rings, and sheets, each with its place on a
 * texture. A shape is `{ slot, points, normals, uvs }`, triangles only, in metres from the
 * limb's upper joint; the character faces -z and its right is +x.
 */

/**
 * A closed tube of `sides` corners. Each ring: `[y, half width, front, back, middle x, middle z]`; the
 * last two may be left out, and a ring of no width closes the end. `on` is where it lies on the
 * texture (see place()). Round the tube the texture runs from the back over the character's right, so
 * the front is in its middle and reads the right way round. Options: `square` (1 round, less is boxier),
 * `from`..`to`: the share of the way round that the texture covers, stretched at its edges.
 */
export function tube(slot, on, rings, sides, options) {
  var o = options || {}, top = rings[0][0], tall = top - rings[rings.length - 1][0];
  var from = o.from || 0, to = o.to || 1;
  return sheet(slot, on, rings.map(function (r) {
    var row = [];
    for (var j = 0; j <= sides; j++) {
      var a = (j % sides) / sides * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), k = o.square || 1;
      row.push([(r[4] || 0) + Math.sign(s) * Math.pow(Math.abs(s), k) * r[1], r[0],
        (r[5] || 0) + Math.sign(c) * Math.pow(Math.abs(c), k) * (c > 0 ? r[3] : r[2]),
        Math.min(1, Math.max(0, (j / sides - from) / (to - from))), (top - r[0]) / tall]);
    }
    return row;
  }));
}

/** Rows of points `[x, y, z, u, v]`, first row on top, seen from outside running left to right. */
export function sheet(slot, on, rows, bothSides) {
  var points = [], uvs = [];
  function corner(p) { points.push(p[0], p[1], p[2]); uvs.push(p[3], p[4]); }
  function same(p, q) { return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6; }
  function triangle(p, q, r) {
    if (same(p, q) || same(q, r) || same(r, p)) return;
    [p, q, r].forEach(corner);
    if (bothSides) [p, r, q].forEach(corner);
  }
  for (var i = 0; i + 1 < rows.length; i++) {
    for (var j = 0; j + 1 < rows[i].length; j++) {
      triangle(rows[i][j], rows[i + 1][j], rows[i][j + 1]);
      triangle(rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
    }
  }
  return { slot: slot, points: points, normals: shade(points), uvs: place(uvs, on) };
}

/** `on`: `[left, top, right, bottom, size]` in the texture's own pixels, counted from its top left. */
function place(uvs, on) {
  return uvs.map(function (at, i) {
    return i % 2 ? 1 - (on[1] + (on[3] - on[1]) * at) / on[4] : (on[0] + (on[2] - on[0]) * at) / on[4];
  });
}

/* Round shading, as if the corners were shared; only sharp edges stay sharp. */
var SHARP = 0.35;
function shade(points) {
  var faces = [], at = {};
  for (var i = 0; i < points.length; i += 9) {
    var p = points.slice(i, i + 9);
    var a = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], b = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
    var n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    var face = { n: n, long: Math.hypot(n[0], n[1], n[2]) || 1 };
    faces.push(face);
    for (var k = 0; k < 3; k++) {
      var key = p.slice(k * 3, k * 3 + 3).map(function (v) { return Math.round(v * 1e4); }).join();
      (at[key] = at[key] || []).push(face);
      (face.keys = face.keys || []).push(key);
    }
  }
  var normals = [];
  faces.forEach(function (face) {
    face.keys.forEach(function (key) {
      var sum = [0, 0, 0];
      at[key].forEach(function (other) {
        var d = (face.n[0] * other.n[0] + face.n[1] * other.n[1] + face.n[2] * other.n[2]) / face.long / other.long;
        if (d > SHARP) for (var k = 0; k < 3; k++) sum[k] += other.n[k];
      });
      var long = Math.hypot(sum[0], sum[1], sum[2]) || 1;
      normals.push(sum[0] / long, sum[1] / long, sum[2] / long);
    });
  });
  return normals;
}

/** The same shape for the other side of the body. */
export function mirrored(shape) {
  function flip(list, size) {
    var out = [];
    for (var i = 0; i < list.length; i += size * 3) {
      [0, 2, 1].forEach(function (k) {
        var one = list.slice(i + k * size, i + (k + 1) * size);
        if (size === 3) one[0] = -one[0];
        out.push.apply(out, one);
      });
    }
    return out;
  }
  return { slot: shape.slot, points: flip(shape.points, 3), normals: flip(shape.normals, 3), uvs: flip(shape.uvs, 2) };
}
