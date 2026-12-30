/**
 * @module physics/floating
 * What water does to loose things: it pushes up with the weight of what they push aside, at several points spread over their shape, so that they
 * float as deep as they are heavy, right themselves or tip over. Whether a thing floats is written nowhere; it follows from what it is
 * made of (`config/floating.js`), and for a vessel from how much air is left in it.
 */

import { THREE } from "../lib/three.js";
import { FLOAT, LOST, MATERIALS, SEA_DENSITY } from "../config/floating.js";
import { PHYS_DT } from "../config/interaction.js";
import { notifyWaterSplash } from "../audio/impacts.js";
import { heldAsWhole, holdForProp } from "../interaction/handHelpers.js";
import { pocketHas } from "../interaction/pocket.js";
import { boatState } from "../state/boat.js";
import { worldState } from "../state/world.js";
import { deckHalfWidthWorld } from "../world/hull.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { quatOf } from "./drawing.js";
import { putOut } from "./fire.js";
import { partsOf } from "./floppy.js";
import { waveHeight, waveVerticalVel } from "./waves.js";

var ROUND = Math.sqrt(3) / 2;   // a box as wide as this many radii rights itself like the cylinder
var known = new Map();          // by body

/** The litres of solid stuff and shut-in air of a prop, without a vessel's hollow. */
export function solidLitres(prop) { return prop.dryMass / MATERIALS[prop.tuning.material] + (prop.tuning.air || 0); }
function vesselOf(prop) { return worldState.vessels.find(function (v) { return v.prop === prop; }); }
/** The hollow of a vessel to its rim, in its own litres. */
export function hollowLitres(v) { var s = v.shape; return s.litres * (s.rim - s.floor) / (s.full - s.floor); }

/** Points of a body: { at, half (of the piece of the shape round it, along the body's axes), share (of its solid volume) }. */
function solidPoints(prop, body) {
  var points = [], all = 0, from = body.translation(), back = quatOf(body).clone().invert();
  prop.colliders.forEach(function (c) {
    if (c.parent().handle !== body.handle) return;
    var type = c.shapeType(), T = globalThis.RAPIER.ShapeType, half;
    if (type === T.Cuboid) half = c.halfExtents();
    else half = { x: c.radius() * ROUND, y: c.halfHeight() + (type === T.Capsule ? c.radius() * 0.6 : 0), z: c.radius() * ROUND };
    var at = new THREE.Vector3().copy(c.translation()).sub(from).applyQuaternion(back), q = c.rotation();
    var turn = back.clone().multiply(new THREE.Quaternion(q.x, q.y, q.z, q.w)), volume = c.volume();
    var axes = ["x", "y", "z"].map(function (k) {
      var a = new THREE.Vector3();
      a[k] = half[k] / Math.sqrt(3);
      return a.applyQuaternion(turn);
    });
    all += volume;
    for (var i = 0; i < 8; i++) {
      var p = at.clone();
      axes.forEach(function (a, k) { p.addScaledVector(a, i >> k & 1 ? 1 : -1); });
      points.push({ at: p, axes: axes, share: volume / 8 });
    }
  });
  points.forEach(function (p) { p.share /= all; });
  return points;
}
function hollowPoints(s) {
  var points = [], layers = 3, h = (s.rim - s.floor) / layers, d = s.wide / 2;
  var axes = [new THREE.Vector3(d, 0, 0), new THREE.Vector3(0, h / 2, 0), new THREE.Vector3(0, 0, d)];
  for (var k = 0; k < layers; k++) for (var i = 0; i < 4; i++) {
    points.push({ at: new THREE.Vector3(i & 1 ? d : -d, s.floor + (k + 0.5) * h, i & 2 ? d : -d), axes: axes, share: 1 / layers / 4 });
  }
  return points;
}
/** Once, as its bodies have just been made: later its colliders may lag behind them. */
export function measure(prop) {
  var v = vesselOf(prop);
  partsOf(prop).forEach(function (part) {
    known.set(part.body, { solid: solidPoints(prop, part.body), hollow: v && hollowPoints(v.shape), vessel: v });
  });
}

/** The sea over a point of the world, or null aboard. */
function seaAt(at) {
  var aboard = boatWorldToLocalPoint(at);
  // Below every floor aboard, it has drifted under the hull.
  if (aboard.z >= -10.5 && aboard.z <= 11.1 && Math.abs(aboard.x) <= deckHalfWidthWorld(aboard.z) + 0.15 && aboard.y >= 0.8) return null;
  return {
    density: SEA_DENSITY,
    height: function (x, z) { return waveHeight(x, z, boatState.waveTime); },
    going: { x: 0, y: waveVerticalVel(at.x, at.z, boatState.waveTime), z: 0 }
  };
}

