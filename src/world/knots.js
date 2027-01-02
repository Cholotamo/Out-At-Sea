/**
 * @module world/knots
 * The tying places of `config/knots.js`, as `worldState.tyingPlaces`, and for each its knot, a thing of its own that is only seen while something is tied there
 * (`physics/knots.js`). What they are on is built elsewhere.
 */

import { THREE } from "../lib/three.js";
import { KNOT_ROPE, LOOKS, TYING_PLACES } from "../config/knots.js";
import { RING } from "../config/mooring.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial } from "../render/ps1Material.js";
import { part } from "./buildHelpers.js";
import { buildRing } from "./rings.js";

export function buildTyingPlaces() {
  var rope = psxMaterial({ map: sceneState.textures.ropeTex }), shapes = {};
  Object.keys(LOOKS).forEach(function (name) {
    var L = LOOKS[name];
    shapes[name] = L.round ? tube(aroundPosts(L), KNOT_ROPE.r, 72, true) : tube(aroundBar(L), KNOT_ROPE.sleeve, 30, false);
  });
  TYING_PLACES.forEach(function (spec) {
    var at = spec.ring ? buildRing(spec.ring, RING.z) : new THREE.Vector3(spec.at.x, spec.at.y, spec.at.z);
    var prop = spec.on ? worldState.props.find(function (p) { return p.name === spec.on; }) : null;
    if (spec.on && !prop) throw new Error("Out-At-Sea: " + spec.name + " is on the " + spec.on + ", and there is none.");
    var knot = part(prop ? prop.group : sceneState.boatWorldParts, shapes[spec.look], rope, at.x, at.y, at.z);
    knot.rotation.y = LOOKS[spec.look].turned || 0;
    // Part of something loose, a tap on that would find it even unseen.
    if (prop) knot.raycast = function (ray, hits) { if (this.visible) THREE.Mesh.prototype.raycast.call(this, ray, hits); };
    knot.name = "knot";
    knot.visible = false;
    knot.userData.intangible = true;   // a hand finds it by what is tied there (`pickProp()`)
    knot.layers.set(LAYER_NO_SHADOW);
    worldState.tyingPlaces.push({ spec: spec, at: at, prop: prop, mesh: knot, tied: null, end: 0, joint: null, pulled: 0, turn: null });
  });
}

/** Twice round both posts, crossing between them, each strand a little above or below the next. */
function aroundPosts(P) {
  var K = KNOT_ROPE, points = [], open = Math.acos(P.round / P.apart), n = 7;
  for (var lap = 0; lap < 2; lap++) {
    [1, -1].forEach(function (side) {
      for (var i = 0; i <= n; i++) {
        var a = open + (2 * Math.PI - 2 * open) * i / n, t = (lap + (side < 0 ? 0.5 : 0) + i / n / 2) / 2;
        var x = P.apart - P.round * Math.cos(a), z = P.round * Math.sin(a) * side;
        // One continuous line, up and down again, and each crossing at a height of its own.
        points.push(new THREE.Vector3(side * x, K.lap / 2 * Math.cos(2 * Math.PI * t) + K.cross * Math.cos(6 * Math.PI * t), z));
      }
    });
  }
  return points;
}
/** A few turns round a bar along z. */
function aroundBar(B) {
  var K = KNOT_ROPE, points = [], n = K.turns * 8, r = B.thick + K.sleeve * 0.8;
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
