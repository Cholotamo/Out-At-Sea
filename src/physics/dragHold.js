/**
 * @module physics/dragHold
 * "dragged" hold class (the chair): one hand slides it along the floor while a
 * servo keeps it upright, stands it up if it was lying down, and bumps it up
 * companionway steps. Raising the hand quickly, or over eye level, lifts it, and from then on it
 * hangs from the grab point like any free prop until it is set down.
 */

import { THREE } from "../lib/three.js";
import { DOORWAY_X_MAX, DOORWAY_X_MIN, stepSurfaceY } from "../config/cabin.js";
import {
  DRAG_BODY_GAP,
  DRAG_CLIMB_MAX,
  DRAG_FALL_SPEED,
  DRAG_LIFT_HAND_H,
  DRAG_LIFT_MIN_GAP,
  DRAG_LIFT_RISE,
  DRAG_LIFT_RISE_TIME,
  DRAG_LIFT_WIPE,
  DRAG_RIGHTING_MAX_TORQUE,
  DRAG_RIGHT_TIME,
  DRAG_SET_DOWN_GAP,
  DRAG_SET_DOWN_H,
  DRAG_UPRIGHT_KD,
  DRAG_UPRIGHT_KP,
  DRAG_UPRIGHT_MAX_TORQUE,
  DRAG_YAW_LEVER,
  FREE_BREAK_DIST,
  FREE_STRAIN_DIST,
  PHYS_DT
} from "../config/interaction.js";
import { MAGNET_HAND_SLACK } from "../config/magnets.js";
import { player } from "../state/player.js";
import { playerFeetY } from "../player/silhouette.js";
import { magnetReach } from "./magnets.js";
import {
  boatLocalToWorldDir,
  boatPointVelocityWorld,
  boatWorldToLocalDir,
  boatWorldToLocalPoint
} from "./boatPhysics.js";
import { insideBulwark, WALL_HALF } from "../world/hull.js";

/** On the floor in the hand right now (false once lifted, and for every other prop). */
export function isDragged(hold) {
  return !!hold && hold.prop.holdClass === "dragged" && !hold.lifted;
}

/** Lean away from the deck normal, radians. */
export function dragTilt(body) {
  var r = body.rotation();
  var up = boatWorldToLocalDir(new THREE.Vector3(0, 1, 0)
    .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)));
  return Math.acos(Math.max(-1, Math.min(1, up.y)));
}

/** Lift or set down by hand height; call once per substep before the forces. */
export function updateDragHold(hold, target) {
  if (hold.prop.holdClass !== "dragged") return;
  // Out over the rail there is no floor to set it down on, however low the hand: it stays carried.
  if (overTheSide(hold.prop)) {
    if (!hold.lifted) { hold.lifted = true; hold.liftBlend = 0; }
    return;
  }
  var handH = boatWorldToLocalPoint(target).y - playerFeetY();
  var gripH = hold.local.y + hold.prop.tuning.dragHalf.y;
  if (!hold.lifted) {
    // A slow look up while walking keeps it down; a quick raise, an upward
    // wipe or a hand over eye level means "lift".
    var recent = hold.handHeights, tilted = dragTilt(hold.prop.body) >= 0.35;
    // The hand reeling in, or a fallen one standing up, is not a raise.
    if (tilted || Math.abs(hold.depth - hold.depthTarget) > 0.01) recent.length = 0;
    recent.push(handH);
    if (recent.length > DRAG_LIFT_RISE_TIME / PHYS_DT) recent.shift();
    var raised = handH - Math.min.apply(null, recent) > DRAG_LIFT_RISE ||
      hold.offsetVert > DRAG_LIFT_WIPE;
    if (!tilted && (handH > DRAG_LIFT_HAND_H ||
         (raised && handH > Math.max(DRAG_SET_DOWN_H + 0.1, gripH + DRAG_LIFT_MIN_GAP)))) {
      hold.lifted = true;
      hold.liftBlend = 0;
    }
    return;
  }
  if (handH < Math.max(DRAG_SET_DOWN_H, gripH + DRAG_SET_DOWN_GAP)) {
    hold.lifted = false;
    hold.handHeights.length = 0;
    hold.uprightBlend = 0;
  }
}

/** Not all of it is over the deck. */
function overTheSide(prop) {
  var at = boatWorldToLocalPoint(prop.body.translation()), h = prop.tuning.dragHalf;
  var room = insideBulwark(at.x, at.z);
  // On its feet right against the bulwark it is still aboard.
  return room < 0 || room < WALL_HALF + Math.min(h.x, h.z) && at.y - h.y > playerFeetY() + DRAG_SET_DOWN_H / 2;
}

/** How far the worst-placed foot is below the surface (dx, dz) ahead of it. */
function footRise(prop, centre, quat, dx, dz) {
  var h = prop.tuning.dragHalf, best = -Infinity;
  [-1, 1].forEach(function (sx) {
    [-1, 1].forEach(function (sz) {
      var foot = boatWorldToLocalDir(new THREE.Vector3(sx * h.x, -h.y, sz * h.z).applyQuaternion(quat));
      best = Math.max(best, stepSurfaceY(centre.x + foot.x + dx, centre.z + foot.z + dz) - centre.y - foot.y);
    });
  });
  return best;
}

