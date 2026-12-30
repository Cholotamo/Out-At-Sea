/**
 * @module world/stove
 * The galley's stove: the iron box that swings, in a group of its own, its red wheel, a hinged fixture on it, and what
 * stands still round it: the brass cradle, the flue and the fuel pipe. Sizes and feel are in `config/stove.js`, the
 * swinging in `physics/stove.js`, its fire in `physics/fire.js` and `render/stoveFire.js`.
 */

import { THREE } from "../lib/three.js";
import { CASING, STOVE_BASE_Y } from "../config/furniture.js";
import { FLUE, RING, STOVE, STOVE_PIVOT, STOVE_TOP, WHEEL } from "../config/stove.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial, std } from "../render/ps1Material.js";
import { buildSmoke, buildStoveFire } from "../render/stoveFire.js";
import { ironTexture, plateTexture } from "../render/textures.js";
import { mergeGeos, part } from "./buildHelpers.js";
import { defineConstrained } from "./interactables.js";

var S = STOVE;
function moved(geo, x, y, z, turn) {
  var m = new THREE.Matrix4().makeRotationFromEuler(turn || new THREE.Euler());
  return [geo, m.setPosition(x, y, z)];
}
function block(x0, x1, y0, y1, z0, z1) {
  return moved(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
function rod(r, h, x, y, z, sides, along) {
  return moved(new THREE.CylinderGeometry(r, r, h, sides || 8), x, y, z,
    along === "z" ? new THREE.Euler(Math.PI / 2, 0, 0) : along === "x" ? new THREE.Euler(0, 0, Math.PI / 2) : null);
}
function bent(points, r, pieces, sides) {
  return [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(function (p) {
    return new THREE.Vector3(p[0], p[1], p[2]);
  })), pieces, r, sides || 6), new THREE.Matrix4()];
}

