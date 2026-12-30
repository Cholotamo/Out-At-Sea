/**
 * @module world/interactables
 * Constrained jointed interactables (fore hatch lid, aft cabin door; the drawers
 * are in world/drawers.js, the wheel in world/stove.js, the lever in world/sink.js),
 * defineConstrained(), foredeck fairleads, hawsepipe, and anchor chain.
 */

import { THREE } from "../lib/three.js";
import { DOOR_PANE } from "../config/cabin.js";
import { FIXTURES } from "../config/fixtures.js";
import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial, std } from "../render/ps1Material.js";
import { addCollider, addWorldCollider, box, boxGeo, cyl, holedSlab, localBox, part, tubeBetween } from "./buildHelpers.js";
import { buildPortholeFittings } from "./cabin.js";
import { bollard, ropeCoil } from "./superstructure.js";

/** `kind`: a row of config/fixtures.js. `cfg.doorway`: the way in and out of the cabin; `cfg.pane`: its window { x, y, r }, from the hinge. */
export function defineConstrained(name, kind, group, cfg) {
  var fixture = FIXTURES[kind];
  var item = {
    kind: "constrained", name: name, fixture: fixture,
    doorway: !!cfg.doorway, pane: cfg.pane || null,
    group: group, mass: cfg.mass, cueMats: cfg.cueMats,
    body: null, anchorBody: null, jointHandle: null,
    colliders: [],
    throwPush: null,          // a throw under way (physics/jointThrow.js)
    throwBlocked: false,      // the last throw was held by a loose object
    joint: { type: fixture.joint, axis: cfg.axis,
             anchor: cfg.anchor, limits: cfg.limits,
             snap: cfg.snap || 0,          // tips over to its nearer end, N·m
             turns: cfg.turns || null },   // goes round further than half a turn (physics/jointForces.js)
    woundTo: 0,
    latch: cfg.latch || null,
    // Hold class, same vocabulary as free props:
    // the fore hatch is "two-handed" exactly like
    // the crate — one grab takes both hands or,
    // if either hand is busy, does nothing.
    // pairGrip says where the second hand lands
    // (see grabProp). Data only.
    holdClass: cfg.holdClass || "free",
    pocketable: false, pocketedSide: 0,
    twoHanded: cfg.holdClass === "two-handed",
    pairGrip: cfg.pairGrip || null,
    // Latch state machine (see applyJointForces): starts
    // latched shut; grabbing releases it explicitly;
    // left unheld within the auto-latch angle it clicks
    // back in. openDetent is the sticky fully-open stop.
    latchEngaged: true, openDetent: false,
    detentTorque: 0,
    latchGraceUntil: 0,
    jointFriction: cfg.jointFriction || 0,
    jointDamping: cfg.jointDamping || 0,
    hand: cfg.hand, colliderSpec: cfg.colliderSpec,
    // Several boxes in place of the one: { half, at, massFrac } (the drawers).
    colliderSpecs: cfg.colliderSpecs || null,
    // Per-object tuning (slice 3): hand force, wrist
    // torque and throw multipliers, plus release caps.
    // Data, not code paths — every interactable carries
    // its own numbers and the hand reads them uniformly.
    tuning: cfg.tuning || {},
    // Joint velocity-servo assist data (see
    // applyJointServo): desired joint speed is derived
    // from hand-target velocity, leverage-normalised.
    servo: cfg.servo || null,
    playerBlocker: cfg.playerBlocker || null,
    bodyPush: cfg.bodyPush || null,
    bodyPushState: { torque: 0, sign: 0, active: false,
                     approach: 0 },
    centerOffset: cfg.centerOffset,
    spawn: cfg.anchor.clone(), spawnYaw: 0,
    prevPos: cfg.anchor.clone(), currPos: cfg.anchor.clone(),
    prevQuat: new THREE.Quaternion(),
    currQuat: new THREE.Quaternion(),
    sleepTimer: 0, restLinDamp: 0.02,
    restAngDamp: cfg.restAngDamp,
    heldAngDamp: cfg.heldAngDamp, noPlayerUntil: 0,
    releaseGrace: false
  };
  group.position.copy(cfg.anchor);
  sceneState.scene.add(group);
  group.traverse(function (o) { o.userData.prop = item; });
  worldState.constrainedInteractables.push(item);
  return item;
}
export function allInteractables() {
  return worldState.props.concat(worldState.constrainedInteractables);
}


