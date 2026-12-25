/**
 * @module physics/figure/nurse
 * How the figure holds what hurts: hands laid on it, bent over it on its feet or curled up on
 * the deck, and one hand kept there while it gets up and walks.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_NURSE, FIGURE_RISE } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { boatState } from "../../state/boat.js";
import { goLimp } from "./state.js";
import { bodyTurn, floorBelow } from "./body.js";
import { HANDS, reaches } from "./hands.js";
import { hurting, nursed } from "./pain.js";

var X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
// From the joints in config/figure.js: shoulder from the middle of the chest, upper arm, elbow to palm.
var SHOULDER = { x: 0.215, y: 0.13 }, UPPER = 0.29, LOWER = 0.37, PALM = 0.16;
var _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _best = new THREE.Quaternion(), _chest = new THREE.Quaternion(), _body = new THREE.Quaternion();
var _v = new THREE.Vector3(), _to = new THREE.Vector3(), _dir = new THREE.Vector3(), _pole = new THREE.Vector3(), _hold = new THREE.Vector3();
var _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

/** On its feet: bent over what hurts, a hand on it. Changes the pose its muscles aim for. */
export function nurse(figure) {
  var pain = figure.pain, turns = figure.motion.turns, m = figure.motion, bend = 0, nod = 0, arch = 0, roll = 0;
  pain.sores.forEach(function (sore) {
    var k = nursed(sore) * pain.bent, way = FIGURE_NURSE[sore.where];
    // Hit in the back it arches; out of reach there, it rolls its shoulders.
    if (sore.back) { arch = Math.max(arch, way.bend * k * 0.3); if (!reaches(figure, 0, sore) && !reaches(figure, 1, sore)) roll = Math.max(roll, 0.12 * k); }
    else bend = Math.max(bend, way.bend * k);
    nod = Math.max(nod, way.nod * k);
    pain.low = Math.max(pain.low, way.low * k);
    pain.slow = Math.min(pain.slow, 1 - way.slow * k);
    if (sore.where === "leg") {   // it hardly dares to stand on it
      pain.low += FIGURE_NURSE.dip * k * m.swing[sore.side === "right " ? 1 : 0] * m.walk;
    }
  });
  bend = bend || -arch;
  if (bend || nod || roll) {
    turns.chest.multiply(_q.setFromAxisAngle(X, -bend)).multiply(_q.setFromAxisAngle(Z, roll * Math.sin(pain.clock * 3)));
    turns.head.multiply(_q.setFromAxisAngle(X, -bend * 0.5 - nod));
  }
  layHands(figure);
}

/** Bring its hands to what they hold, in whatever pose its muscles aim for. */
export function layHands(figure) {
  var chest = figure.byName.chest, c = chest.body.translation();
  bodyTurn(chest, _chest);
  figure.pain.hands.forEach(function (hand, i) {
    if (!hand.w || !hand.sore) return;
    var sore = hand.sore, limb = sore.limb, b = limb.body.translation();
    bodyTurn(limb, _body);
    // Rubbing it a little; two hands side by side.
    _to.copy(sore.at).addScaledVector(sore.out, 0.04);
    _to.x += hand.off;
    _to.y += 0.015 * Math.sin(figure.pain.clock * 8);
    _to.applyQuaternion(_body).add(b).sub(c).applyQuaternion(_p.copy(_chest).invert());
    // Never round behind its back, except to its own side of it.
    var side = i ? -1 : 1, most = _to.x * side > 0.02 ? 0.2 : _to.y > 0.12 ? 0.06 : -0.04, close = _to.z <= most;
    _to.z = Math.min(_to.z, most);
    if (close) grip(figure.byName[HANDS[i] + "forearm"], limb, _dir.copy(_to).applyQuaternion(_chest).add(c), hand.w * figure.brace);
    reachFor(figure.motion.turns, side, _to, hand.w * hand.w * (3 - 2 * hand.w));
  });
}

/**
 * Palm and sore spot pull at each other once they are close, like magnets: the hand settles on
 * it and stays there as the limb moves. As much on the one as on the other, so it moves nothing else.
 */
