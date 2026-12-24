/**
 * @module physics/figureWriggle
 * The limp figure working itself loose: where it cannot get up, it looks round for the
 * nearest clear bit of deck and rocks and kicks until it rolls there. It never goes
 * towards the sea or an open hatch, and keeps still when most of it hangs overboard.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y } from "../config/boat.js";
import { FIGURE_WRIGGLE } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { clearance, floorBelow, goLimp } from "./figureBalance.js";

var UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), X = new THREE.Vector3(1, 0, 0);
var _q = new THREE.Quaternion(), _hips = new THREE.Quaternion(), _twist = new THREE.Quaternion();
var _v = new THREE.Vector3(), _to = new THREE.Vector3(), _axis = new THREE.Vector3(), _spine = new THREE.Vector3();
var _aim = new THREE.Vector3(), _local = new THREE.Vector3();

/** How high the floor is over the deck there, seen from hip height: Infinity where it would hurt itself or drown. */
function floorAt(x, y, z, low) {
  var W = FIGURE_WRIGGLE, far = floorBelow({ x: x, y: y + 0.15, z: z }, W.drop + 0.15);
  if (far === Infinity) return Infinity;
  var high = boatWorldToLocalPoint(_v.set(x, y + 0.15 - far, z), _local).y - DECK_WORLD_Y;
  return high < -0.1 && !low ? Infinity : high;   // down a hatch
}
/** Move a spot it is about to stand up on off anything raised or dangerous there, by as little as it takes. */
export function clearSpot(at, hips) {
  var low = belowDeck(hips), under = floorAt(hips.x, hips.y, hips.z, true);
  function flat(x, z) {
    for (var i = 0; i < 9; i++) {
      var r = i ? 0.35 : 0, high = floorAt(x + r * Math.sin(i * Math.PI / 4), hips.y, z + r * Math.cos(i * Math.PI / 4), low);
      if (Math.abs(high - under) > 0.12) return false;
    }
    return true;
  }
  for (var far = 0; far < 0.9; far += 0.2) {
    for (var i = 0; i < (far ? 12 : 1); i++) {
      var x = at.x + far * Math.sin(i * Math.PI / 6), z = at.z + far * Math.cos(i * Math.PI / 6);
      if (flat(x, z)) { at.x = x; at.z = z; return; }
    }
  }
}
/** Lying below deck already: then a floor down there is no danger. */
function belowDeck(p) { return boatWorldToLocalPoint(_v.copy(p), _local).y < DECK_WORLD_Y; }

/** Is it lying on top of something rather than on the deck? */
export function onTop(p) {
  var high = floorAt(p.x, p.y, p.z, true);
  return high > FIGURE_WRIGGLE.onTop && high < Infinity;
}

/** Too much of its weight has nothing but sea below it: any move could send it over. */
function overboard(figure) {
  var out = 0, all = 0;
  figure.limbs.forEach(function (limb) {
    all += limb.mass;
    if (floorBelow(limb.body.translation(), 4) === Infinity) out += limb.mass;
  });
  return out > all * FIGURE_WRIGGLE.overboard;
}

/** The level direction away from any danger close by, as long as that is bad; zero when safe. */
function awayFromDanger(p, low, out) {
  out.set(0, 0, 0);
  for (var i = 0; i < 16; i++) {
    var x = Math.sin(i * Math.PI / 8), z = Math.cos(i * Math.PI / 8);
    if (floorAt(p.x + x * 0.6, p.y, p.z + z * 0.6, low) === Infinity) { out.x -= x / 5; out.z -= z / 5; }
  }
  return out;
}

