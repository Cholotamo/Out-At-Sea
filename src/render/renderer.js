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
  // Unified boat transform root (world-space metres, driven by boatPhysics).
  // Local-unit hull/superstructure sits inside `boat` (scaled BOAT_SCALE);
  // world-unit static fixtures (hatch coaming, door frame) sit inside `boatWorldParts`.
  sceneState.boatRoot = new THREE.Group();
  sceneState.scene.add(sceneState.boatRoot);
  sceneState.boat = new THREE.Group();
  sceneState.boat.scale.setScalar(BOAT_SCALE);
  sceneState.boatRoot.add(sceneState.boat);
  sceneState.boatWorldParts = new THREE.Group();
  sceneState.boatRoot.add(sceneState.boatWorldParts);
  sceneState.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 60);
  sceneState.camera.rotation.order = "YXZ";

  sceneState.rt = new THREE.WebGLRenderTarget(320, RT_H, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: true   // puddles: one to a pixel (world/puddles.js)
  });
}

function onResize() {
  var w = window.innerWidth, h = window.innerHeight;
  sceneState.renderer.setSize(w, h);
  sceneState.camera.aspect = w / h;
  sceneState.camera.fov = sceneState.viewFov = sceneState.camera.aspect < 0.8 ? 78 : sceneState.camera.aspect < 1.2 ? 75 : 72;
  sceneState.camera.updateProjectionMatrix();
  // Even, so that the middle of the view lies between two dots: a page before the eyes needs that (interaction/reading.js).
  var rtW = 2 * Math.round(Math.max(96, Math.min(640, RT_H * sceneState.camera.aspect)) / 2);
  sceneState.rt.setSize(rtW, RT_H);
  sceneState.SNAP.set(rtW / 2, RT_H / 2);
  sceneState.finalUniforms.uRtSize.value.set(rtW, RT_H);
}

export function bindResize() {
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", function () { setTimeout(onResize, 60); });
  onResize();
}
