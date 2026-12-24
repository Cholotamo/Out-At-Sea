/**
 * @module state/scene
 * Shared Three.js rendering state, lights, shadow map resources, retro
 * post-pass uniforms, named scene anchors, materials, and visual cues.
 */

/** @type {Record<string, any>} */
export var sceneState = {
  stage: null,
  renderer: null,
  scene: null,
  boatRoot: null,
  boat: null,
  boatWorldParts: null,
  camera: null,
  rt: null,

  SNAP: null,
  LIGHT_DIR: null,
  AMBIENT: null,
  LIGHT_COLOR: null,
  FOG_COLOR: null,

  SHADOW_CENTER: null,
  shadowCam: null,
  shadowRT: null,
  shadowMatrix: null,
  shadowBiasMatrix: null,
  shadowDepthMat: null,

  finalUniforms: null,
  finalScene: null,
  finalCam: null,
  finalQuad: null,

  water: null,
  waterMat: null,
  deckMesh: null,
  flagGroup: null,
  shadowBody: null,
  lightShafts: null,
  shaftDust: null,

  modeCue: null,
  modeCueParts: null,
  modeCueMat: null,
  grabReticles: null,

  textures: {},
  materials: {}
};
