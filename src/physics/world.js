/**
 * @module physics/world
 * Rapier3D world initialization, static tugboat colliders, dynamic prop bodies
 * (including the 6-sided hollow tapered rolling bucket compound collider and
 * speed-gated CCD) and jointed interactable bodies, mesh interpolation,
 * respawn, and fixed-step loop.
 */

import { THREE } from "../lib/three.js";
import { hasRapier, getRapier } from "../lib/rapier.js";
import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y } from "../config/boat.js";
import {
  CABIN_CEILING_Y,
  CABIN_FLOOR_Y,
  CABIN_WALL_X,
  CABIN_WALL_Z_AFT,
  CABIN_WALL_Z_FORE,
  CABIN_X,
  CABIN_Z_AFT,
  CABIN_Z_FORE,
  DOOR_PANE,
  DOORWAY_TOP_Y,
  PORTHOLE_R,
  PORTHOLE_Y,
  PORTHOLES_AFT_X,
  PORTHOLES_FORE_X,
  PORTHOLES_SIDE_Z,
  DOORWAY_X_MAX,
  DOORWAY_X_MIN,
  STEP_BOARD_THICK,
  STEP_BOARD_TOP_Y,
  STEP_DEPTH,
  STEP_RISE,
  DOOR_SILL,
  STEP_TREADS,
  STEPS_Z_END
} from "../config/cabin.js";
import { FURNITURE_SOLIDS } from "../config/furniture.js";
import {
  PHYS_DT,
  POCKET_RESTORE_ANG_CAP,
  POCKET_RESTORE_LIN_CAP,
  PROP_CCD_OFF_SPEED,
  PROP_CCD_OFF_SPIN,
  PROP_CCD_ON_SPEED,
  PROP_CCD_ON_SPIN,
  SMALL_CCD_OFF_SPEED,
  SMALL_CCD_ON_SPEED
} from "../config/interaction.js";
import { DECK_FRICTION, ROPE_COIL_FRICTION, STRUCTURE_FRICTION } from "../config/sea.js";
import { showError } from "../state/runtime.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { STOVE_SOLIDS } from "../config/stove.js";
import { TAP_SOLIDS } from "../config/water.js";
import { boatState } from "../state/boat.js";
import {
  GROUPS_CONSTRAINED,
  GROUPS_DRAWER,
  GROUPS_PLAYER,
  GROUPS_PROP,
  GROUPS_PROP_HELD,
  GROUPS_PROP_RIM,
  GROUPS_WORLD,
  physicsState
} from "../state/physics.js";
import { deckHalfWidth, deckHalfWidthWorld, STERN_TOP, STERN_WALL } from "../world/hull.js";
import { allInteractables } from "../world/interactables.js";
import { playerFeetWorld, playerFeetY } from "../player/silhouette.js";
import { initFigure, knockFigure, resetFigure, stepFigure } from "./figure/index.js";
import { absorbRebound, createPieces, hingePieces, partsOf, setMotion, setPose, syncSkin } from "./floppy.js";
import { forgetPocketed, pocketHas } from "../interaction/pocket.js";
import { heldAsWhole, holdForProp, holdList, sameThing } from "../interaction/handHelpers.js";
import { releaseGrab } from "../interaction/grab.js";
import { applyRotateTorque } from "../interaction/clutch.js";
import {
  activeBoatQuat,
  boatLocalToWorldPoint,
  boatPointVelocityWorld,
  boatWorldToLocalPoint,
  initBoatPhysics,
  snapshotBoat,
  stepBoatBuoyancy,
  updateBoatRenderPose
} from "./boatPhysics.js";
import { waveHeight, waveVerticalVel } from "./waves.js";
import { applyJointForces, jointAngle, jointOmega, slides } from "./jointForces.js";
import { seatMoved, stepSeat } from "./seat.js";
import { applyBodyPush, applyPropBodyPush } from "./bodyPush.js";
import { settleDrawers, startShift } from "./drawers.js";
import { applyJointThrow } from "./jointThrow.js";
import { putOut, stepFire } from "./fire.js";
import { stepPour } from "./pour.js";
import { stepScoops } from "./scoop.js";
import { lidWentOverboard } from "./kettleLid.js";
import { emptyRespawned } from "./vessels.js";
import { stepWater } from "./water.js";
import { stepCompass } from "./compass.js";
import { applyMagnets, hangUp, initMagnets, magnetReach, takeOffHook } from "./magnets.js";
import { applyGripServo, applyHandForce, applyJointServo, updateCarryYawState } from "./handPhysics.js";
import {
  BUCKET_TIP_UP_HIGH,
  BUCKET_TIP_UP_LOW,
  IMPACT_SETTLE_GRACE_MS,
  SLAM_DOOR_CLOSE_MIN_OMEGA,
  SLAM_DRAWER_MIN_SPEED,
  SLAM_HATCH_CLOSE_MIN_OMEGA,
  SLAM_OPEN_MIN_OMEGA
} from "../config/audio.js";
import {
  notifyJointSlam,
  notifyPropImpact,
  notifyWaterSplash,
  resetPropImpactCooldown,
  setImpactSettleGrace
} from "../audio/impacts.js";

var _amQuat = new THREE.Quaternion();
var _amInvBoatQuat = new THREE.Quaternion();
var _amUpW = new THREE.Vector3();
var _amUpLocal = new THREE.Vector3();
var _amLocalPt = new THREE.Vector3();

export function restCollisionGroups(prop) {
  return prop.preset === "valve" || prop.preset === "lever" ? GROUPS_DRAWER : prop.kind === "constrained" ?
    GROUPS_CONSTRAINED : GROUPS_PROP;
}


function addStaticCuboid(hx, hy, hz, x, y, z, yaw, friction, material) {
  var desc = globalThis.RAPIER.ColliderDesc.cuboid(hx, hy, hz)
    .setTranslation(x, y, z)
    .setFriction(friction != null ? friction : STRUCTURE_FRICTION).setRestitution(0.05)
    .setCollisionGroups(GROUPS_WORLD);
  if (yaw) {
    desc.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  }
  var col = physicsState.world.createCollider(desc, physicsState.boatBody);
  physicsState.colliderMeta.set(col.handle, {
    kind: "static",
    material: material || "metal"
  });
  return col;
}
// Static box from local boat units (the visual build's units).
function addStaticLocalBox(cx, cy, cz, w, h, d, friction, material) {
  return addStaticCuboid(w * BOAT_SCALE / 2, h * BOAT_SCALE / 2, d * BOAT_SCALE / 2,
    cx * BOAT_SCALE, cy * BOAT_SCALE, cz * BOAT_SCALE, 0, friction, material);
}
function addStaticLocalCylinder(cx, cy, cz, r, h, friction, material) {
  var desc = globalThis.RAPIER.ColliderDesc.cylinder(h * BOAT_SCALE / 2, r * BOAT_SCALE)
    .setTranslation(cx * BOAT_SCALE, cy * BOAT_SCALE, cz * BOAT_SCALE)
    .setFriction(friction != null ? friction : STRUCTURE_FRICTION).setRestitution(0.05)
    .setCollisionGroups(GROUPS_WORLD);
  var col = physicsState.world.createCollider(desc, physicsState.boatBody);
  physicsState.colliderMeta.set(col.handle, {
    kind: "static",
    material: material || "metal"
  });
  return col;
}


