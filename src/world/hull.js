/**
 * @module world/hull
 * Flat water plane, lofted tugboat hull shell, deck with fore-hatch and cabin openings,
 * bulwarks, cap rail, rub rail, deck half-width query helpers, and the bulwark's outline all round
 * (what keeps the player aboard, and what is leaned over).
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE, DECK_Y } from "../config/boat.js";
import { CABIN_X, CABIN_Z_AFT, CABIN_Z_FORE } from "../config/cabin.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial, std } from "../render/ps1Material.js";
import { box, part, segCount, segmentBox, tubeBetween } from "./buildHelpers.js";

export function deckHalfWidthWorld(zWorld) {
  return deckHalfWidth(zWorld / BOAT_SCALE) * BOAT_SCALE;
}
export function deckHalfWidth(z) {
  var s = worldState.HULL_STATIONS;
  if (z <= s[0].z) return s[0].w;
  if (z >= s[s.length - 1].z) return s[s.length - 1].w;
  for (var i = 0; i < s.length - 1; i++) {
    if (z >= s[i].z && z <= s[i + 1].z) {
      var t = (z - s[i].z) / (s[i + 1].z - s[i].z);
      return s[i].w + (s[i + 1].w - s[i].w) * t;
    }
  }
  return 2.6;
}

/** The stern bulwark's centreline, port to starboard, and its height without the cap; the sides end just short of it. */
export var STERN_WALL = [[-1.0, 7.1], [-0.55, 7.27], [0, 7.33], [0.55, 7.27], [1.0, 7.1]];
export var STERN_TOP = 2.05;
/** Half the thickness of the bulwark, half the width of its cap and how thick that is, m. */
export var WALL_HALF = 0.085 * BOAT_SCALE, CAP_HALF = 0.13 * BOAT_SCALE, CAP_THICK = 0.07 * BOAT_SCALE;

/* ================= The bulwark all the way round =================
   Its centreline in boat-local metres: from the stem down the starboard side, round the stern
   and up the port side. A place on it is `s`, metres from the stem, to the right for whoever
   looks out over it. It bulges outward everywhere, which the functions below rely on. */
var outline = [], around = 0;
function buildOutline() {
  var side = [], stations = worldState.HULL_STATIONS;
  stations.forEach(function (st, i) {
    var next = stations[i + 1] || st;
    side.push({ x: st.w - 0.09, z: st.z, top: (st.deck + next.deck) / 2 + 0.69 });
  });
  side.pop();   // the stern's own corner instead
  side[side.length - 1].top = STERN_TOP + 0.07;
  STERN_WALL.slice(2).reverse().forEach(function (p) { side.push({ x: p[0], z: p[1] + (p[0] === 1 ? 0.03 : 0), top: STERN_TOP + 0.07 }); });
  var port = side.slice(0, -1).reverse().map(function (p, i) {
    return { x: -p.x, z: p.z, top: i + 1 < side.length - 1 ? side[side.length - 3 - i].top : side[0].top };
  });
  var points = side.concat(port);
  outline = []; around = 0;
  points.forEach(function (a, i) {
    var b = points[(i + 1) % points.length], dx = (b.x - a.x) * BOAT_SCALE, dz = (b.z - a.z) * BOAT_SCALE, long = Math.hypot(dx, dz);
    outline.push({ x: a.x * BOAT_SCALE, z: a.z * BOAT_SCALE, dx: dx / long, dz: dz / long, nx: dz / long, nz: -dx / long,
      s: around, long: long, top: a.top * BOAT_SCALE });
    around += long;
  });
}
/** How far a point is inside one stretch of the bulwark's centreline. */
function inside(w, x, z) { return (w.x - x) * w.nx + (w.z - z) * w.nz; }
function nearestWall(x, z) {
  return outline.reduce(function (best, w) { return inside(w, x, z) < inside(best, x, z) ? w : best; });
}
/** How far inside the centreline of the bulwark a point is, m; negative outboard. */
export function insideBulwark(x, z) { return inside(nearestWall(x, z), x, z); }
/** Height of the top of the cap nearest this point. */
export function railTopNear(x, z) { return nearestWall(x, z).top; }
/** Move `at` (x, z) inboard until it is `clear` from the bulwark's centreline all round. */
export function keepInside(at, clear) {
  for (var pass = 0; pass < 4; pass++) {
    outline.forEach(function (w) {
      var short = clear - inside(w, at.x, at.z);
      if (short > 0) { at.x -= w.nx * short; at.z -= w.nz * short; }
    });
  }
}
/** The place `s` where a level line from a point aboard, along dx, dz, meets the bulwark. */
export function bulwarkAlong(x, z, dx, dz) {
  var best = Infinity, s = 0;
  outline.forEach(function (w) {
    var rate = dx * w.nx + dz * w.nz;
    if (rate <= 1e-6) return;
    var t = inside(w, x, z) / rate;
    if (t < best) { best = t; s = w.s + (x + dx * t - w.x) * w.dx + (z + dz * t - w.z) * w.dz; }
  });
  return s;
}
/** Once round the bulwark, m: `s` and `s + bulwarkRound()` are the same place. */
export function bulwarkRound() { return around; }
function centreAt(s) {
  s = ((s % around) + around) % around;
  var i = outline.length - 1;
  while (i > 0 && outline[i].s > s) i--;
  var w = outline[i], t = s - w.s;
  return { x: w.x + w.dx * t, z: w.z + w.dz * t, top: w.top };
}
/** The bulwark at `s`: its centreline (`x`, `z`), the way out (`nx`, `nz`) over a metre, so that corners do not
 * jerk, and the height of the cap (`top`). */
