/**
 * @module player/figure
 * The player's figure: the player's own body, seen only by the shadow it casts. It is posed anew every
 * frame from what the player does, has no physics, and moves nothing else (docs/figure-design.md).
 * Its shape is a character model (character/), one mesh, so its shadow is one
 * draw. `?body=1` also shows it, only to the body view's camera (player/bodyView.js), for testing.
 *
 * Files in here use only the ones before them: steps (feet and hips), hands (what they hold, and leaning
 * for it), pose (all limbs), index.
 */

import { THREE } from "../../lib/three.js";
import { LAYER_BODY_VIEW, LAYER_SHADOW_ONLY } from "../../config/boat.js";
import { buildDeckhand } from "../../character/deckhand.js";
import { buildCharacter, poseCharacter, seenMesh } from "../../character/model.js";
import { player } from "../../state/player.js";
import { sceneState } from "../../state/scene.js";
import { playerFeetWorld } from "../silhouette.js";
import { newHands } from "./hands.js";
import { newPose, poseBody } from "./pose.js";
import { moveFeet, newSteps } from "./steps.js";

export function buildPlayerFigure() {
  var character = buildCharacter(buildDeckhand()), geometry = character.geometry;
  // Read by the lantern's shadow pass (render/lampLight.js).
  geometry.setAttribute("solidLimb", new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(1), 1));
  var figure = player.figure = { steps: newSteps(), hands: newHands(), pose: newPose(), character: character, seen: null, hidden: false };

  var body = new THREE.Mesh(geometry, sceneState.shadowDepthMat);
  body.frustumCulled = false;
  body.layers.set(LAYER_SHADOW_ONLY);
  var group = sceneState.playerFigure = new THREE.Group();   // its middle: the floor under the player
  group.visible = false;   // only for the shadow passes (render/ps1Material.js)
  group.add(body);
  sceneState.scene.add(group);

  if (/[?&]body=1/.test(window.location.search)) {
    figure.seen = seenMesh(character);
    figure.seen.layers.set(LAYER_BODY_VIEW);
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
  // It cannot sit yet (docs/sitting-design.md, slice 2), and would stand up through the chair.
  var hidden = player.sit.low > 0.25;
  if (hidden !== figure.hidden) {
    figure.hidden = hidden;
    sceneState.playerFigure.children[0].visible = !hidden;
    if (figure.seen) figure.seen.visible = !hidden;
  }
  if (figure.seen) figure.seen.position.copy(feet);
  poseCharacter(figure.character, figure.pose.limbs, !!figure.seen);
}
