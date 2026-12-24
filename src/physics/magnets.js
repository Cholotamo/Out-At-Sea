/**
 * @module physics/magnets
 * Special interactions as magnets: a limited pull between a spot on a loose
 * object and a spot on a fixture. It starts only from the hand, then holds by
 * itself. Nothing watches for hits: whatever moves the object out of the pull's
 * reach has parted them. What a connection does (the wedged chair keeping the
 * door shut) comes from contact and friction, not from locking the fixture.
 * Hooks are the exception: what hangs on one is held by a joint, so it swings
 * freely, nothing knocks it off, and only the hand takes it down.
 */

import { THREE } from "../lib/three.js";
import {
  HOOK_CATCH_DIST,
  HOOK_SWING_DAMP,
  HOOK_YAW,
  MAGNETS,
  MAGNET_CLICK_ANGLE,
  MAGNET_CLICK_DIST,
  MAGNET_DAMPING,
  MAGNET_RATTLE_GAP_S,
  MAGNET_RATTLE_OMEGA
} from "../config/magnets.js";
import { PHYS_DT } from "../config/interaction.js";
import { GROUPS_CONSTRAINED, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { notifyMagnetClick, notifyMagnetRattle } from "../audio/index.js";
import {
  boatLocalToWorldPoint,
  boatPointVelocityWorld,
  boatWorldToLocalPoint
} from "./boatPhysics.js";
import { computeHandTarget } from "./handPhysics.js";
import { jointAngle, jointOmega } from "./jointForces.js";

function quatOf(body) {
  var r = body.rotation();
  return new THREE.Quaternion(r.x, r.y, r.z, r.w);
}
function pointOf(body, quat, local) {
  var t = body.translation();
  return new THREE.Vector3(local.x, local.y, local.z).applyQuaternion(quat)
    .add(new THREE.Vector3(t.x, t.y, t.z));
}

/** Bind the pairs and build the fixtures' stops; after all bodies exist. */
export function initMagnets() {
  MAGNETS.forEach(function (cfg) {
    var prop = worldState.props.find(function (p) { return p.name === cfg.prop; });
    if (cfg.hook) {
      prop.magnet = { cfg: cfg, prop: prop, reach: 0, connected: false, parted: false, joint: null };
      worldState.magnets.push(prop.magnet);
      hangUp(prop);
      return;
    }
    var fixture = worldState.constrainedInteractables.find(function (c) { return c.name === cfg.fixture; });
    var stop = physicsState.world.createCollider(
      globalThis.RAPIER.ColliderDesc.cuboid(cfg.stop.half.x, cfg.stop.half.y, cfg.stop.half.z)
        .setTranslation(cfg.stop.at.x, cfg.stop.at.y, cfg.stop.at.z)
        .setMass(0).setFriction(0.8).setCollisionGroups(GROUPS_CONSTRAINED), fixture.body);
    stop.setEnabled(false);
    physicsState.colliderMeta.set(stop.handle, { kind: "constrained", item: fixture, material: "metal" });
    var magnet = {
      cfg: cfg, prop: prop, fixture: fixture, stop: stop, stopOn: false,
      reach: 0,             // 0 out of reach .. 1 together, scales how much the hand yields
      connected: false, parted: false, rattleIn: 0, lastOmega: 0
    };
    prop.magnet = magnet;
    worldState.magnets.push(magnet);
  });
}

/** How strongly a magnet has hold of this prop right now, 0..1. */
export function magnetReach(prop) {
  return prop.magnet ? prop.magnet.reach : 0;
}

function setConnected(m, on) {
  if (m.connected === on) return;
  m.connected = on;
  var grip = on ? m.cfg.footFriction : m.prop.colliderFriction;
  m.prop.colliderSpecs.forEach(function (spec, i) {
    if (spec.foot) m.prop.colliders[i].setFriction(grip);
  });
  if (on) {
    var at = boatWorldToLocalPoint(m.prop.body.translation());
    m.lastOmega = 0;
    notifyMagnetClick(m.prop, at.x, at.z);
  }
}

function applyMagnet(m) {
  var cfg = m.cfg, prop = m.prop, body = prop.body, held = !!holdForProp(prop);
  m.reach = 0;
  if (!held) m.parted = false;
  // Only the hand can bring them together.
  if (!m.connected && (!held || jointAngle(m.fixture) > cfg.fixtureMaxAngle)) return;

  var quat = quatOf(body), fixQuat = quatOf(m.fixture.body);
  var spot = pointOf(body, quat, cfg.spot);
  var gap = pointOf(m.fixture.body, fixQuat, cfg.fixtureSpot).sub(spot);
  var dist = gap.length(), pull = m.connected ? cfg.hold : cfg.draw;
  if (dist >= pull.range) {
    // Pulled apart in the hand, it is not drawn straight back in: it has to be
    // taken away and brought back first.
    m.parted = m.connected && held;
    setConnected(m, false);
    return;
  }
  if (m.parted) return;

  // Turn that would bring it to rest: square on, leaning in.
  var err = fixQuat.clone().multiply(new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(1, 0, 0), -cfg.lean)).multiply(quat.clone().invert());
  if (err.w < 0) err.set(-err.x, -err.y, -err.z, -err.w);
  var angle = 2 * Math.acos(Math.min(1, err.w));
  if (!m.connected) {
    var back = new THREE.Vector3(0, 0, -1).applyQuaternion(quat)
      .applyQuaternion(fixQuat.clone().invert());
    if (Math.abs(Math.atan2(back.x, -back.z)) > cfg.facing) return;
  }

  var fade = 1 - (dist / pull.range) * (dist / pull.range);
  m.reach = fade;
  if (dist < MAGNET_CLICK_DIST && angle < MAGNET_CLICK_ANGLE) setConnected(m, true);

  var com = body.worldCom(), lv = body.linvel(), av = body.angvel(), vb = boatPointVelocityWorld(spot);
  var arm = spot.clone().sub(new THREE.Vector3(com.x, com.y, com.z));
  var vel = new THREE.Vector3(av.x, av.y, av.z).cross(arm)
    .add(new THREE.Vector3(lv.x - vb.x, lv.y - vb.y, lv.z - vb.z));
  var force = gap.multiplyScalar(pull.force * Math.min(1, dist / 0.02) / (dist || 1))
    .addScaledVector(vel, -MAGNET_DAMPING).clampLength(0, pull.force).multiplyScalar(fade);
  var s = Math.sqrt(Math.max(1e-9, 1 - err.w * err.w));
  var torque = new THREE.Vector3(err.x, err.y, err.z).multiplyScalar(angle / s * pull.turn * 4)
    .addScaledVector(new THREE.Vector3(av.x, av.y, av.z), -pull.turn * 0.4)
    .clampLength(0, pull.turn).multiplyScalar(fade);
  // Forces persist in Rapier; the hand or a body push has already cleared them.
  if (!held && !prop.bodyPushContact && !prop.waterForceActive) {
    body.resetForces(true);
    body.resetTorques(true);
  }
  // The fixture feels no pull back, or dragging the chair off would open the door.
  body.addForceAtPoint(force, spot, true);
  body.addTorque(torque, true);
}