export function bulwarkAt(s) {
  var at = centreAt(s), a = centreAt(s - 0.5), b = centreAt(s + 0.5), long = Math.hypot(b.x - a.x, b.z - a.z);
  at.nx = (b.z - a.z) / long; at.nz = (a.x - b.x) / long;
  return at;
}

export function buildWaterAndHull() {
  sceneState.waterMat = psxMaterial({ map: sceneState.textures.waterTex, waves: true });
  sceneState.water = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240, 64, 64),
    sceneState.waterMat
  );
  sceneState.water.rotation.x = -Math.PI / 2;
  sceneState.water.position.y = 0;
  sceneState.water.renderOrder = 4;   // after what floats in it: render/vesselWater.js
  // The water receives the hull's real shadow but never casts
  // (it is hidden for the shadow pass — see renderShadowMap).
  sceneState.scene.add(sceneState.water);

  worldState.HULL_STATIONS = [
    { z: -7.0,  w: 0.14, deck: 1.56, keel: 0.78 },
    { z: -6.6,  w: 0.88, deck: 1.49, keel: 0.16 },
    { z: -5.8,  w: 1.68, deck: 1.37, keel: -0.26 },
    { z: -4.5,  w: 2.28, deck: 1.23, keel: -0.5 },
    { z: -2.5,  w: 2.56, deck: 1.13, keel: -0.6 },
    { z: 0.0,   w: 2.66, deck: 1.09, keel: -0.64 },
    { z: 2.5,   w: 2.61, deck: 1.11, keel: -0.6 },
    { z: 4.5,   w: 2.46, deck: 1.17, keel: -0.44 },
    { z: 6.0,   w: 2.16, deck: 1.29, keel: -0.06 },
    { z: 6.8,   w: 1.66, deck: 1.39, keel: 0.46 },
    { z: 7.15,  w: 1.06, deck: 1.43, keel: 0.84 }
  ];
  buildOutline();

  (function buildHull() {
    // Cross-section: port deck edge, down around the keel, up to starboard.
    var section = [
      { x: -1.0, t: 0.0, v: 0.0 }, { x: -0.995, t: 0.28, v: 0.09 },
      { x: -0.93, t: 0.58, v: 0.22 }, { x: -0.72, t: 0.82, v: 0.36 },
      { x: -0.38, t: 0.96, v: 0.45 }, { x: 0.0, t: 1.0, v: 0.5 },
      { x: 0.38, t: 0.96, v: 0.55 }, { x: 0.72, t: 0.82, v: 0.64 },
      { x: 0.93, t: 0.58, v: 0.78 }, { x: 0.995, t: 0.28, v: 0.91 },
      { x: 1.0, t: 0.0, v: 1.0 }
    ];
    var pos = [], uv = [], idx = [];
    worldState.HULL_STATIONS.forEach(function (st) {
      section.forEach(function (p) {
        pos.push(p.x * st.w, st.deck + (st.keel - st.deck) * p.t, st.z);
        uv.push((st.z + 7) / 3.5, p.v);
      });
    });
    var cols = section.length;
    for (var i = 0; i < worldState.HULL_STATIONS.length - 1; i++) {
      for (var j = 0; j < cols - 1; j++) {
        var a = i * cols + j, b = (i + 1) * cols + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    sceneState.boat.add(new THREE.Mesh(flatGeo(geo), sceneState.materials.hullMat));
  })();

  // Plank deck as a grid lofted between hull stations, so the
  // plank texture stays regular under affine mapping. Kept by
  // reference: the grab occlusion ray (pickProp) must know
  // this mesh, because the fore-hatch opening is cut in its
  // shader, not its geometry.
  (function buildDeck() {
    var cols = 17, pos = [], uv = [], idx = [];
    // Extra rows at the cabin's fore and aft ends: between them the
    // deck is really cut away over the sunken cabin, so sun, sight
    // and the grab ray all pass through the opening.
    var cutX = (CABIN_X + 0.01) / BOAT_SCALE;
    var cutFore = (CABIN_Z_FORE - 0.01) / BOAT_SCALE, cutAft = (CABIN_Z_AFT + 0.005) / BOAT_SCALE;   // just inside the lining
    var rows = worldState.HULL_STATIONS.map(function (st) { return { z: st.z, w: st.w }; });
    [cutFore, cutAft].forEach(function (z) { rows.push({ z: z, w: deckHalfWidth(z) }); });
    // On under the stern bulwark, which bulges out past the last station.
    rows.push({ z: 7.27, w: 0.59 }, { z: 7.33, w: 0.06 });
    rows.sort(function (a, b) { return a.z - b.z; });
    rows.forEach(function (st) {
      for (var j = 0; j < cols; j++) {
        var t = -1 + (2 * j) / (cols - 1);
        var x = t * (st.w - 0.04);
        pos.push(x, DECK_Y, st.z);
        uv.push(x, -st.z);
      }
    });
    function quadStrip(xa0, xa1, xb0, xb1, za, zb) {
      var n = pos.length / 3;
      [[xa0, za], [xb0, zb], [xa1, za], [xb1, zb]].forEach(function (p) {
        pos.push(p[0], DECK_Y, p[1]);
        uv.push(p[0], -p[1]);
      });
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    for (var i = 0; i < rows.length - 1; i++) {
      var ra = rows[i], rb = rows[i + 1];
      var cut = ra.z >= cutFore && rb.z <= cutAft;
      for (var j = 0; j < cols - 1; j++) {
        var t0 = -1 + (2 * j) / (cols - 1), t1 = -1 + (2 * (j + 1)) / (cols - 1);
        var wa = ra.w - 0.04, wb = rb.w - 0.04;
        if (cut && Math.max(t0 * wa, t0 * wb) < cutX && Math.min(t1 * wa, t1 * wb) > -cutX) {
          // Trim quads that straddle the opening; drop those inside it.
          if (Math.min(t0 * wa, t0 * wb) < -cutX) quadStrip(t0 * wa, -cutX, t0 * wb, -cutX, ra.z, rb.z);
          if (Math.max(t1 * wa, t1 * wb) > cutX) quadStrip(cutX, t1 * wa, cutX, t1 * wb, ra.z, rb.z);
          continue;
        }
        var a = i * cols + j, b = (i + 1) * cols + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    sceneState.deckMesh = new THREE.Mesh(flatGeo(geo), sceneState.materials.deckMat);
    sceneState.boat.add(sceneState.deckMesh);
  })();

  // Raised bulwarks with a wooden cap rail, plus an outer rub rail.
  [-1, 1].forEach(function (sign) {
    for (var i = 0; i < worldState.HULL_STATIONS.length - 1; i++) {
      var a = worldState.HULL_STATIONS[i], b = worldState.HULL_STATIONS[i + 1];
      var top = (a.deck + b.deck) / 2 + 0.62;
      var h = top - (DECK_Y - 0.05);
      segmentBox(sign * (a.w - 0.09), a.z, sign * (b.w - 0.09), b.z,
        DECK_Y - 0.05 + h / 2, h, 0.17, sceneState.materials.bulwarkMat);
      segmentBox(sign * (a.w - 0.09), a.z, sign * (b.w - 0.09), b.z,
        top + 0.035, 0.07, 0.26, std(0x6b5138));
      segmentBox(sign * (a.w + 0.02), a.z, sign * (b.w + 0.02), b.z,
        (a.deck + b.deck) / 2 - 0.2, 0.17, 0.13, sceneState.materials.blackMat);
    }
  });
  (function sternBulwark() {
    var pts = STERN_WALL;
    for (var i = 0; i < pts.length - 1; i++) {
      var top = STERN_TOP, h = top - (DECK_Y - 0.05);
      segmentBox(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1],
        DECK_Y - 0.05 + h / 2, h, 0.17, sceneState.materials.bulwarkMat);
      segmentBox(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1],
        top + 0.035, 0.07, 0.26, std(0x6b5138));
    }
  })();
  // Stem post at the bow, rising just proud of the cap rail as a
  // stemhead so the forestay's chainplate (below) has solid post
  // to bolt to, clear above the straw fender hanging in front.
  tubeBetween(new THREE.Vector3(0, 0.7, -7.02), new THREE.Vector3(0, 2.28, -6.84), 0.09, sceneState.materials.blackMat);
}
