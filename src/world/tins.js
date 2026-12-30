/**
 * @module world/tins
 * Builds the coffee tin, round, and the tea tin, square: loose things held by the middle and upright, each with a lid on a hinge. What they
 * do is `physics/scoop.js`, their powder is drawn by `render/powder.js`. Settings: `config/tins.js`.
 */

import { THREE } from "../lib/three.js";
import { TINS } from "../config/tins.js";
import { worldState } from "../state/world.js";
import { flatGeo, psxMaterial } from "../render/ps1Material.js";
import { mergeGeos, part } from "./buildHelpers.js";
import { registerProp, smallTinTuning } from "./props.js";

function buildTin(T) {
  var g = new THREE.Group(), lid = new THREE.Group(), half = T.h / 2, segs = T.round ? 12 : 4;
  var paint = psxMaterial({ color: T.paint }), band = psxMaterial({ color: T.band }), inside = psxMaterial({ color: 0x6d6a60, side: THREE.BackSide });
  var powder = psxMaterial({ color: T.shows });
  // Four sides make a square one, turned so that it stands along its own x and z.
  var wide = T.round ? T.r : T.r * Math.SQRT2, turn = T.round ? 0 : Math.PI / 4;
  function tube(r, h, y, open) { return flatGeo(new THREE.CylinderGeometry(r, r, h, segs, 1, open).rotateY(turn)).translate(0, y, 0); }
  function disc(r, y, up) { return flatGeo(new THREE.CircleGeometry(r, segs).rotateX(up ? -Math.PI / 2 : Math.PI / 2).rotateY(turn)).translate(0, y, 0); }
  function put(geos, mat, to, x) { part(to, mergeGeos(geos.map(function (geo) { return [geo, new THREE.Matrix4()]; })), mat, x || 0, 0, 0); }
  put([tube(wide, T.h - 0.012, -0.006, true), disc(wide, -half, false)], paint, g);
  put([tube(wide + 0.0009, T.h * 0.34, -0.004, true), tube(wide + 0.0012, 0.004, -half + 0.003, true)], band, g);
  put([tube(wide * 0.97, T.h - 0.02, 0, true)], inside, g);
  put([disc(wide * 0.96, half - 0.03, true)], powder, g);
  // The lid's own middle is off its hinge.
  put([tube(wide + 0.0015, 0.013, 0.0005, true), disc(wide + 0.0015, 0.007, true), disc(wide + 0.0015, 0.0065, false)], paint, lid, T.r);
  put([flatGeo(new THREE.CylinderGeometry(0.009, 0.011, 0.006, 8)).translate(0, 0.01, 0)], band, lid, T.r);
  lid.position.set(-T.r, half - 0.007, 0);
  lid.userData.moves = true;
  g.add(lid);
  var S = T.spawn;
  var prop = registerProp(T.name, g, new THREE.Vector3(S.x, S.y, S.z), S.yaw, T.mass, [paint, band], smallTinTuning(T, {
    material: "powder in a tin",
    // Taken by the middle and kept upright, whatever was tapped.
    holdClass: "gripped-tool", gravityComp: 0.92, pocketable: false, startsClose: true, heldAngDamp: 6, torqueMul: 0.03,
    rollRadius: T.round ? T.r : 0,
    grip: { zoneMin: 0, zoneMax: 0, across: 0, servoKp: 0.45, servoKd: 0.045, servoCap: 1.4, level: true, headPitch: 0, pitchFollow: 0, outward: 0, roll: 0 },
    colliders: [Object.assign(T.round ? { cylinder: { r: T.r, hy: half } } : { half: { x: T.r, y: half, z: T.r } }, { at: { x: 0, y: 0, z: 0 }, massFrac: 1 })]
  }));
  prop.restAngDamp = 0.3;
  prop.tip = { quat: new THREE.Quaternion(), amount: 0 };
  worldState.tins.push({ prop: prop, spec: T, lidPart: lid, lean: 0, tipping: false, beside: false, given: false, falling: 0, mouth: new THREE.Vector3(), into: null, fall: 0, fellAt: { x: 0, y: 0, z: 0 }, heard: 0, landsIn: null });
}
export function buildTins() { TINS.forEach(buildTin); }