/* ================= Hooks ================= */

/** Put a prop that has a hook straight onto it (spawn and return from the sea). */
export function hangUp(prop) {
  var m = prop.magnet;
  if (!m || !m.cfg.hook || m.connected) return;
  m.connected = true;
  m.parted = false;
  if (prop === worldState.lantern.prop) worldState.lantern.lit = true;
  m.joint = physicsState.world.createImpulseJoint(
    globalThis.RAPIER.JointData.spherical(m.cfg.hook, m.cfg.spot), physicsState.boatBody, prop.body, true);
}
/** Lift a prop off its hook, if it is on one. */
export function takeOffHook(prop) {
  var m = prop.magnet;
  if (!m || !m.joint) return;
  physicsState.world.removeImpulseJoint(m.joint, true);
  m.joint = null;
  prop.body.setAngularDamping(holdForProp(prop) ? prop.heldAngDamp : prop.restAngDamp);
  m.connected = false;
  m.parted = true;      // not drawn straight back: taken away first
}
function handGap(m, target) {
  return target.distanceTo(boatLocalToWorldPoint(m.cfg.hook));
}
/** Does the hook still carry this held prop? The hand pulls it off by going far enough. */
export function hookCarries(prop, handTarget) {
  var m = prop.magnet;
  if (!m || !m.joint) return false;
  if (handGap(m, handTarget) <= m.cfg.handSlack) return true;
  takeOffHook(prop);
  return false;
}

