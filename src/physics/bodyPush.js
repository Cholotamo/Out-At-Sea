/**
 * @module physics/bodyPush
 * Soft player-vs-lid torque push, intent-based directional cabin door push with
 * passive swing blocking, and mass/momentum-tiered shin/torso push against
 * free dynamic props (passive shin-stop, tiny boot scoot, momentum knockback).
 */

import { THREE } from "../lib/three.js";
import { RADIUS } from "../config/boat.js";
import {
  PHYS_DT,
  PLAYER_BRACE_MOMENTUM,
  PLAYER_IMPACT_COOLDOWN_S,
  PLAYER_KNOCKBACK_GAIN,
  PLAYER_KNOCKBACK_MAX_SPEED,
  PROP_LIGHT_MAX_MASS,
  PROP_TINY_MAX_MASS
} from "../config/interaction.js";
import { PLAYER_WEIGHT_KG } from "../config/sea.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { handState } from "../state/hands.js";
import { physicsState } from "../state/physics.js";
import { playerFeetY } from "../player/silhouette.js";
import { heldAsWhole, holdForProp, holdsForProp } from "../interaction/handHelpers.js";
import {
  activeBoatQuat,
  boatLocalToWorldDir,
  boatLocalToWorldPoint,
  boatPointVelocityWorld,
  boatWorldToLocalDir,
  boatWorldToLocalPoint
} from "./boatPhysics.js";
import { applyDrawerBodyPush } from "./drawers.js";
import { jointAngle, jointOmega, slides } from "./jointForces.js";

