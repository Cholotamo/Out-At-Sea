/**
 * @module physics/figureWalk
 * Orders for the figure, and turning them into a walk it wants: which way to turn
 * and how fast to go. figureSteps.js makes its feet do it. It does not know who
 * gives the order. For now a tap does (interaction/orders.js); it walks straight
 * and waits when something is in the way.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_WALK } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { player } from "../state/player.js";
import { boatLocalToWorldDir, boatWorldToLocalDir, boatWorldToLocalPoint } from "./boatPhysics.js";
import { clearance, floorBelow } from "./figureBalance.js";

var _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _ahead = new THREE.Vector3(), _dir = new THREE.Vector3();

/** Come to the player, or stay where it is. It gets up first if it has to. */
export function orderFigure(figure, come) {
  figure.order = come;
  figure.arrived = figure.blocked = false;
  if (come) figure.resting = false;
}

/** Set `go` and `spin` from the order; both ease off to nothing without one. */
export function followOrder(figure) {
  var W = FIGURE_WALK, wantX = 0, wantZ = 0;
  figure.spin = 0;
  if (figure.order && figure.brace === 1) {
    var hips = figure.byName.pelvis.body, p = hips.translation(), r = hips.rotation();
    var at = boatWorldToLocalPoint(p, _v), dx = player.x - at.x, dz = player.z - at.z;
    var far = Math.hypot(dx, dz) || 1;
    if (far < W.stop) figure.arrived = true;
    else if (far > W.again) figure.arrived = false;
    boatWorldToLocalDir(_ahead.set(0, 0, -1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)), _ahead);
    var off = Math.atan2(-dx, -dz) - Math.atan2(-_ahead.x, -_ahead.z);
    off = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(off) > 0.08) figure.spin = Math.max(-W.turnSpeed, Math.min(W.turnSpeed, off * 3));
    boatLocalToWorldDir(_dir.set(dx / far, 0, dz / far), _dir).setY(0).normalize();
    figure.blocked = !figure.arrived && inTheWay(p, _dir, far);
    if (!figure.arrived && !figure.blocked && Math.abs(off) < W.aligned) {
      var speed = Math.min(W.speed, (far - W.stop) * 1.5 + 0.15) * Math.cos(off);
      wantX = _dir.x * speed; wantZ = _dir.z * speed;
    }
  }
  var go = figure.go, ex = wantX - go.x, ez = wantZ - go.z;
  var k = Math.min(1, W.quicken * PHYS_DT / (Math.hypot(ex, ez) || 1));
  go.x += ex * k; go.z += ez * k;
}

/** Something solid at shin, hip or chest height, or no floor it could step to. */
function inTheWay(hips, dir, far) {
  var W = FIGURE_WALK, reach = Math.min(W.look, far - 0.3), floor = floorBelow(hips, 1.4);
  var ahead = { x: hips.x + dir.x * reach, y: hips.y, z: hips.z + dir.z * reach };
  if (Math.abs(floorBelow(ahead, 1.6) - floor) > W.drop) return true;
  return [0.35 - floor, 0, 0.35].some(function (up) {
    return clearance({ x: hips.x, y: hips.y + up, z: hips.z }, dir, reach) < reach;
  });
}