function applyHook(m) {
  var cfg = m.cfg, body = m.prop.body, hold = holdForProp(m.prop);
  m.reach = 0;
  if (!hold) m.parted = false;
  if (m.joint) {
    if (hold) return;
    body.setAngularDamping(HOOK_SWING_DAMP);
    // Turn the handle to lie across the hook. An impulse, as forces would linger.
    var av = body.angvel(), rel = quatOf(physicsState.boatBody).invert().multiply(quatOf(body));
    var yaw = 2 * Math.atan2(rel.y, rel.w) - cfg.yaw;
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    if (Math.abs(yaw) > 0.01 || Math.abs(av.y) > 0.01) {
      body.applyTorqueImpulse({ x: 0, y: -(HOOK_YAW.spring * yaw + HOOK_YAW.damp * av.y) * PHYS_DT, z: 0 }, false);
    }
    return;
  }
  if (!hold) return;
  var spot = pointOf(body, quatOf(body), cfg.spot);
  var gap = boatLocalToWorldPoint(cfg.hook).sub(spot), dist = gap.length();
  if (dist >= cfg.draw.range) { m.parted = false; return; }
  if (m.parted || handGap(m, computeHandTarget(hold)) > cfg.handSlack) return;
  m.reach = 1 - (dist / cfg.draw.range) * (dist / cfg.draw.range);
  if (dist < HOOK_CATCH_DIST) {
    hangUp(m.prop);
    var at = boatWorldToLocalPoint(body.translation());
    notifyMagnetClick(m.prop, at.x, at.z);
    return;
  }
  body.addForceAtPoint(gap.multiplyScalar(cfg.draw.force * m.reach / dist), spot, true);
}

function updateRattle(m) {
  m.rattleIn = Math.max(0, m.rattleIn - PHYS_DT);
  var omega = jointOmega(m.fixture);
  // A shake is a change of direction or a sudden stop against the rail.
  if (m.connected && holdForProp(m.fixture) && m.rattleIn <= 0 &&
      Math.abs(omega - m.lastOmega) > MAGNET_RATTLE_OMEGA) {
    m.rattleIn = MAGNET_RATTLE_GAP_S;
    var at = boatWorldToLocalPoint(m.prop.body.translation());
    notifyMagnetRattle(m.prop, Math.abs(omega - m.lastOmega), at.x, at.z);
  }
  m.lastOmega = omega;
}

/** Once per substep, after hand and body-push forces and before the step. */
export function applyMagnets() {
  worldState.magnets.forEach(function (m) {
    if (m.cfg.hook) { applyHook(m); return; }
    applyMagnet(m);
    // The handle is only in the way of a door pushing the rail up, never of a
    // hand taking the chair out from under it.
    var wantStop = m.connected && !holdForProp(m.prop);
    if (wantStop !== m.stopOn) {
      m.stopOn = wantStop;
      m.stop.setEnabled(wantStop);
    }
    updateRattle(m);
  });
}
