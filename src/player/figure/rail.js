/**
 * @module player/figure/rail
 * The figure and the ship's rail: its trunk lies on the cap or stands against the bulwark, never in them,
 * and an arm that reaches out over it goes over the top. Points are from the feet, in world directions.
 */

import { THREE } from "../../lib/three.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { activeBoatQuat, boatLocalToWorldDir } from "../../physics/boatPhysics.js";
import { player } from "../../state/player.js";
import { CAP_HALF, CAP_THICK, WALL_HALF, bulwarkAlong, bulwarkAt, insideBulwark, railTopNear } from "../../world/hull.js";
import { railHigh } from "../peek.js";
import { smooth } from "./steps.js";

var V = THREE.Vector3;
var _p = new V(), _q = new THREE.Quaternion();

/** Points on the front and sides of the trunk: rows of height, half width and depth, as the figure is modelled. */
function skin(rows) {
  var points = [];
  rows.forEach(function (row) {
    for (var i = -3; i <= 3; i++) {
      var a = i * Math.PI / 6;
      points.push(new V(row[1] * Math.sign(a) * Math.pow(Math.abs(Math.sin(a)), 0.85), row[0], -row[2] * Math.pow(Math.max(0, Math.cos(a)), 0.85)));
    }
  });
  return points;
}
var CHEST = skin([[0.35, 0.22, 0.1], [0.3, 0.22, 0.12], [0.25, 0.22, 0.135], [0.17, 0.215, 0.138], [0.08, 0.205, 0.14], [0, 0.2, 0.138], [-0.075, 0.195, 0.134]]);
var PELVIS = skin([[0.1, 0.17, 0.115], [0.03, 0.19, 0.13], [-0.03, 0.2, 0.14], [-0.1, 0.203, 0.143], [-0.175, 0.205, 0.146]]);

/** A point relative to the rail there: `out` beyond the bulwark's centreline, `down` below the top of the cap. */
function atRail(at) {
  _p.copy(at).applyQuaternion(_q.copy(activeBoatQuat()).invert());
  var x = player.x + _p.x, z = player.z + _p.z;
  return { out: -insideBulwark(x, z), down: railTopNear(x, z) - player.feetY - _p.y };
}

/**
 * How far the trunk has to go `up` and `back` inboard to be out of the rail. Bent over a low one it is lifted onto
 * the cap; otherwise it is kept on this side of it. `limbs` have not been moved for it yet.
 */
export function clearOfRail(limbs) {
  var need = { up: 0, back: 0, out: null };
  if (insideBulwark(player.x, player.z) > 1) return need;
  var near = nearest();
  need.out = boatLocalToWorldDir({ x: near.nx, y: 0, z: near.nz });
  var high = smooth(railHigh(near.s));
  var over = smooth(player.peek.by * 2.5) * (1 - high), _at = new V();
  for (var pass = 0; pass < 4; pass++) {
    var up = 0, back = 0;
    [[limbs.chest, CHEST, over], [limbs.pelvis, PELVIS, 0]].forEach(function (part) {
      part[1].forEach(function (point) {
        _at.copy(point).applyQuaternion(part[0].turn).add(part[0].at).addScaledVector(need.out, -need.back);
        _at.y += need.up;
        var at = atRail(_at);
        if (at.down <= 0) return;
        // Near an edge only as much as takes it past that, so nothing jumps.
        if (part[2] && Math.abs(at.out) < CAP_HALF) up = Math.max(up, part[2] * Math.min(at.down, 3 * (CAP_HALF - Math.abs(at.out))));
        var half = at.down < CAP_THICK + 0.02 ? CAP_HALF : WALL_HALF;
        if (part[2] < 1 && at.out > -half) back = Math.max(back, (1 - part[2]) * Math.min(at.out + half, 3 * at.down));
      });
    });
    need.up += up; need.back += back;
    if (up + back < 0.002) break;
  }
  need.up = Math.min(need.up, P.railUp); need.back = Math.min(need.back, P.railBack);
  return need;
}
function nearest() {
  var best = null, least = Infinity;
  for (var i = 0; i < 16; i++) {
    var a = i * Math.PI / 8, s = bulwarkAlong(player.x, player.z, Math.sin(a), Math.cos(a)), at = bulwarkAt(s);
    var far = Math.hypot(at.x - player.x, at.z - player.z);
    if (far < least) { least = far; best = at; best.s = s; }
  }
  return best;
}

/** The elbow of an arm from `shoulder` to a hand holding something outside: on the edge of the cap, if the arm would cut through it. */
export function overTheEdge(elbow, shoulder, hand) {
  var s = atRail(shoulder), h = atRail(hand), edge = CAP_HALF + P.armThick, i = atRail(elbow);
  // An elbow in the cap comes up onto it.
  if (h.out > -CAP_HALF && i.down > -P.armThick && Math.abs(i.out) < edge) elbow.y += Math.min(i.down + P.armThick, 3 * (edge - Math.abs(i.out)));
  if (h.out <= 0 || s.out >= edge) return;
  var e = atRail(elbow), inner = e.out < edge, a = inner ? elbow : shoulder, b = inner ? hand : elbow, from = inner ? e : s, to = inner ? h : e;
  // Where it passes the edge; a hand right under the cap does not get as far.
  var t = Math.max(0, Math.min(1, (edge - from.out) / Math.max(1e-3, to.out - from.out)));
  var low = from.down + (to.down - from.down) * t + P.armThick, by = smooth(low / 0.1) * smooth(h.out / 0.08);
  if (!by) return;
  var top = a.clone().lerp(b, t), near = nearest();
  top.addScaledVector(boatLocalToWorldDir({ x: near.nx, y: 0, z: near.nz }), Math.max(0, edge - from.out - (to.out - from.out) * t)).y += low;
  elbow.lerp(top, by);
}
