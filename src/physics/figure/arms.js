/**
 * @module physics/figure/arms
 * What the figure's arms need besides their joints: strength to hold a hand where it is aimed,
 * and never going far behind its back.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_NATURAL, FIGURE_NURSE } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { bodyTurn } from "./body.js";

var _turn = new THREE.Quaternion(), _child = new THREE.Quaternion(), _want = new THREE.Quaternion(), _along = new THREE.Vector3(), _pull = new THREE.Vector3(), _down = new THREE.Vector3();
var _v = new THREE.Vector3(), _arm = new THREE.Vector3();

/**
 * Hold an arm where it is aimed so that the hand gets there: its shoulder carries its weight and
 * swings it, and rolls it by the forearm, which sticks out. By the shortest way both at once it wobbles.
 */
export function holdArm(figure, made, part) {
  if (!part || !made.want) return;
  var N = FIGURE_NURSE, arm = made.b, fore = figure.byName[(made.side > 0 ? "right " : "left ") + "forearm"], k = part * figure.brace * PHYS_DT;
  var p = made.a.body.rotation(), q = arm.body.rotation(), r = fore.body.rotation(), s = made.joint.anchor1(), c = made.a.body.translation();
  _child.set(q.x, q.y, q.z, q.w);
  _want.set(p.x, p.y, p.z, p.w);
  _pull.set(s.x, s.y, s.z).applyQuaternion(_want);
  var x = 0, z = 0;
  [arm, fore].forEach(function (limb) {
    var at = limb.body.translation(), force = limb.mass * 9.81;
    x += (at.x - c.x - _pull.x) * force; z += (at.z - c.z - _pull.z) * force;
  });
  _want.multiply(made.want);
  _down.set(0, -1, 0).applyQuaternion(arm.limb.hang);   // along the arm, in its own frame
  _along.copy(_down).applyQuaternion(_child);
  _down.applyQuaternion(_want);
  _turn.setFromUnitVectors(_along, _down);
  var v = arm.body.angvel(), w = made.a.body.angvel(), swing = 2 * Math.acos(Math.min(1, _turn.w)), sin = Math.sqrt(1 - _turn.w * _turn.w) || 1;
  _pull.set(_turn.x, _turn.y, _turn.z).multiplyScalar(Math.min(1, swing) * N.arms / sin);
  _v.set(v.x - w.x, v.y - w.y, v.z - w.z);
  var spin = _v.dot(_along);
  _pull.addScaledVector(_v.addScaledVector(_along, -spin), -N.armDrag);
  _pull.x -= z; _pull.z += x;   // its weight out there, times straight up
  arm.body.applyTorqueImpulse({ x: _pull.x * k, y: _pull.y * k, z: _pull.z * k }, true);
  made.a.body.applyTorqueImpulse({ x: -_pull.x * k, y: -_pull.y * k, z: -_pull.z * k }, true);
  // What is left is roll, about where the arm should point.
  _child.premultiply(_turn).invert().premultiply(_want);
  var roll = 2 * Math.atan2(_child.x * _down.x + _child.y * _down.y + _child.z * _down.z, _child.w);
  roll = Math.atan2(Math.sin(roll), Math.cos(roll));
  // Only a bent elbow gives it something to turn by.
  var out = _v.set(0, -1, 0).applyQuaternion(fore.limb.hang).applyQuaternion(_turn.set(r.x, r.y, r.z, r.w)).cross(_along).lengthSq();
  v = fore.body.angvel();
  spin = (v.x - w.x) * _along.x + (v.y - w.y) * _along.y + (v.z - w.z) * _along.z;
  var turn = (Math.max(-1, Math.min(1, roll)) * N.twist - spin * N.twistDrag) * out * k;
  fore.body.applyTorqueImpulse({ x: _along.x * turn, y: _along.y * turn, z: _along.z * turn }, true);
  made.a.body.applyTorqueImpulse({ x: -_along.x * turn, y: -_along.y * turn, z: -_along.z * turn }, true);
}

/**
 * Its shoulders turn about three axes, each with its own stops, and all three together would still let
 * an arm go where nobody's does. So elbow and hand are pushed back out from behind it, limp or not.
 */
export function keepNatural(figure, made) {
  var chest = made.a, side = made.side, fore = figure.byName[(side > 0 ? "right " : "left ") + "forearm"];
  var c = chest.body.translation(), a = made.b.body.translation(), f = fore.body.translation();
  bodyTurn(chest, _want);
  bodyTurn(made.b, _child);
  pushBack(chest, made.b, _v.set(0, -0.145, 0).applyQuaternion(_child).add(a), c, side, FIGURE_NATURAL.elbow);
  bodyTurn(fore, _child);
  pushBack(chest, fore, _v.set(0, -0.16, 0).applyQuaternion(_child).add(f), c, side, FIGURE_NATURAL.hand);
}

/** How far behind it that point may be, and how far across there, seen from its chest. */
function pushBack(chest, limb, at, c, side, L) {
  var K = FIGURE_NATURAL;
  _along.copy(at).sub(c).applyQuaternion(_turn.copy(_want).invert());
  // Up over its head they have more room.
  var low = Math.max(0, Math.min(1, (K.top - _along.y) / K.over));
  if (!low) return;
  var behind = _along.z - L.back, past = (L.across - _along.x * side) * Math.max(0, Math.min(1, (_along.z - L.free) / K.over));
  if (behind <= 0 && past <= 0) return;
  _pull.set(past > 0 ? side * past : 0, 0, behind > 0 ? -behind : past > 0 ? -past * 0.5 : 0).applyQuaternion(_want).multiplyScalar(K.push * low);
  var v = limb.body.linvel(), w = limb.body.angvel(), p = limb.body.translation(), u = chest.body.linvel(), o = chest.body.angvel();
  _down.set(w.x, w.y, w.z).cross(_along.copy(at).sub(p));
  _down.x += v.x - u.x; _down.y += v.y - u.y; _down.z += v.z - u.z;
  _down.sub(_along.set(o.x, o.y, o.z).cross(_arm.copy(at).sub(c)));
  // It never pulls, and lets go gently.
  var way = _along.copy(_pull).normalize(), firm = Math.max(0, Math.min(K.most, _pull.length() - _down.dot(way) * K.drag));
  _pull.copy(way).multiplyScalar(firm * PHYS_DT);
  limb.body.applyImpulseAtPoint({ x: _pull.x, y: _pull.y, z: _pull.z }, at, true);
  chest.body.applyImpulseAtPoint({ x: -_pull.x, y: -_pull.y, z: -_pull.z }, at, true);
}