function grip(arm, limb, to, part) {
  to = _hold.copy(to);
  var N = FIGURE_NURSE, a = arm.body.translation(), b = limb.body.translation();
  _y.set(0, -PALM, 0).applyQuaternion(bodyTurn(arm, _q));   // from the middle of the forearm
  _x.copy(_y).add(a);
  _z.copy(to).sub(_x);
  var far = _z.length();
  if (far > N.near) return;
  _dir.copy(to).sub(b);
  speedAt(limb, _dir, _v); speedAt(arm, _y, _pole);
  _z.multiplyScalar(N.pull).addScaledVector(_v.sub(_pole), N.pullDrag).clampLength(0, N.pullMost);
  _z.multiplyScalar(part * Math.min(1, 2 - 2 * far / N.near) * PHYS_DT);
  arm.body.applyImpulseAtPoint({ x: _z.x, y: _z.y, z: _z.z }, _x, true);
  limb.body.applyImpulseAtPoint({ x: -_z.x, y: -_z.y, z: -_z.z }, _x, true);   // both at the palm, or it would turn it
}

function speedAt(limb, from, out) {
  var v = limb.body.linvel(), w = limb.body.angvel();
  return out.set(w.x, w.y, w.z).cross(from).add(v);
}

/**
 * Bend an arm so that its hand is at a point, given in the chest's own frame. The elbow may go
 * anywhere round the line from shoulder to hand: where it twists the arm least, and not inside the body.
 */
function reachFor(turns, side, to, part) {
  _dir.copy(to); _dir.x -= SHOULDER.x * side; _dir.y -= SHOULDER.y;
  var far = Math.max(0.24, Math.min(UPPER + LOWER - 0.005, _dir.length())), best = Infinity, bend = 0;
  _dir.normalize();
  var a = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + far * far - LOWER * LOWER) / (2 * UPPER * far))));
  _pole.set(side, -0.3, 0).addScaledVector(_dir, -(side * _dir.x - 0.3 * _dir.y)).normalize();
  for (var i = -4; i <= 4; i++) {
    _v.copy(_pole).applyAxisAngle(_dir, i * 0.4);
    _y.copy(_dir).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a)).normalize();   // shoulder to elbow
    _z.copy(_dir).multiplyScalar(far).addScaledVector(_y, -UPPER).normalize();                  // elbow to hand
    var angle = Math.acos(Math.max(-1, Math.min(1, _z.dot(_y)))), inside = Math.max(0, 0.05 - _y.x * side) + Math.max(0, _y.z - 0.6);
    // The elbow turns about its own x, towards its own -z.
    _z.addScaledVector(_y, -_z.dot(_y)).normalize().negate();
    _p.setFromUnitVectors(DOWN, _y);
    _y.negate();
    _x.crossVectors(_y, _z);
    _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    var cost = _q.angleTo(_p) + 4 * inside + 0.1 * Math.abs(i);
    if (cost < best) { best = cost; bend = angle; _best.copy(_q); }
  }
  _best.premultiply(turns.chest);
  var name = side > 0 ? "right " : "left ";
  turns[name + "upper arm"].slerp(_best, part);
  turns[name + "forearm"].slerp(_best.multiply(_p.setFromAxisAngle(X, bend)), part);
}

