/**
 * @module main
 * Application entry point: initializes runtime, renderer, shaders, boat
 * geometry, props, physics, input handlers, resize, optional test hook, and
 * drives the per-frame `animate()` loop in the exact original boot order.
 */

import { EYE } from "./config/boat.js";
import { initRuntime, runtimeState, showError } from "./state/runtime.js";
import { sceneState } from "./state/scene.js";
import { player } from "./state/player.js";
import { bindResize, initRenderer } from "./render/renderer.js";
import { initPs1AndShadows, renderShadowMap } from "./render/ps1Material.js";
import { initRetroPass } from "./render/retroPass.js";
import { initTexturesAndMaterials } from "./render/textures.js";
import { buildWaterAndHull } from "./world/hull.js";
import {
  buildAftMast,
  buildDeckGear,
  buildFenders,
  buildFunnelAndRoofGear,
  buildSuperstructure
} from "./world/superstructure.js";
import { buildInteractables } from "./world/interactables.js";
import { buildProps } from "./world/props.js";
import { buildShadowBody, playerFeetY } from "./player/silhouette.js";
import { updatePlayer } from "./player/movement.js";
import { updateHandDepth, updateHeldTargetVelocity } from "./physics/handPhysics.js";
import { initPhysics, stepPhysics, syncPropMeshes } from "./physics/world.js";
import { buildGrabOccluders } from "./interaction/grab.js";
import { updatePocketAnims } from "./interaction/pocket.js";
import {
  initGrabReticles,
  initModeCue,
  updateGrabCue
} from "./interaction/cues.js";
import { initStartFlow } from "./startFlow.js";
import { initKeyboard } from "./input/keyboard.js";
import { initMouse } from "./input/mouse.js";
import { initPointerEvents } from "./input/pointerEvents.js";
import { initJoystick } from "./input/joystick.js";
import { installTestHook } from "./testHook.js";

/* ================= Main loop ================= */
function animate() {
  requestAnimationFrame(animate);
  try {
    var now = performance.now();
    var dt = Math.min((now - runtimeState.lastT) / 1000, 0.05);
    runtimeState.lastT = now;
    runtimeState.elapsed += dt;
    var prevPlayerX = player.x, prevPlayerZ = player.z;
    updatePlayer(dt);
    updateHandDepth(dt);
    updatePocketAnims(now);
    updateHeldTargetVelocity(dt);
    stepPhysics(dt, prevPlayerX, prevPlayerZ);
    syncPropMeshes();
    updateGrabCue();
    if (!runtimeState.reducedMotion) {
      // Just the mast flag stirring — the water stays flat for now.
      sceneState.flagGroup.rotation.y = Math.sin(runtimeState.elapsed * 2.2) * 0.18;
      sceneState.flagGroup.rotation.z = Math.sin(runtimeState.elapsed * 3.1) * 0.04;
    }
    renderShadowMap();
    sceneState.renderer.setRenderTarget(sceneState.rt);
    sceneState.renderer.render(sceneState.scene, sceneState.camera);
    sceneState.renderer.setRenderTarget(null);
    sceneState.renderer.render(sceneState.finalScene, sceneState.finalCam);
  } catch (err) {
    showError((err && err.message) || String(err));
  }
}

function boot() {
  if (!initRuntime()) return;
  runtimeState.lastInputTouch = runtimeState.coarsePointer;

  initRenderer();
  initPs1AndShadows();
  initRetroPass();
  initTexturesAndMaterials();

  buildWaterAndHull();
  buildSuperstructure();
  buildFunnelAndRoofGear();
  buildAftMast();
  buildDeckGear();
  buildInteractables();
  buildProps();
  buildFenders();

  buildShadowBody();
  initModeCue();
  initGrabReticles();
  // MUST run after all boat geometry/props are mounted on sceneState.boat.
  buildGrabOccluders();

  initPhysics();

  initStartFlow();
  initKeyboard();
  initMouse();
  initPointerEvents();
  initJoystick();

  bindResize();
  installTestHook();

  // Place the camera for the very first frame, behind the start card.
  sceneState.camera.position.set(player.x, playerFeetY() + EYE, player.z);
  sceneState.camera.rotation.y = player.yaw;
  sceneState.camera.rotation.x = player.pitch;

  runtimeState.lastT = performance.now();
  runtimeState.elapsed = 0;
  animate();
}

boot();
