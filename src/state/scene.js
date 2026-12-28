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

  // The lantern's light (render/lampLight.js).
  lampUniforms: null,
  lampRT: null,
  lampDepthMat: null,
  lampCams: null,
  lampSide: 0,          // last side of the lamp's shadow map drawn
  shadowQuality: 0,     // index into SHADOW_QUALITY, raised while frames are slow

  finalUniforms: null,
  finalScene: null,
  finalCam: null,
  finalQuad: null,

  water: null,
  waterMat: null,
  deckMesh: null,
  flagGroup: null,
  playerFigure: null,
  lightShafts: null,
  shaftDust: null,

  bodyCamera: null,     // the body view's camera while it is drawn (player/bodyView.js)
  viewFov: 72,          // degrees, up and down: the first-person view when not zoomed in on a book (interaction/reading.js)

  modeCue: null,
  modeCueParts: null,
  modeCueMat: null,
  grabReticles: null,

  textures: {},
  materials: {}
};
