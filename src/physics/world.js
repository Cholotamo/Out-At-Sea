/**
 * @module physics/world
 * Rapier3D world initialization, static tugboat colliders, dynamic prop and
 * jointed interactable bodies, mesh interpolation, respawn, and fixed-step loop.
 */

import { THREE } from "../lib/three.js";
import { hasRapier, getRapier } from "../lib/rapier.js";
import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y } from "../config/boat.js";
import { PHYS_DT, POCKET_RESTORE_ANG_CAP, POCKET_RESTORE_LIN_CAP } from "../config/interaction.js";
import { showError } from "../state/runtime.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { handState } from "../state/hands.js";
import {
  GROUPS_CONSTRAINED,
  GROUPS_PLAYER,
  GROUPS_PROP,
  GROUPS_PROP_HELD,
  GROUPS_WORLD,
  physicsState
} from "../state/physics.js";
import { deckHalfWidth, deckHalfWidthWorld } from "../world/hull.js";
import { allInteractables } from "../world/interactables.js";
import { playerFeetY } from "../player/silhouette.js";
import { holdForProp, holdList, pocketAnimForProp } from "../interaction/handHelpers.js";
import { releaseGrab } from "../interaction/grab.js";
import { applyRotateTorque } from "../interaction/clutch.js";
import { applyJointForces } from "./jointForces.js";
import { applyBodyPush, applyPropBodyPush } from "./bodyPush.js";
import { applyGripServo, applyHandForce, applyJointServo, updateCarryYawState } from "./handPhysics.js";

export function restCollisionGroups(prop) {
  return prop.kind === "constrained" ?
    GROUPS_CONSTRAINED : GROUPS_PROP;
}


function addStaticCuboid(hx, hy, hz, x, y, z, yaw) {
  var desc = globalThis.RAPIER.ColliderDesc.cuboid(hx, hy, hz)
    .setTranslation(x, y, z)
    .setFriction(0.85).setRestitution(0.05)
    .setCollisionGroups(GROUPS_WORLD);
  if (yaw) {
    desc.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  }
  physicsState.world.createCollider(desc);
}
// Static box from local boat units (the visual build's units).
function addStaticLocalBox(cx, cy, cz, w, h, d) {
  addStaticCuboid(w * BOAT_SCALE / 2, h * BOAT_SCALE / 2, d * BOAT_SCALE / 2,
    cx * BOAT_SCALE, cy * BOAT_SCALE, cz * BOAT_SCALE, 0);
}
function addStaticLocalCylinder(cx, cy, cz, r, h) {
  var desc = globalThis.RAPIER.ColliderDesc.cylinder(h * BOAT_SCALE / 2, r * BOAT_SCALE)
    .setTranslation(cx * BOAT_SCALE, cy * BOAT_SCALE, cz * BOAT_SCALE)
    .setFriction(0.85).setRestitution(0.05)
    .setCollisionGroups(GROUPS_WORLD);
  physicsState.world.createCollider(desc);
}


