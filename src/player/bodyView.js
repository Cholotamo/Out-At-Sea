/**
 * @module player/bodyView
 * The body view (`?body=1` only, for testing): a small picture of the player's own body where it really
 * stands, over the normal view at the bottom right. Its camera follows the body but keeps its direction
 * over the boat until it is swiped round; it comes closer when a wall is in the way.
 *
 * Touch, or a free mouse: drag turns, pinch or wheel zooms towards the part of the body there, a tap
 * shrinks the picture to a tab and back. With the mouse captured: hold V and move it, wheel, or click
 * for the next part; a tap on V shrinks it.
 */

import { THREE } from "../lib/three.js";
import { LAYER_BODY_VIEW, LAYER_NO_SHADOW } from "../config/boat.js";
import { BODY_VIEW as B } from "../config/figure.js";
import { boatState } from "../state/boat.js";
import { inputState } from "../state/input.js";
import { physicsState } from "../state/physics.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { characterScreen } from "../character/screen.js";
import { playerFeetWorld } from "./silhouette.js";

var V = THREE.Vector3;
var PARTS = ["head", "left hand", "right hand", "left foot", "right foot"];
var view = null, _ray = null;
var _p = new V(), _from = new V(), _side = new V(), _up = new V(), _back = new V(), _size = new THREE.Vector2();

export function bodyView() { return view; }

export function initBodyView() {
  if (!player.figure.seen) return;
  var el = document.createElement("div");
  el.id = "bodyView";
  el.setAttribute("aria-label", "Your body, seen from outside. Drag to turn, pinch to zoom, tap to shrink.");
  document.body.appendChild(el);
  var camera = sceneState.bodyCamera = new THREE.PerspectiveCamera(B.fov, 1, 0.05, 60);
  camera.rotation.order = "YXZ";
  camera.layers.enable(LAYER_NO_SHADOW);
  camera.layers.enable(LAYER_BODY_VIEW);
  view = { el: el, camera: camera, small: false, shown: false,
    rt: new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
    turn: null, tilt: B.tilt,              // which way the camera looks: from the boat's heading, and up
    zoom: 0, zoomNow: 0, part: "head", aim: null, away: 0,
    fingers: {}, pressed: null, steering: null };
  bindTouch(el);
  bindCaptured();
}

/* ================= The camera ================= */

/** Where a part of the body is, from the feet, in world directions. */
function partAt(name, out) {
  var figure = player.figure, limbs = figure.pose.limbs;
  if (name === "middle") {   // between the head and the feet, wherever it leans
    return out.copy(limbs["left foot"].at).add(limbs["right foot"].at).multiplyScalar(0.5).add(limbs.head.at).multiplyScalar(0.5).setY(limbs.head.at.y * 0.53);
  }
  if (name === "left hand" || name === "right hand") {
    var side = name === "left hand" ? -1 : 1;
    return out.copy(figure.hands.all.find(function (hand) { return hand.side === side; }).at);
  }
  return out.copy(limbs[name].at);
}
function smooth(t) { return t * t * (3 - 2 * t); }
function between(a, b, t) { return a * Math.pow(b / a, t); }

/** How far the camera can stand back from a point before something solid of the boat is in the way. */
function room(from, back, far) {
  if (!physicsState.ready) return far;
  _ray = _ray || new globalThis.RAPIER.Ray(from, back);
  _side.setFromMatrixColumn(view.camera.matrix, 0); _up.setFromMatrixColumn(view.camera.matrix, 1);
  var free = far;
  // The corners of what it sees as well as its middle.
  [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (c) {
    _p.copy(back).multiplyScalar(far).addScaledVector(_side, c[0] * B.clear).addScaledVector(_up, c[1] * B.clear).normalize();
    _ray.origin = from; _ray.dir = { x: _p.x, y: _p.y, z: _p.z };
    var hit = physicsState.world.castRay(_ray, far + B.clear, true, undefined, undefined, undefined, undefined, isBoat);
    if (hit) free = Math.min(free, hit.timeOfImpact - B.clear);
  });
  return Math.max(B.nearest, free);
}
function isBoat(collider) {
  var meta = physicsState.colliderMeta.get(collider.handle);
  return !!meta && (meta.kind === "static" || meta.kind === "constrained");
}

