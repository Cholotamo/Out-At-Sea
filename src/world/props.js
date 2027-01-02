/**
 * @module world/props
 * Dynamic physics props (bucket, crate, wrench, cabin chair, mug, can, pillow, lantern, notebook, pen, lighter, oil bottle, compass) with visual meshes, grab
 * metadata, collision footprints, calm-sea/rolling friction, what they are made of,
 * and spawn poses. The kettle is `world/kettle.js`.
 */

import { THREE } from "../lib/three.js";
import { addWick } from "../physics/lighter.js";
import { reading } from "../interaction/reading.js";
import { canSit, sitDown } from "../player/sit.js";
import { lightLantern, putOut, wayOut } from "../physics/fire.js";
import { BOAT_SCALE, DECK_WORLD_Y, DECK_Y, LAYER_NO_SHADOW } from "../config/boat.js";
import { BUCKET_ROLL_RADIUS } from "../config/audio.js";
import { CABIN_CEILING_Y, CABIN_FLOOR_Y } from "../config/cabin.js";
import { CAN, CAN_SPAWN, CHAIR, CHAIR_SPAWN, MUG, MUG_SPAWN, PILLOW, PILLOW_SPAWN } from "../config/furniture.js";
import { FILLER, FUSE, LANTERN, LANTERN_HOOK } from "../config/lantern.js";
import { LIGHTER, LIGHTER_AT_FUSE, LIGHTER_SPAWN } from "../config/lighter.js";
import { BOTTLE, BOTTLE_SPAWN, OIL_COLOR } from "../config/oilBottle.js";
import { PEN, PEN_SPAWN } from "../config/pen.js";
import { COMPASS, COMPASS_SPAWN, NEEDLE } from "../config/compass.js";
import { dialTexture } from "../render/textures.js";
import { buildStream } from "../render/oilStream.js";
import { buildFlame } from "../render/lighterFlame.js";
import { attachSkin } from "../physics/floppy.js";
import { MATERIALS } from "../config/floating.js";
import { PROP_SOUNDS } from "../config/propSounds.js";
import { MAGNETS } from "../config/magnets.js";
import { sceneState } from "../state/scene.js";
import { VESSELS } from "../config/vessels.js";
import { addVessel } from "../physics/vessels.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial, std } from "../render/ps1Material.js";
import { NOTEBOOK, NOTEBOOK_SPAWN } from "../config/drawers.js";
import { lyingIn } from "./drawers.js";
import { buildNotebookModel } from "./notebook.js";
import { box, lathe, mergeGeos, part } from "./buildHelpers.js";

export function registerProp(name, group, spawn, spawnYaw, mass, cueMats, tuning) {
  if (!MATERIALS[tuning.material]) throw new Error("Out-At-Sea: what is the " + name + " made of? Give it a `material` of src/config/floating.js: it decides whether it floats.");
  if (!PROP_SOUNDS[tuning.sound]) throw new Error("Out-At-Sea: how does the " + name + " sound? Give it a `sound` of src/config/propSounds.js.");
  group.position.copy(spawn);
  group.rotation.y = spawnYaw;
  sceneState.scene.add(group);
  tuning = tuning || {};
  var prop = {
    kind: "free",
    // Hold class: "free" props keep the exact-point
    // dangle (bucket, crate). "gripped-tool" props
    // (the wrench; a key, knife or hammer later)
    // carry a grip spec in tuning: the hand takes
    // the handle grip zone and a capped orientation
    // servo eases the tool to its natural held pose
    // (interaction/gripPose.js). Class convention: head
    // toward local +X, flat face normal local +Y,
    // handle along local X.
    holdClass: tuning.holdClass || "free",
    // "dragged" props (the chair) slide along the floor
    // upright in one hand and leave it only when the
    // hand is raised (see physics/dragHold.js).
    // Pocketable class data: small things only (the
    // wrench; a key or bottle later). Bucket, crate
    // and every constrained item stay unpocketable.
    pocketable: !!tuning.pocketable,
    tip: tuning.tip || null,   // a tool that turns itself to its work: { quat or neck, which way, amount 0..1 } (physics/handPhysics.js)
    carryAt: null,   // where it is always taken while there is water in it (physics/vessels.js)
    pocketedSide: 0, pocketLocal: null,
    pocketQuat: null, pocketYaw: 0,
    pocketScale: 1, pocketRestoreGuardUntil: 0,
    // Two-handed class (the crate, and the fore
    // hatch among constrained items): grabbing it
    // takes BOTH hands — it does nothing while
    // either hand is busy — and it is carried
    // centred between them (see grabProp).
    twoHanded: tuning.holdClass === "two-handed",
    pairGrip: tuning.pairGrip || null,
    grip: tuning.grip || null,
    // Optional compound collider spec list
    // ({half, at, rotY, massFrac}, or {cylinder: {r, hy}} or {capsule: {r, hy}}
    // in place of half); null keeps the
    // single cuboid from colliderHalf.
    colliderSpecs: tuning.colliders || [{ half: tuning.colliderHalf || { x: 0.275, y: 0.275, z: 0.275 }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }],
    // A bit more angular damping while held than the old
    // flat 0.9 (slice 3 partial pose stabilisation),
    // per-object: the bucket settles quicker in hand
    // than the crate, both still dangle from the grab.
    heldAngDamp: tuning.heldAngDamp || 1.1,
    name: name, group: group, spawn: spawn.clone(), spawnYaw: spawnYaw,
    spawnQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spawnYaw, 0)),
    whole: null,    // if it is one of several props jointed together: all of them
    figure: null,   // for a limb: the figure (physics/figure/)
    mass: mass, cueMats: cueMats, body: null, colliders: [], rimCollider: null,
    rimEnabled: true, ccdEnabled: false,
    // Per-object tuning data: hand/torque/throw
    // multipliers, gravity compensation fraction, walk
    // load, release caps, bounding radius for the
    // release collision grace.
    tuning: tuning,
    boundRadius: tuning.boundRadius || 0.45,
    colliderFriction: tuning.colliderFriction,
    frictionCombineRule: tuning.frictionCombineRule || null,
    colliderRestitution: tuning.colliderRestitution,
    // Capped body push (see applyPropBodyPush): visible
    // half extents for the footprint, deck friction
    // estimate, servo gain, force cap, and the fraction
    // of walking speed a steady shove sustains.
    pushHalf: tuning.pushHalf || { x: 0.3, y: 0.3, z: 0.3 },
    pushMu: tuning.pushMu || 0.8,
    pushGain: tuning.pushGain || 8,
    pushMaxForce: tuning.pushMaxForce || 100,
    pushSpeedFactor: tuning.pushSpeedFactor || 0.75,
    pushHeight: tuning.pushHeight || 0.3,
    pushWeight: tuning.pushWeight != null ? tuning.pushWeight : null,
    pushTier: tuning.pushTier || null,
    impactKnockCooldown: 0,
    bodyPushContact: false,
    dryMass: mass, afloatIn: null,
    overboardTimer: 0, sunkTimer: 0,
    under: 0,   // how much of it is under water now, 0..1; `inWater` stays from its first touch for as long as it is overboard
    inWater: false,
    prevPos: spawn.clone(), currPos: spawn.clone(),
    prevQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spawnYaw, 0)),
    currQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spawnYaw, 0)),
    sleepTimer: 0, restLinDamp: 0.02, restAngDamp: tuning.restAngDamp != null ? tuning.restAngDamp : 0.08,
    noPlayerUntil: 0, releaseGrace: false
  };
  if (tuning.lies) group.quaternion.copy(prop.spawnQuat.multiply(tuning.lies));   // how it starts, if not upright
  group.traverse(function (o) { o.userData.prop = prop; });
  worldState.props.push(prop);
  return prop;
}

