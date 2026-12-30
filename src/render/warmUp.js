/**
 * @module render/warmUp
 * Draws everything once behind the start screen, also what is hidden and what is out of view, right before a normal frame covers
 * it. A phone prepares a kind of drawing when it is first needed, and the game stood still for that: at the first spill, say.
 * So whatever may show later must already be in the scene when physics is ready, hidden (docs/performance.md).
 */

import { physicsState } from "../state/physics.js";
import { sceneState } from "../state/scene.js";

var done = false;

/** Every frame before the scene is drawn; does its work once. */
export function warmUp() {
  if (done || !physicsState.ready) return;
  done = true;
  var was = [];
  sceneState.scene.traverse(function (o) {
    was.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  sceneState.renderer.setRenderTarget(sceneState.rt);
  sceneState.renderer.render(sceneState.scene, sceneState.camera);
  was.forEach(function (w) { w[0].visible = w[1]; w[0].frustumCulled = w[2]; });
}