// Deckhouse walls, sunken cabin floor, ceiling and companionway. The steps are
// real square edges for props; the player walks standingLevelY() instead.
function addCabinColliders() {
  function span(x0, x1, y0, y1, z0, z1, friction, material) {
    addStaticCuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2,
      (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, friction,
      material !== undefined ? material : "wood");
  }
  var base = CABIN_FLOOR_Y - 0.1, top = CABIN_CEILING_Y + 0.045;
  // Each wall is two layers, so it sounds of wood from inside the cabin and
  // like the rest of the superstructure from the deck.
  var skin = 0.036;
  [[0, skin, "wood"], [skin, CABIN_WALL_X - CABIN_X, null]].forEach(function (layer) {
    var a = layer[0], b = layer[1], mat = layer[2];
    var zFore = CABIN_Z_FORE, zAft = CABIN_Z_AFT;
    var foreEnd = mat ? zFore - a : CABIN_WALL_Z_FORE, aftEnd = mat ? zAft : CABIN_WALL_Z_AFT;
    span(-CABIN_X - b, -CABIN_X - a, base, top, foreEnd, aftEnd, null, mat);
    span(CABIN_X + a, CABIN_X + b, base, top, foreEnd, aftEnd, null, mat);
    span(-CABIN_X, CABIN_X, base, top, mat ? zFore - b : CABIN_WALL_Z_FORE, zFore - a, null, mat);
    // The door slab swings in the gap with clearance at both jambs.
    span(-CABIN_X, DOORWAY_X_MIN, base, top, zAft + a, mat ? zAft + b : CABIN_WALL_Z_AFT, null, mat);
    span(DOORWAY_X_MAX, CABIN_X, base, top, zAft + a, mat ? zAft + b : CABIN_WALL_Z_AFT, null, mat);
  });
  span(DOORWAY_X_MIN, DOORWAY_X_MAX, DOORWAY_TOP_Y + 0.06, top, CABIN_Z_AFT, CABIN_WALL_Z_AFT);
  span(DOORWAY_X_MIN, DOORWAY_X_MAX, DECK_WORLD_Y, DECK_WORLD_Y + DOOR_SILL.h, DOOR_SILL.z0, DOOR_SILL.z1);   // threshold
  span(-CABIN_WALL_X, CABIN_WALL_X, base - 0.1, CABIN_FLOOR_Y,
    CABIN_WALL_Z_FORE, CABIN_WALL_Z_AFT, DECK_FRICTION);
  span(-CABIN_WALL_X, CABIN_WALL_X, CABIN_CEILING_Y, top, CABIN_WALL_Z_FORE, CABIN_Z_AFT);
  for (var i = 1; i <= STEP_TREADS; i++) {
    var zEdge = CABIN_Z_AFT - i * STEP_DEPTH;
    span(DOORWAY_X_MIN, DOORWAY_X_MAX, base, DECK_WORLD_Y - i * STEP_RISE,
      zEdge, zEdge + STEP_DEPTH, DECK_FRICTION);
  }
  [DOORWAY_X_MIN - STEP_BOARD_THICK, DOORWAY_X_MAX].forEach(function (x) {
    span(x, x + STEP_BOARD_THICK, base, STEP_BOARD_TOP_Y, STEPS_Z_END, CABIN_Z_AFT);
  });
  STOVE_SOLIDS.concat(TAP_SOLIDS).forEach(function (b) {
    span(b[0], b[1], b[2], b[3], b[4], b[5], 0.8, "metal");
  });
  FURNITURE_SOLIDS.forEach(function (s) {
    span(s.x0, s.x1, s.y0, s.y1, s.z0, s.z1, null, s.surface);
  });
}