/** Lying there in pain: curled round it. Returns whether it is. `able`: not held, dangling or afloat. */
export function stepCurl(figure, weight, able) {
  var N = FIGURE_NURSE, pain = figure.pain, down = pain.down, pelvis = figure.byName.pelvis, chest = figure.byName.chest;
  if (!hurting(figure) || !able) {
    if (down) {
      goLimp(figure);
      if (able) figure.lie = FIGURE_RISE.wait - N.after;
    }
    return false;
  }
  var p = pelvis.body.translation();
  if (!down) {
    if (floorBelow(p, 0.45) === Infinity || Math.hypot(weight.vx, weight.vy, weight.vz) > N.settled) return false;
    var worst = pain.sores[0];
    worst.left = worst.all = Math.max(worst.left, Math.min(N.longest, N.shortest + worst.pain * 0.06));
    bodyTurn(pelvis, _body);
    // The way it already lies more, else whichever foot it stepped with last.
    var lean = _v.copy(X).applyQuaternion(_body).y;
    down = pain.down = { t: 0, side: Math.abs(lean) > 0.15 ? Math.sign(lean) : figure.lastFoot ? 1 : -1 };
  }
  down.t += PHYS_DT;
  var left = Math.max.apply(null, pain.sores.map(function (s) { return s.left; }));
  figure.brace = Math.max(0, Math.min(1, down.t / N.curl, left / N.easeOff)) * N.firm;
  figure.sure = figure.brace;
  var turns = figure.motion.turns, curl = { bend: 0, nod: 0, hip: [0, 0], knee: [0, 0] };
  // Landed on its heels it would sit there balled up: its legs only draw up once it is over.
  bodyTurn(pelvis, turns.pelvis);
  var over = Math.max(0, Math.min(1, (0.8 - _v.copy(UP).applyQuaternion(turns.pelvis).y) / 0.3));
  pain.sores.forEach(function (sore, n) {
    if (sore.left <= 0) return;
    var way = N.lying[sore.back ? "chest" : sore.where], k = n ? 0.6 : 1;
    curl.bend = Math.max(curl.bend, way.bend * k * (sore.back ? -0.3 : 1)); curl.nod = Math.max(curl.nod, way.nod * k);
    [0, 1].forEach(function (i) {
      var bad = sore.where === "leg" && sore.side === HANDS[i];   // that knee up to its chest
      curl.hip[i] = Math.max(curl.hip[i], (bad ? N.lying.kneeUp.hip : way.hip) * k);
      curl.knee[i] = Math.max(curl.knee[i], (bad ? N.lying.kneeUp.knee : way.knee) * k);
    });
  });
  turns.chest.copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, -curl.bend));
  turns.head.copy(turns.chest).multiply(_q.setFromAxisAngle(X, -curl.nod));
  HANDS.forEach(function (side, i) {
    turns[side + "thigh"].copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, curl.hip[i] * over));
    turns[side + "shin"].copy(turns[side + "thigh"]).multiply(_q.setFromAxisAngle(X, -curl.knee[i] * over));
    turns[side + "foot"].copy(turns[side + "shin"]);
    turns[side + "upper arm"].copy(turns.chest).multiply(_q.setFromAxisAngle(X, 0.5));
    turns[side + "forearm"].copy(turns[side + "upper arm"]).multiply(_q.setFromAxisAngle(X, 1.2));
  });
  layHands(figure);
  rock(figure, down, pelvis, chest, p);
  return true;
}

/** On its side for the belly, else rocking a little; not where there is somewhere to roll off. */
function rock(figure, down, pelvis, chest, p) {
  var N = FIGURE_NURSE, safe = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(function (way) {
    return floorBelow({ x: p.x + way[0] * 0.6, y: p.y + 0.1, z: p.z + way[1] * 0.6 }, 0.7) < Infinity;
  });
  if (!safe) return;
  bodyTurn(pelvis, _body);
  var lean = _v.copy(X).applyQuaternion(_body).y;
  // About its own length, up on the side it chose.
  var over = figure.pain.sores.some(function (s) { return s.where === "belly" && !s.back; });
  var want = over ? Math.max(-1, Math.min(1, (down.side * 0.95 - lean) * 2)) * N.roll : 0;
  want += N.rock * Math.sin(down.t * 3);
  // Turning about its spine lifts its right side by cos of how far the spine is from level.
  _dir.copy(UP).applyQuaternion(_body);
  var lifts = _to.crossVectors(_dir, _v).y;   // how fast lean grows per rad/s about the spine
  if (over) want = Math.sign(lifts || 1) * want;
  [pelvis, chest].forEach(function (limb) {
    var v = limb.body.angvel(), b = boatState.angVel;
    var now = (v.x - b.x) * _dir.x + (v.y - b.y) * _dir.y + (v.z - b.z) * _dir.z;
    var t = Math.max(-1, Math.min(1, (want - now) / 2)) * N.torque * figure.brace * PHYS_DT / 2;
    limb.body.applyTorqueImpulse({ x: _dir.x * t, y: _dir.y * t, z: _dir.z * t }, true);
  });
}