/** Forces for one substep. Returns false when the grip has slipped. */
export function applyDragForce(hold, body, grabWorld, target, r) {
  var prop = hold.prop, m = prop.mass;
  var quat = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  var com = body.worldCom(), lv = body.linvel(), av = body.angvel();
  var centre = boatWorldToLocalPoint(body.translation());
  var grab = boatWorldToLocalPoint(grabWorld);
  var want = boatWorldToLocalPoint(target);
  var tilt = dragTilt(body);
  var magnet = magnetReach(prop);   // a magnet in reach leans it over: give way

  // Keep its middle clear of your body: looking down shortens the reach.
  var cx = want.x + centre.x - grab.x - player.x;
  var cz = want.z + centre.z - grab.z - player.z;
  var gap = Math.hypot(cx, cz);
  if (gap < DRAG_BODY_GAP) {
    if (gap < 0.05) { cx = centre.x - player.x; cz = centre.z - player.z; }
    var len = Math.hypot(cx, cz) || 1;
    want.x += cx / len * (DRAG_BODY_GAP - gap);
    want.z += cz / len * (DRAG_BODY_GAP - gap);
  }

  // Only the distance along the floor strains the grip; the hand hovers above.
  var ex = want.x - grab.x, ez = want.z - grab.z, dist = Math.hypot(ex, ez);
  if (dist > FREE_BREAK_DIST) return false;
  if (dist > FREE_STRAIN_DIST && tilt < 0.35) {
    hold.breakTimer += PHYS_DT;
    if (hold.breakTimer > 0.3) return false;
  } else {
    hold.breakTimer = Math.max(0, hold.breakTimer - PHYS_DT * 2);
  }

  var vb = boatPointVelocityWorld(com);
  var v = boatWorldToLocalDir({ x: lv.x - vb.x, y: lv.y - vb.y, z: lv.z - vb.z });
  // Together with its other half, a resting hand must not tease it out again:
  // only a hand that has really moved off pulls.
  var together = magnet && prop.magnet.connected;
  var slack = together ? Math.max(0, 1 - MAGNET_HAND_SLACK / (dist || 1)) : 1;
  var fx = m * (60 * ex * slack - 9 * v.x), fz = m * (60 * ez * slack - 9 * v.z);
  var fl = Math.hypot(fx, fz), cap = m * 9.81 * 2;
  if (fl > cap) { fx *= cap / fl; fz *= cap / fl; }

  // Let it draw the object in.
  if (magnet && !together) {
    var give = 1 - 0.9 * Math.min(1, 2 * magnet);
    fx *= give; fz *= give;
  }

  // Steps: once a foot is about to meet a riser, hoist just over it and let
  // it drop, so every step knocks. Only in line with the doorway.
  var fy = 0;
  if (!magnet && tilt < 0.8 && centre.x > DOORWAY_X_MIN && centre.x < DOORWAY_X_MAX) {
    var lead = dist > 0.03 ? 0.06 / dist : 0;
    var rise = footRise(prop, centre, quat, ex * lead, ez * lead);
    if (rise < DRAG_CLIMB_MAX && rise > (hold.climbing ? -0.01 : 0.012)) {
      hold.climbing = true;
      fy = m * (9.81 + 400 * (rise + 0.03) - 30 * v.y);
      // Ease off the pull until clear, or friction pins it to the riser.
      if (rise > 0.01) { fx *= 0.3; fz *= 0.3; }
    } else hold.climbing = false;
  } else hold.climbing = false;
  if (!hold.climbing && v.y < -DRAG_FALL_SPEED) fy = m * 25 * (-DRAG_FALL_SPEED - v.y);

  // At the height of its mass so the pull never tips it, and mostly in line.
  if (fy) body.addForce(boatLocalToWorldDir({ x: 0, y: fy, z: 0 }), true);
  var f = boatLocalToWorldDir({ x: fx, y: 0, z: fz });
  body.addForceAtPoint(f, {
    x: com.x + (grabWorld.x - com.x) * DRAG_YAW_LEVER,
    y: com.y,
    z: com.z + (grabWorld.z - com.z) * DRAG_YAW_LEVER
  }, true);

  // Upright: turn its own up onto the deck normal by the shortest way.
  hold.uprightBlend = Math.min(1, (hold.uprightBlend || 0) + PHYS_DT / DRAG_RIGHT_TIME);
  var up = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
  var axis = up.clone().cross(boatLocalToWorldDir({ x: 0, y: 1, z: 0 }));
  if (axis.lengthSq() < 1e-6) {
    // Exactly upside down there is no shortest way: roll over sideways.
    if (tilt > 1) axis.set(1, 0, 0).applyQuaternion(quat); else axis.set(0, 0, 0);
  } else axis.normalize();
  var kp = DRAG_UPRIGHT_KP * m * hold.uprightBlend, kd = DRAG_UPRIGHT_KD * m;
  var spin = new THREE.Vector3(av.x, av.y, av.z);
  spin.addScaledVector(up, -spin.dot(up));   // yaw belongs to the carry servo
  var tq = axis.multiplyScalar(kp * tilt).addScaledVector(spin, -kd)
    .clampLength(0, (tilt > 0.5 ? DRAG_RIGHTING_MAX_TORQUE : DRAG_UPRIGHT_MAX_TORQUE) * m)
    .multiplyScalar(Math.max(0, 1 - 6 * magnet));
  body.addTorque({ x: tq.x, y: tq.y, z: tq.z }, true);
  return true;
}