function setupPhysics() {
  physicsState.world = new globalThis.RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physicsState.world.timestep = PHYS_DT;
  physicsState.eventQueue = new globalThis.RAPIER.EventQueue(true);
  physicsState.colliderMeta = new Map();

  // Kinematic rigid body carrying all hull/deck/superstructure colliders and
  // serving as the moving joint anchor for hinged fixtures (fore hatch, cabin door).
  physicsState.boatBody = physicsState.world.createRigidBody(
    globalThis.RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(0, 0, 0)
      .setRotation({ x: 0, y: 0, z: 0, w: 1 }));

  // Merged deck strips following the hull width,
  // top flush at DECK_WORLD_Y, edges tucked under the bulwarks. Bands crossing
  // the fore-hatch hold (x ±1.02, z -8.28..-6.57) split strictly port/starboard,
  // as do those beside the sunken cabin.
  var deckBands = [
    [-10.35, -9.65, false],
    [-9.65,  -9.00, false],
    [-9.00,  -8.28, false],
    [-8.28,  -7.425, true],
    [-7.425, -6.57, true],
    [-6.57,  -5.00, false],
    [-5.00,  CABIN_Z_FORE, false],
    [CABIN_Z_FORE, 0.00, false, true],
    [ 0.00, CABIN_Z_AFT, false, true],
    [CABIN_Z_AFT, 5.00, false],
    [ 5.00,   6.75, false],
    [ 6.75,   8.10, false],
    [ 8.10,   9.20, false],
    [ 9.20,  10.05, false],
    [10.05,  10.70, false],
    [10.70,  10.86, false]
  ];
  deckBands.forEach(function (band) {
    var z0 = band[0], z1 = band[1], splitHatch = band[2], splitCabin = band[3];
    var zMid = (z0 + z1) / 2;
    var rowHz = (z1 - z0) / 2 + (splitHatch || splitCabin ? 0.0 : 0.006);
    var halfW = Math.max(0.15, deckHalfWidth(zMid / BOAT_SCALE) - 0.12) * BOAT_SCALE;
    if (splitHatch || splitCabin) {
      var innerX = splitCabin ? CABIN_X : 1.02;
      var segHx = (halfW - innerX) / 2;
      addStaticCuboid(segHx, 0.12, rowHz,
        -(innerX + segHx), DECK_WORLD_Y - 0.12, zMid, 0, DECK_FRICTION, "wood");
      addStaticCuboid(segHx, 0.12, rowHz,
        innerX + segHx, DECK_WORLD_Y - 0.12, zMid, 0, DECK_FRICTION, "wood");
    } else {
      addStaticCuboid(halfW, 0.12, rowHz,
        0, DECK_WORLD_Y - 0.12, zMid, 0, DECK_FRICTION, "wood");
    }
  });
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
    var pts = STERN_WALL;
    var top = (STERN_TOP + 0.07) * BOAT_SCALE, bottom = (DECK_Y - 0.05) * BOAT_SCALE;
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
  addCabinColliders();
  addStaticLocalBox(0, 2.53, 0.3, 3.25, 0.13, 4.9);            // its roof
  addStaticLocalBox(0, 3.38, -1.15, 3.1, 1.58, 2.5, null, "wood");           // wheelhouse
  addStaticLocalBox(0, 4.35, -1.15, 3.68, 0.36, 2.86, null, "wood");         // wheelhouse roof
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
  addStaticCuboid(0.1, 0.35, 0.99, -1.04, 1.75, -7.43, 0, null, "wood");
  addStaticCuboid(0.1, 0.35, 0.99, 1.04, 1.75, -7.43, 0, null, "wood");
  addStaticCuboid(1.14, 0.35, 0.13, 0, 1.75, -8.35, 0, null, "wood");
  addStaticCuboid(1.14, 0.35, 0.09, 0, 1.75, -6.47, 0, null, "wood");
  addStaticCuboid(1.14, 0.08, 0.99, 0, 1.36, -7.43, 0, DECK_FRICTION, "wood"); // hold floor
  addStaticLocalCylinder(-0.85, 3.42, 0.65, 0.39, 1.35);       // funnel
  [-1.08, 1.08].forEach(function (x) {
    addStaticLocalCylinder(x, 2.9, 2.05, 0.18, 0.65);          // vents
  });
  addStaticLocalCylinder(-1.5, DECK_Y + 0.18, 4.35, 0.42, 0.36, ROPE_COIL_FRICTION, "soft"); // rope coil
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
    function createBody() {
      var made = physicsState.world.createRigidBody(
        globalThis.RAPIER.RigidBodyDesc.dynamic()
          .setLinearDamping(prop.restLinDamp)
          .setAngularDamping(prop.restAngDamp)
          .setCanSleep(true));
      made.enableCcd(false);   // speed-gated in stepPhysics (armed on throw/fast motion)
      return made;
    }
    if (prop.tuning.floppy) createPieces(prop, createBody);
    else prop.body = createBody();
    setPose(prop, prop.spawn, prop.spawnQuat);
    var body = prop.body;
    var combineRule = (prop.frictionCombineRule &&
      globalThis.RAPIER.CoefficientCombineRule &&
      globalThis.RAPIER.CoefficientCombineRule[prop.frictionCombineRule] != null) ?
      globalThis.RAPIER.CoefficientCombineRule[prop.frictionCombineRule] : null;
    var propMatKind = prop.name === "bucket" ? "metal_big"
      : prop.name === "wrench" || prop.tuning.sound === "tin" ? "metal_small"
      : prop.tuning.sound === "bedding" ? "bedding" : prop.tuning.sound === "book" ? "soft"
      : prop.tuning.sound === "glass" ? "glass" : "wood";
    var contactEventsFlag = globalThis.RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS;
    if (prop.name === "bucket") {
      // Hollow tapered hexagon compound that rolls. Two smooth
      // analytic discs set the rolling contact line: the
      // floor disc (r 0.215, the base) and a thin rim disc
      // (r 0.27, the mouth). Laid on its side, only those
      // two circular edges touch the deck, so it rolls in
      // a cone arc around its base like a real bucket
      // instead of resting on a flat face. Six thicker
      // hexagon wall segments (4.6 cm) tilt with the taper
      // and sit ~1-1.6 cm inside that line (corners
      // included), watertight at inner corners and thick
      // enough to resist wrench tunneling during discrete
      // swinging; the rim disc is disabled while held.
      var bFric = prop.colliderFriction != null ? prop.colliderFriction : 0.55;
      var bFloorDesc = globalThis.RAPIER.ColliderDesc.cylinder(0.025, 0.215)
        .setTranslation(0, -0.20, 0).setMass(0.35)
        .setFriction(bFric).setRestitution(0.15)
        .setCollisionGroups(GROUPS_PROP)
        .setActiveEvents(contactEventsFlag)
        .setContactForceEventThreshold(4.0);
      if (combineRule != null) bFloorDesc.setFrictionCombineRule(combineRule);
      var bFloorCol = physicsState.world.createCollider(bFloorDesc, body);
      prop.colliders.push(bFloorCol);
      physicsState.colliderMeta.set(bFloorCol.handle, { kind: "prop", prop: prop, material: propMatKind });
      var segs = 6, wallHalfT = 0.023, wallHalfW = 0.112, wallHalfH = 0.218;
      var wallTilt = Math.atan2(0.058, 0.436);
      var wallMidR = 0.178;
      var qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion()
        .setFromAxisAngle(new THREE.Vector3(0, 0, 1), -wallTilt);
      for (var i = 0; i < segs; i++) {
        var ang = i / segs * Math.PI * 2;
        qYaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang).multiply(qTilt);
        var bWallDesc = globalThis.RAPIER.ColliderDesc.cuboid(wallHalfT, wallHalfH, wallHalfW)
          .setTranslation(Math.cos(ang) * wallMidR, 0, Math.sin(ang) * wallMidR)
          .setRotation({ x: qYaw.x, y: qYaw.y, z: qYaw.z, w: qYaw.w })
          .setMass(0.85 / segs)
          .setFriction(bFric).setRestitution(0.15)
          .setCollisionGroups(GROUPS_PROP)
          .setActiveEvents(contactEventsFlag)
          .setContactForceEventThreshold(4.0);
        if (combineRule != null) bWallDesc.setFrictionCombineRule(combineRule);
        var bWallCol = physicsState.world.createCollider(bWallDesc, body);
        prop.colliders.push(bWallCol);
        physicsState.colliderMeta.set(bWallCol.handle, { kind: "prop", prop: prop, material: propMatKind });
      }
      // Rim disc: world-only filter (GROUPS_PROP_RIM) so
      // the mouth stays open to props, hands and player.
      // Kept off prop.colliders so held/rest group swaps
      // never widen its filter. Disabled while held; zero
      // mass keeps COM/inertia unchanged on toggle.
      var bRimDesc = globalThis.RAPIER.ColliderDesc.cylinder(0.012, 0.27)
        .setTranslation(0, 0.213, 0).setMass(0)
        .setFriction(bFric).setRestitution(0.15)
        .setCollisionGroups(GROUPS_PROP_RIM)
        .setActiveEvents(contactEventsFlag)
        .setContactForceEventThreshold(4.0);
      if (combineRule != null) bRimDesc.setFrictionCombineRule(combineRule);
      prop.rimCollider = physicsState.world.createCollider(bRimDesc, body);
      physicsState.colliderMeta.set(prop.rimCollider.handle, { kind: "prop", prop: prop, material: propMatKind });
      prop.rimEnabled = true;
    } else if (prop.colliderSpecs) {
      // Compound shapes from the prop's tuning spec
      // (the wrench: handle, jaw prongs, ring
      // segments; the chair: seat, back and legs), mass split by massFrac so the
      // centre of mass sits where the shape says.
      prop.colliderSpecs.forEach(function (spec) {
        var shape = spec.cylinder ?
          globalThis.RAPIER.ColliderDesc.cylinder(spec.cylinder.hy, spec.cylinder.r) :
          spec.capsule ? globalThis.RAPIER.ColliderDesc.capsule(spec.capsule.hy, spec.capsule.r) :
          globalThis.RAPIER.ColliderDesc.cuboid(spec.half.x, spec.half.y, spec.half.z);
        var desc = shape
          .setTranslation(spec.at.x, spec.at.y, spec.at.z)
          .setMass(prop.mass * (spec.massFrac || 0))
          .setFriction(prop.colliderFriction != null ?
            prop.colliderFriction : 0.8)
          .setRestitution(prop.colliderRestitution != null ?
            prop.colliderRestitution : 0.05)
          .setCollisionGroups(GROUPS_PROP)
          .setActiveEvents(contactEventsFlag)
          .setContactForceEventThreshold(4.0);
        if (combineRule != null) desc.setFrictionCombineRule(combineRule);
        if (spec.rot) desc.setRotation({ x: spec.rot.x, y: spec.rot.y, z: spec.rot.z, w: spec.rot.w });
        if (spec.rotY) {
          desc.setRotation({ x: 0,
            y: Math.sin(spec.rotY / 2), z: 0,
            w: Math.cos(spec.rotY / 2) });
        }
        var part = spec.piece != null ? prop.pieces[spec.piece] : prop;
        var specCol = physicsState.world.createCollider(desc, part.body);
        prop.colliders.push(specCol);
        physicsState.colliderMeta.set(specCol.handle, { kind: "prop", prop: prop, part: part, material: propMatKind });
      });
      if (prop.pieces) hingePieces(prop);
    } else {
      var half = prop.colliderHalf || { x: 0.275, y: 0.275, z: 0.275 };
      var boxDesc = globalThis.RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
        .setMass(prop.mass)
        .setFriction(prop.colliderFriction != null ?
          prop.colliderFriction : 0.8)
        .setRestitution(prop.colliderRestitution != null ?
          prop.colliderRestitution : 0.05)
        .setCollisionGroups(GROUPS_PROP)
        .setActiveEvents(contactEventsFlag)
        .setContactForceEventThreshold(4.0);
      if (combineRule != null) boxDesc.setFrictionCombineRule(combineRule);
      var boxCol = physicsState.world.createCollider(boxDesc, body);
      prop.colliders.push(boxCol);
      physicsState.colliderMeta.set(boxCol.handle, { kind: "prop", prop: prop, material: propMatKind });
    }
    if (!prop.tuning.noDragSound) prop.audioMotion = {
      contactActive: false,
      onBedding: false,
      slideSpeed: 0,
      rollSpeed: 0,
      localX: prop.spawn.x,
      localZ: prop.spawn.z,
      isHeld: false
    };
    snapshotProp(prop, true);
  });

  // Constrained interactables: dynamic body jointed directly onto the moving
  // kinematic boatBody at the boat-local hinge line. Limits are physical stops;
  // gravity, latch torque and joint friction (in applyJointForces) do the rest.
  worldState.constrainedInteractables.forEach(function (item) {
    var anchor = item.joint.anchor, axis = item.joint.axis;
    item.anchorBody = physicsState.boatBody;
    var body = physicsState.world.createRigidBody(
      globalThis.RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(anchor.x, anchor.y, anchor.z)
        .setLinearDamping(item.restLinDamp)
        .setAngularDamping(item.restAngDamp)
        .setCanSleep(false));
    body.enableCcd(true);
    if (item.joint.snap) body.setGravityScale(0, false);   // balanced, so that it stays at either end
    item.body = body;
    item.prevJointAngle = 0;
    item.prevJointOmega = 0;
    item.audioMotion = {
      omegaAbs: 0,
      theta: 0,
      localX: anchor.x + (item.centerOffset ? item.centerOffset.x : 0),
      localZ: anchor.z + (item.centerOffset ? item.centerOffset.z : 0)
    };
    var spec = item.colliderSpec;
    (item.colliderSpecs || [{ half: { x: spec.hx, y: spec.hy, z: spec.hz }, at: spec.offset, massFrac: 1 }])
      .forEach(function (s) {
        var itemCol = physicsState.world.createCollider(
          globalThis.RAPIER.ColliderDesc.cuboid(s.half.x, s.half.y, s.half.z)
            .setTranslation(s.at.x, s.at.y, s.at.z)
            .setMass(item.mass * s.massFrac)
            .setFriction(0.8).setRestitution(0.05)
            .setCollisionGroups(slides(item) ? GROUPS_DRAWER : restCollisionGroups(item)), body);
        item.colliders.push(itemCol);
        physicsState.colliderMeta.set(itemCol.handle, {
          kind: "constrained",
          item: item,
          material: item.name === "fore hatch" || restCollisionGroups(item) === GROUPS_DRAWER ? "metal" : "wood"
        });
      });
    var anchorObj = { x: anchor.x, y: anchor.y, z: anchor.z };
    var axisObj = { x: axis.x, y: axis.y, z: axis.z };
    var zero = { x: 0, y: 0, z: 0 };
    var params = item.joint.type === "prismatic" ?
      globalThis.RAPIER.JointData.prismatic(anchorObj, zero, axisObj) :
      globalThis.RAPIER.JointData.revolute(anchorObj, zero, axisObj);
    item.jointHandle = physicsState.world.createImpulseJoint(
      params, physicsState.boatBody, body, true);
    if (item.jointHandle.setLimits && !item.joint.turns) {
      item.jointHandle.setLimits(item.joint.limits[0],
        item.joint.limits[1]);
    }
    snapshotProp(item, true);
  });
  initFigure();
  initMagnets();
  initBoatPhysics();
  setImpactSettleGrace(IMPACT_SETTLE_GRACE_MS);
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
  partsOf(prop).forEach(function (part) { snapshotPart(part, both); });
}
function snapshotPart(prop, both) {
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
    if (pocketHas(prop)) return;
    prop.group.position.lerpVectors(prop.prevPos, prop.currPos, alpha);
    prop.group.quaternion.copy(prop.prevQuat).slerp(prop.currQuat, alpha);
    syncSkin(prop, alpha);
  });
}