// Small tinware: light and quick to spin, so its wrist and carry torques are
// scaled down to what so little inertia can take without buzzing.
export function smallTinTuning(size, extra) {
  return Object.assign({
    sound: "tin", pocketable: true,
    handForceMul: 1, torqueMul: 0.04, throwMul: 1.05,
    walkLoad: 0.01, heldAngDamp: 2.4,
    boundRadius: 0.12, releaseLinCap: 10.5, releaseAngCap: 14,
    colliderFriction: 0.4, colliderRestitution: 0.12,
    rollRadius: size.r,
    pushHalf: { x: size.r, y: size.h / 2, z: size.r },
    pushMu: 0.4, pushGain: 8, pushMaxForce: 25,
    pushSpeedFactor: 0.88, pushHeight: 0.05
  }, extra);
}
function buildMug() {
  var M = MUG, h = M.h / 2, segs = 10;
  var enamelMat = psxMaterial({ color: 0xe6e2d3 });
  var rimMat = psxMaterial({ color: 0x2f4a6b });
  var insideMat = psxMaterial({ color: 0xc9c6b8, side: THREE.BackSide });
  var g = new THREE.Group();
  function ring(r, tube, y) {
    return [new THREE.TorusGeometry(r, tube, 4, segs),
      new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / segs)).setPosition(0, y, 0)];   // its corners on those of the wall
  }
  var at = new THREE.Matrix4();
  part(g, mergeGeos([
    [new THREE.CylinderGeometry(M.r, M.r * 0.94, M.h, segs, 1, true), at],
    [new THREE.CylinderGeometry(M.r * 0.94, M.r * 0.94, 0.004, segs),
      new THREE.Matrix4().makeTranslation(0, -h + 0.002, 0)]
  ]), enamelMat, 0, 0, 0);
  part(g, flatGeo(new THREE.CylinderGeometry(M.r * 0.93, M.r * 0.88, M.h - 0.008, segs, 1, true)),
    insideMat, 0, 0.004, 0);
  part(g, flatGeo(new THREE.CircleGeometry(M.r * 0.9, segs)), enamelMat, 0, -h + 0.008, 0)
    .rotation.x = -Math.PI / 2;
  // Blue lip and handle; the handle stands out along local -x.
  part(g, mergeGeos([
    ring(M.r, 0.0045, h - 0.003),
    [new THREE.TorusGeometry(0.03, 0.0075, 5, 8, Math.PI),
      new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-M.r + 0.003, 0, 0)]
  ]), rimMat, 0, 0, 0);
  addVessel(registerProp("mug", g, new THREE.Vector3(MUG_SPAWN.x, MUG_SPAWN.y, MUG_SPAWN.z), MUG_SPAWN.yaw, M.mass,
    [enamelMat, rimMat, insideMat],
    smallTinTuning(M, {
      material: "steel",
      // Held by the handle and kept level, whatever was tapped; pulled right in it is at the mouth.
      holdClass: "gripped-tool", gravityComp: 0.92,
      minDepth: 0.2, heldUp: { from: 0.37, slack: 0.02, below: 0.08, as: 0.6, mouth: { r: M.r, y: h } },
      grip: {
        zoneMin: -M.r - 0.022, zoneMax: -M.r - 0.022, across: 0,
        servoKp: 0.75, servoKd: 0.06, servoCap: 1.2,
        // Handle out to the holding hand's own side.
        level: true, headPitch: 0, pitchFollow: 0, outward: -1.0, roll: 0
      },
      colliders: [
        { cylinder: { r: M.r, hy: h }, at: { x: 0, y: 0, z: 0 }, massFrac: 0.92 },
        { half: { x: 0.018, y: 0.034, z: 0.008 }, at: { x: -M.r - 0.014, y: 0, z: 0 }, massFrac: 0.08 }
      ]
    })), VESSELS.mug);
}
function buildCan() {
  var C = CAN, h = C.h / 2, segs = 12;
  var tinMat = psxMaterial({ color: 0xaab0b0 });
  var labelMat = psxMaterial({ color: 0xb3402c });
  var stripeMat = psxMaterial({ color: 0xe9dcb4 });
  var g = new THREE.Group();
  function band(r, height, y) {
    return flatGeo(new THREE.CylinderGeometry(r, r, height, segs, 1, true)).translate(0, y, 0);
  }
  function rim(y) {
    return [new THREE.TorusGeometry(C.r - 0.001, 0.003, 4, segs),
      new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, y, 0)];
  }
  part(g, mergeGeos([
    [new THREE.CylinderGeometry(C.r - 0.002, C.r - 0.002, C.h, segs, 1, true), new THREE.Matrix4()],
    [new THREE.CircleGeometry(C.r - 0.002, segs),
      new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -h + 0.002, 0)],
    rim(h - 0.002), rim(-h + 0.002)
  ]), tinMat, 0, 0, 0);
  part(g, band(C.r, C.h * 0.8, 0), labelMat, 0, 0, 0);
  part(g, band(C.r + 0.0012, C.h * 0.3, 0.004), stripeMat, 0, 0, 0);
  // The top is a part of its own, just below the rim.
  part(g, flatGeo(new THREE.CircleGeometry(C.r - 0.002, segs)), tinMat, 0, h - 0.004, 0)
    .rotation.x = -Math.PI / 2;
  registerProp("can", g, new THREE.Vector3(CAN_SPAWN.x, CAN_SPAWN.y, CAN_SPAWN.z), CAN_SPAWN.yaw, C.mass,
    [tinMat, labelMat, stripeMat],
    smallTinTuning(C, {
      material: "food in a tin",
      gravityComp: 0.35, heldAngDamp: 5,   // so short a swing would jingle on for seconds
      restAngDamp: 0.3,                    // settles after a good roll
      colliders: [{ cylinder: { r: C.r, hy: h }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }]
    }));
}

// A pocket book. Pulled right in it is held up, and opens to be read: interaction/reading.js.
function buildNotebook() {
  var N = NOTEBOOK, g = new THREE.Group(), mats = buildNotebookModel(g);
  var S = NOTEBOOK_SPAWN;
  worldState.notebook.prop = registerProp("notebook", g, lyingIn(S, N.h / 2), S.yaw, N.mass, mats, {
    sound: "book", pocketable: true, pocketsFrom: reading, startsIn: S.drawer,   // it opens first: the pull stops there
    // Taken by the middle, like the compass, with its cover tipped towards you.
    holdClass: "gripped-tool", minDepth: 0.2, heldUp: { from: 0.45, slack: 0.02, below: 0.02, as: 0.6 },
    grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 0.6, servoKd: 0.06, servoCap: 3,
      headPitch: 0.6, pitchFollow: 0, outward: 0, roll: 0 },
    // Each hand has it by its own side, low down; open, its left side is that of the left cover.
    handSpotOf: function (side, out) {
      return out.set(-N.d * 0.3, 0, side > 0 ? N.w * 0.4 : -N.w * (0.4 + worldState.notebook.lid));
    },
    faceTo: function (out) { return out.set(-N.d * 0.3, 0, -N.w / 2 * worldState.notebook.lid); },   // its middle, open its spine
    gravityComp: 1, handForceMul: 1, torqueMul: 0.06, throwMul: 1.0,
    walkLoad: 0.01, heldAngDamp: 4,
    boundRadius: 0.14, releaseLinCap: 10, releaseAngCap: 12,
    colliders: [{ half: { x: N.d / 2, y: N.h / 2, z: N.w / 2 }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }],
    colliderFriction: 0.5, colliderRestitution: 0.05,
    pushHalf: { x: N.d / 2, y: N.h / 2, z: N.w / 2 },
    pushMu: 0.5, pushGain: 8, pushMaxForce: 25, pushSpeedFactor: 0.88, pushHeight: 0.02,
    material: "paper"
  });
}