export function colliderBoxSDF(spec, px, py, pz) {
  var dx = Math.abs(px - spec.offset.x) - spec.hx;
  var dy = Math.abs(py - spec.offset.y) - spec.hy;
  var dz = Math.abs(pz - spec.offset.z) - spec.hz;
  var ox = Math.max(dx, 0), oy = Math.max(dy, 0),
      oz = Math.max(dz, 0);
  return Math.hypot(ox, oy, oz) +
    Math.min(Math.max(dx, Math.max(dy, dz)), 0);
}
// Where the torso capsule sits for the body push. Feet
// are blocked by the full coaming footprint, so standing
// fore or aft of the hatch your chest leans over the
// coaming toward the lid: the capsule shifts up to
// lean.amount toward the footprint, fading in as you
// close the last stretch and fading out toward the
// corners, so a shoulder brushing past abeam the hatch
// (pz inside the footprint's z range) never leans and
// barely nudges the lid. The closed lid stays clear of
// the leaned capsule from every side, so a shut hatch
// still registers no contact and takes no torque.
export function bodyPushCapsulePos(item, cfg, px, pz) {
  var lean = cfg.lean;
  if (!lean || (pz >= lean.minZ && pz <= lean.maxZ)) {
    return { x: px, z: pz };
  }
  var distZ = pz < lean.minZ ? lean.minZ - pz : pz - lean.maxZ;
  var nearZ = Math.max(0, Math.min(1, (0.8 - distZ) / 0.45));
  var centred = Math.max(0, Math.min(1,
    (lean.halfX + 0.36 - Math.abs(px)) / 0.36));
  var amount = lean.amount * nearZ * centred;
  return { x: px, z: pz + (pz < lean.minZ ? amount : -amount) };
}
// Hinge -> free-edge segment of a constrained item with a
// player blocker (the cabin door), in world XZ. Shared by
// the body-push lean and the player segment collision.
export function doorSegmentEnds(item) {
  var anchor = item.joint.anchor;
  var len = item.playerBlocker ? item.playerBlocker.length : 0;
  var ex = anchor.x + len, ez = anchor.z;
  if (item.body) {
    var r = item.body.rotation();
    var qRel = activeBoatQuat().clone().invert()
      .multiply(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    var v = new THREE.Vector3(len, 0, 0).applyQuaternion(qRel);
    ex = anchor.x + v.x; ez = anchor.z + v.z;
  }
  return { ax: anchor.x, az: anchor.z, bx: ex, bz: ez };
}
function applyDoorBodyPush(item, px, pz) {
  var cfg = item.bodyPush, body = item.body;
  var st = item.bodyPushState;
  st.active = false;
  st.sign = 0;
  st.approach = 0;
  st.torque = 0;
  if (holdForProp(item)) return;

  var t = boatWorldToLocalPoint(body.translation());
  var spec = item.colliderSpec;
  var feetY = playerFeetY();
  var doorMinY = t.y + spec.offset.y - spec.hy;
  var doorMaxY = t.y + spec.offset.y + spec.hy;
  if (feetY + cfg.segTop < doorMinY || feetY + cfg.segBot > doorMaxY) return;

  var seg = doorSegmentEnds(item);
  var abx = seg.bx - seg.ax, abz = seg.bz - seg.az;
  var len2 = abx * abx + abz * abz || 1;
  var u = Math.max(0, Math.min(1,
    ((px - seg.ax) * abx + (pz - seg.az) * abz) / len2));
  var cx = seg.ax + abx * u, cz = seg.az + abz * u;
  var dx = px - cx, dz = pz - cz;
  var dist = Math.hypot(dx, dz);
  var minDist = RADIUS + (item.playerBlocker ? item.playerBlocker.radius : 0.045);
  var gap = dist - minDist;
  var maxMargin = Math.max(cfg.contactMargin, cfg.blockMargin);
  if (gap > maxMargin) return;

  var nx, nz;
  if (dist > 1e-6) {
    nx = dx / dist;
    nz = dz / dist;
  } else {
    var segLen = Math.sqrt(len2);
    nx = -abz / segLen;
    nz = abx / segLen;
  }

  var axis = item.joint.axis;
  var rx = cx - seg.ax, rz = cz - seg.az;
  var signedLever = (rx * nz - rz * nx) * axis.y;
  var lever = Math.abs(signedLever);
  if (lever <= cfg.minLever) return;
  var pushSign = signedLever > 0 ? 1 : -1;
  var theta = jointAngle(item);
  var omega = jointOmega(item);
  var limits = item.joint.limits;

  var activeMag = 0;
  if (gap <= cfg.contactMargin) {
    var intended = -(player.vx * nx + player.vz * nz);
    if (intended > cfg.minIntent) {
      var vDoorAway = omega * signedLever;
      var targetSpeed = intended * cfg.pushSpeedFactor;
      var dv = targetSpeed - vDoorAway;
      if (dv > 0) {
        var force = Math.min(cfg.maxForce, cfg.pushGain * dv);
        activeMag = Math.min(
          pushSign > 0 ? cfg.maxTorqueOpen : cfg.maxTorqueClose,
          force * lever);
        if (pushSign < 0) {
          activeMag *= Math.max(0, Math.min(1, (theta - limits[0]) / 0.05));
        } else {
          activeMag *= Math.max(0, Math.min(1, (limits[1] - theta) / 0.05));
        }
      }
    }
  }

  var passiveMag = 0;
  if (gap <= cfg.blockMargin) {
    var vDoorInto = -omega * signedLever;
    var vPlayerAway = Math.max(0, player.vx * nx + player.vz * nz);
    var vRelInto = vDoorInto - vPlayerAway;
    if (vRelInto > 0.005) {
      var inertia = (item.servo && item.servo.inertia) || 3.6;
      var omegaExcess = vRelInto / lever;
      var brakeMag = Math.min(
        cfg.blockMaxTorque,
        inertia * omegaExcess / (1.5 * PHYS_DT));
      passiveMag += brakeMag;
    }
    if (gap <= cfg.holdMargin) {
      var detent = item.detentTorque || 0;
      var detentInto = -detent * pushSign;
      if (detentInto > 0) {
        var canCreepInto = detent < 0
          ? theta > limits[0] + 0.015
          : theta < limits[1] - 0.015;
        if (canCreepInto) {
          passiveMag += Math.min(cfg.blockHoldTorque, detentInto);
        }
      }
    }
  }

  var mag = Math.max(activeMag, passiveMag);
  if (mag <= 0.01) return;
  st.active = true;
  st.sign = pushSign;
  st.torque = pushSign * mag;
  var axisW = boatLocalToWorldDir(axis);
  body.addTorque({ x: axisW.x * st.torque, y: axisW.y * st.torque,
                   z: axisW.z * st.torque }, true);
}
export function applyBodyPush(item, px, pz, pvx, pvz) {
  if (slides(item) && item.body) { applyDrawerBodyPush(item, px, pz); return; }
  var cfg = item.bodyPush, body = item.body;
  if (!cfg || !body) return;
  if (cfg.mode === "doorIntent") {
    applyDoorBodyPush(item, px, pz);
    return;
  }
  var st = item.bodyPushState;
  var target = 0;
  if (holdForProp(item)) {
    st.active = false; st.sign = 0; st.approach = 0;
  } else {
    var spec = item.colliderSpec, axis = item.joint.axis;
    var t = boatWorldToLocalPoint(body.translation());
    var r = body.rotation();
    var quat = activeBoatQuat().clone().invert()
      .multiply(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    var invQ = quat.clone().invert();
    // Torso capsule segment (leaned over the coaming
    // when standing fore/aft of it), boat-local -> lid-local.
    // Push direction below still keys off the feet (pz).
    var cap = bodyPushCapsulePos(item, cfg, px, pz);
    var a = new THREE.Vector3(cap.x, playerFeetY() + cfg.segBot, cap.z)
      .sub(t).applyQuaternion(invQ);
    var b = new THREE.Vector3(cap.x, playerFeetY() + cfg.segTop, cap.z)
      .sub(t).applyQuaternion(invQ);
    function sdfAt(u) {
      return colliderBoxSDF(spec,
        a.x + (b.x - a.x) * u,
        a.y + (b.y - a.y) * u,
        a.z + (b.z - a.z) * u);
    }
    var lo = 0, hi = 1, gr = (Math.sqrt(5) - 1) / 2;
    var c = hi - gr * (hi - lo), d = lo + gr * (hi - lo);
    var fc = sdfAt(c), fd = sdfAt(d);
    for (var i = 0; i < 24; i++) {
      if (fc < fd) {
        hi = d; d = c; fd = fc; c = hi - gr * (hi - lo); fc = sdfAt(c);
      } else {
        lo = c; c = d; fc = fd; d = lo + gr * (hi - lo); fd = sdfAt(d);
      }
    }
    var u = (lo + hi) / 2;
    var p = new THREE.Vector3(
      a.x + (b.x - a.x) * u,
      a.y + (b.y - a.y) * u,
      a.z + (b.z - a.z) * u);
    var sdf = colliderBoxSDF(spec, p.x, p.y, p.z);
    var pen = cfg.radius - sdf;
    // Contact point + outward normal, lid-local. Outside
    // the box it is the closest box point; inside, the
    // nearest face (only its lever magnitude is used —
    // direction comes from the latched side rule below).
    var q = new THREE.Vector3(
      Math.max(spec.offset.x - spec.hx,
        Math.min(spec.offset.x + spec.hx, p.x)),
      Math.max(spec.offset.y - spec.hy,
        Math.min(spec.offset.y + spec.hy, p.y)),
      Math.max(spec.offset.z - spec.hz,
        Math.min(spec.offset.z + spec.hz, p.z)));
    var nL;
    if (sdf > 0) {
      nL = p.clone().sub(q);
      var nl = nL.length() || 1;
      nL.multiplyScalar(1 / nl);
    } else {
      var dx = Math.abs(p.x - spec.offset.x) - spec.hx;
      var dy = Math.abs(p.y - spec.offset.y) - spec.hy;
      var dz = Math.abs(p.z - spec.offset.z) - spec.hz;
      q.copy(p);
      if (dx >= dy && dx >= dz) {
        var sx = p.x >= spec.offset.x ? 1 : -1;
        nL = new THREE.Vector3(sx, 0, 0);
        q.x = spec.offset.x + sx * spec.hx;
      } else if (dy >= dz) {
        var sy = p.y >= spec.offset.y ? 1 : -1;
        nL = new THREE.Vector3(0, sy, 0);
        q.y = spec.offset.y + sy * spec.hy;
      } else {
        var sz = p.z >= spec.offset.z ? 1 : -1;
        nL = new THREE.Vector3(0, 0, sz);
        q.z = spec.offset.z + sz * spec.hz;
      }
    }
    var n = nL.clone().applyQuaternion(quat);
    var rv = q.clone().applyQuaternion(quat); // hinge -> contact
    // Lever: tangential part of the contact force about
    // the hinge axis, magnitude only.
    var cx = rv.y * (-n.z) - rv.z * (-n.y);
    var cy = rv.z * (-n.x) - rv.x * (-n.z);
    var cz = rv.x * (-n.y) - rv.y * (-n.x);
    var signedLever = cx * axis.x + cy * axis.y + cz * axis.z;
    var lever = Math.abs(signedLever);
    var contactS = -q.z; // distance along lid from hinge
    var sideSign;
    if (pz > item.joint.anchor.z + cfg.hingeSideOffset) {
      sideSign = cfg.hingeSideSign;
    } else if (contactS > cfg.freeEdgeS) {
      sideSign = cfg.freeEdgeSign;
    } else {
      sideSign = signedLever > 0 ? 1 : -1;
    }
    if (pen <= -0.035) { st.active = false; st.sign = 0; }
    if (pen > cfg.deadzone && lever > 0.04) {
      if (!st.active) { st.active = true; st.sign = sideSign; }
      else if (pen < 0.025) { st.sign = sideSign; }
    }
    var theta = jointAngle(item);
    var omega = jointOmega(item);
    var rAlong = rv.x * axis.x + rv.y * axis.y + rv.z * axis.z;
    var rPerp = Math.sqrt(Math.max(0.000001,
      rv.lengthSq() - rAlong * rAlong));
    var signT = st.sign || sideSign;
    // Push tangent: axis x r, signed, normalised.
    var txv = (axis.y * rv.z - axis.z * rv.y) * signT / rPerp;
    var tzv = (axis.x * rv.y - axis.y * rv.x) * signT / rPerp;
    var raw = pvx * txv + pvz * tzv - omega * signT * rPerp;
    raw = Math.max(-2.5, Math.min(2.5, raw));
    var approachGoal = pen > -0.02 ? raw : 0;
    st.approach += (approachGoal - st.approach) *
      (1 - Math.exp(-PHYS_DT / 0.045));
    if (pen > cfg.deadzone && st.active && st.sign !== 0 &&
        lever > 0.04) {
      var springF = cfg.kpF *
        Math.min(pen - cfg.deadzone, cfg.penCap);
      var damperF = Math.max(-cfg.damperCap,
        Math.min(cfg.damperCap, cfg.kdF * st.approach));
      var force = Math.max(0,
        Math.min(cfg.maxForce, springF + damperF));
      var mag = Math.min(
        st.sign > 0 ? cfg.maxTorqueOpen : cfg.maxTorqueClose,
        force * lever);
      var omegaPush = omega * st.sign;
      var fadeStart = st.sign < 0 ? 0.7 : 0.9;
      var fadeEnd = st.sign < 0 ? 1.4 : 1.8;
      if (omegaPush > fadeStart) {
        mag *= Math.max(0,
          1 - (omegaPush - fadeStart) / (fadeEnd - fadeStart));
      }
      var limits = item.joint.limits;
      if (st.sign < 0) {
        mag *= Math.max(0, Math.min(1, (theta - limits[0]) / 0.07));
      } else {
        mag *= Math.max(0, Math.min(1, (limits[1] - theta) / 0.07));
      }
      target = st.sign * mag;
    }
  }
  st.torque += (target - st.torque) *
    (1 - Math.exp(-PHYS_DT / 0.038));
  if (target === 0 && Math.abs(st.torque) < 0.01) st.torque = 0;
  if (st.torque !== 0) {
    var axW = boatLocalToWorldDir(item.joint.axis);
    body.addTorque({ x: axW.x * st.torque, y: axW.y * st.torque,
                     z: axW.z * st.torque }, true);
  }
}
/* ---------- Capped body push: torso/shins vs free props ----------
   The player used to meet free props only through the
   kinematic capsule mirrored into Rapier. That capsule
   cannot yield, so walking a crate into the cabin door
   gave the solver an infinite force to resolve: the
   crate was squeezed through the slab it was barricading.
   Amnesia's answer, clean-room: the character yields and
   only ever applies a capped push. So the capsule is now
   a sensor (no solver contact at all) and the body meets
   free props the same way it meets a lid — manually:
   - resolvePlayerCollision keeps the player circle a
     radius clear of the prop's footprint, so a crate
     blocks and slides you like a wall, the bob stops
     when you are wedged, and a prop shoved into you
     (door swing, thrown crate) pushes you aside instead
     of being squeezed by an immovable capsule.
   - applyPropBodyPush turns walking into the prop into
     a capped force at the contact point: a velocity
     servo toward a per-prop fraction of your intended
     speed, plus deck-friction feedforward so a steady
     shove actually slides the crate, hard-capped per
     prop. Wedged against the door the force maxes out,
     you stop, and crate and door stay put — nothing in
     the chain can apply infinite force any more.
   Held and freshly released (release-grace) props are
   exempt from both halves, so grabbing and dropping at
   your feet stay clean. The footprint is the prop's
   oriented box clipped to body height and projected to
   the deck plane — a convex polygon, exact for a yawed
   crate's corners and a tipped bucket alike, and empty
   for a prop wholly above your head or below deck in
   the hold, so neither blocks you. */
export function propFootprint(prop) {
  if (!prop.body) return null;
  var t = boatWorldToLocalPoint(prop.body.translation());
  var r = prop.body.rotation();
  var quat = activeBoatQuat().clone().invert()
    .multiply(new THREE.Quaternion(r.x, r.y, r.z, r.w));
  var h = prop.pushHalf;
  var corners = [];
  [-1, 1].forEach(function (sx) {
    [-1, 1].forEach(function (sy) {
      [-1, 1].forEach(function (sz) {
        corners.push(new THREE.Vector3(sx * h.x, sy * h.y, sz * h.z)
          .applyQuaternion(quat)
          .add(t));
      });
    });
  });
  var yLo = playerFeetY() + 0.02, yHi = playerFeetY() + 1.7;
  var minY = Infinity, maxY = -Infinity;
  corners.forEach(function (c) {
    minY = Math.min(minY, c.y); maxY = Math.max(maxY, c.y);
  });
  if (maxY < yLo || minY > yHi) return null;
  var pts = [];
  corners.forEach(function (c) {
    if (c.y >= yLo && c.y <= yHi) pts.push({ x: c.x, z: c.z });
  });
  // Box edges (corner index bits x=4,y=2,z=1 in the loop
  // order above): add where each edge crosses the body
  // height band, so a prop straddling head or shin
  // height still projects its true footprint there.
  for (var i = 0; i < 8; i++) {
    [1, 2, 4].forEach(function (bit) {
      var j = i ^ bit;
      if (j <= i) return;
      var a = corners[i], b = corners[j];
      [yLo, yHi].forEach(function (y) {
        if ((a.y - y) * (b.y - y) < 0) {
          var u = (y - a.y) / (b.y - a.y);
          pts.push({ x: a.x + (b.x - a.x) * u,
                     z: a.z + (b.z - a.z) * u });
        }
      });
    });
  }
  if (pts.length < 3) return null;
  // Convex hull (monotone chain) in the XZ plane.
  pts.sort(function (a, b) { return a.x - b.x || a.z - b.z; });
  function cross(o, a, b) {
    return (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  }
  var lower = [], upper = [], i2, p;
  for (i2 = 0; i2 < pts.length; i2++) {
    p = pts[i2];
    while (lower.length >= 2 &&
           cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  for (i2 = pts.length - 1; i2 >= 0; i2--) {
    p = pts[i2];
    while (upper.length >= 2 &&
           cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop(); upper.pop();
  var hull = lower.concat(upper);
  if (hull.length < 3) return null;
  return { hull: hull, minY: minY, maxY: maxY };
}
// Signed distance from the player axis to the prop
// footprint: negative inside. Normal points from the
// prop toward the player; (cx,cz) is the closest
// footprint point, where the push force is applied.
export function playerPropContact(prop, px, pz) {
  if (prop.whole) {   // many parts: skip the ones that are nowhere near
    var c = boatWorldToLocalPoint(prop.body.translation());
    if (Math.hypot(c.x - px, c.z - pz) > prop.boundRadius + RADIUS + 0.1) return null;
  }
  var fp = propFootprint(prop);
  if (!fp) return null;
  var hull = fp.hull, inside = true;
  var best = null;
  for (var i = 0; i < hull.length; i++) {
    var a = hull[i], b = hull[(i + 1) % hull.length];
    var ex = b.x - a.x, ez = b.z - a.z;
    var len2 = ex * ex + ez * ez || 1;
    // Hull is CCW in (x,z): interior is left of each edge.
    if (ex * (pz - a.z) - ez * (px - a.x) < 0) inside = false;
    var u = Math.max(0, Math.min(1,
      ((px - a.x) * ex + (pz - a.z) * ez) / len2));
    var cx = a.x + ex * u, cz = a.z + ez * u;
    var dx = px - cx, dz = pz - cz;
    var d = Math.hypot(dx, dz);
    if (!best || d < best.d) {
      var len = Math.sqrt(len2);
      best = { d: d, cx: cx, cz: cz,
               // Outward edge normal (CCW hull).
               enx: ez / len, enz: -ex / len, dx: dx, dz: dz };
    }
  }
  if (inside) {
    return { dist: -best.d, nx: best.enx, nz: best.enz,
             cx: best.cx, cz: best.cz,
             minY: fp.minY, maxY: fp.maxY };
  }
  var nd = best.d || 1;
  return { dist: best.d,
           nx: best.d > 1e-9 ? best.dx / nd : best.enx,
           nz: best.d > 1e-9 ? best.dz / nd : best.enz,
           cx: best.cx, cz: best.cz,
           minY: fp.minY, maxY: fp.maxY };
}
export function propPushWeight(prop) {
  return prop.pushWeight != null ? prop.pushWeight : prop.mass;
}
export function propPushTier(prop) {
  if (prop.pushTier) return prop.pushTier;
  var w = propPushWeight(prop);
  if (w < PROP_TINY_MAX_MASS) return "tiny";
  if (w < PROP_LIGHT_MAX_MASS) return "light";
  return "heavy";
}
export function applyPropBodyPush(prop, px, pz) {
  // Physics-time cooldown ticks every substep even when not in contact so
  // synchronous test loops stay deterministic.
  if (prop.impactKnockCooldown > 0) {
    prop.impactKnockCooldown = Math.max(0, prop.impactKnockCooldown - PHYS_DT);
  }
  prop.bodyPushContact = false;
  if (!prop.body || prop.releaseGrace ||
      prop.pocketedSide || heldAsWhole(prop)) return;
  var contact = playerPropContact(prop, px, pz);
  if (!contact || contact.dist - RADIUS > 0.07) return;
  var tW = prop.body.translation();
  var lv = prop.body.linvel();
  var bptv = boatPointVelocityWorld(tW);
  var vRelLocal = boatWorldToLocalDir({
    x: lv.x - bptv.x,
    y: lv.y - bptv.y,
    z: lv.z - bptv.z
  });
  var pen = Math.max(0, RADIUS - contact.dist);
  var vPropTowardPlayer = vRelLocal.x * contact.nx + vRelLocal.z * contact.nz;
  // Intended velocity into the prop (player.vx/vz is the
  // smoothed input velocity; blocked by the crate it
  // stays at walking intent, which is exactly the lean
  // a real shove keeps applying). Tangential walking
  // slides around the prop and pushes nothing.
  var intended = -(player.vx * contact.nx +
                   player.vz * contact.nz);
  var playerAway = Math.max(0, -intended);
  var vImpact = Math.max(0, vPropTowardPlayer - playerAway);
  var weight = propPushWeight(prop);
  var tier = propPushTier(prop);

  // Force/momentum knockback (any tier): a slow rolling prop stays under the
  // brace threshold and cannot move a standing player, while a fast or very
  // heavy impact above PLAYER_BRACE_MOMENTUM imparts damped stagger velocity.
  if (contact.dist - RADIUS <= 0.03 && prop.impactKnockCooldown <= 0) {
    var momentum = weight * vImpact;
    if (momentum > PLAYER_BRACE_MOMENTUM) {
      var excess = momentum - PLAYER_BRACE_MOMENTUM;
      var knockSpeed = Math.min(PLAYER_KNOCKBACK_MAX_SPEED,
        PLAYER_KNOCKBACK_GAIN * excess / (weight + PLAYER_WEIGHT_KG));
      player.knockVx += contact.nx * knockSpeed;
      player.knockVz += contact.nz * knockSpeed;
      var kMag = Math.hypot(player.knockVx, player.knockVz);
      if (kMag > PLAYER_KNOCKBACK_MAX_SPEED) {
        var kScale = PLAYER_KNOCKBACK_MAX_SPEED / kMag;
        player.knockVx *= kScale;
        player.knockVz *= kScale;
      }
      prop.impactKnockCooldown = PLAYER_IMPACT_COOLDOWN_S;
    }
  }

  var contactY = Math.max(contact.minY + 0.04,
    Math.min(contact.maxY - 0.04,
      playerFeetY() + prop.pushHeight));
  if (!(contactY > contact.minY)) {
    contactY = (contact.minY + contact.maxY) / 2;
  }

  var fx = 0, fz = 0;
  if (tier === "tiny") {
    var walkSpd = Math.hypot(player.vx, player.vz);
    if (contact.dist < RADIUS + 0.02 && walkSpd > 0.1) {
      var wx = player.vx / walkSpd, wz = player.vz / walkSpd;
      var dirX = 0.7 * wx + 0.3 * (-contact.nx);
      var dirZ = 0.7 * wz + 0.3 * (-contact.nz);
      var dirLen = Math.hypot(dirX, dirZ) || 1;
      dirX /= dirLen; dirZ /= dirLen;
      var vAlongDir = vRelLocal.x * dirX + vRelLocal.z * dirZ;
      var dvTiny = Math.max(0, 0.35 * walkSpd - vAlongDir);
      var scootCap = Math.min(prop.pushMaxForce, prop.tuning.scootForce || 6.0);
      var tinyForce = Math.min(scootCap,
        prop.mass * 5.0 * dvTiny +
        prop.pushMu * prop.mass * 9.81 * Math.min(1, dvTiny / 0.25));
      if (tinyForce <= 0.2) return;
      fx = dirX * tinyForce;
      fz = dirZ * tinyForce;
    } else if (pen > 0 && vPropTowardPlayer > 0.05) {
      var tinyStop = Math.min(prop.pushMaxForce,
        prop.mass * (260 * pen + 22 * vPropTowardPlayer));
      if (tinyStop <= 0.2) return;
      fx = -contact.nx * tinyStop;
      fz = -contact.nz * tinyStop;
    } else {
      return;
    }
  } else {
    var activeForce = 0;
    if (intended > 0.03) {
      var target = intended * prop.pushSpeedFactor;
      var vAlong = -(vRelLocal.x * contact.nx + vRelLocal.z * contact.nz);
      var dv = target - vAlong;
      // Friction feedforward, faded in with the speed
      // deficit so it never launches a prop already moving
      // at target speed, and a gentle lean stays under
      // static friction and moves nothing.
      var ff = prop.pushMu * prop.mass * 9.81 *
        Math.max(0, Math.min(1, dv / 0.3)) *
        Math.max(0, Math.min(1, intended / 0.4));
      activeForce = Math.max(0, Math.min(prop.pushMaxForce,
        prop.mass * prop.pushGain * dv + ff));
    }
    var passiveForce = pen > 0
      ? Math.min(prop.pushMaxForce,
        prop.mass * (260 * pen + 22 * Math.max(0, vPropTowardPlayer)))
      : 0;
    var force = Math.max(activeForce, passiveForce);
    if (force <= 0.5) return;
    fx = -contact.nx * force;
    fz = -contact.nz * force;
  }

  var fWorld = boatLocalToWorldDir({ x: fx, y: 0, z: fz });
  var pWorld = boatLocalToWorldPoint({ x: contact.cx, y: contactY, z: contact.cz });
  // Rapier forces persist across steps: clear before
  // applying, and stepPhysics clears again after the
  // step, so a released contact never leaves a ghost
  // force accelerating the prop.
  prop.body.resetForces(true);
  prop.body.resetTorques(true);
  prop.body.addForceAtPoint(
    { x: fWorld.x, y: fWorld.y, z: fWorld.z },
    { x: pWorld.x, y: pWorld.y, z: pWorld.z }, true);
  prop.bodyPushContact = true;
}
