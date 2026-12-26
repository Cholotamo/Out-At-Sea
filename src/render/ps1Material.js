/**
 * @module render/ps1Material
 * Custom PS1-style Gouraud shader material, vertex snapping, affine-like
 * lighting, dynamic depth shadow map with dithered edges, geometry helper, and
 * shadow render passes. The lantern's light is in render/lampLight.js.
 */

import { FLAME_GLSL } from "./lighterFlame.js";
import { THREE } from "../lib/three.js";
import { BOAT_SCALE, LAYER_NO_SHADOW, LAYER_SHADOW_ONLY, SHADOW_DISTANCE, SHADOW_EXTENT, SHADOW_MAP_SIZE } from "../config/boat.js";
import { SEA_WAVES } from "../config/sea.js";
import { sceneState } from "../state/scene.js";
import { updateModeCue } from "../interaction/cues.js";
import { BAYER_GLSL, PACK_DEPTH_GLSL } from "./glsl.js";
import { initLampLight, LAMP_GLSL, renderLampShadows, SHADOW_EDGE_GLSL } from "./lampLight.js";

var PSX_VERT = [
  "uniform vec2 uSnap;",
  "uniform vec3 uLightDir;",
  "#ifdef USE_DISCARD_RECT",
  "uniform float uDiscardScale;",
  "varying vec2 vDiscardPos;",
  "#endif",
  "#ifdef USE_WAVES",
  "uniform float uWaveTime;",
  "uniform float uWaveAmpScale;",
  "uniform vec4 uWaveVec[4];",
  "uniform float uWavePhase[4];",
  "#endif",
  "varying float vDiff;",
  "varying vec3 vWorldPos;",
  "varying vec3 vWorldNormal;",
  "varying vec2 vUvW;",
  "varying float vW;",
  "varying float vDepth;",
  "void main() {",
  // Unsnapped world position/normal for the shadow lookup:
  // shadows must not wobble with the vertex-snap grid.
  "  vec4 worldPos = modelMatrix * vec4(position, 1.0);",
  "  vec3 worldNormal = normalize(mat3(modelMatrix) * normal);",
  "#ifdef USE_DISCARD_RECT",
  // Boat-local world-unit XZ so the hatch cutout moves with the rocking deck.
  "  vDiscardPos = position.xz * uDiscardScale;",
  "#endif",
  "#ifdef USE_WAVES",
  "  float wh = 0.0;",
  "  float dhdx = 0.0;",
  "  float dhdz = 0.0;",
  "  vec2 wxz = worldPos.xz;",
  "  for (int i = 0; i < 4; i++) {",
  "    vec4 wv = uWaveVec[i];",
  "    float ph = dot(wxz, wv.xy) - wv.z * uWaveTime + uWavePhase[i];",
  "    float a = wv.w * uWaveAmpScale;",
  "    wh += a * sin(ph);",
  "    float c = a * cos(ph);",
  "    dhdx += c * wv.x;",
  "    dhdz += c * wv.y;",
  "  }",
  "  worldPos.y += wh;",
  "  worldNormal = normalize(vec3(-dhdx, 1.0, -dhdz));",
  "#endif",
  "  vWorldPos = worldPos.xyz;",
  "  vWorldNormal = worldNormal;",
  "  vDiff = max(dot(vWorldNormal, uLightDir), 0.0);",
  "  vec4 mv = viewMatrix * worldPos;",
  "  vDepth = -mv.z;",
  "  vec4 clip = projectionMatrix * mv;",
  "  clip.xy = floor(clip.xy / clip.w * uSnap + 0.5) / uSnap * clip.w;",
  "  gl_Position = clip;",
  "  vUvW = uv * clip.w;",
  "  vW = clip.w;",
  "}"
].join("\n");