function applyWaterForces(prop) {
  prop.waterForceActive = false;
  if (!prop.body || !prop.buoyancy || prop.pocketedSide ||
      pocketHas(prop) || holdForProp(prop)) {
    prop.inWater = false;
    prop.overboardTimer = 0;
    return;
  }
  var t = prop.body.translation();
  var tLocal = boatWorldToLocalPoint(t);
  var insideHullXZ = tLocal.z >= -10.5 && tLocal.z <= 11.1 &&
    Math.abs(tLocal.x) <= deckHalfWidthWorld(tLocal.z) + 0.15;
  // Below every floor aboard, it has drifted under the hull.
  var overboard = !insideHullXZ || tLocal.y < 0.8;
  if (!overboard) {
    prop.inWater = false;
    prop.overboardTimer = 0;
    return;
  }
  if (!prop.bodyPushContact) resetForces(prop, true);
  partsOf(prop).forEach(function (part) {
    applyPartWaterForces(prop, part.body, prop.mass / partsOf(prop).length);
  });
  // Something in several parts does not vanish from a hand that has hold of another one.
  if (heldAsWhole(prop)) prop.overboardTimer = 0;
  else if (prop.inWater) prop.overboardTimer += PHYS_DT;
  if (prop.inWater && prop === worldState.lantern.prop) putOut(worldState.lantern);
}
function resetForces(prop, wake) {
  partsOf(prop).forEach(function (part) {
    part.body.resetForces(wake);
    part.body.resetTorques(wake);
  });
}
function applyPartWaterForces(prop, body, m) {
  var b = prop.buoyancy, t = body.translation();
  var wasInWater = prop.inWater;
  var waterY = waveHeight(t.x, t.z, boatState.waveTime);
  var sub = waterY - (t.y - (b.draftOffset || 0));
  if (sub > -0.05 || prop.inWater) {
    prop.inWater = true;
    if (!wasInWater) {
      var tLocal = boatWorldToLocalPoint(t);
      var wLv = body.linvel();
      var entrySpeed = Math.abs(wLv.y) + 0.35 * Math.hypot(wLv.x, wLv.z);
      notifyWaterSplash(prop, entrySpeed, tLocal.x, tLocal.z);
    }
    if (sub > 0) {
      var lv = body.linvel();
      var av = body.angvel();
      var waterVy = waveVerticalVel(t.x, t.z, boatState.waveTime);
      var fBuoy;
      if (b.floats) {
        fBuoy = Math.min(m * 9.81 * 2.5, m * 9.81 * (sub / (b.eqDraft || 0.15)));
      } else {
        fBuoy = m * 9.81 * (b.sinkBuoyancyFrac || 0.55);
      }
      var fx = -b.linDrag * m * lv.x;
      var fy = fBuoy + b.linDrag * m * (waterVy - lv.y);
      var fz = -b.linDrag * m * lv.z;
      body.addForce({ x: fx, y: fy, z: fz }, true);
      body.addTorque({
        x: -b.angDrag * m * av.x,
        y: -b.angDrag * m * av.y,
        z: -b.angDrag * m * av.z
      }, true);
      prop.waterForceActive = true;
    }
  }
}