// With the notebook in the other hand it writes: interaction/writing.js.
function buildPen() {
  var P = PEN, r = P.r - 0.0014, g = new THREE.Group();
  var bodyMat = psxMaterial({ color: 0x345488 }), brassMat = psxMaterial({ color: 0xc79a45 });
  function round(r0, r1, length, x) {   // along x, `r1` at the end nearer the point
    return [new THREE.CylinderGeometry(r1, r0, length, 7), new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x, 0, 0)];
  }
  part(g, mergeGeos([round(r, r, P.l * 0.62, -P.l * 0.19), round(r * 0.92, r * 0.8, P.l * 0.38 - P.nib, P.l * 0.31 - P.nib / 2)]), bodyMat, 0, 0, 0);
  part(g, mergeGeos([round(r * 0.8, 0.0004, P.nib, P.l / 2 - P.nib / 2), round(r + 0.0006, r + 0.0006, 0.004, P.l * 0.12),
    // The clip on its cap, which also keeps it from rolling.
    [new THREE.BoxGeometry(P.l * 0.27, 0.0012, 0.003), new THREE.Matrix4().makeTranslation(-P.l * 0.32, P.r, 0)]]), brassMat, 0, 0, 0);
  // As thin as it is no finger would hit it: this is never seen, but can be tapped (rays do not ask what is visible).
  part(g, new THREE.BoxGeometry(P.l + 0.01, P.touch, P.touch), bodyMat, 0, 0, 0).visible = false;
  var S = PEN_SPAWN;
  var prop = registerProp("pen", g, lyingIn(S, P.r), S.yaw, P.mass, [bodyMat, brassMat],
    smallTinTuning({ r: P.r, h: P.l }, {
      material: "steel and resin",
      // Taken by the middle; its point ahead and down.
      holdClass: "gripped-tool", gravityComp: 1, startsIn: S.drawer, pitch: 1.7, loudness: 0.35,
      torqueMul: 0.006, heldAngDamp: 6, boundRadius: 0.07, rollRadius: 0,
      handSpots: [new THREE.Vector3(P.l / 2 - P.held, 0, 0)],
      grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 0.04, servoKd: 0.004, servoCap: 0.3,
        headPitch: -0.5, pitchFollow: 0, outward: 0, roll: 0 },
      colliders: [{ half: { x: P.l / 2, y: P.r, z: P.r }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }],
      pushHalf: { x: P.l / 2, y: P.r, z: P.r }
    }));
  worldState.pen = { prop: prop, up: 0, side: 1, point: new THREE.Vector3(),
    rev: 1, tip: null, stroke: null, trail: [], scribble: [], due: 0, spread: 0, drawn: 0, noise: 0 };
}

// A smooth cushion: thick in the middle, pinched to a seam, corners drawn out.
function cushionGeometry(length, width, thick) {
  var nx = 14, nz = 8, pos = [], uv = [], index = [], seen = {};
  function vertex(i, k, side) {
    var edge = i === 0 || k === 0 || i === nx || k === nz;
    var key = i + "," + k + "," + (edge ? 0 : side);
    if (seen[key] == null) {
      var u = i / nx * 2 - 1, v = k / nz * 2 - 1;
      var y = edge ? 0 : side * thick / 2 * Math.pow((1 - u * u * u * u) * (1 - v * v * v * v), 0.6);
      var x = u * length / 2 * (0.93 + 0.07 * v * v), z = v * width / 2 * (0.9 + 0.1 * u * u);
      seen[key] = pos.length / 3;
      pos.push(x, y, z);
      uv.push(i / nx, k / nz);
    }
    return seen[key];
  }
  [1, -1].forEach(function (side) {
    for (var i = 0; i < nx; i++) {
      for (var k = 0; k < nz; k++) {
        var a = vertex(i, k, side), b = vertex(i, k + 1, side);
        var c = vertex(i + 1, k + 1, side), d = vertex(i + 1, k, side);
        if (side > 0) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c);
      }
    }
  });
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
function buildPillow() {
  var P = PILLOW, g = new THREE.Group(), S = PILLOW_SPAWN;
  var clothMat = psxMaterial({ map: sceneState.textures.tickingTex });
  var skin = part(g, cushionGeometry(P.length, P.width, P.thick), clothMat, 0, 0, 0);
  function box(piece, x, y, z) {
    return { piece: piece, half: { x: x, y: y, z: z }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 / 3 };
  }
  var pillow = registerProp("pillow", g, new THREE.Vector3(S.x, S.y, S.z), 0, P.mass, [clothMat], {
    sound: "bedding",
    handForceMul: 0.9, torqueMul: 0.05, throwMul: 0.85, hurts: 0.15,
    gravityComp: 0.45, walkLoad: 0.01, heldAngDamp: 5, restAngDamp: 1,
    boundRadius: 0.38, releaseLinCap: 9, releaseAngCap: 9,
    floppy: { at: [-P.piece, 0, P.piece], stiffness: P.stiffness, damping: P.damping,
      maxBend: P.maxBend, blend: 0.06 },
    colliders: [box(0, P.piece / 2, 0.042, 0.15), box(1, P.piece / 2, 0.055, 0.155), box(2, P.piece / 2, 0.042, 0.15)],
    colliderFriction: 0.7, colliderRestitution: 0,
    pushHalf: { x: P.length / 2 - 0.02, y: 0.055, z: P.width / 2 - 0.02 },
    pushMu: 0.7, pushGain: 8, pushMaxForce: 30, pushSpeedFactor: 0.8, pushHeight: 0.05,
    material: "feathers"
  });
  attachSkin(pillow, skin);
}