function setupPhysics() {
  physicsState.world = new globalThis.RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physicsState.world.timestep = PHYS_DT;

  // Deck: subdivided flat boxes following the hull width, top
  // exactly at the plank deck, edges tucked under the bulwarks
  // so nothing slips into a gap. Rows crossing the fore-hatch
  // hold are split either side of its opening (x ±1.02,
  // z -8.28..-6.57, matching the deck mesh discard); the
  // coaming walls and hold floor below close the rest, so a
  // prop dropped in the locker stays in the locker.
  for (var dz = -6.9; dz <= 7.12; dz += 0.15) {
    var halfW = Math.max(0.15, deckHalfWidth(dz) - 0.12) * BOAT_SCALE;
    var rowZ = dz * BOAT_SCALE, rowHz = 0.15 * BOAT_SCALE / 2 + 0.02;
    if (rowZ + rowHz > -8.28 && rowZ - rowHz < -6.57 && halfW > 1.1) {
      var segHx = (halfW - 1.02) / 2;
      addStaticCuboid(segHx, 0.12, rowHz,
        -(1.02 + segHx), DECK_WORLD_Y - 0.12, rowZ, 0);
      addStaticCuboid(segHx, 0.12, rowHz,
        1.02 + segHx, DECK_WORLD_Y - 0.12, rowZ, 0);
    } else {
      addStaticCuboid(halfW, 0.12, rowHz,
        0, DECK_WORLD_Y - 0.12, rowZ, 0);
    }
  }
  // Bulwarks: segmented inner walls following the hull curve,
  // cap rail included in the height so props lean, not spill.
  [-1, 1].forEach(function (sign) {
    for (var i = 0; i < worldState.HULL_STATIONS.length - 1; i++) {
      var a = worldState.HULL_STATIONS[i], b = worldState.HULL_STATIONS[i + 1];
      var ax = sign * (a.w - 0.09) * BOAT_SCALE, az = a.z * BOAT_SCALE;
      var bx = sign * (b.w - 0.09) * BOAT_SCALE, bz = b.z * BOAT_SCALE;
      var top = ((a.deck + b.deck) / 2 + 0.69) * BOAT_SCALE;
      var bottom = (DECK_Y - 0.05) * BOAT_SCALE;
      addStaticCuboid(0.085 * BOAT_SCALE, (top - bottom) / 2,
        Math.hypot(bx - ax, bz - az) / 2 + 0.08,
        (ax + bx) / 2, (top + bottom) / 2, (az + bz) / 2,
        Math.atan2(bx - ax, bz - az));
    }
  });
  (function sternWall() {
    var pts = [[-1.0, 7.1], [-0.55, 7.27], [0, 7.33], [0.55, 7.27], [1.0, 7.1]];
    var top = 2.12 * BOAT_SCALE, bottom = (DECK_Y - 0.05) * BOAT_SCALE;
    for (var i = 0; i < pts.length - 1; i++) {
      var ax = pts[i][0] * BOAT_SCALE, az = pts[i][1] * BOAT_SCALE;
      var bx = pts[i + 1][0] * BOAT_SCALE, bz = pts[i + 1][1] * BOAT_SCALE;
      addStaticCuboid(0.085 * BOAT_SCALE, (top - bottom) / 2,
        Math.hypot(bx - ax, bz - az) / 2 + 0.08,
        (ax + bx) / 2, (top + bottom) / 2, (az + bz) / 2,
        Math.atan2(bx - ax, bz - az));
    }
  })();
  // Superstructure and deck gear, from the visual dimensions.
  // Deckhouse: solid forward of the vestibule back wall
  // (world z 2.52), walls either side of the doorway aft
  // of it, ceiling + header over the door, low threshold.
  // The door slab swings in the gap with clearance at
  // both jambs; props dropped in the vestibule stay in.
  addStaticCuboid(2.2125, 1.035, 2.76, 0, DECK_WORLD_Y + 1.035, -0.24, 0);
  addStaticCuboid(0.40625, 1.035, 0.7, -1.80625, DECK_WORLD_Y + 1.035, 3.22, 0);
  addStaticCuboid(1.33625, 1.035, 0.7, 0.87625, DECK_WORLD_Y + 1.035, 3.22, 0);
  addStaticCuboid(0.47, 0.045, 0.7, -0.93, 3.705, 3.22, 0);   // vestibule ceiling
  addStaticCuboid(0.51, 0.02, 0.11, -0.93, DECK_WORLD_Y + 0.02, 3.94, 0); // threshold
  addStaticLocalBox(0, 2.53, 0.3, 3.25, 0.13, 4.9);            // its roof
  addStaticLocalBox(0, 3.38, -1.15, 3.1, 1.58, 2.5);           // wheelhouse
  addStaticLocalBox(0, 4.35, -1.15, 3.68, 0.36, 2.86);         // wheelhouse roof
  addStaticLocalBox(0, DECK_Y + 0.17, 3.0, 0.5, 0.35, 0.5);    // mast base
  addStaticLocalCylinder(0, (DECK_Y + 0.3 + 7.95) / 2, 3.0, 0.09, 7.95 - DECK_Y - 0.3);
  [[-1.15, -5.95], [1.15, -5.95], [-1.55, 5.6], [1.55, 5.6]].forEach(function (p) {
    addStaticLocalBox(p[0], DECK_Y + 0.26, p[1], 0.5, 0.52, 0.24); // bollards
  });
  addStaticLocalBox(0, DECK_Y + 0.41, -3.6, 1.3, 0.82, 0.85);  // windlass
  // Fore hatch coaming + hold (world units): four walls
  // props lean against and the hold floor. Wall tops sit
  // just below the closed lid's underside: overlapping
  // contact there would pin the lid against its joint,
  // so the joint limit is the closed stop and the latch
  // settles it. The aft wall sits aft of the lid's swing
  // clearance so its aft edge never jams while opening.
  addStaticCuboid(0.1, 0.35, 0.99, -1.04, 1.75, -7.43, 0);
  addStaticCuboid(0.1, 0.35, 0.99, 1.04, 1.75, -7.43, 0);
  addStaticCuboid(1.14, 0.35, 0.13, 0, 1.75, -8.35, 0);
  addStaticCuboid(1.14, 0.35, 0.09, 0, 1.75, -6.47, 0);
  addStaticCuboid(1.14, 0.08, 0.99, 0, 1.36, -7.43, 0); // hold floor
  addStaticLocalCylinder(-0.85, 3.42, 0.65, 0.39, 1.35);       // funnel
  [-1.08, 1.08].forEach(function (x) {
    addStaticLocalCylinder(x, 2.9, 2.05, 0.18, 0.65);          // vents
  });
  addStaticLocalCylinder(-1.5, DECK_Y + 0.18, 4.35, 0.42, 0.36); // rope coil
  addStaticLocalCylinder(-0.7, DECK_Y + 0.13, -6.22, 0.21, 0.26); // hawsepipe

  // Player capsule: kinematic mirror of the existing
  // movement, but a SENSOR — it exerts no solver force
  // at all. As a solid kinematic body it could not
  // yield, so walking a crate into the door squeezed
  // the crate through the slab (infinite force beats
  // any barricade). The body now meets free props
  // manually instead: footprint blocking in
  // resolvePlayerCollision plus the capped push force
  // in applyPropBodyPush, the same pattern the lid
  // body push already used. The sensor stays only as
  // the mirrored body volume; nothing collides with it.
  physicsState.playerBody = physicsState.world.createRigidBody(
    globalThis.RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(player.x, playerFeetY() + 0.85, player.z));
  physicsState.world.createCollider(
    globalThis.RAPIER.ColliderDesc.capsule(0.55, 0.26)
      .setSensor(true)
      .setCollisionGroups(GROUPS_PLAYER), physicsState.playerBody);

  worldState.props.forEach(function (prop) {
    var body = physicsState.world.createRigidBody(
      globalThis.RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(prop.spawn.x, prop.spawn.y, prop.spawn.z)
        .setRotation({ x: 0, y: Math.sin(prop.spawnYaw / 2), z: 0, w: Math.cos(prop.spawnYaw / 2) })
        .setLinearDamping(prop.restLinDamp)
        .setAngularDamping(prop.restAngDamp)
        .setCanSleep(true));
    body.enableCcd(true);   // held/thrown props never tunnel the bulwark
    prop.body = body;
    if (prop.name === "bucket") {
      // Hollow compound: floor disc + ten wall segments.
      prop.colliders.push(physicsState.world.createCollider(
        globalThis.RAPIER.ColliderDesc.cylinder(0.025, 0.21)
          .setTranslation(0, -0.20, 0).setMass(0.35)
          .setFriction(0.55).setRestitution(0.15)
          .setCollisionGroups(GROUPS_PROP), body));
      var segs = 10, wallR = 0.23;
      for (var i = 0; i < segs; i++) {
        var ang = i / segs * Math.PI * 2;
        prop.colliders.push(physicsState.world.createCollider(
          globalThis.RAPIER.ColliderDesc.cuboid(0.016, 0.225, 0.078)
            .setTranslation(Math.cos(ang) * wallR, 0, Math.sin(ang) * wallR)
            .setRotation({ x: 0, y: Math.sin(-ang / 2), z: 0, w: Math.cos(-ang / 2) })
            .setMass(0.85 / segs)
            .setFriction(0.55).setRestitution(0.15)
            .setCollisionGroups(GROUPS_PROP), body));
      }
    } else if (prop.colliderSpecs) {
      // Compound boxes from the prop's tuning spec
      // (the wrench: handle, jaw prongs, ring
      // segments), mass split by massFrac so the
      // centre of mass sits where the shape says.
      prop.colliderSpecs.forEach(function (spec) {
        var desc = globalThis.RAPIER.ColliderDesc
          .cuboid(spec.half.x, spec.half.y, spec.half.z)
          .setTranslation(spec.at.x, spec.at.y, spec.at.z)
          .setMass(prop.mass * (spec.massFrac || 0))
          .setFriction(prop.colliderFriction != null ?
            prop.colliderFriction : 0.8)
          .setRestitution(prop.colliderRestitution != null ?
            prop.colliderRestitution : 0.05)
          .setCollisionGroups(GROUPS_PROP);
        if (spec.rotY) {
          desc.setRotation({ x: 0,
            y: Math.sin(spec.rotY / 2), z: 0,
            w: Math.cos(spec.rotY / 2) });
        }
        prop.colliders.push(
          physicsState.world.createCollider(desc, body));
      });
    } else {
      var half = prop.colliderHalf || { x: 0.275, y: 0.275, z: 0.275 };
      prop.colliders.push(physicsState.world.createCollider(
        globalThis.RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
          .setMass(prop.mass)
          .setFriction(prop.colliderFriction != null ?
            prop.colliderFriction : 0.8)
          .setRestitution(prop.colliderRestitution != null ?
            prop.colliderRestitution : 0.05)
          .setCollisionGroups(GROUPS_PROP), body));
    }
    snapshotProp(prop, true);
  });

  // Constrained interactables: dynamic body on a joint to a
  // fixed anchor body at the hinge line. Limits are physical
  // stops; gravity, latch torque and joint friction (in
  // applyJointForces) do the rest. The lid never sleeps, so
  // it can never freeze balanced near vertical.
  worldState.constrainedInteractables.forEach(function (item) {
    var anchor = item.joint.anchor, axis = item.joint.axis;
    item.anchorBody = physicsState.world.createRigidBody(
      globalThis.RAPIER.RigidBodyDesc.fixed()
        .setTranslation(anchor.x, anchor.y, anchor.z));
    var body = physicsState.world.createRigidBody(
      globalThis.RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(anchor.x, anchor.y, anchor.z)
        .setLinearDamping(item.restLinDamp)
        .setAngularDamping(item.restAngDamp)
        .setCanSleep(false));
    body.enableCcd(true);
    item.body = body;
    var spec = item.colliderSpec;
    item.colliders.push(physicsState.world.createCollider(
      globalThis.RAPIER.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz)
        .setTranslation(spec.offset.x, spec.offset.y, spec.offset.z)
        .setMass(item.mass)
        .setFriction(0.8).setRestitution(0.05)
        .setCollisionGroups(GROUPS_CONSTRAINED), body));
    var axisObj = { x: axis.x, y: axis.y, z: axis.z };
    var zero = { x: 0, y: 0, z: 0 };
    var params = item.joint.type === "prismatic" ?
      globalThis.RAPIER.JointData.prismatic(zero, zero, axisObj) :
      globalThis.RAPIER.JointData.revolute(zero, zero, axisObj);
    item.jointHandle = physicsState.world.createImpulseJoint(
      params, item.anchorBody, body, true);
    if (item.jointHandle.setLimits) {
      item.jointHandle.setLimits(item.joint.limits[0],
        item.joint.limits[1]);
    }
    snapshotProp(item, true);
  });
  physicsState.ready = true;
}