/** The nearest clear spot it can safely roll to, easiest across its own length. */
function findSpot(figure, p) {
  var W = FIGURE_WRIGGLE, best = null, low = belowDeck(p);
  lengthOf(figure, _spine).setY(0);
  awayFromDanger(p, low, _to);
  for (var i = 0; i < 16; i++) {
    var a = i * Math.PI / 8, dx = Math.sin(a), dz = Math.cos(a);
    if (figure.tried.some(function (was) { return Math.cos(was - a) > 0.8; })) continue;
    for (var far = 0.25; far <= W.reach; far += 0.25) {
      var x = p.x + dx * far, z = p.z + dz * far, high = floorAt(x, p.y, z, low);
      // Danger on the way, or something too high to roll over.
      if (high === Infinity || high + DECK_WORLD_Y > boatWorldToLocalPoint(_v.copy(p), _local).y + 0.1) break;
      if (far < 0.5 || high > W.onTop) continue;
      var tight = 0, bad = false;
      for (var j = 0; j < 4; j++) {
        var s = Math.sin(j * Math.PI / 2) * 0.45, c = Math.cos(j * Math.PI / 2) * 0.45;
        var there = floorAt(x + s, p.y, z + c, low);
        if (there === Infinity || there < high - 0.15) bad = true;
        else if (there > high + 0.15) tight++;
      }
      if (bad || tight > 2 || clearance({ x: x, y: p.y, z: z }, UP, W.headroom) < W.headroom) continue;
      var cost = far * (1 + 0.6 * Math.abs(dx * _spine.x + dz * _spine.z)) + tight * FIGURE_WRIGGLE.tight - (dx * _to.x + dz * _to.z);
      if (!best || cost < best.cost) best = { cost: cost, x: x, z: z, angle: a };
      if (!tight) break;
    }
  }
  return best;
}
function lengthOf(figure, out) {
  var r = figure.byName.pelvis.body.rotation();
  return out.copy(UP).applyQuaternion(_q.copy(figure.byName.pelvis.limb.stand).invert()).applyQuaternion(_q.set(r.x, r.y, r.z, r.w));
}

/** Start wriggling, if there is somewhere to go and it is safe. */
export function startWriggle(figure) {
  var p = figure.byName.pelvis.body.translation();
  if (figure.rounds >= FIGURE_WRIGGLE.rounds || overboard(figure)) return false;
  var spot = findSpot(figure, p);
  if (!spot) return false;
  figure.tried.push(spot.angle);
  figure.rounds++;
  figure.wriggle = { t: 0, edge: _to.lengthSq() > 0.1, kick: 0, all: 0, far: Infinity, low: belowDeck(p),
    from: boatWorldToLocalPoint(_v.copy(p), new THREE.Vector3()),
    to: boatWorldToLocalPoint(_v.set(spot.x, p.y, spot.z), new THREE.Vector3()) };
  return true;
}

/** Done, one way or the other. Where it got to by itself does not count as having been moved. */
function stop(figure) {
  boatWorldToLocalPoint(_v.copy(figure.byName.pelvis.body.translation()), figure.gaveUp);
  goLimp(figure);
}

/** Aim a limb and the one it carries along a direction, `bend` the joint between them. */
function aim(turns, side, upper, lower, dir, bend) {
  turns[side + upper].copy(_hips).multiply(_q.setFromUnitVectors(DOWN, _aim.copy(dir).applyQuaternion(_q.copy(_hips).invert()).normalize()));
  turns[side + lower].copy(turns[side + upper]).multiply(_q.setFromAxisAngle(X, bend));
}