var at = new THREE.Vector3(), middle = new THREE.Vector3(), arm = new THREE.Vector3(), force = new THREE.Vector3(), turning = new THREE.Vector3(), axis = new THREE.Vector3();
/** One body in `water` for one substep. Returns how much of it is under, 0 to 1. */
function floatBody(prop, body, water, litres) {
  var k = known.get(body), q = quatOf(body), pos = body.translation(), mass = body.mass(), under = 0, push = 0, most = 0;
  middle.copy(body.worldCom());
  turning.set(0, 0, 0);
  function lift(points, all) {
    points.forEach(function (p) {
      at.copy(p.at).applyQuaternion(q).add(pos);
      var tall = 0;
      p.axes.forEach(function (a) { tall += Math.abs(axis.copy(a).applyQuaternion(q).y); });
      var share = Math.max(0, Math.min(1, (water.height(at.x, at.z) - at.y) / (2 * tall) + 0.5));
      var up = share * p.share * all * water.density * 9.81;
      under += share * p.share * all;
      most += p.share * all;
      push += up;
      turning.add(arm.copy(at).sub(middle).cross(force.set(0, up, 0)));
    });
  }
  lift(k.solid, litres);
  var v = k.vessel;
  if (v) {
    // Full, what is left between the water and the rim is no air to float on: the sea stands there too.
    var s = v.shape, brim = hollowLitres(v) - s.litres;
    lift(k.hollow, s.litres + brim * (1 - v.litres / s.litres));
    // Its own weight and its water's hang where they really are; its colliders have them elsewhere.
    [[v.dry, s.weightAt], [v.litres, s.floor + (s.full - s.floor) * v.litres / s.litres / 2]].forEach(function (w) {
      if (under) turning.add(arm.set(0, w[1], 0).applyQuaternion(q).add(pos).sub(middle).cross(force.set(0, -w[0] * 9.81, 0)));
    });
  }
  if (!under) return 0;
  // Something light on the water is stilled by what it pushes aside, not by how little of it is under.
  var share = under / most, grip = Math.max(share, Math.min(3, under * water.density / mass)), held = !!holdForProp(prop), going = body.linvel(), slows = held ? 0 : 1 - Math.exp(-FLOAT.drag * grip * PHYS_DT);
  var limit = Math.min(1, FLOAT.heavy * mass * 9.81 / push);
  force.set((water.going.x - going.x) * mass * slows, push * limit * PHYS_DT + (water.going.y - going.y) * mass * slows, (water.going.z - going.z) * mass * slows);
  body.applyImpulse(force, true);
  if (!held) {
    body.applyTorqueImpulse(turning.multiplyScalar(limit * PHYS_DT), true);
    var spin = body.angvel(), stays = Math.exp(-FLOAT.spin * grip * PHYS_DT);
    body.setAngvel({ x: spin.x * stays, y: spin.y * stays, z: spin.z * stays }, true);
  }
  return share;
}

/** Once per substep, before the world moves on. */
export function floatProp(prop) {
  if (!prop.body || prop.pocketedSide || pocketHas(prop) || holdForProp(prop)) { leaveSea(prop); return; }
  var from = prop.body.translation(), sea = seaAt(from);
  if (!sea) { leaveSea(prop); return; }
  var parts = partsOf(prop), litres = solidLitres(prop) / parts.length, share = 0;
  parts.forEach(function (part) { share += floatBody(prop, part.body, sea, litres) / parts.length; });
  if (!prop.inWater) {
    if (!share) return;
    prop.inWater = true;
    var speed = prop.body.linvel(), aboard = boatWorldToLocalPoint(from);
    notifyWaterSplash(prop, Math.abs(speed.y) + 0.35 * Math.hypot(speed.x, speed.z), aboard.x, aboard.z);
  }
  prop.sunkTimer = share > 0.999 ? prop.sunkTimer + PHYS_DT : 0;
  // Something in several parts does not vanish from a hand that has hold of another one.
  if (heldAsWhole(prop)) prop.overboardTimer = 0;
  else prop.overboardTimer += PHYS_DT;
  if (prop === worldState.lantern.prop) putOut(worldState.lantern);
}
function leaveSea(prop) {
  prop.inWater = false;
  prop.overboardTimer = prop.sunkTimer = 0;
}
/** Is it time for it to come back aboard? */
export function lostAtSea(prop) {
  if (!prop.inWater) return false;
  if (prop.overboardTimer >= (prop.tuning.lostAfter || LOST.afloat)) return true;
  return !prop.whole && prop.sunkTimer >= LOST.sunk;
}