export function buildInteractables() {
  /* Fore-deck hatch, now a real hinged lid over a dark hold.
     Built in world units (like the props) because Rapier
     simulates it in world space. The hinge line is the
     existing aft pin line: world (y 2.31, z -6.645), axis
     +X, so a positive joint angle lifts the forward edge up
     and aft, 0..105 degrees. The lid group origin sits on
     that line and every lid part is offset from it, so the
     battens, brass handle and hinge leaves swing with the
     slab and cast/receive the hard dynamic shadow like any
     other geometry. The coaming is four static walls around
     a near-black locker (floor top y 1.44, below deck
     level) deep enough that the lid shuts over the bucket
     (handle and all) or the crate; the deck mesh and deck
     colliders both have a matching opening (see
     discardRect above). Player collision is the full
     coaming footprint (below), and from the standing
     positions that leaves, the handle is ~1.08m from the
     eye fore of the hatch and the lid edge ~1.15m from
     the eye aft or abeam — inside the 1.4m grab reach.
     The chain, fairleads and hawsepipe all sit outboard or
     aft of the lid's swing and stay clear of it. */
  (function buildForeHatch() {
    function wbox(w, h, d, mat, x, y, z) {
      return part(sceneState.boatWorldParts, boxGeo(w, h, d), mat, x, y, z);
    }
    var coamingMat = std(0x6b5138);
    var holdMat = std(0x0b0d0d);       // near-black interior
    var holdFloorMat = std(0x141210);
    // Coaming walls (exterior) around the hold opening.
    [-1.04, 1.04].forEach(function (x) {
      wbox(0.2, 0.73, 1.98, coamingMat, x, 1.765, -7.43);
    });
    wbox(2.28, 0.73, 0.2, coamingMat, 0, 1.765, -8.32);   // fore wall
    wbox(2.28, 0.73, 0.16, coamingMat, 0, 1.765, -6.52);  // aft wall
    // Dark lining + floor: opening the lid reveals depth,
    // not plank deck.
    [-0.925, 0.925].forEach(function (x) {
      wbox(0.03, 0.69, 1.84, holdMat, x, 1.785, -7.43);
    });
    wbox(1.88, 0.69, 0.03, holdMat, 0, 1.785, -8.205);
    wbox(1.88, 0.69, 0.03, holdMat, 0, 1.785, -6.575);
    wbox(2.28, 0.08, 1.98, holdFloorMat, 0, 1.4, -7.43);
    // Cream coaming rim rails, as before.
    [-1.14, 1.14].forEach(function (x) {
      wbox(0.105, 0.225, 2.085, sceneState.materials.creamMat, x, 2.13, -7.425);
    });
    [-8.415, -6.435].forEach(function (z) {
      wbox(2.385, 0.225, 0.105, sceneState.materials.creamMat, 0, 2.13, z);
    });
    // Static hinge base plates + latch plate.
    [-0.63, 0.63].forEach(function (x) {
      wbox(0.36, 0.06, 0.24, sceneState.materials.blackMat, x, 2.16, -6.52);
    });
    wbox(0.24, 0.15, 0.06, sceneState.materials.blackMat, 0, 2.13, -8.45);
    // The lid itself: slab inset in the rim, battens, hinge
    // leaves + pins on the hinge line, brass handle at the
    // forward edge. Unique materials so the white mode-cue
    // glow never lights the boat's other brass.
    var lidMat = std(0x2c3335);
    var lidBattenMat = std(0x9a7a52);
    var lidBrassMat = std(0xb08a45);
    var lid = new THREE.Group();
    function lbox(w, h, d, mat, x, y, z) {
      return part(lid, boxGeo(w, h, d), mat, x, y, z);
    }
    function lcyl(r, h, mat, x, y, z, seg) {
      return part(lid, flatGeo(new THREE.CylinderGeometry(r, r, h, seg || 10)),
        mat, x, y, z);
    }
    lbox(2.16, 0.135, 1.86, lidMat, 0, -0.12, -0.82);      // slab
    [-1.4, -0.82, -0.24].forEach(function (z) {            // battens
      lbox(1.95, 0.0525, 0.225, lidBattenMat, 0, -0.03, z);
    });
    [-0.63, 0.63].forEach(function (x) {                   // hinges
      lbox(0.36, 0.06, 0.24, sceneState.materials.blackMat, x, -0.015, -0.1);  // leaf
      var pin = lcyl(0.0525, 0.39, lidBrassMat, x, 0, 0, 8);
      pin.rotation.z = Math.PI / 2;
    });
    [-0.225, 0.225].forEach(function (x) {                 // handle
      lcyl(0.039, 0.15, lidBrassMat, x, 0.045, -1.5, 8);
    });
    var handleBar = lcyl(0.045, 0.57, lidBrassMat, 0, 0.135, -1.5, 8);
    handleBar.rotation.z = Math.PI / 2;
    defineConstrained("fore hatch", "hatch", lid, {
      mass: 8,
      axis: new THREE.Vector3(1, 0, 0),
      anchor: new THREE.Vector3(0, 2.31, -6.645),
      limits: [0, 105 * Math.PI / 180],
      // Latch detent: strongest shut, easing out by ~9
      // degrees. Grabbing (both hands, below) releases
      // it; left unheld within ~10 degrees it
      // auto-latches and closing settles with a snap.
      // The open detent is
      // the sticky fully-open stop (gravity already holds
      // this lid past vertical; the detent just settles it).
      // springK/damping: the engaged latch also
      // springs back to shut, so an unheld lid left
      // near closed snaps in and a shoulder cannot
      // ease it open from a peek. Grabbing releases
      // the latch outright, so hands never fight it.
      latch: { angle: 0.16, torque: 16, autoAngle: 0.175,
               openTorque: 6, springK: 100, damping: 7,
               springMaxTorque: 110, springAngle: 0.16 },
      // Two-handed, same class as the crate: one
      // double-tap (or desktop hold-click) with both
      // hands free takes the lid in both hands at
      // once — primary at the exact tapped point,
      // second mirrored across the lid centreline
      // (same height and distance from the hinge,
      // widened off-centre when the tap lands near
      // the middle, so a centre-handle grab still
      // shows two grips on the bar). Either hand
      // busy and the grab does nothing, like the
      // crate. That one grab releases the latch.
      holdClass: "two-handed",
      pairGrip: { mirror: "centreline", minHalfSpan: 0.26 },
      jointFriction: 5, jointDamping: 7,
      // Hand cap tuned (with the servo assist below) so
      // the handle (1.5m lever) lifts the bare lid against
      // gravity, a crate resting on the lid still defeats
      // hand + servo and the grip strains/breaks, and a
      // grab near the hinge needs a committed yank.
      hand: { kp: 260, kd: 22, maxForce: 60 },
      // pairForceMul: each of the two hands pulls
      // at this fraction, so together they lift the
      // bare lid easily yet a crate resting on the
      // lid still blocks it (see applyHandForce).
      tuning: { handForceMul: 1, torqueMul: 1, throwMul: 1,
                pairForceMul: 0.58,
                handSpots: [new THREE.Vector3(-0.2, 0.135, -1.5), new THREE.Vector3(0.2, 0.135, -1.5)],
                gravityComp: 0, walkLoad: 0,
                releaseLinCap: 11.5, releaseAngCap: 6.5,
                // Throw push cap (N) and hinge-to-free-edge (m).
                throwForce: 300, throwEdge: 1.72 },
      // Velocity-servo: inertia about the hinge ~9.2kg·m².
      // Torque cap is leverage-normalised (see
      // applyJointServo) so a near-hinge grab gets up to
      // capRatio times the base cap, never enough to lift
      // a crate-barricaded lid.
      servo: { inertia: 9.2, gain: 3.5, maxTorque: 14,
               refLever: 0.9, capRatio: 3.2, maxOmega: 1.7 },
      colliderSpec: { hx: 1.02, hy: 0.0675, hz: 0.88,
                      offset: new THREE.Vector3(0, -0.12, -0.84) },
      // Soft body push (see applyBodyPush): torso capsule
      // segment deck+0.90..deck+1.42, radius 0.29 — chest
      // height, so the closed lid (top ~deck+0.58) never
      // registers and walking past a shut hatch is silent,
      // while a raised lid meets your chest/belly. Feet
      // stay outside the coaming footprint, so fore/aft
      // the capsule leans up to 0.36m over the coaming
      // (bodyPushCapsulePos) — without the lean the raised
      // lid, inset behind the rim, would sit just out of
      // torso reach and could no longer be shouldered
      // shut. The lean still leaves the closed lid clear
      // of the capsule from every side. Force
      // spring-damper capped at 180N; torque caps are
      // asymmetric because opening must beat gravity
      // (~64Nm at the handle end) while closing only has
      // to tip the lid past vertical and let gravity work.
      bodyPush: { radius: 0.29, segBot: 0.90, segTop: 1.42,
                  deadzone: 0.008, kpF: 700, kdF: 90,
                  maxForce: 180, damperCap: 120, penCap: 0.22,
                  maxTorqueOpen: 95, maxTorqueClose: 55,
                  hingeSideSign: -1, freeEdgeSign: 1,
                  hingeSideOffset: -0.55, freeEdgeS: 1.05,
                  lean: { amount: 0.36, minZ: -8.48,
                          maxZ: -6.3825, halfX: 1.1925 } },
      centerOffset: new THREE.Vector3(0, -0.12, -0.82),
      cueMats: [lidMat, lidBattenMat, lidBrassMat],
      restAngDamp: 0.18, heldAngDamp: 0.35
    });
    // Player collision: the whole visible footprint, in
    // world units — cream rim rails (x ±1.1925,
    // z -8.4675..-6.3825) plus the latch plate proud of
    // the fore rim (z to -8.48). This used to be a narrow
    // centre strip (world z -7.725..-7.125), which left
    // the fore and aft ends of the coaming and lid with
    // no collision at all: you could walk onto/through
    // them and stand inside the hatch outline. Now the
    // player circle is kept a full radius clear of the
    // footprint from fore, aft, both sides, diagonals
    // and corners (resolvePlayerCollision), sliding
    // along the rim. Routes stay open: ~1m of centre
    // travel between the rim and either bulwark abeam
    // the hatch, and room to pass around the fore
    // corners toward the bow.
    addWorldCollider(-1.1925, 1.1925, -8.48, -6.3825, true);
  })();

  /* Cabin door: hinged slab in the deckhouse aft doorway,
     opening outward over the aft deck into the sunken
     cabin (world/cabin.js). Built in world units like the
     hatch. Hinge line x -1.37, z 3.94 (just proud of the
     aft face at z 3.9), axis -Y so a positive joint angle
     swings the free edge aft/outward, 0..106 degrees —
     far enough to lie back toward the aft wall and clear
     the doorway for stepping in. Slab 0.88 wide, 1.87
     tall, bottom 6cm over the deck so it clears the low
     threshold; handle lever at x -0.57, about 0.8m from
     the hinge. The same unified hand grabs it anywhere:
     pull the handle toward you and it swings open, push
     and it shuts, the throw gesture flings or slams it
     along its tangent, a crate in the swing arc genuinely
     barricades it, and your torso shoves it like the
     hatch lid. Player collision is a swinging segment
     blocker (resolvePlayerCollision), not a static box,
     so the doorway is passable exactly when the door is. */
  (function buildCabinDoor() {
    function wbox(w, h, d, mat, x, y, z) {
      return part(sceneState.boatWorldParts, boxGeo(w, h, d), mat, x, y, z);
    }
    // Frame trim + threshold (static, world units).
    wbox(0.1, 2.02, 0.06, sceneState.materials.creamMat, -1.46, 2.69, 3.91);
    wbox(0.1, 2.02, 0.06, sceneState.materials.creamMat, -0.4, 2.69, 3.91);
    wbox(1.16, 0.12, 0.06, sceneState.materials.creamMat, -0.93, 3.68, 3.91);
    wbox(1.02, 0.035, 0.22, std(0x6b5138), -0.93, DECK_WORLD_Y + 0.0175, 3.94);
    wbox(1.02, 0.012, 0.05, sceneState.materials.brassMat, -0.93, DECK_WORLD_Y + 0.041, 3.94);
    // The door slab and furniture. Unique materials so the
    // white mode-cue glow never lights the boat's trim.
    var doorMat = psxMaterial({ map: sceneState.textures.ochreTex, color: 0xe8d8b8 });
    var doorTrimMat = std(0xe3d7ba);
    var doorBrassMat = std(0xb08a45);
    var doorDarkMat = std(0x2c3335);
    var doorGlassMat = std(0x18262c, 0x0d2028);
    var door = new THREE.Group();
    function dbox(w, h, d, mat, x, y, z) {
      return part(door, boxGeo(w, h, d), mat, x, y, z);
    }
    function dcyl(r, h, mat, x, y, z, seg) {
      return part(door, flatGeo(new THREE.CylinderGeometry(r, r, h, seg || 10)),
        mat, x, y, z);
    }
    // Slab, with a real opening for the porthole in its upper panel.
    holedSlab(door, [0, 0.88, -0.9, 0.97], 0.07,
      [[0.44 - 0.118, 0.44 + 0.118, 0.43 - 0.118, 0.43 + 0.118]], [0.88, 1.87],
      doorMat, 0, 0, 0);
    // Panel mouldings, both faces.
    [0.045, -0.045].forEach(function (z) {
      dbox(0.62, 0.05, 0.02, doorTrimMat, 0.44, 0.78, z);
      dbox(0.62, 0.05, 0.02, doorTrimMat, 0.44, 0.08, z);
      dbox(0.05, 0.75, 0.02, doorTrimMat, 0.155, 0.43, z);
      dbox(0.05, 0.75, 0.02, doorTrimMat, 0.725, 0.43, z);
      dbox(0.62, 0.05, 0.02, doorTrimMat, 0.44, -0.18, z);
      dbox(0.62, 0.05, 0.02, doorTrimMat, 0.44, -0.72, z);
      dbox(0.05, 0.59, 0.02, doorTrimMat, 0.155, -0.45, z);
      dbox(0.05, 0.59, 0.02, doorTrimMat, 0.725, -0.45, z);
    });
    dbox(0.8, 0.26, 0.015, doorDarkMat, 0.44, -0.76, 0.045);  // kick plate
    // Porthole glass: unseen but still tappable as part of the door,
    // marked only by its glints.
    var disc = dcyl(0.13, 0.09, doorGlassMat, 0.44, 0.43, 0, 14);
    disc.rotation.x = Math.PI / 2;
    disc.visible = false;
    buildPortholeFittings(door, [
      { matrix: new THREE.Matrix4().setPosition(0.44, 0.43, 0), ringZ: 0.05, maskZ: 0 }
    ], { ringR: 0.145, tube: 0.028, half: 0.118 }, doorBrassMat);
    // Lever handles, both faces, near the free edge.
    [1, -1].forEach(function (s) {
      var rose = dcyl(0.045, 0.03, doorBrassMat, 0.78, -0.05, s * 0.055, 10);
      rose.rotation.x = Math.PI / 2;
      dbox(0.2, 0.035, 0.035, doorBrassMat, 0.69, -0.05, s * 0.085);
      dbox(0.035, 0.035, 0.07, doorBrassMat, 0.78, -0.05, s * 0.07);
    });
    // Hinges on the hinge line.
    [0.68, -0.62].forEach(function (y) {
      dbox(0.14, 0.2, 0.025, doorDarkMat, 0.07, y, 0.05);
      dcyl(0.028, 0.24, doorBrassMat, 0, y, 0.055, 8);
    });
    defineConstrained("cabin door", "door", door, {
      doorway: true, pane: DOOR_PANE,
      mass: 14,
      axis: new THREE.Vector3(0, -1, 0),
      anchor: new THREE.Vector3(-1.37, 2.64, 3.94),
      limits: [0, 106 * Math.PI / 180],
      // Latch + sticky open detent, same state machine as
      // the hatch: grab releases, left within ~10 degrees
      // of shut it clicks in, left wide against the open
      // stop it stays. No auto-close from wide open — a
      // vertical hinge has no gravity argument, and the
      // detents only ever act near their own limits.
      latch: { angle: 0.16, torque: 17, autoAngle: 0.175,
               openTorque: 10 },
      jointFriction: 0.7, jointDamping: 3.5,
      // Hand cap deliberately modest: hand + servo torque
      // at the handle stays under what a crate wedged in
      // the swing arc can resist by friction, so the
      // barricade holds and the grip breaks instead.
      hand: { kp: 190, kd: 17, maxForce: 21 },
      tuning: { handForceMul: 1, torqueMul: 0.85, throwMul: 1,
                handSpots: [new THREE.Vector3(0.69, -0.05, 0.085), new THREE.Vector3(0.69, -0.05, -0.085)],
                gravityComp: 0, walkLoad: 0,
                releaseLinCap: 11.5, releaseAngCap: 5.5,
                // Throw push cap (N): flings a free door, not one
                // wedged by the chair. Hinge-to-free-edge (m).
                throwForce: 120, throwEdge: 0.88 },
      // Inertia about the hinge ~(1/3)·14·0.88² ≈ 3.6.
      servo: { inertia: 3.6, gain: 5, maxTorque: 9,
               refLever: 0.55, capRatio: 2, maxOmega: 2.4 },
      colliderSpec: { hx: 0.44, hy: 0.935, hz: 0.035,
                      offset: new THREE.Vector3(0.44, 0.035, 0) },
      // Intent-based directional body push + passive swing
      // blocking (see applyDoorBodyPush): walking into
      // either face pushes the slab away from that face
      // (cabin side shoulders it open, latch and all; port
      // side shoulders an open door shut), while walking
      // parallel through the doorway or standing still
      // applies zero push. A swinging or auto-latching
      // door meeting a stationary player is braked/held at
      // the shoulder instead of shoving them through the
      // doorway. Active torque cap stays barricade-honest:
      // shouldering a crate-blocked door strains, it does
      // not bulldoze the crate.
      bodyPush: { mode: "doorIntent",
                  segBot: 0.35, segTop: 1.55,
                  contactMargin: 0.04,
                  minIntent: 0.04,
                  pushSpeedFactor: 0.85,
                  pushGain: 90,
                  maxForce: 150,
                  maxTorqueOpen: 28, maxTorqueClose: 28,
                  blockMargin: 0.04,
                  holdMargin: 0.015,
                  blockMaxTorque: 240,
                  blockHoldTorque: 26,
                  minLever: 0.04 },
      playerBlocker: { length: 0.88, radius: 0.045 },
      centerOffset: new THREE.Vector3(0.44, 0.035, 0),
      cueMats: [doorMat, doorTrimMat, doorBrassMat],
      restAngDamp: 0.15, heldAngDamp: 0.3
    });
  })();
  // Anchor chain: off the windlass drum, turned to port by a
  // fairlead roller in the gap aft of the hatch, around the hatch's
  // aft-port corner on a second roller, then forward along the port
  // side and down into a
  // hawsepipe collar near the bow. The old single straight run
  // (0.25,-3.85)->(0.18,-5.9) sank through the raised hatch lid
  // and ended in mid-air; every segment of this route keeps its
  // centreline at least 0.09 clear of the hatch and coaming, and
  // passes the port bow bollard (posts x=-1.29/-1.01, z=-5.95)
  // with daylight to spare.
  function fairlead(x, z, spoolY) {
    box(0.2, 0.05, 0.2, sceneState.materials.blackMat, x, DECK_Y + 0.025, z);
    cyl(0.045, 0.055, spoolY - DECK_Y, sceneState.materials.darkMat, x, (DECK_Y + spoolY) / 2, z, 8);
    cyl(0.09, 0.09, 0.18, std(0x6e3a2c), x, spoolY, z, 12);   // roller spool
    cyl(0.125, 0.125, 0.03, sceneState.materials.blackMat, x, spoolY + 0.105, z, 12);
    cyl(0.125, 0.125, 0.03, sceneState.materials.blackMat, x, spoolY - 0.105, z, 12);
  }
  fairlead(-0.38, -4.04, DECK_Y + 0.41);
  fairlead(-1.14, -4.26, DECK_Y + 0.34);
  // Hawsepipe: flanged collar set into the deck at the port bow,
  // clear of the bollard cap (x<=-0.92) and the bulwark (x~-1.09).
  cyl(0.19, 0.21, 0.05, sceneState.materials.blackMat, -0.7, DECK_Y + 0.025, -6.22, 14);
  cyl(0.145, 0.16, 0.24, sceneState.materials.darkMat, -0.7, DECK_Y + 0.14, -6.22, 14);
  var hawseRim = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.145, 0.035, 6, 16)),
    std(0x8a3b2a), -0.7, DECK_Y + 0.26, -6.22);
  hawseRim.rotation.x = Math.PI / 2;
  var hawseMouth = part(sceneState.boat, new THREE.CircleGeometry(0.125, 14),
    sceneState.materials.blackMat, -0.7, DECK_Y + 0.245, -6.22);
  hawseMouth.rotation.x = -Math.PI / 2;
  [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]].forEach(function (p) {
    part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.028, 8, 6)),
      sceneState.materials.brassMat, -0.7 + p[0], DECK_Y + 0.055, -6.22 + p[1]);
  });
  var chainMat = std(0x4a4f52);
  var chainPts = [
    new THREE.Vector3(-0.38, DECK_Y + 0.7, -3.8),    // tangent off the drum
    new THREE.Vector3(-0.38, DECK_Y + 0.41, -4.04),  // aft fairlead roller
    new THREE.Vector3(-1.14, DECK_Y + 0.34, -4.26),  // corner fairlead roller
    new THREE.Vector3(-1.08, DECK_Y + 0.28, -5.5),   // along the port side
    new THREE.Vector3(-0.74, DECK_Y + 0.4, -6.08),   // rising over the rim
    new THREE.Vector3(-0.7, DECK_Y + 0.16, -6.22)    // down into the hawsepipe
  ];
  for (var ci = 0; ci < chainPts.length - 1; ci++) {
    tubeBetween(chainPts[ci], chainPts[ci + 1], 0.033, chainMat);
  }
  bollard(-1.15, -5.95); bollard(1.15, -5.95);
  bollard(-1.55, 5.6); bollard(1.55, 5.6);
  ropeCoil(-1.5, 4.35, 0.38);

}