/** The box, its plate, rail, ring and collar, in the stove's own space. */
function buildBox(group, iron) {
  var dark = std(0x23262a), brass = std(0xb08a45), hole = std(0x0c0a0a);
  var o = S.over, x0 = S.back - o, x1 = S.front + o, z = S.side + o;
  function ironBox(ax, bx, ay, by, az, bz) {
    part(group, flatGeo(new THREE.BoxGeometry(bx - ax, by - ay, bz - az)), iron, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  }
  ironBox(S.back, S.front, S.low, S.high, -S.side, S.side);
  ironBox(x0, x1, S.high, STOVE_TOP, -z, z);
  // Straps down its corners and along its foot.
  var straps = [], f = S.front, s = S.side;
  [-1, 1].forEach(function (k) {
    straps.push(block(f - 0.03, f + 0.006, S.low, S.high, k * s - (k > 0 ? 0.03 : 0.006), k * s + (k > 0 ? 0.006 : 0.03)));
  });
  straps.push(block(f - 0.01, f + 0.006, S.low, S.low + 0.03, -s, s), block(f - 0.01, f + 0.006, S.high - 0.025, S.high, -s, s));
  straps.push(moved(new THREE.CylinderGeometry(FLUE.collar, FLUE.collar + 0.012, FLUE.collarH, 10),
    FLUE.x, STOVE_TOP + FLUE.collarH / 2, FLUE.z));
  // The ring: a flat collar round a dark hole, and the burner's cap in it.
  straps.push(moved(new THREE.RingGeometry(RING.hole, RING.r, 18), RING.x, STOVE_TOP + RING.up, RING.z, new THREE.Euler(-Math.PI / 2, 0, 0)));
  straps.push(moved(new THREE.CylinderGeometry(RING.r, RING.r + 0.004, RING.up, 18, 1, true), RING.x, STOVE_TOP + RING.up / 2, RING.z));
  straps.push(rod(RING.flames - 0.016, 0.014, RING.x, STOVE_TOP + 0.007, RING.z, 12));
  part(group, mergeGeos(straps), dark, 0, 0, 0);
  part(group, flatGeo(new THREE.CircleGeometry(RING.hole, 18)), hole, RING.x, STOVE_TOP + 0.006, RING.z).rotation.x = -Math.PI / 2;

  // Brass: the rail on its posts, the pivots, the valve behind the wheel.
  var metal = [], y = STOVE_TOP + S.rail - S.bar, in_ = 0.02;
  var rx0 = x0 + in_, rx1 = x1 - in_, rz = z - in_;
  [[rx1, -rz], [rx1, rz], [rx0, -rz], [rx0, rz], [rx1, 0]].forEach(function (p) {
    metal.push(rod(0.009, S.rail - 0.004, p[0], STOVE_TOP + S.rail / 2, p[1], 6));
    metal.push(moved(new THREE.SphereGeometry(0.013, 6, 4), p[0], y, p[1]));
  });
  [rx0, rx1].forEach(function (x) { metal.push(rod(S.bar, rz * 2, x, y, 0, 6, "z")); });
  [-rz, rz].forEach(function (k) { metal.push(rod(S.bar, rx1 - rx0, (rx0 + rx1) / 2, y, k, 6, "x")); });
  [-1, 1].forEach(function (k) {
    metal.push(rod(0.045, 0.012, 0, 0, k * (s + 0.006), 10, "z"), rod(0.018, 0.07, 0, 0, k * (s + 0.035), 8, "z"));
  });
  metal.push(rod(0.02, WHEEL.x - f, (f + WHEEL.x) / 2 - 0.01, WHEEL.y, WHEEL.z, 8, "x"),
    rod(0.034, 0.014, f + 0.007, WHEEL.y, WHEEL.z, 8, "x"),
    block(f, f + 0.012, WHEEL.y + 0.105, WHEEL.y + 0.135, WHEEL.z - 0.045, WHEEL.z + 0.045));
  part(group, mergeGeos(metal), brass, 0, 0, 0);

  var plate = part(group, new THREE.PlaneGeometry(0.15, 0.09), psxMaterial({ map: plateTexture(["SHIPMATE", "No 2", "DIESEL"]) }),
    f + 0.008, -0.03, -0.12);
  plate.rotation.y = Math.PI / 2;
}

function buildWheel(stove) {
  var red = std(0xb02c22), hub = std(0xb08a45), g = new THREE.Group(), W = WHEEL, bars = [];
  var facing = new THREE.Euler(0, Math.PI / 2, 0);
  var rim = [moved(new THREE.TorusGeometry(W.r, W.rim, 6, 18), 0, 0, 0, facing)];
  for (var i = 0; i < 5; i++) {
    var spoke = new THREE.Matrix4().makeRotationX(i * Math.PI * 2 / 5);
    rim.push([new THREE.BoxGeometry(0.012, W.r, 0.016).translate(0, W.r / 2, 0), spoke]);
  }
  part(g, mergeGeos(rim), red, 0, 0, 0);
  part(g, mergeGeos([rod(0.021, 0.036, 0.002, 0, 0, 8, "x")]), hub, 0, 0, 0);
  // Unseen, but still to be tapped: a finger between two spokes means the wheel.
  part(g, new THREE.CircleGeometry(W.r + W.rim, 12).rotateY(Math.PI / 2), red, 0, 0, 0).visible = false;
  [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (d) {
    bars.push({ half: { x: W.rim, y: d[0] ? 0.012 : W.r * 0.7, z: d[0] ? W.r * 0.7 : 0.012 },
      at: { x: 0, y: d[0] * W.r * 0.9, z: d[1] * W.r * 0.9 }, massFrac: 0.25 });
  });
  stove.wheel = defineConstrained("stove wheel", "valve", g, {
    mass: W.mass,
    mount: stove,
    // Turned anticlockwise, as you face it, it opens.
    axis: new THREE.Vector3(1, 0, 0),
    anchor: new THREE.Vector3(STOVE_PIVOT.x + W.x, STOVE_PIVOT.y + W.y, STOVE_PIVOT.z + W.z),
    limits: [0, W.turn], turns: { inertia: W.inertia, stop: W.stop, damping: W.stopDamping },
    jointFriction: W.friction, jointDamping: W.damping,
    hand: W.hand, colliderSpecs: bars,
    tuning: { handForceMul: 1, torqueMul: 0.5, gravityComp: 0, walkLoad: 0, takenInPlace: true, rim: W.r,
      releaseLinCap: 11.5, releaseAngCap: 12, throwForce: 45, throwEdge: W.r },
    cueMats: [red, hub],
    restAngDamp: 0, heldAngDamp: 0
  });
}

/** What does not move, in boat-local metres from the pivot. */
function buildStill(iron) {
  var g = new THREE.Group();
  g.position.set(STOVE_PIVOT.x, STOVE_PIVOT.y, STOVE_PIVOT.z);
  sceneState.boatWorldParts.add(g);
  var foot = STOVE_BASE_Y - STOVE_PIVOT.y, brass = [], arm = 0.312;
  [-1, 1].forEach(function (k) {
    brass.push(block(-0.018, 0.018, foot, 0.01, k * arm - 0.009, k * arm + 0.009), rod(0.036, 0.022, 0, 0, k * arm, 10, "z"),
      block(-0.06, 0.06, foot, foot + 0.018, k * arm - 0.02, k * arm + 0.02));
  });
  // The hoop, from pivot to pivot, round under its front.
  var half = [[0.02, -0.03, arm], [0.13, -0.15, arm], [0.24, -0.26, 0.285], [0.29, -0.305, 0.17]];
  brass.push(bent(half.concat([[0.3, -0.315, 0]], half.slice().reverse().map(function (p) { return [p[0], p[1], -p[2]]; })), 0.013, 22));
  part(g, mergeGeos(brass), sceneState.materials.brassMat, 0, 0, 0);
  // Fuel: a copper pipe with room to give.
  part(g, mergeGeos([bent([[0.12, foot, -0.27], [0.16, foot + 0.05, -0.285], [0.12, S.low + 0.02, -0.285], [0.06, S.low + 0.06, -0.255]], 0.008, 10, 5),
    rod(0.014, 0.02, 0.12, foot + 0.01, -0.27, 6)]), std(0xa8623a), 0, 0, 0);

  // Up from inside the collar, then aft into the casing.
  var F = FLUE, low = STOVE_TOP + 0.02, into = CASING.z0 - STOVE_PIVOT.z + 0.02;
  var bend = [];
  for (var i = 0; i <= 4; i++) {
    var a = i * Math.PI / 8;
    bend.push([F.x, F.top + F.bend * Math.sin(a), F.z + F.bend * (1 - Math.cos(a))]);
  }
  part(g, mergeGeos([rod(F.r, F.top - low, F.x, (F.top + low) / 2, F.z, 10), bent(bend, F.r, 5, 10),
    rod(F.r, into - F.z - F.bend, F.x, F.top + F.bend, (into + F.z + F.bend) / 2, 10, "z")]), iron, 0, 0, 0);
  part(g, mergeGeos([rod(F.r + 0.008, 0.035, F.x, F.top - 0.05, F.z, 10), rod(F.r + 0.012, 0.03, F.x, F.top + F.bend, into - 0.03, 10, "z"),
    block(-0.33, F.x, F.top - 0.062, F.top - 0.038, F.z - 0.014, F.z + 0.014)]), sceneState.materials.darkMat, 0, 0, 0);
}

export function buildStove() {
  var iron = psxMaterial({ map: ironTexture() }), plainIron = std(0x33373b);
  var group = new THREE.Group();
  group.name = "stove";
  group.position.set(STOVE_PIVOT.x, STOVE_PIVOT.y, STOVE_PIVOT.z);
  sceneState.scene.add(group);
  var stove = worldState.stove = {
    group: group, at: STOVE_PIVOT, wheel: null, body: null, flames: null, smoke: null,
    fuel: 0, lit: false, litFor: 0, glow: 0,
    prevPos: group.position.clone(), currPos: group.position.clone(),
    prevQuat: new THREE.Quaternion(), currQuat: new THREE.Quaternion()
  };
  buildBox(group, iron);
  buildStill(plainIron);
  buildWheel(stove);
  stove.flames = buildStoveFire();
  group.add(stove.flames);
  stove.smoke = buildSmoke();
  sceneState.boatWorldParts.add(stove.smoke);
}
