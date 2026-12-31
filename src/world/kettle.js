/**
 * @module world/kettle
 * The kettle, a loose thing of black iron: its body, open under a lid that lifts by itself, spout with its whistling cap, and the
 * handle it is always held by; and the same lid once more, as a loose thing for when it is off (`physics/kettleLid.js`). Sizes and all it does are in `config/water.js`, the doing in `physics/water.js` and `render/water.js`.
 */

import { THREE } from "../lib/three.js";
import { addStream } from "../physics/streams.js";
import { lidComesBack } from "../physics/kettleLid.js";
import { KETTLE_POUR, VESSELS } from "../config/vessels.js";
import { KETTLE, KETTLE_SPAWN, LID_PROP } from "../config/water.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial } from "../render/ps1Material.js";
import { lathe, mergeGeos, part } from "./buildHelpers.js";
import { registerProp } from "./props.js";
import { addVessel } from "../physics/vessels.js";

export function buildKettle() {
  var K = KETTLE, half = K.h / 2, segs = 12, S = K.spout, g = new THREE.Group();
  var iron = psxMaterial({ color: 0x495057 });
  var wood = psxMaterial({ color: 0x8a5a30 }), brass = psxMaterial({ color: 0xb08a45 });
  function turned(points) { return lathe(points, segs); }
  // The spout, from inside the body up to its mouth.
  var from = new THREE.Vector3(0.066, -0.022, 0), to = new THREE.Vector3(S.x, S.y, 0), out = to.clone().sub(from);
  var long = out.length(), lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.clone().normalize());
  var middle = from.clone().add(to).multiplyScalar(0.5);
  part(g, mergeGeos([
    [turned([[0, -half], [K.foot, -half]].concat(K.outline.slice().reverse(), [[K.neck - 0.003, half]])), new THREE.Matrix4()],
    [new THREE.CylinderGeometry(0.0105, 0.021, long, 7), new THREE.Matrix4().compose(middle, lean, new THREE.Vector3(1, 1, 1))]
  ]), iron, 0, 0, 0);
  part(g, flatGeo(turned([[0, -half + 0.012], [K.neck - 0.003, -half + 0.012], [K.neck - 0.003, half]])),
    psxMaterial({ color: 0x15181a, side: THREE.DoubleSide }), 0, 0, 0);
  // The handle stands over it, along the spout.
  var top = K.handleTop, arch = [[-0.08, 0.025], [-0.088, 0.1], [-0.06, top - 0.02], [-0.03, top], [0.03, top], [0.06, top - 0.02], [0.088, 0.1], [0.08, 0.025]];
  part(g, mergeGeos([[new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch.map(function (p) { return new THREE.Vector3(p[0], p[1], 0); })), 16, 0.0055, 5),
    new THREE.Matrix4()]]), iron, 0, 0, 0);
  part(g, mergeGeos([[new THREE.CylinderGeometry(0.012, 0.012, 0.075, 7), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, top, 0)]]), wood, 0, 0, 0);

  // The lid, on its hinge at the back or, for a tin that comes from there, at the front (`lidHinge`); it moves, so it has its own shadow (render/shadowCasters.js).
  var lid = new THREE.Group();
  lid.position.set(0, half, -K.neck);
  lid.userData.moves = true;
  function lidShape(to, iron, brass, z) {
    part(to, mergeGeos([[turned([[0, 0.013], [K.neck * 0.6, 0.01], [K.neck + 0.005, 0.001], [K.neck + 0.005, -0.001], [0, -0.001]].reverse()), new THREE.Matrix4()]]), iron, 0, 0, z);
    part(to, mergeGeos([[new THREE.SphereGeometry(0.011, 7, 5), new THREE.Matrix4().makeTranslation(0, 0.022, 0)]]), brass, 0, 0, z);
  }
  lidShape(lid, iron, brass, K.neck);
  g.add(lid);
  var cap = new THREE.Group();
  cap.position.copy(to).add(new THREE.Vector3(-0.012, 0.009, 0));
  cap.userData.moves = true;
  part(cap, mergeGeos([[new THREE.CylinderGeometry(0.0125, 0.0145, 0.013, 7), new THREE.Matrix4().compose(
    new THREE.Vector3(0.012, -0.006, 0), lean, new THREE.Vector3(1, 1, 1))]]), brass, 0, 0, 0);
  g.add(cap);

  var spot = new THREE.Vector3(KETTLE_SPAWN.x, KETTLE_SPAWN.y, KETTLE_SPAWN.z);
  var prop = registerProp("kettle", g, spot, KETTLE_SPAWN.yaw, K.mass, [iron, wood, brass], {
    sound: "tin", pitch: 0.78, loudness: 1.15, hangs: true, startsClose: true, comesBack: lidComesBack,
    // By its handle, and kept upright.
    holdClass: "gripped-tool", grabAt: new THREE.Vector3(0, top, 0), handSpots: [new THREE.Vector3(0, top, 0)],
    grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 2, servoKd: 0.16, servoCap: 3,
      level: true, headPitch: 0, pitchFollow: 0, outward: -0.7, roll: 0 },
    restAngDamp: 0.3, tip: { quat: new THREE.Quaternion(), amount: 0 },
    handForceMul: 1, torqueMul: 0.12, throwMul: 0.95, minDepth: 0.5, gravityComp: 0, walkLoad: 0.03, heldAngDamp: 4,
    boundRadius: 0.2, releaseLinCap: 9, releaseAngCap: 10,
    colliders: [
      { cylinder: { r: K.r, hy: half }, at: { x: 0, y: 0, z: 0 }, massFrac: 0.85 },
      { half: { x: long / 2 - 0.012, y: 0.012, z: 0.012 }, at: { x: middle.x + 0.008, y: middle.y + 0.008, z: 0 },
        rot: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(out.y, out.x)), massFrac: 0.05 },
      { half: { x: 0.08, y: (top + 0.012 - half) / 2, z: 0.007 }, at: { x: 0, y: (top + 0.012 + half) / 2, z: 0 }, massFrac: 0.1 }
    ],
    colliderFriction: 0.7, colliderRestitution: 0.05, rollRadius: K.r,
    pushHalf: { x: K.r, y: half, z: K.r }, pushMu: 0.5, pushGain: 8, pushMaxForce: 40, pushSpeedFactor: 0.85, pushHeight: 0.06,
    material: "iron"
  });

  var L = LID_PROP, off = new THREE.Group(), looseIron = psxMaterial({ color: 0x495057 }), looseBrass = psxMaterial({ color: 0xb08a45 });
  lidShape(off, looseIron, looseBrass, 0);
  var loose = registerProp("kettle lid", off, spot.clone().add(new THREE.Vector3(0, half + 0.01, 0)), KETTLE_SPAWN.yaw, L.mass, [looseIron, looseBrass], {
    sound: "tin", pitch: 1.1, startsClose: true, comesBack: lidComesBack, pocketable: false,
    handForceMul: 1, torqueMul: 0.04, throwMul: 1, walkLoad: 0, heldAngDamp: 2.4, gravityComp: 0.92,
    boundRadius: 0.1, releaseLinCap: 10, releaseAngCap: 14, colliders: [
      { cylinder: { r: L.r, hy: L.h / 2 }, at: { x: 0, y: 0.005, z: 0 }, massFrac: 0.9 },
      { cylinder: { r: 0.011, hy: 0.011 }, at: { x: 0, y: 0.022, z: 0 }, massFrac: 0.1 }
    ],
    colliderFriction: 0.4, colliderRestitution: 0.12, rollRadius: L.r,
    pushHalf: { x: L.r, y: L.h, z: L.r }, pushMu: 0.4, pushGain: 8, pushMaxForce: 25, pushSpeedFactor: 0.9, pushHeight: 0.03,
    material: "iron"
  });
  var kettle = worldState.kettle = Object.assign(addVessel(prop, VESSELS.kettle), {
    lidProp: loose, lidOff: null, lidBack: 0, lidFrom: { at: new THREE.Vector3(), turn: new THREE.Quaternion() }, lidPart: lid, cap: cap,
    lid: 0, lidHinge: -1, heldBy: null, turned: false
  });
  // Its spout. It sounds like the rest of the kettle's water.
  kettle.pour = Object.assign(addStream({ prop: prop, of: kettle, r: KETTLE_POUR.stream, flow: KETTLE_POUR.flow, heard: VESSELS.kettle.flow,
    at: function () { return new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(prop.group.quaternion).add(prop.group.position); }
  }), { filling: false, beside: false, tipping: false, lean: 0, pull: 0, side: null, over: null, steady: 0 });
}