/** Once a frame, after the figure is posed and before the shadows are drawn. */
export function aimBodyView(dt) {
  if (!view) return;
  view.shown = runtimeState.started && !characterScreen();
  view.el.hidden = !view.shown;
  if (!view.shown || view.small) { sceneState.bodyCamera = null; return; }
  var camera = sceneState.bodyCamera = view.camera, k = 1 - Math.exp(-dt * B.ease);
  if (view.turn === null) view.turn = player.yaw - boatState.yaw + B.turn;
  view.zoomNow += (view.zoom - view.zoomNow) * k;

  var close = smooth(view.zoomNow), aim = partAt("middle", new V()).multiplyScalar(1 - close).addScaledVector(partAt(view.part, _from), close);
  view.aim = view.aim ? view.aim.lerp(aim, k) : aim;
  camera.rotation.set(view.tilt, view.turn + boatState.yaw, 0);
  camera.updateMatrix();
  _back.setFromMatrixColumn(camera.matrix, 2);
  _from.copy(playerFeetWorld()).add(view.aim);
  _from.y += B.above * close;              // off the floor or the cap a foot or hand is on
  var far = between(B.whole, B.close, view.zoomNow) / 2 / Math.tan(B.fov * Math.PI / 360);
  var free = room(_from, _back, far);
  // In at once, so no wall is ever in between; out again gently.
  view.away = free < view.away ? free : view.away + (free - view.away) * k;
  camera.position.copy(_from).addScaledVector(_back, view.away);

  var box = view.el.getBoundingClientRect();
  view.box = box;
  if (box.height && camera.aspect !== box.width / box.height) {
    camera.aspect = box.width / box.height;
    camera.updateProjectionMatrix();
    view.rt.setSize(Math.round(B.lines * camera.aspect), B.lines);
  }
  camera.updateMatrixWorld();
}

/** After the normal view is on the screen. */
export function drawBodyView() {
  if (!view || !sceneState.bodyCamera) return;
  var renderer = sceneState.renderer, u = sceneState.finalUniforms, rt = view.rt, box = view.box, cue = sceneState.modeCue.visible;
  var snapX = sceneState.SNAP.x, snapY = sceneState.SNAP.y, wide = u.uRtSize.value.x, high = u.uRtSize.value.y;
  sceneState.SNAP.set(rt.width / 2, rt.height / 2);
  sceneState.modeCue.visible = false;
  renderer.setRenderTarget(rt);
  renderer.render(sceneState.scene, view.camera);
  sceneState.modeCue.visible = cue;
  sceneState.SNAP.set(snapX, snapY);

  renderer.getSize(_size);
  var bottom = _size.y - box.bottom;
  u.uTex.value = rt.texture; u.uRtSize.value.set(rt.width, rt.height);
  renderer.setRenderTarget(null);
  renderer.setViewport(box.left, bottom, box.width, box.height);
  renderer.setScissor(box.left, bottom, box.width, box.height);
  renderer.setScissorTest(true);
  renderer.render(sceneState.finalScene, sceneState.finalCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, _size.x, _size.y);
  u.uTex.value = sceneState.rt.texture; u.uRtSize.value.set(wide, high);
}

/* ================= Turning it ================= */

