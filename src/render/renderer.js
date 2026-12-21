/**
 * @module render/renderer
 * Creates the low-resolution WebGLRenderer, scene, uniformly scaled boat
 * group, perspective camera, nearest-neighbour render target, and resize logic.
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE, RT_H } from "../config/boat.js";
import { sceneState } from "../state/scene.js";

export function initRenderer() {
  sceneState.stage = document.getElementById("stage");
  sceneState.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  sceneState.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  sceneState.renderer.setSize(window.innerWidth, window.innerHeight);
  sceneState.renderer.setClearColor(0xc3cbc4, 1);
  sceneState.stage.appendChild(sceneState.renderer.domElement);

  sceneState.scene = new THREE.Scene();
  // Everything belonging to the tug lives in here, uniformly scaled
  // about the waterline; the flat water plane stays in the scene.
  sceneState.boat = new THREE.Group();
  sceneState.boat.scale.setScalar(BOAT_SCALE);
  sceneState.scene.add(sceneState.boat);
  sceneState.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 60);
  sceneState.camera.rotation.order = "YXZ";

  sceneState.rt = new THREE.WebGLRenderTarget(320, RT_H, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false
  });
}

function onResize() {
  var w = window.innerWidth, h = window.innerHeight;
  sceneState.renderer.setSize(w, h);
  sceneState.camera.aspect = w / h;
  sceneState.camera.fov = sceneState.camera.aspect < 0.8 ? 78 : sceneState.camera.aspect < 1.2 ? 75 : 72;
  sceneState.camera.updateProjectionMatrix();
  var rtW = Math.max(96, Math.min(640, Math.round(RT_H * sceneState.camera.aspect)));
  sceneState.rt.setSize(rtW, RT_H);
  sceneState.SNAP.set(rtW / 2, RT_H / 2);
  sceneState.finalUniforms.uRtSize.value.set(rtW, RT_H);
  sceneState.finalUniforms.uAspect.value = sceneState.camera.aspect;
}

export function bindResize() {
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", function () { setTimeout(onResize, 60); });
  onResize();
}