/** Back to where it starts, on the moving boat, with all the rest of it. */
export function respawnProp(prop) {
  resetFigure(prop);
  if (prop.whole) prop.whole.forEach(respawnOne); else respawnOne(prop);
}
function respawnOne(prop) {
  if (lidWentOverboard(prop)) return;
  emptyRespawned(prop);
  forgetPocketed(prop);
  if (prop.body) prop.body.setEnabled(true);
  var respawnHold = holdForProp(prop);
  if (respawnHold) releaseGrab(false, respawnHold, true);
  takeOffHook(prop);
  var bp = boatState.pos;
  var bq = boatState.quat;
  var spawnWorld = new THREE.Vector3(prop.spawn.x,
    prop.spawn.y + (prop.tuning.hangs ? 0 : prop.tuning.startsIn || prop.tuning.startsClose ? 0.02 : 0.3), prop.spawn.z)
    .add(startShift(prop))
    .applyQuaternion(bq).add(bp);
  var spawnQuat = bq.clone().multiply(prop.spawnQuat);
  var rx = spawnWorld.x - bp.x;
  var ry = spawnWorld.y - bp.y;
  var rz = spawnWorld.z - bp.z;
  var blv = boatState.linVel;
  var bav = boatState.angVel;
  setPose(prop, spawnWorld, spawnQuat);
  hangUp(prop);
  setMotion(prop, {
    x: blv.x + bav.y * rz - bav.z * ry,
    y: blv.y + bav.z * rx - bav.x * rz,
    z: blv.z + bav.x * ry - bav.y * rx
  }, bav);
  prop.colliders.forEach(function (c) {
    c.setCollisionGroups(restCollisionGroups(prop));
  });
  if (prop.rimCollider) {
    prop.rimCollider.setEnabled(true);
    prop.rimEnabled = true;
  }
  partsOf(prop).forEach(function (part) {
    part.body.enableCcd(false);
    part.ccdEnabled = false;
  });
  prop.noPlayerUntil = 0;
  prop.releaseGrace = false;
  prop.sleepTimer = 0;
  prop.impactKnockCooldown = 0;
  prop.overboardTimer = 0;
  prop.inWater = false;
  prop.waterForceActive = false;
  boatState.propPrevDeckVy.delete(prop);
  if (prop.audioMotion) {
    prop.audioMotion.contactActive = false;
    prop.audioMotion.slideSpeed = 0;
    prop.audioMotion.rollSpeed = 0;
    prop.audioMotion.localX = prop.spawn.x;
    prop.audioMotion.localZ = prop.spawn.z;
    prop.audioMotion.isHeld = false;
  }
  resetPropImpactCooldown(prop);
  setImpactSettleGrace(IMPACT_SETTLE_GRACE_MS);
  snapshotProp(prop, true);
}

function smoothDown(hi, lo, val) {
  var t = (hi - val) / Math.max(1e-4, hi - lo);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

/** Did a loose thing knock on a pane: a porthole in the cabin's walls, or the door's?
    Judged by where its middle is, square across the wall from the pane. */
function hitWindow(prop, pos, other, dir) {
  if (!other || !dir) return false;
  if (other.kind === "constrained") {
    if (other.item.name !== "cabin door") return false;
    var r = other.item.body.rotation(), hinge = other.item.body.translation();
    var p = new THREE.Vector3(pos.x - hinge.x, pos.y - hinge.y, pos.z - hinge.z)
      .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).invert());
    return Math.hypot(p.x - DOOR_PANE.x, p.y - DOOR_PANE.y) < DOOR_PANE.r;
  }
  var at = boatWorldToLocalPoint(pos), n = new THREE.Vector3(dir.x, dir.y, dir.z)
    .applyQuaternion(activeBoatQuat().clone().invert());
  if (Math.abs(at.y - PORTHOLE_Y) > PORTHOLE_R) return false;
  function near(along, list) {
    return list.some(function (c) { return Math.hypot(along - c, at.y - PORTHOLE_Y) < PORTHOLE_R; });
  }
  function close(a, inner, outer) {   // the wall itself, not something else in the room
    return a > inner - prop.boundRadius && a < outer + prop.boundRadius;
  }
  if (Math.abs(n.x) > 0.8) return close(Math.abs(at.x), CABIN_X, CABIN_WALL_X) && near(at.z, PORTHOLES_SIDE_Z);
  if (Math.abs(n.z) < 0.8) return false;
  return close(-at.z, -CABIN_Z_FORE, -CABIN_WALL_Z_FORE) && near(at.x, PORTHOLES_FORE_X) ||
    close(at.z, CABIN_Z_AFT, CABIN_WALL_Z_AFT) && near(at.x, PORTHOLES_AFT_X);
}

