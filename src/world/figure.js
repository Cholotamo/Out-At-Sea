/**
 * @module world/figure
 * Builds the figure, a plain mannequin. Every limb is an ordinary free prop with
 * `prop.figure` pointing at the whole (worldState.figure), so either hand can
 * take any limb; physics/figure.js joints them together.
 */

import { THREE } from "../lib/three.js";
import {
  FIGURE_HAND_FORCE,
  FIGURE_HAND_KD_MAX,
  FIGURE_HAND_KP,
  FIGURE_LIMB_SCOOT_FORCE,
  FIGURE_LIMBS,
  FIGURE_RESPAWN_DELAY,
  FIGURE_SPAWN,
  FIGURE_STEADY,
  FIGURE_TORSO_PUSH_FORCE
} from "../config/figure.js";
import { worldState } from "../state/world.js";
import { newMotion } from "../physics/figureMotion.js";
import { newHits } from "../physics/figureHits.js";
import { newPain } from "../physics/figurePain.js";
import { psxMaterial } from "../render/ps1Material.js";
import { mergeGeos, part } from "./buildHelpers.js";
import { registerProp } from "./props.js";

var PALE = 0xe9e2d0, DARK = 0xb5a68c;

function moved(geo, x, y, z) {
  return [geo, new THREE.Matrix4().makeTranslation(x, y, z)];
}
function ball(r, x, y, z) {
  return moved(new THREE.IcosahedronGeometry(r, 1), x, y, z);
}
// A limb tapering from r0 at the top to r1, `h` long, about its centre.
function taper(r0, r1, h, y) {
  return moved(new THREE.CylinderGeometry(r0, r1, h, 8), 0, y || 0, 0);
}
function squashed(entry, x, y, z) {
  entry[1].multiply(new THREE.Matrix4().makeScale(x, y, z));
  return entry;
}
// Simple solid shapes with a ball at each limb's upper joint; no face.
var SHAPES = {
  pelvis: [squashed(taper(0.13, 0.155, 0.19, -0.005), 1, 1, 0.68), squashed(ball(0.115, 0, 0.1, 0), 1, 0.8, 0.8)],
  chest: [squashed(taper(0.18, 0.13, 0.3, 0), 1.05, 1, 0.62), squashed(ball(0.178, 0, 0.13, 0), 1.05, 0.45, 0.6),
    taper(0.05, 0.058, 0.12, 0.215)],
  head: [squashed(ball(0.106, 0, 0.012, 0.005), 0.88, 1.02, 1), squashed(ball(0.078, 0, -0.045, -0.018), 0.88, 0.95, 1)],
  "upper arm": [ball(0.066, 0, 0.145, 0), taper(0.056, 0.043, 0.28, 0)],
  forearm: [ball(0.047, 0, 0.21, 0), taper(0.045, 0.031, 0.27, 0.075),
    squashed(ball(0.062, 0, -0.13, 0), 0.5, 1.35, 0.85)],
  thigh: [ball(0.09, 0, 0.205, 0), taper(0.086, 0.06, 0.41, 0)],
  shin: [ball(0.063, 0, 0.205, 0), taper(0.06, 0.038, 0.4, 0)],
  foot: [ball(0.047, 0, 0.043, 0.05),
    moved(new THREE.BoxGeometry(0.092, 0.058, 0.2), 0, -0.012, 0.02),
    squashed(ball(0.048, 0, -0.006, -0.085), 1, 0.7, 1)]
};

