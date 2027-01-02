/**
 * @module main
 * Application entry point: initializes runtime, renderer, shaders, boat
 * geometry, props, physics, input handlers, resize, optional test hook, and
 * drives the per-frame `animate()` loop in the exact original boot order.
 */

import { updateStreams } from "./render/streams.js";
import { initRuntime, runtimeState, showError } from "./state/runtime.js";
import { sceneState } from "./state/scene.js";
import { player } from "./state/player.js";
import { bindResize, initRenderer } from "./render/renderer.js";
import { initPs1AndShadows, renderShadowMap } from "./render/ps1Material.js";
import { initRetroPass } from "./render/retroPass.js";
import { updatePowder } from "./render/powder.js";
import { warmUp } from "./render/warmUp.js";
import { initTexturesAndMaterials } from "./render/textures.js";
import { buildWaterAndHull } from "./world/hull.js";
import {
  buildAftMast,
  buildDeckGear,
  buildFenders,
  buildFunnelAndRoofGear,
  buildSuperstructure
} from "./world/superstructure.js";
import { updateLightShafts } from "./world/lightShafts.js";
import { buildDrawers } from "./world/drawers.js";
import { buildStove } from "./world/stove.js";
import { buildSink } from "./world/sink.js";
import { buildInteractables } from "./world/interactables.js";
import { buildProps } from "./world/props.js";
import { buildKettle } from "./world/kettle.js";
import { buildFigure } from "./world/figure.js";
import { syncCameraAndShadow } from "./player/eyes.js";
import { drawAsHeld } from "./player/figure/nearFace.js";
import { buildPlayerFigure, updatePlayerFigure } from "./player/figure/index.js";
import { aimBodyView, drawBodyView, initBodyView } from "./player/bodyView.js";
import { updatePlayer } from "./player/movement.js";
import { syncBoatVisual } from "./physics/boatPhysics.js";
import { updateHandDepth, updateHeldTargetVelocity } from "./physics/handPhysics.js";
import { updateLampLight, watchFrameTime } from "./render/lampLight.js";
import { updateReading } from "./interaction/reading.js";
import { updatePen } from "./interaction/penOnPage.js";
import { updateStoveFire } from "./render/stoveFire.js";
import { updateOilStream } from "./render/oilStream.js";
import { updateWater } from "./render/water.js";
import { updateVessels } from "./render/vesselWater.js";
import { buildTins } from "./world/tins.js";
import { buildPuddles, updatePuddles } from "./world/puddles.js";
import { poseCompass } from "./physics/compass.js";
import { updateLighterFlame } from "./render/lighterFlame.js";
import { initPhysics, stepPhysics, syncPropMeshes } from "./physics/world.js";
import { mergeShadowCasters } from "./render/shadowCasters.js";
import { buildGrabOccluders } from "./interaction/grab.js";
import { updateHandOverHand } from "./interaction/handOverHand.js";
import { poseActivePocketAnims, updatePocketAnims } from "./interaction/pocket.js";
import {
  initGrabReticles,
  initModeCue,
  updateGrabCue,
  updateModeCue
} from "./interaction/cues.js";
import { characterScreen, drawCharacterScreen } from "./character/screen.js";
import { initStartFlow } from "./startFlow.js";
import { initKeyboard } from "./input/keyboard.js";
import { initMouse } from "./input/mouse.js";
import { initPointerEvents } from "./input/pointerEvents.js";
import { initJoystick } from "./input/joystick.js";
import { initTouchRecovery } from "./input/touchRecovery.js";
import { initAudioSystem, updateAudio } from "./audio/index.js";
import { buildRopes } from "./world/rope.js";
import { buildTyingPlaces } from "./world/knots.js";
import { updateRopeSkins } from "./render/ropeSkin.js";
import { initPerfReadout, updatePerfReadout } from "./perfReadout.js";
import { initPinchRecorder, updatePinchRecorder } from "./pinchRecorder.js";
import { initKnotRecorder, updateKnotRecorder } from "./knotRecorder.js";
import { installTestHook } from "./testHook.js";

/* ================= Main loop ================= */
function animate() {
  requestAnimationFrame(animate);
  try {
    var now = performance.now();
    var frameMs = now - runtimeState.lastT;
    var dt = Math.min(frameMs / 1000, 0.05);
    watchFrameTime(frameMs);
    runtimeState.lastT = now;
    runtimeState.elapsed += dt;
    var prevPlayerX = player.x, prevPlayerZ = player.z;
    updatePlayer(dt);
    updateHandDepth(dt);
    updatePocketAnims(now);
    updateHandOverHand(now);
    updatePinchRecorder(now, frameMs);
    updateHeldTargetVelocity(dt);
    stepPhysics(dt, prevPlayerX, prevPlayerZ);
    syncBoatVisual();
    syncCameraAndShadow();
    updateAudio(dt);
    poseActivePocketAnims();
    syncPropMeshes();
    updateRopeSkins();
    updateReading(dt);
    updatePen(dt);
    updatePlayerFigure(dt);
    aimBodyView(dt);
    updateGrabCue();
    updateKnotRecorder(now);
    if (!runtimeState.reducedMotion) {
      sceneState.flagGroup.rotation.y = Math.sin(runtimeState.elapsed * 2.2) * 0.18;
      sceneState.flagGroup.rotation.z = Math.sin(runtimeState.elapsed * 3.1) * 0.04;
    }
    updateLightShafts();
    updateLampLight();
    updateLighterFlame();
    updateStoveFire(dt);
    updateOilStream();
    updateWater(dt);
    updateVessels();
    updateStreams();
    updatePowder();
    updatePuddles(dt);
    poseCompass();
    if (characterScreen()) {
      drawCharacterScreen(dt);
    } else {
      drawAsHeld(function () { renderShadowMap(); updateModeCue(); });
      warmUp();
      sceneState.renderer.setRenderTarget(sceneState.rt);
      sceneState.renderer.render(sceneState.scene, sceneState.camera);
    }
    sceneState.renderer.setRenderTarget(null);
    sceneState.renderer.render(sceneState.finalScene, sceneState.finalCam);
    drawAsHeld(drawBodyView);
    updatePerfReadout(frameMs, performance.now() - now);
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
  buildDrawers();
  buildStove();
  buildSink();
  buildProps();
  buildKettle();
  buildTins();
  buildPuddles();
  buildRopes();
  buildTyingPlaces();
  buildFigure();
  buildFenders();

  buildPlayerFigure();
  initBodyView();
  initModeCue();
  initGrabReticles();
  // MUST run after all boat geometry/props are mounted on sceneState.boatRoot.
  buildGrabOccluders();
  mergeShadowCasters();

  initPhysics();

  initStartFlow();
  initKeyboard();
  initMouse();
  initPointerEvents();
  initJoystick();
  initTouchRecovery();
  initAudioSystem();

  bindResize();
  initPerfReadout();
  initPinchRecorder();
  initKnotRecorder();
  installTestHook();

  // Place the camera and shadow silhouette for the very first frame.
  syncCameraAndShadow();
  updatePlayerFigure(0);

  runtimeState.lastT = performance.now();
  runtimeState.elapsed = 0;
  animate();
}

boot();