function turnBy(dx, dy, sens) {
  if (view.turn === null) return;
  view.turn -= dx * sens;
  view.tilt = Math.max(-B.steepest, Math.min(B.steepest, view.tilt - dy * sens));
}
function zoomBy(amount) { view.zoom = Math.max(0, Math.min(1, view.zoom + amount)); }
function shrink(small) {
  view.small = small;
  view.fingers = {};
  view.el.classList.toggle("small", small);
  view.el.textContent = small ? "BODY" : "";
}
/** Zooming in from the whole body, towards the part nearest to this place on the screen. */
function choosePart(x, y) {
  if (view.zoom > 0.15 || !view.box) return;
  var feet = playerFeetWorld(), box = view.box, nearest = Infinity;
  PARTS.forEach(function (name) {
    partAt(name, _from).add(feet).project(view.camera);
    var off = Math.hypot(box.left + (_from.x + 1) / 2 * box.width - x, box.top + (1 - _from.y) / 2 * box.height - y);
    if (off < nearest) { nearest = off; view.part = name; }
  });
}
function wheelZoom(e) {
  zoomBy(-Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode ? 33 : 1))) * B.scroll);
}

function bindTouch(el) {
  function fingers() { return Object.keys(view.fingers).map(function (id) { return view.fingers[id]; }); }
  function apart(f) { return Math.max(1, Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y)); }
  el.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    view.fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    var f = fingers();
    view.pressed = f.length === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    if (f.length === 2) choosePart((f[0].x + f[1].x) / 2, (f[0].y + f[1].y) / 2);
  });
  el.addEventListener("pointermove", function (e) {
    var finger = view.fingers[e.pointerId], f = fingers();
    if (!finger || view.small) return;
    var before = f.length === 2 ? apart(f) : 0, dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (view.pressed) {
      if (Math.hypot(e.clientX - view.pressed.x, e.clientY - view.pressed.y) < B.tapMove) return;
      view.pressed = null;
    }
    finger.x = e.clientX; finger.y = e.clientY;
    if (before) zoomBy(Math.log(apart(f) / before) / Math.log(B.whole / B.close));
    else if (f.length === 1) turnBy(dx, dy, e.pointerType === "touch" ? 0.0042 : 0.0034);   // as the normal view (input/pointerEvents.js)
  });
  el.addEventListener("pointerup", function (e) {
    var tapped = view.fingers[e.pointerId] && view.pressed && performance.now() - view.pressed.t < B.tapTime;
    delete view.fingers[e.pointerId];
    view.pressed = null;
    if (tapped) shrink(!view.small);
  });
  ["pointercancel", "lostpointercapture"].forEach(function (type) {
    el.addEventListener(type, function (e) { delete view.fingers[e.pointerId]; });
  });
  // iOS can lose the end of a touch: with none left on the picture, none is down.
  ["touchend", "touchcancel"].forEach(function (type) {
    el.addEventListener(type, function (e) { if (!e.targetTouches.length) setTimeout(function () { view.fingers = {}; }, 0); }, { passive: true });
  });
  el.addEventListener("wheel", function (e) {
    e.preventDefault(); e.stopPropagation();
    if (view.small) return;
    choosePart(e.clientX, e.clientY);
    wheelZoom(e);
  }, { passive: false });
}

/** With the mouse captured by the game: V lends it to the picture. Before every other listener, and kept from them. */
function bindCaptured() {
  function on(type, act) {
    window.addEventListener(type, function (e) {
      if (!view.steering || !inputState.locked) return;
      e.preventDefault(); e.stopImmediatePropagation();
      view.steering.used = true;
      if (!view.small) act(e);
    }, { capture: true, passive: false });
  }
  window.addEventListener("keydown", function (e) {
    if (e.key.toLowerCase() === "v" && !e.repeat && view.shown) view.steering = { t: performance.now(), used: false };
  });
  window.addEventListener("keyup", function (e) {
    if (e.key.toLowerCase() !== "v" || !view.steering) return;
    if (!view.steering.used && performance.now() - view.steering.t < B.tapTime) shrink(!view.small);
    view.steering = null;
  });
  window.addEventListener("blur", function () { view.steering = null; view.fingers = {}; });
  on("mousemove", function (e) { turnBy(e.movementX, e.movementY, 0.0023); });   // as input/mouse.js
  on("wheel", wheelZoom);
  on("pointerdown", function () { view.part = PARTS[(PARTS.indexOf(view.part) + 1) % PARTS.length]; });
}