/** One step of it. `free(p)`: it could get up from there. */
export function stepWriggle(figure, weight, free) {
  var W = FIGURE_WRIGGLE, w = figure.wriggle, pelvis = figure.byName.pelvis, chest = figure.byName.chest;
  var p = pelvis.body.translation(), turns = figure.motion.turns;
  var ahead = 0.4, soon = floorAt(p.x + weight.vx * ahead, p.y, p.z + weight.vz * ahead, w.low);
  if (soon === Infinity && (!w.edge || floorAt(p.x, p.y, p.z, w.low) === Infinity)) { stop(figure); return; }   // sliding towards the sea or a hatch: be still at once
  boatLocalToWorldPoint(w.to, _to).sub(p).setY(0);
  var far = _to.length(), here = boatWorldToLocalPoint(_v.copy(p), _local);
  // After a failed get-up, only a really clear spot will do.
  if ((far < 0.3 || !figure.stuck && Math.hypot(here.x - w.from.x, here.z - w.from.z) > 0.4) && free(p) && !onTop(p)) {
    stop(figure);
    figure.rolled = true;
    figure.rounds = figure.tried.length = 0;   // that worked
    figure.lie = W.catchBreath;
    return;
  }
  // By the sea it does not rock back, but pulls itself in.
  if (!w.t && w.all) w.edge = awayFromDanger(p, w.low, _v).lengthSq() > 0.1;
  if (w.edge && w.t < W.back) w.t = W.back;
  w.t += PHYS_DT;
  if (w.t > W.back + W.swing + W.rest) {
    w.t = 0;
    w.all++;
    // Getting somewhere, it goes on as hard as it was; else harder, until it gives up.
    if (far < w.far - 0.12) w.far = far; else w.kick++;
    if (w.kick >= W.kicks || w.all >= W.most || overboard(figure)) { stop(figure); return; }
  }
  var power = w.edge ? 1 : Math.min(1, W.first + (1 - W.first) * w.kick / (W.kicks - 1));
  var back = w.t < W.back, swing = !back && w.t < W.back + W.swing, on = back || swing;
  figure.brace = Math.max(0, Math.min(1, figure.brace + (on ? 1 : -1) * PHYS_DT / W.ramp));
  figure.sure = figure.brace * power;
  _to.normalize();
  if (far < 0.05) _to.set(1, 0, 0);

  // Which way each limb goes: the far or upper leg and arm draw back, then swing over.
  var r = pelvis.body.rotation(), body = _hips.set(r.x, r.y, r.z, r.w).multiply(_q.copy(pelvis.limb.stand).invert());
  _spine.copy(UP).applyQuaternion(body);
  var side = _axis.set(1, 0, 0).applyQuaternion(body), right = side.y - side.dot(_to) > 0;
  var over = right ? "right " : "left ", under = right ? "left " : "right ";
  var roll = _axis.copy(UP).cross(_to).dot(_spine), lean = back ? -W.twist * 0.7 : W.twist * power;
  _twist.setFromAxisAngle(_spine, Math.sign(roll) * lean * Math.min(1, Math.abs(roll) * 2));
  turns.pelvis.copy(body);
  turns.chest.copy(_twist).multiply(body);
  turns.head.copy(turns.chest);
  _v.copy(_spine).multiplyScalar(back ? -1 : -0.7).addScaledVector(UP, back ? 0.2 : 0.7).addScaledVector(_to, back ? -0.7 : 1);
  aim(turns, over, "thigh", "shin", _v, back ? -1.5 : -0.2);
  aim(turns, over, "upper arm", "forearm", _v, 0.4);
  _v.copy(_spine).multiplyScalar(-1).addScaledVector(UP, 0.15);
  aim(turns, under, "thigh", "shin", _v, -0.4);
  aim(turns, under, "upper arm", "forearm", _v, 0.3);
  turns["right foot"].copy(turns["right shin"]);
  turns["left foot"].copy(turns["left shin"]);
  if (!on) return;

  // The hidden help, on the way over only: a roll about its own length and a push along.
  if (w.edge) roll *= 0.3;
  var turn = (back ? -W.spin * 0.4 : W.spin) * roll, push = back ? 0 : power;
  [pelvis, chest].forEach(function (limb) {
    var v = limb.body.angvel(), b = boatState.angVel;
    var now = (v.x - b.x) * _spine.x + (v.y - b.y) * _spine.y + (v.z - b.z) * _spine.z;
    var torque = Math.max(-1, Math.min(1, (turn - now) / 2)) * W.torque * power * Math.abs(roll) * PHYS_DT / 2;
    limb.body.applyTorqueImpulse({ x: _spine.x * torque, y: _spine.y * torque, z: _spine.z * torque }, true);
    var speed = weight.vx * _to.x + weight.vz * _to.z;
    var force = Math.max(0, Math.min(1, (W.speed - speed) / 0.4)) * (w.edge ? W.pull : W.push) * push * PHYS_DT / 2;
    limb.body.applyImpulse({ x: _to.x * force, y: weight.vy < 0.4 ? W.lift * push * PHYS_DT / 2 : 0, z: _to.z * force }, true);
  });
}
