/**
 * @module player/figure
 * The player's figure: the player's own body, seen only by the shadow it casts. It is posed anew every
 * frame from what the player does, has no physics, and moves nothing else (docs/figure-design.md).
 * Its shape is a character model (character/), one mesh, so its shadow is one
 * draw. `?body=1` also shows it a few steps ahead, for testing.
 *
 * Files in here use only the ones before them: steps (feet and hips), hands (what they hold, and leaning
 * for it), pose (all limbs), index.
 */

import { THREE } from "../../lib/three.js";
import { LAYER_NO_SHADOW, LAYER_SHADOW_ONLY } from "../../config/boat.js";
import { PLAYER_FIGURE } from "../../config/figure.js";
import { buildDeckhand } from "../../character/deckhand.js";
import { buildCharacter, poseCharacter, seenMesh } from "../../character/model.js";
import { boatState } from "../../state/boat.js";
import { player } from "../../state/player.js";
import { sceneState } from "../../state/scene.js";
import { boatLocalToWorldDir } from "../../physics/boatPhysics.js";
import { playerFeetWorld } from "../silhouette.js";
import { newHands } from "./hands.js";
import { newPose, poseBody } from "./pose.js";
import { moveFeet, newSteps, wrap } from "./steps.js";

export function buildPlayerFigure() {
  var character = buildCharacter(buildDeckhand()), geometry = character.geometry;
  // Read by the lantern's shadow pass (render/lampLight.js).
  geometry.setAttribute("solidLimb", new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(1), 1));
  var figure = player.figure = { steps: newSteps(), hands: newHands(), pose: newPose(), character: character, seen: null, seenAt: 0 };

  var body = new THREE.Mesh(geometry, sceneState.shadowDepthMat);
  body.frustumCulled = false;
  body.layers.set(LAYER_SHADOW_ONLY);
  var group = sceneState.playerFigure = new THREE.Group();   // its middle: the floor under the player
  group.visible = false;   // only for the shadow passes (render/ps1Material.js)
  group.add(body);
  sceneState.scene.add(group);

  if (/[?&]body=1/.test(window.location.search)) {
    figure.seen = seenMesh(character);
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
  poseCharacter(figure.character, figure.pose.limbs, !!figure.seen);
}

/** The visible copy keeps to one side of you until you look away from it, so its feet can be judged. */
function showAhead(figure, feet) {
  var view = player.yaw - boatState.yaw;
  if (Math.abs(wrap(view - figure.seenAt)) > 0.7) figure.seenAt = view;
  figure.seen.position.set(-Math.sin(figure.seenAt), 0, -Math.cos(figure.seenAt)).multiplyScalar(PLAYER_FIGURE.seenAhead);
  figure.seen.position.copy(boatLocalToWorldDir(figure.seen.position)).add(feet);
}