// A flip-top lighter in worn steel. It opens and burns by itself: physics/fire.js.
function buildLighter() {
  var K = LIGHTER, seam = K.h / 2 - K.lid;
  var steelMat = psxMaterial({ color: 0xa3a7a6 });
  var lidMat = psxMaterial({ color: 0xb4b7b4 });
  var insideMat = psxMaterial({ color: 0x4a4a48 });
  var g = new THREE.Group(), lid = new THREE.Group();
  function slab(w, h, d, x, y, z) {
    return [new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeTranslation(x, y, z)];
  }
  part(g, mergeGeos([slab(K.t, K.h - K.lid, K.w, 0, -K.lid / 2, 0)]), steelMat, 0, 0, 0);
  // Chimney round the wick, and the wheel beside it.
  part(g, mergeGeos([
    slab(K.t * 0.6, K.chimney, K.w * 0.45, 0, seam + K.chimney / 2, 0),
    slab(K.t * 0.4, 0.01, 0.008, 0, seam + 0.006, K.w * 0.33)
  ]), insideMat, 0, 0, 0);
  // Hinged at the left as it is held; its shadow moves with it.
  lid.position.set(0, seam, -K.w / 2);
  lid.userData.moves = true;
  part(lid, mergeGeos([slab(K.t + 0.001, K.lid, K.w, 0, K.lid / 2 + 0.0008, K.w / 2)]), lidMat, 0, 0, 0);
  g.add(lid);
  var flame = buildFlame(function (color) {
    return psxMaterial({ color: 0x000000, emissive: color, side: THREE.DoubleSide });
  });
  g.add(flame);
  var S = LIGHTER_SPAWN;
  var lighter = registerProp("lighter", g, lyingIn(S, K.t / 2), S.yaw, K.mass, [steelMat, lidMat],
    smallTinTuning({ r: K.w / 2, h: K.h }, {
      material: "steel",
      // Taken by the middle and kept upright, whatever was tapped.
      holdClass: "gripped-tool", gravityComp: 0.92, startsIn: S.drawer, pitch: 1.12, loudness: 0.7,
      lies: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), tip: { quat: new THREE.Quaternion(), amount: 0 },
      torqueMul: 0.01, heldAngDamp: 6, boundRadius: 0.05, rollRadius: 0,
      grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 0.06, servoKd: 0.006, servoCap: 0.4,
        level: true, headPitch: 0, pitchFollow: 0, outward: 0, roll: 0 },
      colliders: [{ half: { x: K.t / 2, y: K.h / 2, z: K.w / 2 }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }]
    }));
  worldState.lighter = { prop: lighter, lidPart: lid, flame: flame,
    open: false, openFor: 0, burning: false, leaning: false, touching: false, flip: false, heat: 0, lid: 0 };
}

// A brass pocket compass. Pulled right in it is held up and opens: physics/compass.js.
function buildCompass() {
  var C = COMPASS, half = C.h / 2, segs = 16, rim = half - C.lid;
  var brassMat = psxMaterial({ color: 0xc79a45 });
  var lidMat = psxMaterial({ color: 0xd6ab55 });
  var dialMat = psxMaterial({ map: dialTexture(), emissive: 0x2a2820 });
  var g = new THREE.Group(), lid = new THREE.Group(), needle = new THREE.Group();
  function turned(points) { return flatGeo(lathe(points, segs)); }
  // A shallow dish with a rim standing round the dial.
  part(g, turned([[0, -half], [C.r - 0.003, -half], [C.r, -half + 0.003], [C.r, rim],
    [C.r - 0.004, rim], [C.r - 0.004, rim - 0.005]]), brassMat, 0, 0, 0);
  // The texture's top is N, towards +x.
  part(g, flatGeo(new THREE.CircleGeometry(C.r - 0.0035, segs)).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), dialMat, 0, rim - 0.005, 0);
  function point(length) {   // one half of the needle, lying flat, to be seen from above
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.0042, 0, 0, 0.0042, length, 0, 0], 3));
    geo.computeVertexNormals();
    return geo;
  }
  part(needle, point(NEEDLE.length), psxMaterial({ color: 0xc8261c, emissive: 0x4a0a06, side: THREE.DoubleSide }), 0, 0, 0);
  part(needle, point(-NEEDLE.length * 0.9), psxMaterial({ color: 0x34383c, side: THREE.DoubleSide }), 0, 0, 0);
  needle.position.y = rim - 0.003;
  needle.userData.moves = true;
  g.add(needle);
  // Hinged at the N; its shadow moves with it.
  lid.position.set(C.r, rim, 0);
  lid.userData.moves = true;
  part(lid, turned([[0, 0.0004], [C.r - 0.002, 0.0004], [C.r, 0.0006], [C.r, 0.002], [C.r - 0.006, C.lid], [0, C.lid]]), lidMat, -C.r, 0, 0);
  g.add(lid);
  var S = COMPASS_SPAWN;
  var compass = registerProp("compass", g, lyingIn(S, half), S.yaw, C.mass, [brassMat, lidMat],
    smallTinTuning(C, {
      material: "brass",
      // Taken by the middle and kept level, whatever was tapped, and up before the eyes close in.
      holdClass: "gripped-tool", gravityComp: 1, startsIn: S.drawer, pitch: 1.35, loudness: 0.7,
      minDepth: 0.2, heldUp: { from: 0.45, slack: 0.02, below: 0.04, as: 0.6 },
      handSpots: [new THREE.Vector3(-C.r * 0.8, 0, 0)],
      torqueMul: 0.02, heldAngDamp: 6, boundRadius: 0.05, rollRadius: 0,
      grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 0.12, servoKd: 0.012, servoCap: 0.6,
        level: true, headPitch: 0, pitchFollow: 0, outward: 0, roll: 0 },
      colliders: [{ cylinder: { r: C.r, hy: half }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }]
    }));
  worldState.compass = { prop: compass, lidPart: lid, needle: needle,
    open: false, lid: 0, heading: null, points: 0, speed: 0 };
}

// Lamp oil in brown glass, with a paper label. It tips and pours by itself: physics/pour.js.
function buildOilBottle() {
  var B = BOTTLE, half = B.h / 2, segs = 10, shoulder = -half + B.bodyH, neck = shoulder + 0.028;
  var glassMat = psxMaterial({ color: 0x7a4a1e });
  var labelMat = psxMaterial({ color: 0xe0d2a8 });
  var bandMat = psxMaterial({ color: 0x9c3a28 });
  var darkMat = psxMaterial({ color: 0x1c1208 });
  var g = new THREE.Group();
  function turned(points) { return flatGeo(lathe(points, segs)); }
  part(g, turned([[0, -half], [B.r - 0.004, -half], [B.r, -half + 0.005], [B.r, shoulder],
    [B.r * 0.72, shoulder + 0.014], [B.neckR, neck], [B.neckR, half - 0.012],
    [B.neckR + 0.004, half - 0.011], [B.neckR + 0.004, half], [B.neckR - 0.002, half]]), glassMat, 0, 0, 0);
  // Open at the top.
  part(g, flatGeo(new THREE.CircleGeometry(B.neckR - 0.001, segs)), darkMat, 0, half - 0.002, 0).rotation.x = -Math.PI / 2;
  function band(r, h, y) { return flatGeo(new THREE.CylinderGeometry(r, r, h, segs, 1, true)).translate(0, y, 0); }
  part(g, band(B.r + 0.0008, 0.052, -half + 0.05), labelMat, 0, 0, 0);
  part(g, band(B.r + 0.0016, 0.012, -half + 0.052), bandMat, 0, 0, 0);
  var stream = buildStream(psxMaterial({ color: OIL_COLOR, emissive: 0x6a4410 }));
  g.add(stream);
  var S = BOTTLE_SPAWN, neckHy = (half - shoulder) / 2;
  var bottle = registerProp("oil bottle", g, lyingIn(S, B.r), 0, B.mass, [glassMat, labelMat, bandMat],
    smallTinTuning(B, {
      material: "oil in glass",
      // Taken by the middle and kept upright, whatever was tapped.
      sound: "glass", holdClass: "gripped-tool", gravityComp: 0.92, startsIn: S.drawer, restAngDamp: 0.3,
      lies: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), tip: { neck: new THREE.Vector3(0, 1, 0), amount: 0 },
      torqueMul: 0.03, heldAngDamp: 6, colliderFriction: 0.35, colliderRestitution: 0.1,
      grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 0.3, servoKd: 0.03, servoCap: 1.2,
        level: true, headPitch: 0, pitchFollow: 0, outward: 0, roll: 0 },
      colliders: [
        { cylinder: { r: B.r, hy: B.bodyH / 2 }, at: { x: 0, y: -half + B.bodyH / 2, z: 0 }, massFrac: 0.9 },
        { cylinder: { r: B.neckR + 0.004, hy: neckHy }, at: { x: 0, y: half - neckHy, z: 0 }, massFrac: 0.1 }
      ]
    }));
  worldState.oilBottle = { prop: bottle, stream: stream, filling: false, drawn: 0, tipping: false, pouring: false, pourFor: 0 };
}