var PSX_FRAG = [
  "#ifdef USE_MAP",
  "uniform sampler2D uMap;",
  "#endif",
  "uniform vec3 uColor;",
  "uniform vec3 uEmissive;",
  "uniform vec3 uLightDir;",
  "uniform vec3 uAmbient;",
  "uniform vec3 uLightColor;",
  "uniform sampler2D uShadowMap;",
  "uniform mat4 uShadowMatrix;",
  "uniform float uShadowNormalOffset;",
  "uniform float uShadowBias;",
  "uniform float uShadowSlopeBias;",
  "uniform vec3 uFogColor;",
  "#ifdef USE_DISCARD_RECT",
  "uniform vec4 uDiscardRect;",
  "varying vec2 vDiscardPos;",
  "#endif",
  "uniform float uFogNear;",
  "uniform float uFogFar;",
  "varying float vDiff;",
  "varying vec3 vWorldPos;",
  "varying vec3 vWorldNormal;",
  "varying vec2 vUvW;",
  "varying float vW;",
  "varying float vDepth;",
  "float unpackDepth(vec4 rgba) {",
  "  return dot(rgba, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));",
  "}",
  BAYER_GLSL,
  SHADOW_EDGE_GLSL,
  LAMP_GLSL,
  FLAME_GLSL,
  "float sunReaches(vec3 samplePos, float nDotL) {",
  "  vec4 sc = uShadowMatrix * vec4(samplePos, 1.0);",
  "  vec3 proj = sc.xyz / sc.w;",
  "  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 ||",
  "      proj.z < 0.0 || proj.z > 1.0) return 1.0;",
  "  float closest = unpackDepth(texture2D(uShadowMap, proj.xy));",
  // Slope-scaled bias: grazing surfaces (aft bulkhead, hull
  // facets) need more clearance than the flat deck to stay
  // acne-free, without lifting contact shadows off the deck.
  "  float bias = uShadowBias + uShadowSlopeBias * (1.0 - nDotL);",
  "  return proj.z - bias > closest ? 0.0 : 1.0;",
  "}",
  // 1.0 lit, 0.0 in shadow, dots of both along the edge: never a blend.
  "float shadowFactor(vec3 normal, float nDotL) {",
  "  float lit = 0.0;",
  "  for (int i = 0; i < 8; i++) {",
  "    if (float(i) >= uShadowTaps) break;",
  "    lit += sunReaches(shadowEdgePoint(vWorldPos + normal * uShadowNormalOffset, normal, float(i)), nDotL);",
  "  }",
  "  return shadowDots(lit / uShadowTaps);",
  "}",
  "void main() {",
  "#ifdef USE_DISCARD_RECT",
  // The fore-hatch opening cut through the plank deck (boat-local world units).
  "  if (vDiscardPos.x > uDiscardRect.x && vDiscardPos.x < uDiscardRect.y &&",
  "      vDiscardPos.y > uDiscardRect.z && vDiscardPos.y < uDiscardRect.w) discard;",
  "#endif",
  "  vec3 base = uColor;",
  "  #ifdef USE_MAP",
  "    base *= texture2D(uMap, vUvW / vW).rgb;",
  "  #endif",
  "  vec3 normal = normalize(vWorldNormal);",
  "  float nDotL = dot(normal, uLightDir);",
  "  float shadow = vDiff > 0.0 ? shadowFactor(normal, nDotL) : 1.0;",
  // Only the directional term is shadowed; ambient stays, so
  // shadowed deck reads as shade, never black. Emissive (the
  // lamps) is added unshadowed, as before.
  "  vec3 light = uAmbient + uLightColor * vDiff * shadow + lampLight(vWorldPos, normal) + flameTint(vWorldPos, normal);",
  "  vec3 col = base * light + uEmissive;",
  "  float f = clamp((vDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);",
  "  col = mix(col, uFogColor, f);",
  "  gl_FragColor = vec4(col, 1.0);",
  "}"
].join("\n");

export function initPs1AndShadows() {
  sceneState.SNAP = new THREE.Vector2(160, 120); // updated on resize
  sceneState.LIGHT_DIR = new THREE.Vector3(0.5, 0.78, 0.35).normalize();
  sceneState.AMBIENT = new THREE.Vector3(0.62, 0.64, 0.62);
  sceneState.LIGHT_COLOR = new THREE.Vector3(0.58, 0.52, 0.42);
  sceneState.FOG_COLOR = new THREE.Color(0xc3cbc4);

  /* ================= Dynamic shadow map =================
     Hard and retro on purpose: a 1024x1024 depth map re-rendered
     from the sun's viewpoint EVERY frame (no caching — the flag
     already stirs, and a moving sun or bobbing hull will just
     work), sampled with nearest taps and never blended: along a
     narrow edge, lit and shaded pixels mix as dots instead.
     The orthographic frustum is sized to the 1.5x tug plus where
     her shadow lands on the water: bow/stern project to about
     +/-9.9m in light space, the mast shadow tip and hull shadow
     sit well inside, so +/-10.5m covers every caster and every
     receiver that matters. Water outside the frustum reads as lit.
     Depth is packed into RGBA (the classic pre-depth-texture
     trick) so it works on any WebGL flavour. */
  // SHADOW_MAP_SIZE imported from config/boat.js
  // SHADOW_EXTENT imported from config/boat.js
  sceneState.SHADOW_CENTER = new THREE.Vector3(-1, 4, 0);
  // SHADOW_DISTANCE imported from config/boat.js
  sceneState.shadowCam = new THREE.OrthographicCamera(
    -SHADOW_EXTENT, SHADOW_EXTENT, SHADOW_EXTENT, -SHADOW_EXTENT,
    SHADOW_DISTANCE - 12, SHADOW_DISTANCE + 12);
  // Walls with openings are drawn without casting; thin twins cast for them
  // (layer constants in config/boat.js).
  sceneState.shadowCam.layers.enable(LAYER_SHADOW_ONLY);
  sceneState.camera.layers.enable(LAYER_NO_SHADOW);
  sceneState.shadowRT = new THREE.WebGLRenderTarget(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
    depthBuffer: true,
    stencilBuffer: false
  });
  sceneState.shadowRT.texture.wrapS = THREE.ClampToEdgeWrapping;
  sceneState.shadowRT.texture.wrapT = THREE.ClampToEdgeWrapping;
  // World -> shadow-map UV/depth. Mutated in place every frame so
  // every material sharing this object sees the fresh matrix.
  sceneState.shadowMatrix = new THREE.Matrix4();
  sceneState.shadowBiasMatrix = new THREE.Matrix4().set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1);
  // Depth-only material for the shadow pass (scene override).
  // DoubleSide so single-surface parts (flag, lamp lenses) cast;
  // depth testing keeps the nearest surface either way.
  sceneState.shadowDepthMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: [
      "varying float vDepth;",
      "void main() {",
      "  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "  vDepth = clip.z / clip.w * 0.5 + 0.5;",
      "  gl_Position = clip;",
      "}"
    ].join("\n"),
    fragmentShader: [
      "varying float vDepth;",
      PACK_DEPTH_GLSL,
      "void main() { gl_FragColor = packDepth(vDepth); }"
    ].join("\n")
  });
  initLampLight();
}

