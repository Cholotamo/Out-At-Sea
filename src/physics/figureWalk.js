/**
 * @module physics/figureWalk
 * Orders for the figure, and turning them into a walk it wants: which way to turn
 * and how fast to go. The recordings (figureMotion.js) and its feet (figureSteps.js) do it. It does not know who
 * gives the order. For now a tap does (interaction/orders.js); it walks straight
 * and waits when something is in the way.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_WALK } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { player } from "../state/player.js";
import { boatLocalToWorldDir, boatWorldToLocalPoint } from "./boatPhysics.js";
import { clearance, floorBelow } from "./figureBalance.js";
import { facingOf } from "./figureMotion.js";

var _v = new THREE.Vector3(), _dir = new THREE.Vector3();

/** Come to the player, or stay where it is. It gets up first if it has to. */
export function orderFigure(figure, come) {
  figure.order = come;
  figure.arrived = figure.blocked = false;
  if (come) { figure.resting = false; figure.rounds = figure.failed = figure.tried.length = 0; }
}

/**
 * Set how fast it means to go (`pace`, and `go` over the deck) and turn (`spin`) from the
 * order; all ease off to nothing without one. It walks the way it faces, so it comes round in an arc.
 */
export function followOrder(figure) {
  var W = FIGURE_WALK, pace = 0, spin = 0, look = 0;
  var p = figure.byName.pelvis.body.translation(), face = facingOf(figure);
  if (figure.order && figure.brace === 1) {
    var at = boatWorldToLocalPoint(p, _v), dx = player.x - at.x, dz = player.z - at.z;
    var far = Math.hypot(dx, dz) || 1;
    if (far < W.stop + 0.05) figure.arrived = true;
    else if (far > W.again) figure.arrived = false;
    var off = Math.atan2(-dx, -dz) - (figure.motion.face === null ? face : figure.motion.face);
    look = off = Math.atan2(Math.sin(off), Math.cos(off));
    boatLocalToWorldDir(_dir.set(dx / far, 0, dz / far), _dir).setY(0).normalize();
    figure.blocked = !figure.arrived && inTheWay(p, _dir, far);
    var walks = !figure.arrived && !figure.blocked && Math.abs(off) < (figure.pace > 0.1 ? 1.2 : W.aligned);
    if (walks) pace = Math.min(W.speed, Math.sqrt(2 * W.slow * 0.7 * Math.max(0, far - W.stop)) + 0.12) * Math.max(0.3, Math.cos(off));
    // Standing with you, it does not turn after every small move.
    if (Math.abs(off) > (walks || Math.abs(figure.spin) > 0.05 ? 0.06 : 0.45)) {
      var most = figure.pace > 0.3 ? W.curve : W.turnSpeed;
      spin = Math.max(-most, Math.min(most, off * 2.5));
    }
  }
  // Sore it comes slower, and gets its feet under it again before it goes on, or it never would.
  pace *= figure.pain.slow;
  if (figure.pain.shaken) pace = 0;
  figure.lookOff = look;
  figure.pace += Math.max(-W.slow * PHYS_DT, Math.min(W.quicken * PHYS_DT, pace - figure.pace));
  figure.spin += Math.max(-W.swerve * PHYS_DT, Math.min(W.swerve * PHYS_DT, spin - figure.spin));
  boatLocalToWorldDir(_dir.set(-Math.sin(face), 0, -Math.cos(face)), _dir).setY(0).setLength(figure.pace);
  figure.go.x = _dir.x; figure.go.z = _dir.z;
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