// An old storm lantern. Its light is in render/lampLight.js, its hook a magnet.
function buildLantern() {
  var L = LANTERN, H = LANTERN_HOOK, segs = 10;
  var brassMat = psxMaterial({ color: 0xa8843c });
  var wireMat = psxMaterial({ color: 0x5a4826 });
  var glassMat = psxMaterial({ color: 0xffe2a0, emissive: 0xffb84a });
  var g = new THREE.Group();
  function turned(rTop, rBottom, y0, y1) {
    return [new THREE.CylinderGeometry(rTop, rBottom, y1 - y0, segs),
      new THREE.Matrix4().makeTranslation(0, (y0 + y1) / 2, 0)];
  }
  part(g, mergeGeos([
    turned(L.baseR - 0.012, L.baseR, L.bottom, L.bottom + L.tankH),         // oil tank
    turned(0.04, 0.06, L.bottom + L.tankH, L.bottom + 0.068),                // burner
    turned(0.034, L.bodyR, 0.062, 0.088), turned(0.026, 0.03, 0.088, L.capTop)   // cap and chimney
  ]), brassMat, 0, 0, 0);
  part(g, flatGeo(new THREE.CylinderGeometry(0.042, 0.046, 0.115, segs)), glassMat, 0, 0.008, 0);
  var wires = [];
  for (var i = 0; i < 4; i++) {
    var a = i * Math.PI / 2, r = L.bodyR - 0.004;
    wires.push([new THREE.BoxGeometry(0.007, 0.14, 0.007),
      new THREE.Matrix4().makeTranslation(Math.cos(a) * r, 0.002, Math.sin(a) * r)]);
  }
  wires.push([new THREE.TorusGeometry(L.bodyR - 0.002, 0.004, 4, segs), new THREE.Matrix4().makeRotationX(Math.PI / 2)]);
  // Hoop from the cap's sides up to where it is held.
  var hoopR = 0.06, hoopY = L.handleTop - hoopR;
  wires.push([new THREE.TorusGeometry(hoopR, 0.005, 4, 12, Math.PI), new THREE.Matrix4().makeTranslation(0, hoopY, 0)]);
  [-1, 1].forEach(function (s) {
    wires.push([new THREE.BoxGeometry(0.01, hoopY - 0.06, 0.01),
      new THREE.Matrix4().makeTranslation(s * hoopR, (hoopY + 0.06) / 2, 0)]);
  });
  part(g, mergeGeos(wires), wireMat, 0, 0, 0);
  // The filler: a short brass neck, open and dark. The fuse: a pale wick in a dark collar.
  function fitting(f, r, y0, y1) {
    return [new THREE.CylinderGeometry(r, r, y1 - y0, 8), new THREE.Matrix4().makeTranslation(
      Math.cos(f.angle) * f.r, L.bottom + L.tankH + (y0 + y1) / 2, Math.sin(f.angle) * f.r)];
  }
  var fillerMat = psxMaterial({ color: 0xd8b25a }), wickMat = psxMaterial({ color: 0xe8dcc0 });
  part(g, mergeGeos([fitting(FILLER, FILLER.tube, -0.016, FILLER.top)]), fillerMat, 0, 0, 0);
  part(g, mergeGeos([fitting(FILLER, FILLER.tube - 0.0035, FILLER.top, FILLER.top + 0.0006),
    fitting(FUSE, FUSE.tube, -0.012, 0.006)]), psxMaterial({ color: 0x241a0c }), 0, 0, 0);
  part(g, mergeGeos([fitting(FUSE, 0.0036, 0.006, FUSE.top)]), wickMat, 0, 0, 0);
  var yaw = MAGNETS.find(function (m) { return m.prop === "lantern"; }).yaw;
  var baseHy = L.baseH / 2, bodyHy = (L.capTop - L.bottom) / 2 - baseHy;
  var lantern = registerProp("lantern", g, new THREE.Vector3(H.x, H.y - L.handleTop, H.z), yaw, L.mass,
    [brassMat, wireMat], {
      sound: "tin", pitch: 0.85, hangs: true,
      use: { ready: function () { return worldState.lantern.lit; }, run: function () { putOut(worldState.lantern); } },
      douse: function () { putOut(worldState.lantern); },
      grabAt: new THREE.Vector3(0, L.handleTop, 0),
      // Swings below the hand, turned rather than tipped by the wrist.
      handForceMul: 1, torqueMul: 0.07, throwMul: 0.95, minDepth: 0.5,
      gravityComp: 0, walkLoad: 0.018, heldAngDamp: 6, restAngDamp: 0.5,
      boundRadius: 0.22, releaseLinCap: 9.5, releaseAngCap: 10,
      colliders: [
        { cylinder: { r: L.baseR, hy: baseHy }, at: { x: 0, y: L.bottom + baseHy, z: 0 }, massFrac: 0.6 },
        { cylinder: { r: L.bodyR, hy: bodyHy }, at: { x: 0, y: L.capTop - bodyHy, z: 0 }, massFrac: 0.36 },
        { half: { x: hoopR, y: (L.handleTop - L.capTop) / 2, z: 0.007 },
          at: { x: 0, y: (L.handleTop + L.capTop) / 2, z: 0 }, massFrac: 0.04 }
      ],
      colliderFriction: 0.5, colliderRestitution: 0.08, rollRadius: L.baseR,
      pushHalf: { x: L.baseR, y: 0.15, z: L.baseR },
      pushMu: 0.5, pushGain: 8, pushMaxForce: 35, pushSpeedFactor: 0.86, pushHeight: 0.06,
      material: "steel and glass"
    });
  worldState.lantern = { prop: lantern, glassMat: glassMat, lit: true, oil: 1, litFor: 99, glow: 1 };
  addWick({ of: worldState.lantern, light: lightLantern, prop: lantern, lean: LIGHTER_AT_FUSE,
    mid: { x: 0, y: L.bottom + L.tankH, z: 0 }, out: wayOut(FUSE), seen: { x: 0, y: 0, z: 0 } });
  // The hook: a plate on the ceiling, a rod, and a bend for the handle to sit in.
  var bend = 0.02, hook = part(sceneState.boatWorldParts, mergeGeos([
    [new THREE.CylinderGeometry(0.03, 0.03, 0.012, 8), new THREE.Matrix4().makeTranslation(0, CABIN_CEILING_Y - H.y - 0.006, 0)],
    [new THREE.BoxGeometry(0.012, CABIN_CEILING_Y - H.y - bend, 0.012),
      new THREE.Matrix4().makeTranslation(-bend, (CABIN_CEILING_Y - H.y + bend) / 2, 0)],
    [new THREE.TorusGeometry(bend, 0.006, 4, 8, Math.PI),
      new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, bend - 0.008, 0)]
  ]), psxMaterial({ color: 0x5a4826 }), H.x, H.y, H.z);
  hook.rotation.y = yaw + Math.PI / 2;
  hook.userData.intangible = true;
  hook.layers.set(LAYER_NO_SHADOW);   // like the cage: no wire shadows across the room
}