function updateAudioMotion() {
  var world = physicsState.world;
  if (!world) return;
  _amInvBoatQuat.copy(activeBoatQuat()).invert();

  var props = worldState.props;
  for (var i = 0; i < props.length; i++) {
    var prop = props[i];
    var am = prop.audioMotion;
    if (!am) continue;
    if (!prop.body || pocketHas(prop) || prop.inWater) {
      am.contactActive = false;
      am.slideSpeed = 0;
      am.rollSpeed = 0;
      am.isHeld = false;
      continue;
    }

    var body = prop.body;
    var pos = body.translation();
    var localPos = boatWorldToLocalPoint(pos, _amLocalPt);
    am.localX = localPos.x;
    am.localY = localPos.y;
    am.localZ = localPos.z;
    am.isHeld = !!holdForProp(prop);

    if (body.isSleeping()) {
      am.contactActive = false;
      am.slideSpeed = 0;
      am.rollSpeed = 0;
      continue;
    }

    var lv = body.linvel();
    var bptv = boatPointVelocityWorld(pos);
    var baseRvx = lv.x - bptv.x;
    var baseRvy = lv.y - bptv.y;
    var baseRvz = lv.z - bptv.z;

    var contactActive = false;
    var onBedding = prop.tuning.sound === "bedding";
    var bestTSpeed = 0;
    var bestTvx = 0;
    var bestTvy = 0;
    var bestTvz = 0;

    function scanCollider(col) {
      if (!col || !col.isEnabled()) return;
      world.contactPairsWith(col, function (otherCol) {
        if (!otherCol || otherCol.isSensor()) return;
        var otherMeta = physicsState.colliderMeta.get(otherCol.handle);
        if (otherMeta && otherMeta.kind === "prop" && otherMeta.prop === prop) return;
        world.contactPair(col, otherCol, function (manifold) {
          var numC = manifold.numContacts();
          var touching = false;
          for (var k = 0; k < numC; k++) {
            if (manifold.contactDist(k) <= 0.025) {
              touching = true;
              break;
            }
          }
          if (!touching) return;
          contactActive = true;
          if (otherMeta && otherMeta.material === "bedding") onBedding = true;
          var n = manifold.normal();
          var rvx = baseRvx;
          var rvy = baseRvy;
          var rvz = baseRvz;
          // A drawer carries what is in it; a hinge turns too, so its speed here is not one number.
          var under = !otherMeta ? null : otherMeta.kind === "prop" ? otherMeta.prop :
            otherMeta.kind === "constrained" && slides(otherMeta.item) ? otherMeta.item : null;
          if (under && under.body) {
            var oPos = under.body.translation();
            var oLv = under.body.linvel();
            var oBv = boatPointVelocityWorld(oPos);
            rvx -= (oLv.x - oBv.x);
            rvy -= (oLv.y - oBv.y);
            rvz -= (oLv.z - oBv.z);
          }
          var vn = rvx * n.x + rvy * n.y + rvz * n.z;
          var tvx = rvx - vn * n.x;
          var tvy = rvy - vn * n.y;
          var tvz = rvz - vn * n.z;
          var tSpeed = Math.hypot(tvx, tvy, tvz);
          if (tSpeed > bestTSpeed) {
            bestTSpeed = tSpeed;
            bestTvx = tvx;
            bestTvy = tvy;
            bestTvz = tvz;
          }
        });
      });
    }

    for (var ci = 0; ci < prop.colliders.length; ci++) {
      scanCollider(prop.colliders[ci]);
    }
    if (prop.rimCollider && prop.rimEnabled) {
      scanCollider(prop.rimCollider);
    }

    am.contactActive = contactActive;
    am.onBedding = onBedding;
    if (!contactActive) {
      am.slideSpeed = 0;
      am.rollSpeed = 0;
      continue;
    }

    if (prop.tuning.rollRadius) {
      var r = body.rotation();
      _amQuat.set(r.x, r.y, r.z, r.w);
      _amUpW.set(0, 1, 0).applyQuaternion(_amQuat);
      _amUpLocal.copy(_amUpW).applyQuaternion(_amInvBoatQuat);
      var tippedFactor = smoothDown(BUCKET_TIP_UP_HIGH, BUCKET_TIP_UP_LOW, Math.abs(_amUpLocal.y));
      var av = body.angvel();
      var bav = boatState.angVel;
      var rollSpin = Math.abs(
        (av.x - bav.x) * _amUpW.x +
        (av.y - bav.y) * _amUpW.y +
        (av.z - bav.z) * _amUpW.z
      ) * tippedFactor;
      var axial = bestTvx * _amUpW.x + bestTvy * _amUpW.y + bestTvz * _amUpW.z;
      var crossSq = Math.max(0, bestTSpeed * bestTSpeed - axial * axial);
      var crossSpeed = Math.sqrt(crossSq);
      var expectedRollV = rollSpin * prop.tuning.rollRadius;
      var excessCross = Math.max(0, crossSpeed - expectedRollV * 0.95);
      var tippedSlide = Math.hypot(axial, excessCross);
      am.rollSpeed = rollSpin;
      am.slideSpeed = bestTSpeed + (tippedSlide - bestTSpeed) * tippedFactor;
    } else {
      am.rollSpeed = 0;
      am.slideSpeed = bestTSpeed;
    }
  }

  var items = worldState.constrainedInteractables;
  for (var ji = 0; ji < items.length; ji++) {
    var item = items[ji];
    var jm = item.audioMotion;
    if (!jm || !item.body) continue;
    var theta = jointAngle(item);
    var omega = jointOmega(item);
    jm.theta = theta;
    var edge = slides(item) ? 0.004 : 0.01;
    if ((theta <= edge && omega <= 0) || (theta >= item.joint.limits[1] - edge && omega >= 0)) {
      jm.omegaAbs = 0;
    } else {
      jm.omegaAbs = Math.abs(omega);
    }
    jm.localX = item.joint.anchor.x + (item.centerOffset ? item.centerOffset.x : 0);
    jm.localZ = item.joint.anchor.z + (item.centerOffset ? item.centerOffset.z : 0);
  }
}

