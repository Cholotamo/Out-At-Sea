/**
 * @module player/figure
 * The player's figure: the player's own body, seen only by the shadow it casts. It is posed anew every
 * frame from what the player does, has no physics, and moves nothing else (docs/figure-design.md).
 * One mesh, so its shadow is one draw. `?body=1` also shows it a few steps ahead, for testing.
 *
 * Files in here use only the ones before them: steps (feet and hips), hands (what they hold, and leaning
 * for it), pose (all limbs), index.
 */

import { THREE } from "../../lib/three.js";
import { LAYER_NO_SHADOW, LAYER_SHADOW_ONLY } from "../../config/boat.js";
import { PLAYER_FIGURE } from "../../config/figure.js";
import { eachLimb, LIMB_SHAPES } from "../../figure/shape.js";
import { boatState } from "../../state/boat.js";
import { player } from "../../state/player.js";
import { sceneState } from "../../state/scene.js";
import { boatLocalToWorldDir } from "../../physics/boatPhysics.js";
import { psxMaterial } from "../../render/ps1Material.js";
import { mergeGeos } from "../../world/buildHelpers.js";
import { playerFeetWorld } from "../silhouette.js";
import { newHands } from "./hands.js";
import { newPose, poseBody } from "./pose.js";
import { moveFeet, newSteps, wrap } from "./steps.js";

// Upper joint of each limb, standing (config/figure.js); its shape is turned and stretched about it.
var JOINT_Y = { pelvis: 1, chest: 1.1, head: 1.5, "upper arm": 1.42, forearm: 1.13, thigh: 0.92, shin: 0.5, foot: 0.085 };

export function buildPlayerFigure() {
  var parts = [], count = 0;
  eachLimb(function (limb, name, side, rest) {
    var geo = mergeGeos(LIMB_SHAPES[limb.name]());
    geo.translate(0, rest.y - JOINT_Y[limb.name], limb.at[2]);   // measured from its joint
    parts.push({ name: name, from: count, points: geo.attributes.position.array, normals: geo.attributes.normal.array });
    count += geo.attributes.position.count;
  });
  var geometry = new THREE.BufferGeometry();
  ["position", "normal"].forEach(function (key) {
    geometry.setAttribute(key, new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  });
  // Read by the lantern's shadow pass (render/lampLight.js).
  geometry.setAttribute("solidLimb", new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
  var figure = player.figure = { steps: newSteps(), hands: newHands(), pose: newPose(), parts: parts, geometry: geometry, seen: null, seenAt: 0 };

  var body = new THREE.Mesh(geometry, sceneState.shadowDepthMat);
  body.frustumCulled = false;
  body.layers.set(LAYER_SHADOW_ONLY);
  var group = sceneState.playerFigure = new THREE.Group();   // its middle: the floor under the player
  group.visible = false;   // only for the shadow passes (render/ps1Material.js)
  group.add(body);
  sceneState.scene.add(group);

  if (/[?&]body=1/.test(window.location.search)) {
    figure.seen = new THREE.Mesh(geometry, psxMaterial({ color: 0xe9e2d0 }));
    figure.seen.frustumCulled = false;
    figure.seen.layers.set(LAYER_NO_SHADOW);
    sceneState.scene.add(figure.seen);
  }
}

/** Once a frame, after the player, boat, camera and everything held have moved. */
export function updatePlayerFigure(dt) {
  var figure = player.figure;
  if (!figure) return;
  var feet = playerFeetWorld();
  moveFeet(figure.steps, figure.hands.brace, dt);
  poseBody(figure.pose, figure.steps, figure.hands, feet, dt);
  sceneState.playerFigure.position.copy(feet);
  if (figure.seen) showAhead(figure, feet);
  writePoints(figure);
}

/** The visible copy keeps to one side of you until you look away from it, so its feet can be judged. */
function showAhead(figure, feet) {
  var view = player.yaw - boatState.yaw;
  if (Math.abs(wrap(view - figure.seenAt)) > 0.7) figure.seenAt = view;
  figure.seen.position.set(-Math.sin(figure.seenAt), 0, -Math.cos(figure.seenAt)).multiplyScalar(PLAYER_FIGURE.seenAhead);
  figure.seen.position.copy(boatLocalToWorldDir(figure.seen.position)).add(feet);
}

var _m = new THREE.Matrix4(), _long = new THREE.Vector3();
function writePoints(figure) {
  var at = figure.geometry.attributes.position, normal = figure.geometry.attributes.normal;
  figure.parts.forEach(function (part) {
    var limb = figure.pose.limbs[part.name], e = _m.compose(limb.at, limb.turn, _long.set(1, limb.long, 1)).elements;
    turn(part.points, at.array, part.from * 3, e, 1);
    if (figure.seen) turn(part.normals, normal.array, part.from * 3, e, 0);
  });
  at.needsUpdate = true;
  normal.needsUpdate = !!figure.seen;
}
function turn(from, to, start, e, place) {
  for (var i = 0; i < from.length; i += 3) {
    var x = from[i], y = from[i + 1], z = from[i + 2];
    to[start + i] = e[0] * x + e[4] * y + e[8] * z + e[12] * place;
    to[start + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] * place;
    to[start + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] * place;
  }
}