/** Hollow, and it rolls. Two smooth discs set the line it rolls on: the floor disc (r 0.215, the base), first, as the weight
    of what is in it hangs there, and the thin `rimDisc` (r 0.27, the mouth). Laid on its side, only those two edges touch
    the deck, so it rolls in an arc round its base like a real bucket instead of resting on a flat face. Six thick
    walls tilt with the taper, ~1-1.6 cm inside that line, tight at the inner corners and thick enough that
    a wrench swung about in it does not come through. `mass`: of all of it, kg. */
function bucketColliders(mass) {
  var segs = 6, tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.atan2(0.058, 0.436));
  var list = [{ cylinder: { r: 0.215, hy: 0.025 }, at: { x: 0, y: -0.20, z: 0 }, massFrac: 0.35 / mass }];
  for (var i = 0; i < segs; i++) {
    var a = i / segs * Math.PI * 2;
    list.push({ half: { x: 0.023, y: 0.218, z: 0.112 }, at: { x: Math.cos(a) * 0.178, y: 0, z: Math.sin(a) * 0.178 },
      rot: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a).multiply(tilt), massFrac: 0.85 / segs / mass });
  }
  return list;
}

export function buildProps() {
  (function buildBucket() {
    var g = new THREE.Group();
    var bucketMat = psxMaterial({ color: 0x9c3a28, side: THREE.DoubleSide });
    var bucketInnerMat = psxMaterial({ color: 0x6e2a1e, side: THREE.DoubleSide });
    var bucketDarkMat = psxMaterial({ color: 0x7c2f20 });
    function bpart(geo, mat, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    }
    bpart(flatGeo(new THREE.CylinderGeometry(0.255, 0.195, 0.45, 12, 1, true)),
      bucketMat, 0, 0, 0);                                   // outer wall
    bpart(flatGeo(new THREE.CylinderGeometry(0.232, 0.178, 0.42, 12, 1, true)),
      bucketInnerMat, 0, -0.008, 0);                         // inner wall
    bpart(flatGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 12)),
      bucketInnerMat, 0, -0.198, 0);                         // floor
    var rim = bpart(flatGeo(new THREE.TorusGeometry(0.255, 0.023, 6, 18)),
      bucketDarkMat, 0, 0.225, 0);
    rim.rotation.x = Math.PI / 2;
    var baseRing = bpart(flatGeo(new THREE.TorusGeometry(0.198, 0.02, 6, 16)),
      bucketDarkMat, 0, -0.208, 0);
    baseRing.rotation.x = Math.PI / 2;
    // Carrying handle, standing up: grabbable like the rim.
    bpart(flatGeo(new THREE.TorusGeometry(0.235, 0.016, 6, 18, Math.PI)),
      bucketDarkMat, 0, 0.225, 0);
    addVessel(registerProp("bucket", g,
      new THREE.Vector3(1.55, DECK_WORLD_Y + 0.225, 6.7), 0.4, 1.2,
      [bucketMat, bucketInnerMat, bucketDarkMat],
      { sound: "bucket", handForceMul: 1, torqueMul: 1, throwMul: 1.05,
        handSpots: [new THREE.Vector3(0, 0.455, 0), new THREE.Vector3(0.25, 0.225, 0), new THREE.Vector3(-0.25, 0.225, 0)],
        minDepth: 0.44, rollRadius: BUCKET_ROLL_RADIUS,
        gravityComp: 0.35, walkLoad: 0.018, heldAngDamp: 1.55,
        boundRadius: 0.42, releaseLinCap: 10, releaseAngCap: 12,
        // Body push: light, shins it ahead at most of
        // walking speed; cap still finite wedged in a
        // corner. pushMu = mean(bucket 0.55, deck 0.85).
        // Friction 0.35 (was 0.14): enough grip that a
        // tipped bucket rolls on its rim/base discs as the
        // boat rocks instead of skating. Push tuning was
        // deliberately left alone, so shoving is heavier.
        colliderFriction: 0.35, colliderRestitution: 0.15,
        colliders: bucketColliders(1.2), rimDisc: { r: 0.27, hy: 0.012, y: 0.213 },
        pushHalf: { x: 0.26, y: 0.225, z: 0.26 },
        pushMu: 0.19, pushGain: 8, pushMaxForce: 55,
        pushSpeedFactor: 0.85,
        // Low shin contact: slides ahead instead of
        // tipping over its own base every shove.
        pushHeight: 0.16,
        material: "steel" }), VESSELS.bucket);
  })();
  (function buildCrate() {
    var g = new THREE.Group();
    var crateMat = psxMaterial({ map: sceneState.textures.deckTex, color: 0xd8c8a8 });
    var battenMat = psxMaterial({ color: 0x77593a });
    function cpart(w, h, d, mat, x, y, z) {
      var m = new THREE.Mesh(flatGeo(new THREE.BoxGeometry(w, h, d, 2, 2, 2)), mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    }
    cpart(0.55, 0.55, 0.55, crateMat, 0, 0, 0);
    [-0.255, 0.255].forEach(function (x) {
      [-0.255, 0.255].forEach(function (z) {
        cpart(0.075, 0.575, 0.075, battenMat, x, 0, z);      // corner posts
      });
    });
    [-0.255, 0.255].forEach(function (y) {
      [-0.26, 0.26].forEach(function (z) {
        cpart(0.575, 0.075, 0.07, battenMat, 0, y, z);       // top/bottom rails
      });
      [-0.26, 0.26].forEach(function (x) {
        cpart(0.07, 0.075, 0.575, battenMat, x, y, 0);
      });
    });
    registerProp("crate", g,
      new THREE.Vector3(-1.35, DECK_WORLD_Y + 0.275, 7.35), 0.35, 4.0,
      [crateMat, battenMat],
      { // Two-handed: both hands take it (primary at
        // the exact tapped point, the other mirrored
        // across), carried centred with no hip drift,
        // stronger combined grip and gravity support,
        // and a heavier walk load counted per hand —
        // noticeably slower than the old one-hand
        // carry. If either hand is busy, grabbing it
        // does nothing at all.
        holdClass: "two-handed", sound: "crate",
        pairGrip: { mirror: "point" },
        handForceMul: 0.92, torqueMul: 0.9, throwMul: 1.08,
        minDepth: 0.50,
        gravityComp: 0.55, walkLoad: 0.034, heldAngDamp: 1.05, restAngDamp: 0.1,
        boundRadius: 0.5, releaseLinCap: 8.5, releaseAngCap: 9,
        // Body push: a heavy shove — sustained speed well
        // under walking pace, force capped so a crate
        // wedged against the door barricades honestly
        // instead of clipping through it. Footprint takes
        // in the corner battens (0.575 across).
        // pushMu = mean(crate 0.8, deck 0.85).
        colliderFriction: 0.825,
        frictionCombineRule: "Max",
        pushHalf: { x: 0.29, y: 0.29, z: 0.29 },
        pushMu: 0.825, pushGain: 7, pushMaxForce: 120,
        pushSpeedFactor: 0.72,
        material: "pine" });
  })();
  (function buildWrench() {
    // Combination wrench, lying flat on the aft deck beside the rope. One extruded flat profile —
    // open jaw at +X with its mouth angled 15 degrees
    // like a real wrench, tapered handle, ring (box)
    // end at -X with a 12-point hole — so the silhouette
    // reads at 240p instead of a stack of boxes and
    // torus chunks. Light steel faces, darker steel
    // walls (extrude material groups) for edge contrast,
    // polished jaw faces, a darker stamped grip panel
    // on the handle. Origin near centre, length along
    // local X (0.53m tip to tail), thickness local Y
    // (0.042), width local Z. It is the first
    // "gripped-tool" hold class prop: tap anywhere and
    // the hand settles onto the handle grip zone, then
    // the grip servo holds it head-forward like a tool
    // in a fist (interaction/gripPose.js).
    var g = new THREE.Group();
    var steelMat = psxMaterial({ color: 0xa7b0b5 });
    var steelSideMat = psxMaterial({ color: 0x59636a });
    var polishedMat = psxMaterial({ color: 0xd3dade });
    var panelMat = psxMaterial({ color: 0x454e54 });
    var grooveMat = psxMaterial({ color: 0x2f363b });
    function wpart(geo, mat, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    }
    // Profile in shape space (x = length, y = width),
    // sampled arcs so the facets stay PS1-chunky.
    var jawC = { x: 0.185, y: 0 }, jawR = 0.084;
    var mouthHalf = 0.031, throatR = 0.037;
    var mouthAng = 15 * Math.PI / 180;
    var d = { x: Math.cos(mouthAng), y: Math.sin(mouthAng) };
    var n = { x: -Math.sin(mouthAng), y: Math.cos(mouthAng) };
    var tipS = Math.sqrt(jawR * jawR - mouthHalf * mouthHalf);
    var throatS = Math.sqrt(throatR * throatR - mouthHalf * mouthHalf);
    function jawPt(along, across) {
      return { x: jawC.x + d.x * along + n.x * across,
               y: jawC.y + d.y * along + n.y * across };
    }
    var upperTip = jawPt(tipS, mouthHalf);
    var lowerTip = jawPt(tipS, -mouthHalf);
    var upperThroat = jawPt(throatS, mouthHalf);
    var lowerThroat = jawPt(throatS, -mouthHalf);
    var ringC = { x: -0.195, y: 0 }, ringR = 0.062;
    var pts = [];
    function arc(cx, cy, r, a0, a1, stepDeg) {
      var steps = Math.max(2,
        Math.round(Math.abs(a1 - a0) / (stepDeg * Math.PI / 180)));
      for (var i = 0; i <= steps; i++) {
        var a = a0 + (a1 - a0) * i / steps;
        var p = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
        var last = pts[pts.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.0001) {
          pts.push(p);
        }
      }
    }
    function angOf(p, c) { return Math.atan2(p.y - c.y, p.x - c.x); }
    var DEG = Math.PI / 180;
    pts.push(upperTip);
    // Jaw head outer arc, over the top to the handle blend.
    arc(jawC.x, jawC.y, jawR, angOf(upperTip, jawC), 155 * DEG, 14);
    pts.push({ x: -0.10, y: 0.030 });            // handle top edge
    arc(ringC.x, ringC.y, ringR, 68 * DEG, 292 * DEG, 16); // ring end
    pts.push({ x: -0.10, y: -0.030 });           // handle bottom edge
    // Jaw head underside arc to the lower jaw tip.
    arc(jawC.x, jawC.y, jawR, 205 * DEG,
      angOf(lowerTip, jawC) + Math.PI * 2, 14);
    pts.push(lowerThroat);                       // lower jaw face
    // Throat arc the long way round the back of the mouth.
    arc(jawC.x, jawC.y, throatR, angOf(lowerThroat, jawC),
      angOf(upperThroat, jawC) - Math.PI * 2, 18);
    var shape = new THREE.Shape();
    shape.moveTo(pts[0].x, pts[0].y);
    for (var pi = 1; pi < pts.length; pi++) {
      shape.lineTo(pts[pi].x, pts[pi].y);
    }
    shape.closePath();
    // 12-point box-end hole through the ring.
    var hole = new THREE.Path();
    for (var hi = 0; hi < 24; hi++) {
      var ha = hi / 24 * Math.PI * 2;
      var hr = (hi % 2 === 0) ? 0.036 : 0.0315;
      var hx = ringC.x + Math.cos(ha) * hr;
      var hy = ringC.y + Math.sin(ha) * hr;
      if (hi === 0) hole.moveTo(hx, hy); else hole.lineTo(hx, hy);
    }
    hole.closePath();
    shape.holes.push(hole);
    var bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.030, steps: 1, bevelEnabled: true,
      bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 1
    });
    // Shape XY -> local XZ (width to Z), extrusion to
    // thickness Y, centred on the origin.
    bodyGeo.rotateX(Math.PI / 2);
    bodyGeo.translate(0, 0.015, 0);
    g.add(new THREE.Mesh(flatGeo(bodyGeo), [steelMat, steelSideMat]));
    // Polished jaw faces, flush inside the mouth.
    [mouthHalf, -mouthHalf].forEach(function (across) {
      var c = jawPt(0.048, across + (across > 0 ? 0.0015 : -0.0015));
      var face = wpart(
        flatGeo(new THREE.BoxGeometry(0.082, 0.034, 0.005)),
        polishedMat, c.x, 0, c.y);
      face.rotation.y = -mouthAng;
    });
    // Stamped grip panel on both faces of the handle,
    // with two groove lines — this is where the hand
    // goes, and it should look like it.
    [1, -1].forEach(function (s) {
      // Panel stands 1.5mm proud; the handle collider
      // is thickened to match, so nothing sinks into
      // the deck when it rests flat.
      wpart(flatGeo(new THREE.BoxGeometry(0.19, 0.005, 0.038)),
        panelMat, -0.015, s * 0.020, 0);
      [-0.095, 0.065].forEach(function (gx) {
        wpart(flatGeo(new THREE.BoxGeometry(0.007, 0.002, 0.040)),
          grooveMat, gx, s * 0.022, 0);
      });
      // Raised lip around the ring hole, both faces,
      // flush with the ring collider thickness.
      var lip = wpart(
        flatGeo(new THREE.TorusGeometry(0.047, 0.0075, 6, 16)),
        steelMat, ringC.x, s * 0.017, 0);
      lip.rotation.x = Math.PI / 2;
      lip.scale.set(1, 1, 0.55);
    });
    registerProp("wrench", g,
      new THREE.Vector3(-1.4, DECK_WORLD_Y + 0.027, 6.5), 0.7, 0.45,
      [steelMat, steelSideMat, polishedMat, panelMat, grooveMat],
      { sound: "wrench", handForceMul: 1, torqueMul: 1.05, throwMul: 1.08,
        hurts: 2.2,   // hard and narrow (config/figure.js FIGURE_PAIN)
        // Gripped tool: stronger gravity compensation
        // and angular damping than a free prop, so it
        // rides steady in the fist instead of dangling.
        gravityComp: 0.8, walkLoad: 0.02, heldAngDamp: 2.4,
        holdClass: "gripped-tool", pocketable: true,
        grip: {
          // Handle grip zone along local X; a tap on
          // the jaw or ring settles to the nearest end
          // of it, a tap on the handle keeps its spot.
          zoneMin: -0.13, zoneMax: 0.06, across: 0.02,
          // Orientation servo, per kg: capped well
          // under a bulwark knock, well over the
          // gravity torque of the head.
          servoKp: 3.4, servoKd: 0.6, servoCap: 1.15,
          // Natural pose: head forward, tipped up a
          // little, angled out from the body, flat
          // face rolled slightly toward the hand side.
          headPitch: 0.16, pitchFollow: 0.55,
          outward: 0.20, roll: 0.12
        },
        boundRadius: 0.28, releaseLinCap: 10.5, releaseAngCap: 13,
        // Compound collider matching the profile:
        // handle, jaw back, two jaw prongs (mouth
        // stays open), and a solid ring head (single
        // box matching the ring envelope/mass). Flat
        // bottoms (handle at y -0.023 for the grip
        // panel, the rest -0.021), so it rests flat
        // and stable on the deck.
        colliders: [
          { half: { x: 0.145, y: 0.023, z: 0.031 },
            at: { x: -0.01, y: 0, z: 0 }, massFrac: 0.38 },
          { half: { x: 0.052, y: 0.021, z: 0.062 },
            at: { x: 0.138, y: 0, z: 0 }, massFrac: 0.16 },
          { half: { x: 0.042, y: 0.021, z: 0.026 },
            at: { x: 0.206, y: 0, z: 0.062 },
            rotY: -mouthAng, massFrac: 0.11 },
          { half: { x: 0.042, y: 0.021, z: 0.026 },
            at: { x: 0.234, y: 0, z: -0.043 },
            rotY: -mouthAng, massFrac: 0.11 },
          { half: { x: 0.062, y: 0.021, z: 0.062 },
            at: { x: -0.195, y: 0, z: 0 }, massFrac: 0.24 }
        ],
        colliderFriction: 0.12, colliderRestitution: 0.08,
        pushHalf: { x: 0.265, y: 0.03, z: 0.09 },
        pushMu: 0.18, pushGain: 8, pushMaxForce: 35,
        pushSpeedFactor: 0.88, pushHeight: 0.05,
        material: "steel" });
  })();
  (function buildChair() {
    // Dragged across the floor upright, lifted by raising the hand quickly or above eye level.
    var C = CHAIR, half = C.height / 2;
    var woodMat = psxMaterial({ color: 0xa67a48 });
    var frameMat = psxMaterial({ color: 0x7a5534 });
    var g = new THREE.Group();
    // Heights below are above the floor; the body origin is at half height.
    function at(w, h, d, x, y, z) {
      return [new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeTranslation(x, y - half, z)];
    }
    var legX = C.width / 2 - C.leg / 2, legZ = C.depth / 2 - C.leg / 2;
    var under = C.seatY - C.seatThick;
    var frame = [];
    [-1, 1].forEach(function (s) {
      frame.push(at(C.leg, under + 0.01, C.leg, s * legX, under / 2 + 0.005, legZ));     // front leg
      frame.push(at(C.leg, C.height - 0.02, C.leg, s * legX, C.height / 2 - 0.01, -legZ)); // back post
      frame.push(at(0.026, 0.035, C.depth - 0.05, s * legX, 0.17, 0));                   // side stretcher
      frame.push(at(0.024, 0.06, C.depth - 0.05, s * legX, under - 0.03, 0));            // side apron
    });
    frame.push(at(C.width - 0.05, 0.06, 0.024, 0, under - 0.03, legZ));
    frame.push(at(C.width - 0.05, 0.06, 0.024, 0, under - 0.03, -legZ));
    frame.push(at(C.width - 0.05, 0.035, 0.026, 0, 0.17, 0));
    part(g, mergeGeos(frame), frameMat, 0, 0, 0);
    var planks = [
      at(C.width + 0.02, C.seatThick, C.depth - C.leg + 0.01, 0, C.seatY - C.seatThick / 2, C.leg / 2),
      at(C.width + 0.02, 0.12, C.backThick, 0, C.height - 0.06, -legZ),       // top rail
      at(C.width - 0.06, 0.05, 0.028, 0, C.seatY + 0.11, -legZ)               // lower rail
    ];
    [-1, 0, 1].forEach(function (i) {
      planks.push(at(0.05, C.height - C.seatY - 0.2, 0.022, i * 0.125, (C.height + C.seatY) / 2, -legZ));
    });
    part(g, mergeGeos(planks), woodMat, 0, 0, 0);
    var colliders = [
      { half: { x: C.width / 2, y: C.seatThick / 2, z: C.depth / 2 },
        at: { x: 0, y: C.seatY - C.seatThick / 2 - half, z: 0 }, massFrac: 0.35 },
      { half: { x: C.width / 2, y: (C.height - C.seatY) / 2, z: C.backThick / 2 },
        at: { x: 0, y: (C.height + C.seatY) / 2 - half, z: -legZ }, massFrac: 0.25 }
    ];
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (l) {
      colliders.push({ half: { x: C.leg / 2, y: under / 2, z: C.leg / 2 },
        at: { x: l[0] * legX, y: under / 2 - half, z: l[1] * legZ }, massFrac: 0.1, foot: true });
    });
    registerProp("chair", g,
      new THREE.Vector3(CHAIR_SPAWN.x, CABIN_FLOOR_Y + half, CHAIR_SPAWN.z), CHAIR_SPAWN.yaw, C.mass,
      [woodMat, frameMat],
      { holdClass: "dragged", sound: "chair", use: { ready: canSit, run: sitDown }, startsClose: true,   // its seat reaches under the table
        // Top rail, either end.
        handSpots: [-0.13, 0.13].map(function (x) { return new THREE.Vector3(x, half - 0.02, -legZ); }),
        handForceMul: 1, torqueMul: 1, throwMul: 0.8, minDepth: 0.5,
        gravityComp: 0.4, walkLoad: 0.05, heldAngDamp: 1.6,
        boundRadius: 0.6, releaseLinCap: 6.5, releaseAngCap: 7,
        dragHalf: { x: C.width / 2, y: half, z: C.depth / 2 },
        colliders: colliders,
        // Slides a little on a steep roll, where the crate never does.
        colliderFriction: 0.35, colliderRestitution: 0.05,
        pushHalf: { x: C.width / 2, y: half, z: C.depth / 2 },
        pushMu: 0.35, pushGain: 8, pushMaxForce: 90,
        pushSpeedFactor: 0.7, pushHeight: 0.2,
        material: "oak" });
  })();
  buildMug();
  buildCan();
  buildNotebook();
  buildPen();
  buildPillow();
  buildLantern();
  buildLighter();
  buildCompass();
  buildOilBottle();
}