export function initPhysics() {
  if (!hasRapier()) {
    showError("Rapier failed to load.");
  } else {
    getRapier().init().then(setupPhysics).catch(function (err) {
      showError("Physics failed to start: " + ((err && err.message) || err));
    });
  }
}

export function snapshotProp(prop, both) {
  var t = prop.body.translation(), r = prop.body.rotation();
  if (both) {
    prop.prevPos.set(t.x, t.y, t.z);
    prop.prevQuat.set(r.x, r.y, r.z, r.w);
  } else {
    prop.prevPos.copy(prop.currPos);
    prop.prevQuat.copy(prop.currQuat);
  }
  prop.currPos.set(t.x, t.y, t.z);
  prop.currQuat.set(r.x, r.y, r.z, r.w);
}
export function syncPropMeshes() {
  if (!physicsState.ready) return;
  var alpha = Math.max(0, Math.min(1, physicsState.acc / PHYS_DT));
  allInteractables().forEach(function (prop) {
    if (prop.pocketedSide || pocketAnimForProp(prop)) return;
    prop.group.position.lerpVectors(prop.prevPos, prop.currPos, alpha);
    prop.group.quaternion.copy(prop.prevQuat).slerp(prop.currQuat, alpha);
  });
}


export function respawnProp(prop) {
  // A respawn mid-slide cancels the slide outright.
  [-1, 1].forEach(function (side) {
    if (handState.pocketAnims[side] &&
        handState.pocketAnims[side].prop === prop) {
      handState.pocketAnims[side] = null;
    }
  });
  prop.pocketScale = 1;
  prop.pocketRestoreGuardUntil = 0;
  prop.group.scale.setScalar(1);
  prop.group.visible = true;
  if (prop.body) prop.body.setEnabled(true);
  if (prop.pocketedSide) {
    handState.pockets[prop.pocketedSide] = null;
    prop.pocketedSide = 0;
  }
  var respawnHold = holdForProp(prop);
  if (respawnHold) releaseGrab(false, respawnHold, true);
  var body = prop.body;
  body.setTranslation(
    { x: prop.spawn.x, y: prop.spawn.y + 0.3, z: prop.spawn.z }, true);
  body.setRotation(
    { x: 0, y: Math.sin(prop.spawnYaw / 2), z: 0, w: Math.cos(prop.spawnYaw / 2) }, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  body.wakeUp();
  prop.colliders.forEach(function (c) {
    c.setCollisionGroups(restCollisionGroups(prop));
  });
  prop.noPlayerUntil = 0;
  prop.releaseGrace = false;
  prop.sleepTimer = 0;
  snapshotProp(prop, true);
}

export function stepPhysics(frameDt, prevPlayerX, prevPlayerZ) {
  if (!physicsState.ready) return;
  physicsState.acc += Math.min(frameDt, 0.1);
  var totalSteps = Math.min(3, Math.floor(physicsState.acc / PHYS_DT));
  var steps = 0;
  var stepNow = performance.now();
  while (physicsState.acc >= PHYS_DT && steps < 3) {
    steps++;
    // Mirror the player, interpolated across substeps so the
    // capsule's implied velocity stays honest when a frame
    // needs more than one step.
    var f = totalSteps > 0 ? steps / totalSteps : 1;
    var subPlayerX = prevPlayerX + (player.x - prevPlayerX) * f;
    var subPlayerZ = prevPlayerZ + (player.z - prevPlayerZ) * f;
    physicsState.playerBody.setNextKinematicTranslation({
      x: subPlayerX,
      y: playerFeetY() + 0.85,
      z: subPlayerZ
    });
    // Each hand pulls its own item; a grip-break in
    // one hand leaves the other holding (a crate
    // drops from both). Reset each held body once
    // first, so a pair's two hand springs add.
    var resetDone = [];
    holdList().forEach(function (hold) {
      if (resetDone.indexOf(hold.prop) === -1) {
        resetDone.push(hold.prop);
        hold.prop.body.resetForces(true);
        hold.prop.body.resetTorques(true);
        var primary = (hold.pairPartner && !hold.pairPrimary) ?
          hold.pairPartner : hold;
        updateCarryYawState(primary);
      }
    });
    holdList().forEach(applyHandForce);
    worldState.constrainedInteractables.forEach(applyJointForces);
    // Soft body push, after joint forces (which reset
    // torques on unheld items) so its torque rides on
    // top. Player velocity is the actual post-collision
    // displacement this frame, so leaning into a blocker
    // reads as standing, not as a perpetual shove.
    var pvx = frameDt > 0 ? (player.x - prevPlayerX) / frameDt : 0;
    var pvz = frameDt > 0 ? (player.z - prevPlayerZ) / frameDt : 0;
    worldState.constrainedInteractables.forEach(function (item) {
      applyBodyPush(item, subPlayerX, subPlayerZ, pvx, pvz);
    });
    // Capped body push on free props, same substep
    // position. Uses intended velocity (player.vx/vz),
    // not post-collision displacement: wedged against
    // a crate you are still leaning on it with full
    // walking intent, and the force cap is what keeps
    // that lean honest.
    worldState.props.forEach(function (prop) {
      applyPropBodyPush(prop, subPlayerX, subPlayerZ);
    });
    physicsState.world.step();
    holdList().forEach(function (hold) {
      hold.prop.body.resetForces(false);
      hold.prop.body.resetTorques(false);
    });
    worldState.constrainedInteractables.forEach(function (item) {
      if (item.body) {
        item.body.resetForces(false);
        item.body.resetTorques(false);
      }
    });
    // Body-push force is per-substep only (see
    // applyPropBodyPush): clear it so contact ending
    // never leaves a ghost force on the prop.
    worldState.props.forEach(function (prop) {
      if (prop.bodyPushContact && prop.body) {
        prop.body.resetForces(false);
        prop.body.resetTorques(false);
      }
      if (prop.pocketRestoreGuardUntil) {
        if (stepNow < prop.pocketRestoreGuardUntil && holdForProp(prop) &&
            !prop.pocketedSide && !pocketAnimForProp(prop) && prop.body) {
          var rlv = prop.body.linvel();
          var rSpeed = Math.hypot(rlv.x, rlv.y, rlv.z);
          if (rSpeed > POCKET_RESTORE_LIN_CAP) {
            prop.body.setLinvel({
              x: rlv.x * POCKET_RESTORE_LIN_CAP / rSpeed,
              y: rlv.y * POCKET_RESTORE_LIN_CAP / rSpeed,
              z: rlv.z * POCKET_RESTORE_LIN_CAP / rSpeed
            }, true);
          }
          var rav = prop.body.angvel();
          var rSpin = Math.hypot(rav.x, rav.y, rav.z);
          if (rSpin > POCKET_RESTORE_ANG_CAP) {
            prop.body.setAngvel({
              x: rav.x * POCKET_RESTORE_ANG_CAP / rSpin,
              y: rav.y * POCKET_RESTORE_ANG_CAP / rSpin,
              z: rav.z * POCKET_RESTORE_ANG_CAP / rSpin
            }, true);
          }
        } else if (stepNow >= prop.pocketRestoreGuardUntil || !holdForProp(prop)) {
          prop.pocketRestoreGuardUntil = 0;
        }
      }
    });
    allInteractables().forEach(function (prop) {
      if (!prop.pocketedSide && !pocketAnimForProp(prop)) {
        snapshotProp(prop, false);
      }
    });
    physicsState.acc -= PHYS_DT;
  }
  if (physicsState.acc >= PHYS_DT) physicsState.acc = 0;   // drop backlog, never spiral

  // Housekeeping: overboard respawn, speed caps, manual sleep
  // (Rapier's own sleep is reluctant with CCD bodies; a still
  // boat should cost nothing).
  worldState.props.forEach(function (prop) {
    if (prop.pocketedSide || pocketAnimForProp(prop)) return;
    // Collision grace: restore player collision only
    // once a released prop is fully outside the player
    // capsule — centre further than capsule radius plus
    // the prop's bounding radius from the capsule
    // segment. No timer: a prop dropped at your chest
    // stays non-colliding until it (or you) moves clear,
    // so it can never pop out of the capsule.
    if (prop.releaseGrace && !holdForProp(prop)) {
      var gt = prop.body.translation();
      var segY = Math.max(playerFeetY() + 0.3,
        Math.min(playerFeetY() + 1.4, gt.y));
      var gDist = Math.hypot(gt.x - player.x,
        gt.y - segY, gt.z - player.z);
      if (gDist > 0.26 + prop.boundRadius + 0.02) {
        prop.colliders.forEach(function (c) {
          c.setCollisionGroups(GROUPS_PROP);
        });
        prop.releaseGrace = false;
      }
    }
    var body = prop.body, t = body.translation();
    if (!isFinite(t.x + t.y + t.z) || t.y < 0.05 ||
        Math.hypot(t.x, t.z) > 40) {
      respawnProp(prop);   // thrown overboard: back on deck
      return;
    }
    var lv = body.linvel(), speed = Math.hypot(lv.x, lv.y, lv.z);
    if (speed > 16) {
      body.setLinvel({ x: lv.x * 16 / speed, y: lv.y * 16 / speed, z: lv.z * 16 / speed }, true);
    }
    var av = body.angvel(), spin = Math.hypot(av.x, av.y, av.z);
    if (spin > 30) {
      body.setAngvel({ x: av.x * 30 / spin, y: av.y * 30 / spin, z: av.z * 30 / spin }, true);
    }
    if (holdForProp(prop)) { prop.sleepTimer = 0; return; }
    // A wedged prop under a steady body push is still,
    // but it is being leaned on: don't sleep it out
    // from under the force.
    if (prop.bodyPushContact) { prop.sleepTimer = 0; return; }
    if (speed < 0.03 && spin < 0.06 && !body.isSleeping()) {
      prop.sleepTimer += frameDt;
      if (prop.sleepTimer > 0.8) body.sleep();
    } else {
      prop.sleepTimer = 0;
    }
  });
}

