/**
 * @module character/screen
 * The Character screen of the start menu: the character alone on a plain dark backdrop, turned
 * any way by dragging and brought from full body to face by scrolling or pinching. Drawn instead of the boat, at
 * the game's own resolution, with a scene and camera of its own.
 */

import { THREE } from "../lib/three.js";
import { sceneState } from "../state/scene.js";
import { buildCharacter, poseCharacter, seenMesh } from "./model.js";
import { buildDeckhand } from "./deckhand.js";
import { newIdle, poseIdle } from "./idle.js";

var BACKDROP = 0x15191b;
var FAR_AWAY = 400;                      // out of the lantern's and the shadow map's reach
var FACING = 0.3, CAMERA_SIDE = 0.45;    // rad: starts turned a little; the sun comes over the camera's shoulder
var FOV = 30, WHOLE = { high: 0.81, tall: 2.42, wide: 0.95 }, FACE = { high: 1.61, tall: 0.5, wide: 0.36 };
var TURN = 0.009, SCROLL = 0.0011;       // rad per px, zoom per px
var EASE = 12;                           // 1/s
var STRAIGHT = Math.PI / 2, LOW_AT_FACE = 0.9;   // rad: seen from right above or below, but near the face not from inside the chest

var view = null;

function build() {
  var character = buildCharacter(buildDeckhand()), mesh = seenMesh(character);
  var scene = new THREE.Scene(), stand = new THREE.Group(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  stand.add(mesh);
  stand.position.y = FAR_AWAY;
  scene.add(stand);
  return { open: false, character: character, idle: newIdle(), scene: scene, stand: stand, camera: camera,
    turn: 0, tilt: 0, zoom: 0, turnNow: 0, tiltNow: 0, zoomNow: 0, fingers: {} };
}

export function openCharacterScreen() {
  view = view || build();
  view.open = true;
  view.turn = view.turnNow = view.tilt = view.tiltNow = view.zoom = view.zoomNow = 0;
  view.fingers = {};
}
export function closeCharacterScreen() { if (view) view.open = false; }
export function characterScreen() { return view && view.open ? view : null; }

/** Draw it in place of the boat, into the same small picture. */
export function drawCharacterScreen(dt) {
  var k = 1 - Math.exp(-dt * EASE), renderer = sceneState.renderer, camera = view.camera;
  view.turnNow += (view.turn - view.turnNow) * k;
  view.zoomNow += (view.zoom - view.zoomNow) * k;
  view.tiltNow = Math.max(lowest(view.zoomNow), view.tiltNow + (view.tilt - view.tiltNow) * k);
  poseCharacter(view.character, poseIdle(view.idle, dt), true);
  view.stand.rotation.y = Math.PI + CAMERA_SIDE - FACING + view.turnNow;

  // As much as must fit, whichever way up the screen is; zooming goes by equal steps of size.
  function between(a, b) { return a * Math.pow(b / a, view.zoomNow); }
  camera.aspect = sceneState.camera.aspect;
  camera.updateProjectionMatrix();
  var tall = Math.max(between(WHOLE.tall, FACE.tall), between(WHOLE.wide, FACE.wide) / camera.aspect);
  var share = (WHOLE.tall - between(WHOLE.tall, FACE.tall)) / (WHOLE.tall - FACE.tall);
  var high = FAR_AWAY + WHOLE.high + (FACE.high - WHOLE.high) * share;
  var away = tall / 2 / Math.tan(FOV * Math.PI / 360);
  camera.rotation.set(-view.tiltNow, CAMERA_SIDE, 0, "YXZ");
  camera.position.set(0, 0, away).applyQuaternion(camera.quaternion);
  camera.position.y += high;

  renderer.setClearColor(BACKDROP, 1);
  renderer.setRenderTarget(sceneState.rt);
  renderer.render(view.scene, camera);
  renderer.setClearColor(0xc3cbc4, 1);
}

/** How far below level it may be seen from, at this zoom. */
function lowest(zoom) { return -STRAIGHT + (STRAIGHT - LOW_AT_FACE) * Math.max(0, zoom - 0.5) * 2; }
function tiltBy(amount) { view.tilt = Math.max(lowest(view.zoom), Math.min(STRAIGHT, view.tilt + amount)); }
function zoomBy(amount) {
  view.zoom = Math.max(0, Math.min(1, view.zoom + amount));
  tiltBy(0);
}

/** Dragging, pinching and scrolling on `area`, the part of the screen above it left free for the character. */
export function initCharacterScreen(area) {
  function apart() {
    var ids = Object.keys(view.fingers);
    return ids.length === 2 ? Math.hypot(view.fingers[ids[0]].x - view.fingers[ids[1]].x, view.fingers[ids[0]].y - view.fingers[ids[1]].y) : 0;
  }
  area.addEventListener("pointerdown", function (e) {
    if (!characterScreen()) return;
    view.fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { area.setPointerCapture(e.pointerId); } catch (err) {}
  });
  area.addEventListener("pointermove", function (e) {
    var finger = characterScreen() && view.fingers[e.pointerId];
    if (!finger) return;
    var before = apart(), dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    finger.x = e.clientX; finger.y = e.clientY;
    if (before) zoomBy(Math.log(Math.max(1, apart()) / Math.max(1, before)) / Math.log(WHOLE.tall / FACE.tall));
    else if (Object.keys(view.fingers).length === 1) {
      view.turn += dx * TURN;
      tiltBy(dy * TURN);
    }
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
    area.addEventListener(type, function (e) { if (view) delete view.fingers[e.pointerId]; });
  });
  area.addEventListener("wheel", function (e) {
    if (!characterScreen()) return;
    e.preventDefault();
    zoomBy(-Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode ? 33 : 1))) * SCROLL);
  }, { passive: false });
}

/** Arrow keys turn it, + and - zoom. */
export function characterKey(key) {
  if (key === "arrowleft") view.turn -= 0.3;
  if (key === "arrowright") view.turn += 0.3;
  if (key === "arrowup") tiltBy(-0.3);
  if (key === "arrowdown") tiltBy(0.3);
  if (key === "+" || key === "=") zoomBy(0.2);
  if (key === "-") zoomBy(-0.2);
}