export function stepPhysics(frameDt, prevPlayerX, prevPlayerZ) {
  if (!physicsState.ready) return;
  physicsState.acc += Math.min(frameDt, 0.1);
  var totalSteps = Math.min(3, Math.floor(physicsState.acc / PHYS_DT));
  var steps = 0;
  var stepNow = performance.now();
  boatState.inPhysicsStep = true;
  try {
    while (physicsState.acc >= PHYS_DT && steps < 3) {
      steps++;
      stepBoatBuoyancy(PHYS_DT);
      // Mirror the player, interpolated across substeps and transformed into
      // world space through the live boat pose.
      var f = totalSteps > 0 ? steps / totalSteps : 1;
      var subPlayerX = prevPlayerX + (player.x - prevPlayerX) * f;
      var subPlayerZ = prevPlayerZ + (player.z - prevPlayerZ) * f;
      var capCenterW = boatLocalToWorldPoint({
        x: subPlayerX,
        y: playerFeetY() + 0.85,
        z: subPlayerZ
      });
      physicsState.playerBody.setNextKinematicTranslation({
        x: capCenterW.x,
        y: capCenterW.y,
        z: capCenterW.z
      });
      // Each hand pulls its own item; a grip-break in
      // one hand leaves the other holding (a crate
      // drops from both). Reset each held body once
      // first, so a pair's two hand springs add.
      var resetDone = [];
      holdList().forEach(function (hold) {
        if (resetDone.indexOf(hold.prop) === -1) {
          resetDone.push(hold.prop);
          resetForces(hold.prop, true);
          var primary = (hold.pairPartner && !hold.pairPrimary) ?
            hold.pairPartner : hold;
          updateCarryYawState(primary);
        }
      });
      holdList().forEach(applyHandForce);
      worldState.constrainedInteractables.forEach(applyJointForces);
      worldState.constrainedInteractables.forEach(applyJointThrow);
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
        applyWaterForces(prop);
        if (pocketHas(prop) || !prop.body) {
          prop.hasPreVel = false;
          return;
        }
        if (prop.rimCollider) {
          var wantRim = !holdForProp(prop);
          if (prop.rimEnabled !== wantRim) {
            prop.rimCollider.setEnabled(wantRim);
            prop.rimEnabled = wantRim;
          }
        }
        prop.hasPreVel = true;
        partsOf(prop).forEach(function (part) {
          var cPos = part.body.translation();
          var cLv = part.body.linvel();
          var cBptv = boatPointVelocityWorld(cPos);
          var relVx = cLv.x - cBptv.x;
          var relVy = cLv.y - cBptv.y;
          var relVz = cLv.z - cBptv.z;
          part.preRelVx = relVx;
          part.preRelVy = relVy;
          part.preRelVz = relVz;
          var cRelSpeed = Math.hypot(relVx, relVy, relVz);
          var cAv = part.body.angvel();
          var cSpin = Math.hypot(cAv.x, cAv.y, cAv.z);
          var small = prop.tuning.pocketable && !holdForProp(prop);
          var wantCcd = part.ccdEnabled
            ? (cRelSpeed > (small ? SMALL_CCD_OFF_SPEED : PROP_CCD_OFF_SPEED) || cSpin > PROP_CCD_OFF_SPIN)
            : (cRelSpeed >= (small ? SMALL_CCD_ON_SPEED : PROP_CCD_ON_SPEED) || cSpin >= PROP_CCD_ON_SPIN);
          // It would stop one part short while those jointed to it fly on, and pull the joint apart.
          if (prop.whole) wantCcd = false;
          if (wantCcd !== part.ccdEnabled) {
            part.body.enableCcd(wantCcd);
            part.ccdEnabled = wantCcd;
          }
        });
      });
      applyMagnets();
      stepSeat();
      stepPour();
      stepScoops();
      stepWater();
      stepFire();
      stepCompass();
      settleDrawers();
      worldState.constrainedInteractables.forEach(function (item) {
        if (!item.body) return;
        item.prevJointAngle = jointAngle(item);
        item.prevJointOmega = jointOmega(item);
      });
      stepFigure();
      if (physicsState.eventQueue) {
        physicsState.world.step(physicsState.eventQueue);
      } else {
        physicsState.world.step();
      }
      if (physicsState.eventQueue) {
        var stepHits = Object.create(null), softHits = [];
        physicsState.eventQueue.drainContactForceEvents(function (evt) {
          var meta1 = physicsState.colliderMeta.get(evt.collider1());
          var meta2 = physicsState.colliderMeta.get(evt.collider2());
          var mA = null, mB = null;
          if (meta1 && meta1.kind === "prop") {
            mA = meta1; mB = meta2;
          } else if (meta2 && meta2.kind === "prop") {
            mA = meta2; mB = meta1;
          } else {
            return;
          }
          var pA = mA.prop;
          if (!pA || !pA.body || !pA.hasPreVel || pocketHas(pA)) return;
          var pB = (mB && mB.kind === "prop") ? mB.prop : null;
          if (pB && sameThing(pA, pB)) return;   // folded onto itself
          if (pB && (!pB.body || !pB.hasPreVel || pocketHas(pB))) return;

          var partA = mA.part || pA, partB = pB && (mB.part || pB);
          var blow = evt.totalForceMagnitude() * PHYS_DT;
          knockFigure(pA, blow, pB, partB);
          if (pB) knockFigure(pB, blow, pA, partA);
          var posA = partA.body.translation();
          var lvA = partA.body.linvel();
          var bvA = boatPointVelocityWorld(posA);
          var dvx = (lvA.x - bvA.x) - partA.preRelVx;
          var dvy = (lvA.y - bvA.y) - partA.preRelVy;
          var dvz = (lvA.z - bvA.z) - partA.preRelVz;
          var dir = evt.maxForceDirection ? evt.maxForceDirection() : null;
          var surfaceMat = "wood";
          var pairKey;
          if (pB) {
            var posB = partB.body.translation();
            var lvB = partB.body.linvel();
            var bvB = boatPointVelocityWorld(posB);
            dvx -= (lvB.x - bvB.x) - partB.preRelVx;
            dvy -= (lvB.y - bvB.y) - partB.preRelVy;
            dvz -= (lvB.z - bvB.z) - partB.preRelVz;
            pairKey = pA.name < pB.name
              ? (pA.name + "|" + pB.name)
              : (pB.name + "|" + pA.name);
          } else {
            surfaceMat = hitWindow(pA, posA, mB, dir) ? "window" : (mB && mB.material) ? mB.material : "wood";
            pairKey = pA.name + "|s:" + surfaceMat;
          }
          var totalDv = Math.hypot(dvx, dvy, dvz);
          var normalDv = dir
            ? Math.abs(dvx * dir.x + dvy * dir.y + dvz * dir.z)
            : totalDv;
          var impactSpeed = Math.max(normalDv, totalDv * 0.5);
          // After the loop, so the sound is judged by the hit as it landed.
          if (dir && !pB && pA.pieces && !holdForProp(pA)) softHits.push({ prop: pA, dir: dir });
          var existing = stepHits[pairKey];
          if (!existing || impactSpeed > existing.impactSpeed) {
            stepHits[pairKey] = {
              propA: pA,
              propB: pB,
              surfaceMaterial: surfaceMat,
              impactSpeed: impactSpeed
            };
          }
        });
        softHits.forEach(function (hit) { absorbRebound(hit.prop, hit.dir); });
        var hitKeys = Object.keys(stepHits);
        for (var hi = 0; hi < hitKeys.length; hi++) {
          var hit = stepHits[hitKeys[hi]];
          var localHit = boatWorldToLocalPoint(hit.propA.body.translation());
          notifyPropImpact({
            propA: hit.propA,
            propB: hit.propB,
            surfaceMaterial: hit.surfaceMaterial,
            impactSpeed: hit.impactSpeed,
            localX: localHit.x,
            localZ: localHit.z,
            localY: localHit.y,
            isHeldA: heldAsWhole(hit.propA),
            isHeldB: !!(hit.propB && heldAsWhole(hit.propB))
          });
        }
      }
      worldState.constrainedInteractables.forEach(function (item) {
        if (!item.body || item.joint.turns || item.joint.snap) return;   // a wheel or a lever does not slam
        var theta = jointAngle(item);
        var omega = jointOmega(item);
        var preOmega = item.prevJointOmega || 0;
        var drawer = slides(item);
        var minClose = drawer ? SLAM_DRAWER_MIN_SPEED : item.name === "fore hatch"
          ? SLAM_HATCH_CLOSE_MIN_OMEGA
          : SLAM_DOOR_CLOSE_MIN_OMEGA;
        if (theta <= (drawer ? 0.01 : 0.045) && preOmega < -minClose && omega > preOmega * 0.45) {
          var closeLocal = boatWorldToLocalPoint(item.body.translation());
          notifyJointSlam(item, "close", Math.abs(preOmega), closeLocal.x, closeLocal.z);
        } else if (theta >= item.joint.limits[1] - (drawer ? 0.01 : 0.05) &&
                   preOmega > (drawer ? SLAM_DRAWER_MIN_SPEED : SLAM_OPEN_MIN_OMEGA) && omega < preOmega * 0.45) {
          var openLocal = boatWorldToLocalPoint(item.body.translation());
          notifyJointSlam(item, "open", Math.abs(preOmega), openLocal.x, openLocal.z);
        }
      });
      updateAudioMotion();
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
      // Body-push and water forces are per-substep only: clear them so
      // contact ending never leaves a ghost force on the prop.
      worldState.props.forEach(function (prop) {
        if ((prop.bodyPushContact || prop.waterForceActive || magnetReach(prop) || seatMoved(prop)) && prop.body) {
          resetForces(prop, false);
        }
        if (prop.pocketRestoreGuardUntil) {
          if (stepNow < prop.pocketRestoreGuardUntil && holdForProp(prop) &&
              !pocketHas(prop) && prop.body) {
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
      snapshotBoat(false);
      allInteractables().forEach(function (prop) {
        if (!pocketHas(prop)) {
          snapshotProp(prop, false);
        }
      });
      physicsState.acc -= PHYS_DT;
    }
  } finally {
    boatState.inPhysicsStep = false;
  }
  if (physicsState.acc >= PHYS_DT) physicsState.acc = 0;   // drop backlog, never spiral
  updateBoatRenderPose();

  // Housekeeping: overboard respawn, speed caps, manual sleep
  // (keep props awake while the boat rocks; sleep only on a calm sea).
  var pFeetW = playerFeetWorld();
  worldState.props.forEach(function (prop) {
    if (pocketHas(prop)) return;
    // Collision grace: restore player collision only
    // once a released prop is fully outside the player
    // capsule in world space.
    if (prop.releaseGrace && !holdForProp(prop)) {
      var gt = prop.body.translation();
      var segY = Math.max(pFeetW.y + 0.3,
        Math.min(pFeetW.y + 1.4, gt.y));
      var gDist = Math.hypot(gt.x - pFeetW.x,
        gt.y - segY, gt.z - pFeetW.z);
      if (gDist > 0.26 + prop.boundRadius + 0.02) {
        prop.colliders.forEach(function (c) {
          c.setCollisionGroups(GROUPS_PROP);
        });
        prop.releaseGrace = false;
      }
    }
    var body = prop.body, t = body.translation();
    if (!isFinite(t.x + t.y + t.z) || t.y < -15 ||
        Math.hypot(t.x, t.z) > 45 ||
        (prop.inWater && prop.buoyancy && prop.overboardTimer >= prop.buoyancy.respawnDelay)) {
      respawnProp(prop);   // lost overboard: back on moving deck
      return;
    }
    var speed = 0, spin = 0;   // of its fastest part
    partsOf(prop).forEach(function (part) {
      var lv = part.body.linvel(), v = Math.hypot(lv.x, lv.y, lv.z);
      if (v > 16) {
        part.body.setLinvel({ x: lv.x * 16 / v, y: lv.y * 16 / v, z: lv.z * 16 / v }, true);
      }
      var av = part.body.angvel(), w = Math.hypot(av.x, av.y, av.z);
      if (w > 30) {
        part.body.setAngvel({ x: av.x * 30 / w, y: av.y * 30 / w, z: av.z * 30 / w }, true);
      }
      speed = Math.max(speed, v);
      spin = Math.max(spin, w);
    });
    if (prop.whole && boatState.seaCalm) return;   // jointed parts doze off together by themselves
    if (holdForProp(prop)) { prop.sleepTimer = 0; return; }
    // A wedged prop under a steady body push is still,
    // but it is being leaned on: don't sleep it out
    // from under the force.
    if (prop.bodyPushContact || prop.inWater || magnetReach(prop)) { prop.sleepTimer = 0; return; }
    if (!boatState.seaCalm) {
      partsOf(prop).forEach(function (part) { if (part.body.isSleeping()) part.body.wakeUp(); });
      prop.sleepTimer = 0;
      return;
    }
    if (speed < 0.03 && spin < 0.06 && !body.isSleeping()) {
      prop.sleepTimer += frameDt;
      if (prop.sleepTimer > 0.8) partsOf(prop).forEach(function (part) { part.body.sleep(); });
    } else {
      prop.sleepTimer = 0;
    }
  });
}