export function buildFigure() {
  var S = FIGURE_SPAWN;
  // From standing to lying on its back, then turned; everything pivots about the pelvis.
  var lie = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, S.yaw, 0, "YXZ"));
  var hub = new THREE.Vector3().fromArray(FIGURE_LIMBS[0].at);
  var figure = { limbs: [], byName: {}, joints: [], passes: [], passing: false,
    // Balance (physics/figureBalance.js): `brace` is how far its muscles are on, 0 limp to 1 braced.
    braced: false, brace: 0, ready: 0, offFeet: 0, daze: 0, blow: 0,
    // Feet (physics/figureSteps.js): the step under way, steps in this stagger, steps ever.
    step: null, striding: false, stagger: 0, steps: 0, calm: 0, lastFoot: 0,
    // Getting up (figureRise.js) and orders (figureWalk.js). `resting`: lies where it started until
    // handled or called; `order`: told to come; `go`: the walk it wants, m/s; `spin`: the turn, rad/s.
    resting: true, lie: 0, rise: null, stuck: "", failed: 0, tall: FIGURE_STEADY.height,
    // Hit reactions and falling (figureHits.js): what was hit and how loose it is; the fall under way.
    hits: newHits(), fall: null,
    // What hurts, and holding it (figurePain.js).
    pain: newPain(),
    // Wriggling loose (figureWriggle.js): directions tried, and where it last lay deciding.
    wriggle: null, rounds: 0, tried: [], rolled: false, gaveUp: new THREE.Vector3(),
    order: false, arrived: false, blocked: false, go: { x: 0, z: 0 }, pace: 0, spin: 0, lookOff: 0,
    // The recordings its muscles follow (figureMotion.js), and how surely, 0 while it staggers to 1.
    motion: newMotion(), sure: 0,
    // Where each foot stands, left and right (boat-local, null while it moves).
    // The feet it brings forward while walking, left and right: how much, and where to (figureSteps.js).
    planted: [null, null], carry: [0, 0], carryTo: [new THREE.Vector3(), new THREE.Vector3()] };

  FIGURE_LIMBS.forEach(function (limb) {
    (limb.sides ? [1, -1] : [0]).forEach(function (side) {
      var name = side ? (side > 0 ? "right " : "left ") + limb.name : limb.name;
      var rest = new THREE.Vector3().fromArray(limb.at);
      if (side < 0) rest.x = -rest.x;
      var half = limb.box ? { x: limb.box[0], y: limb.box[1], z: limb.box[2] } :
        { x: limb.capsule[0], y: limb.capsule[0] + limb.capsule[1], z: limb.capsule[0] };
      // An `ahead` limb's own frame has it pointing along -z; standing turns that down.
      var raise = new THREE.Matrix4(), stand = new THREE.Quaternion();
      if (limb.ahead) {
        raise.makeRotationX(Math.PI / 2);
        stand.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        half = { x: half.x, y: half.z, z: half.y };
      }
      var mat = psxMaterial({ color: /forearm|foot|pelvis/.test(limb.name) ? DARK : PALE });
      var g = new THREE.Group();
      part(g, mergeGeos(SHAPES[limb.name]).applyMatrix4(raise), mat, 0, 0, 0);
      var spawn = rest.clone().sub(hub).applyQuaternion(lie).add(new THREE.Vector3(S.x, S.y, S.z));
      var prop = registerProp("figure " + name, g, spawn, S.yaw, limb.mass, [mat], {
        sound: "bedding",   // lands with a thump and drags with a brush of cloth
        heldAngDamp: 2.5, torqueMul: 0.6, walkLoad: 0,
        minDepth: 0.45, maxDepth: 1.05,
        boundRadius: Math.hypot(half.x, half.y, half.z),
        releaseLinCap: 7, releaseAngCap: 12,
        colliderFriction: 0.6, colliderRestitution: 0,
        colliders: [Object.assign({ at: { x: 0, y: 0, z: 0 }, massFrac: 1 }, limb.box ?
          { half: half } : { capsule: { r: limb.capsule[0], hy: limb.capsule[1] },
            rot: stand.clone().invert() })],
        // The torso stops your shins like heavy cargo; limbs give way underfoot.
        pushHalf: half, pushTier: limb.torso ? "heavy" : "tiny",
        pushWeight: limb.torso ? 45 : limb.mass,
        pushMu: 2.2, pushGain: 14, pushSpeedFactor: 0.2, pushHeight: 0.15,
        pushMaxForce: limb.torso ? FIGURE_TORSO_PUSH_FORCE : FIGURE_LIMB_SCOOT_FORCE,
        scootForce: FIGURE_LIMB_SCOOT_FORCE,
        payloadGain: 1,   // leans the boat as much as the player does
        buoyancy: { floats: true, respawnDelay: FIGURE_RESPAWN_DELAY, draftOffset: 0.03,
          eqDraft: 0.13, linDrag: 2.5, angDrag: 0.05 }
      });
      [prop.spawnQuat, prop.prevQuat, prop.currQuat, g.quaternion].forEach(function (q) {
        q.copy(lie).multiply(stand);
      });
      prop.restLinDamp = 0.05; prop.restAngDamp = 0.6;
      prop.hand = { kp: FIGURE_HAND_KP, kd: Math.min(FIGURE_HAND_KD_MAX, 18 * limb.mass),
        maxForce: FIGURE_HAND_FORCE };
      prop.figure = figure;
      prop.limb = { name: name, kind: limb.name, side: side, rest: rest, stand: stand, torso: !!limb.torso };
      figure.limbs.push(prop);
      figure.byName[name] = prop;
    });
  });
  worldState.figure = figure;
}