export function psxMaterial(opts) {
  opts = opts || {};
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({
      uMap: { value: opts.map || null },
      uColor: { value: new THREE.Color(opts.color != null ? opts.color : 0xffffff) },
      uEmissive: { value: new THREE.Color(opts.emissive || 0x000000) },
      uSnap: { value: sceneState.SNAP },
      uLightDir: { value: sceneState.LIGHT_DIR },
      uAmbient: { value: sceneState.AMBIENT },
      uLightColor: { value: sceneState.LIGHT_COLOR },
      uShadowMap: { value: sceneState.shadowRT.texture },
      uShadowMatrix: { value: sceneState.shadowMatrix },
      // Normal offset (m) + depth bias over the 24m light
      // frustum depth range: ~3.5cm offset keeps the deck and
      // roofs acne-free while contact shadows stay planted.
      uShadowNormalOffset: { value: 0.035 },
      uShadowBias: { value: 0.00035 },
      uShadowSlopeBias: { value: 0.0018 },
      uFogColor: { value: sceneState.FOG_COLOR },
      uFogNear: { value: 22 },
      uFogFar: { value: 95 },
      uDiscardRect: { value: opts.discardRect ?
        new THREE.Vector4(opts.discardRect[0], opts.discardRect[1],
          opts.discardRect[2], opts.discardRect[3]) :
        new THREE.Vector4(0, 0, 0, 0) },
      uDiscardScale: { value: opts.discardScale != null ? opts.discardScale : BOAT_SCALE },
      uWaveTime: { value: 0 },
      uWaveAmpScale: { value: 1 },
      uWaveVec: { value: SEA_WAVES.map(function (w) {
        return new THREE.Vector4(w.dx * w.k, w.dz * w.k, w.omega, w.amp);
      }) },
      uWavePhase: { value: SEA_WAVES.map(function (w) { return w.phase; }) }
    }, sceneState.lampUniforms),
    defines: (function () {
      var d = {};
      if (opts.map) d.USE_MAP = 1;
      if (opts.discardRect) d.USE_DISCARD_RECT = 1;
      if (opts.waves) d.USE_WAVES = 1;
      return d;
    })(),
    vertexShader: PSX_VERT,
    fragmentShader: PSX_FRAG,
    side: opts.side || THREE.FrontSide,
    depthWrite: opts.depthWrite !== false
  });
}
export function std(color, emissive) {
  return psxMaterial({ color: color, emissive: emissive });
}
// Flat facets: split shared vertices so every face gets its own normal.
export function flatGeo(geo) {
  var g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

/** Both shadow maps, the sun's and the lantern's: same casters, same clear. */
export function renderShadowMap() {
  sceneState.shadowCam.position.copy(sceneState.SHADOW_CENTER)
    .addScaledVector(sceneState.LIGHT_DIR, SHADOW_DISTANCE);
  sceneState.shadowCam.lookAt(sceneState.SHADOW_CENTER);
  sceneState.shadowCam.updateMatrixWorld();
  sceneState.shadowCam.updateProjectionMatrix();
  sceneState.shadowMatrix.multiplyMatrices(sceneState.shadowBiasMatrix, sceneState.shadowCam.projectionMatrix);
  sceneState.shadowMatrix.multiply(sceneState.shadowCam.matrixWorldInverse);
  sceneState.water.visible = false;
  sceneState.modeCue.visible = false;   // cue ring never casts
  sceneState.playerFigure.visible = true;
  sceneState.scene.overrideMaterial = sceneState.shadowDepthMat;
  // White clear = packed depth 1.0 (far), so empty texels are lit.
  sceneState.renderer.setClearColor(0xffffff, 1);
  sceneState.renderer.setRenderTarget(sceneState.shadowRT);
  sceneState.renderer.render(sceneState.scene, sceneState.shadowCam);
  renderLampShadows();
  sceneState.renderer.setRenderTarget(null);
  sceneState.scene.overrideMaterial = null;
  sceneState.playerFigure.visible = false;
  sceneState.water.visible = true;
  updateModeCue();   // restore for the camera pass
  sceneState.renderer.setClearColor(0xc3cbc4, 1);
}

