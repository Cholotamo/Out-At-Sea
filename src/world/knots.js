/**
 * @module world/knots
 * The tying places of `config/knots.js`, as `worldState.tyingPlaces`: the iron rings inside the rail (that on the bucket is its handle, `world/props.js`), and for each place its knot, a thing of its own that is
 * only seen while something is tied there (`physics/knots.js`). The bollards are built with the rest of the deck gear.
 */

import { THREE } from "../lib/three.js";
import { BOLLARD, KNOT_ROPE, RING, TYING_PLACES } from "../config/knots.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial } from "../render/ps1Material.js";
import { part } from "./buildHelpers.js";
import { insideBulwark, railTopNear, WALL_HALF } from "./hull.js";

export function buildTyingPlaces() {
  var rope = psxMaterial({ map: sceneState.textures.ropeTex }), posts = tube(aroundPosts(), KNOT_ROPE.r, 72, true), sleeve = tube(aroundRing(), KNOT_ROPE.sleeve, 30, false);
  TYING_PLACES.forEach(function (spec) {
    var at = new THREE.Vector3(spec.at.x, spec.at.y, spec.at.z);
    if (spec.look === "ring") buildRing(spec, at);
    var prop = spec.on ? worldState.props.find(function (p) { return p.name === spec.on; }) : null;
    var knot = part(prop ? prop.group : sceneState.boatWorldParts, spec.look === "posts" ? posts : sleeve, rope, at.x, at.y, at.z);
    if (spec.look === "bar") knot.rotation.y = Math.PI / 2;
    // On something loose, a tap on it takes that; only while it is there to be seen.
    if (prop) { knot.userData.prop = prop; knot.raycast = function (ray, hits) { if (this.visible) THREE.Mesh.prototype.raycast.call(this, ray, hits); }; }
    knot.name = "knot";
    knot.visible = false;
    knot.userData.intangible = true;   // a hand finds it by what is tied there (`pickProp()`)
    knot.layers.set(LAYER_NO_SHADOW);
    worldState.tyingPlaces.push({ spec: spec, at: at, prop: prop, mesh: knot, tied: null, end: 0, joint: null, pulled: 0, turn: null });
  });
}

/** Sets `at`: the lowest part of the ring. */
function buildRing(spec, at) {
  var iron = psxMaterial({ color: 0x7c8486 }), side = spec.side, top = railTopNear(side * 3, at.z);
  // Out from the wood, whose middle is found from a place well inside it.
  var face = side * (3 + insideBulwark(side * 3, at.z) - WALL_HALF);
  at.set(face - side * RING.out, top - RING.below, at.z);
  var middle = at.y + RING.r, eye = middle + RING.r;
  part(sceneState.boatWorldParts, flatGeo(new THREE.TorusGeometry(RING.r, RING.thick, 6, 14)), iron, at.x, middle, at.z).rotation.y = Math.PI / 2;
  part(sceneState.boatWorldParts, flatGeo(new THREE.BoxGeometry(0.02, 0.16, 0.12)), iron, face - side * 0.01, eye, at.z);
  part(sceneState.boatWorldParts, flatGeo(new THREE.BoxGeometry(RING.out + 0.02, 0.04, 0.035)), iron, face - side * (RING.out + 0.02) / 2, eye, at.z);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
    part(sceneState.boatWorldParts, flatGeo(new THREE.SphereGeometry(0.012, 6, 4)), sceneState.materials.darkMat, face - side * 0.022, eye + c[1] * 0.058, at.z + c[0] * 0.04);
  });
}

/** Twice round both posts, crossing between them, each strand a little above or below the next. */
function aroundPosts() {
  var K = KNOT_ROPE, P = BOLLARD, points = [], open = Math.acos(P.round / P.post), n = 7;
  for (var lap = 0; lap < 2; lap++) {
    [1, -1].forEach(function (side) {
      for (var i = 0; i <= n; i++) {
        var a = open + (2 * Math.PI - 2 * open) * i / n, t = (lap + (side < 0 ? 0.5 : 0) + i / n / 2) / 2;
        var x = P.post - P.round * Math.cos(a), z = P.round * Math.sin(a) * side;
        // One continuous line, up and down again, and each crossing at a height of its own.
        points.push(new THREE.Vector3(side * x, K.lap / 2 * Math.cos(2 * Math.PI * t) + K.cross * Math.cos(6 * Math.PI * t), z));
      }
    });
  }
  return points;
}
/** A few turns round the lowest part of the ring, which runs along the boat there. */
function aroundRing() {
  var K = KNOT_ROPE, points = [], n = K.turns * 8, r = RING.thick + K.sleeve * 0.8;
  for (var i = 0; i <= n; i++) {
    var a = i / 8 * 2 * Math.PI;
    points.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, (i / n - 0.5) * K.turns * K.sleeve * 1.9));
  }
  return points;
}
function tube(points, r, pieces, closed) {
  var curve = new THREE.CatmullRomCurve3(points, closed), geo = new THREE.TubeGeometry(curve, pieces, r, KNOT_ROPE.sides, closed), uv = geo.attributes.uv, long = curve.getLength() / (2 * Math.PI * r);
  for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * long);   // as on the rope itself: once round it, and along
  return flatGeo(geo);
}
