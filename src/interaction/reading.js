/**
 * @module interaction/reading
 * Reading: the notebook held up and open (docs/book-design.md). Pulled right in, it
 * opens by itself, comes square before the eyes and has the whole screen
 * (input/bookInput.js); shut, pocketed or lost, everything is as before. Its body
 * stays in the hand all along, held up like the compass (interaction/heldUp.js):
 * only what is seen of it is moved, onto whole lines of the picture, so that text
 * can be read. With the pen in the other hand: interaction/writing.js.
 *
 * The view zooms in on the book (`notebook.zoom`, `notebook.away`; `sceneState.viewFov` is the view without it), held 35 cm off,
 * nearer where a wall or table is in the way, so that a line of the page stays a line of the picture. Not with reduced
 * motion. The picture's width is always even, or a page would not lie dot for dot on it.
 */

import { THREE } from "../lib/three.js";
import { RT_H } from "../config/boat.js";
import { BOOK_PINCH, LINE, PAGE, PAGE_TURN, READING } from "../config/book.js";
import { NOTEBOOK } from "../config/drawers.js";
import { boatState } from "../state/boat.js";
import { handState } from "../state/hands.js";
import { physicsState } from "../state/physics.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { notifyBookShut, playBookSound } from "../audio/index.js";
import { boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { pagePicture } from "../render/bookPages.js";
import { bendPage } from "../world/notebook.js";
import { giveScreenBack, giveScreenToBook } from "../input/bookInput.js";
import { endClutch } from "./clutch.js";
import { miniature, writingHold } from "./writing.js";
import { cameraOrientationQuat } from "../player/silhouette.js";
import { eyePos, lookDir } from "./grab.js";
import { holdForProp, holdList, holdMinDepth, pocketAnimForProp } from "./handHelpers.js";

var LAST = PAGE.count / 2 - 1;
function smooth(t) { return t * t * (3 - 2 * t); }

export function reading() { return !!worldState.notebook && worldState.notebook.reading; }

/** The hold it can be read in: pulled right in, and really there. */
function heldClose(book) {
  var prop = book.prop, hold = prop.body && holdForProp(prop);
  if (!hold || prop.pocketedSide || pocketAnimForProp(prop)) return null;
  var min = holdMinDepth(prop);
  if (hold.depthTarget > min + 0.001 || hold.depth > min + 0.02) return null;
  return eyePos().distanceTo(prop.body.translation()) < min + 0.15 ? hold : null;
}
/** Off a chair that tips over, both hands are needed. */
function tippingOver() { return player.sit.phase === "up" && player.sit.fast; }

function open(book, hold) {
  book.reading = true;
  handState.activeHand = hold.handSide;
  holdList().forEach(function (h) {
    if (h.clutchEngaged || h.rotating) endClutch(h);
  });
  // How it got here is no wind-up for a throw.
  hold.depthSamples = [{ t: performance.now(), d: hold.depthTarget, src: "grab" }];
  giveScreenToBook();
  playBookSound("open");
}
function close(book) {
  book.reading = false;
  book.ready = 0;
  book.turning = [];
  giveScreenBack();
  var at = boatWorldToLocalPoint(book.prop.body.translation());
  notifyBookShut(at.x, at.z, at.y);
}
/** Into the pocket: what goes there is on its way already. */
export function stopReading() { if (reading()) close(worldState.notebook); }
/** Shut, and down to where things are carried. */
export function shutBook() {
  var book = worldState.notebook, hold = holdForProp(book.prop);
  if (!reading()) return;
  close(book);
  if (!hold) return;
  hold.depthTarget = READING.lowered;
  hold.depthSamples = [{ t: performance.now(), d: READING.lowered, src: "grab" }];
  handState.wheelDepthGuardUntil = performance.now() + BOOK_PINCH.wheelRest;
}

/* ---------- turning ---------- */
/** Take the page by its corner: `from` 1 the right one, -1 the left; `at` where, in lines from the spine. */
export function takeCorner(from, at) {
  var book = worldState.notebook, air = book.turning, sheet = null;
  // One still falling back this way is caught again; else the next one down.
  air.forEach(function (s) {
    if (!s.held && s.goal === (from > 0 ? 0 : 1) && (!sheet || (s.k < sheet.k) === from > 0)) sheet = s;
  });
  if (!sheet) {
    var k = from > 0 ? topOf(book, 1) : topOf(book, -1) - 1;
    if (k < 0 || k >= LAST || air.length >= PAGE_TURN.inAir || air.some(function (s) { return s.held; })) return null;
    sheet = { k: k, t: from > 0 ? 0 : 1, v: 0, goal: from > 0 ? 0 : 1, bend: 0, skew: 0 };
    air.push(sheet);
  }
  sheet.held = { from: from, off: PAGE.w * Math.cos(Math.PI * sheet.t) - at };
  moveCorner(sheet, at);
  return sheet;
}
/** The spread lying open on that side, under any page in the air. */
function topOf(book, side) {
  return book.turning.reduce(function (s, sheet) {
    return side > 0 ? Math.max(s, sheet.k + 1) : Math.min(s, sheet.k);
  }, book.spread);
}
export function moveCorner(sheet, at) {
  if (!sheet.held) return;
  var t = Math.acos(Math.max(-1, Math.min(1, (at + sheet.held.off) / PAGE.w))) / Math.PI;
  sheet.held.to = Math.max(PAGE_TURN.lift, Math.min(1 - PAGE_TURN.lift, t));
}
/** Let go, `speed` lines a second to the right: over if flicked or past halfway. */
export function dropCorner(sheet, speed) {
  if (!sheet.held) return;
  var from = sheet.held.from;
  sheet.held = null;
  sheet.goal = Math.abs(speed) >= PAGE_TURN.flick ? (speed < 0 ? 1 : 0) : sheet.t > 0.5 ? 1 : 0;
  sheet.v = Math.max(PAGE_TURN.fall, Math.min(PAGE_TURN.fallMost, Math.abs(speed) / (2 * PAGE.w)));
  worldState.notebook.spread = sheet.k + sheet.goal;
  playBookSound(sheet.goal === (from > 0 ? 1 : 0) ? "turn" : "drop");
}

function stepSheets(book, dt) {
  book.turning = book.turning.filter(function (s) {
    var lead = 0;
    if (s.held) {
      s.t += (s.held.to - s.t) * (1 - Math.exp(-dt / PAGE_TURN.follow));
      lead = s.held.from * PAGE_TURN.bend;
    } else {
      s.v = Math.min(PAGE_TURN.fallMost, s.v + PAGE_TURN.fallGain * dt);
      s.t = s.goal ? Math.min(1, s.t + s.v * dt) : Math.max(0, s.t - s.v * dt);
      if (s.t === s.goal) return false;
      lead = (s.goal ? -1 : 1) * PAGE_TURN.lag;
    }
    var k = 1 - Math.exp(-dt / 0.07);
    s.bend += (lead - s.bend) * k;
    s.skew += ((s.held ? s.held.from * PAGE_TURN.skew : 0) - s.skew) * k;
    return true;
  });
}

function showPages(book) {
  var seen = book.lid > 0, air = book.turning.slice().sort(function (a, b) { return a.k - b.k; });
  var pen = worldState.pen, mark = writingHold() && { page: pen.page, at: pen.at, caps: pen.caps, capital: pen.capital, rev: pen.rev, mini: miniature() };
  function put(mesh, index) { mesh.material.uniforms.uMap.value = pagePicture(index, book.pages[index], mark && index === mark.page ? mark : null); }
  book.flat.forEach(function (page, right) {
    page.visible = seen;
    if (seen) put(page, 2 * topOf(book, right ? 1 : -1) + right);
  });
  book.sheets.forEach(function (sheet, i) {
    var s = seen && air[i];
    sheet.group.visible = !!s;
    if (!s) return;
    [sheet.front, sheet.back].forEach(function (side) { side.material.uniforms.uColor.value.setScalar(1 - PAGE_TURN.shade * Math.sin(Math.PI * s.t)); });
    put(sheet.front, 2 * s.k + 1);
    put(sheet.back, 2 * s.k + 2);
    // Two lying nearly flat on the same side: the one that went last is on top.
    bendPage(sheet, s.t, s.bend, s.skew, 0.0004 * (1 + (s.t < 0.5 ? air.length - i : i + 1)));
  });
}

/* ---------- where it is seen ---------- */
var _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _at = new THREE.Vector3();
var _turn = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** How far from the eye it is drawn so that a line of the page is a line of the picture. */
function pageDistance(fov) { return LINE * RT_H / 2 / Math.tan(fov * Math.PI / 360); }
/** How far ahead there is room for it, open, up to where it is held best. */
function roomAhead() {
  var eye = eyePos(), dir = lookDir(), q = cameraOrientationQuat(), held = holdList().map(function (h) { return h.prop; });
  openBook = openBook || new globalThis.RAPIER.Cuboid(NOTEBOOK.w, NOTEBOOK.d / 2, 0.005);
  var hit = physicsState.world.castShape(eye, q, dir, openBook, 0, READING.away + READING.spare, true, undefined, undefined, undefined,
    physicsState.playerBody, function (collider) {
      var meta = physicsState.colliderMeta.get(collider.handle);
      return !!meta && held.indexOf(meta.prop) < 0;
    });
  return Math.min(READING.away, hit ? hit.time_of_impact - READING.spare : Infinity);
}
var openBook = null;
/** The view closes in on the book as it opens, and back. With reduced motion it does not. */
function zoom(book, dt) {
  var cam = sceneState.camera, wide = sceneState.viewFov, least = pageDistance(wide);
  var on = book.reading && !runtimeState.reducedMotion;
  book.zoom = Math.max(0, Math.min(1, (book.zoom || 0) + (on ? dt : -dt) / READING.zoomTime));
  if (on) {
    var room = Math.max(least, roomAhead());
    if (!book.away) book.away = book.awayTo = room;
    if (Math.abs(room - book.awayTo) > READING.slack || room === least || room === READING.away) book.awayTo = room;
    book.away += (book.awayTo - book.away) * (1 - Math.exp(-dt * READING.zoomEase * (book.awayTo < book.away ? 3 : 1)));
  } else if (!book.zoom) book.away = 0;
  var away = book.zoom ? least + (book.away - least) * smooth(book.zoom) : least;
  var fov = book.zoom ? 2 * Math.atan(LINE * RT_H / 2 / away) * 180 / Math.PI : wide;
  if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

/** How far to move it in the view, whole lines, right and up. */
function swayNow(book, dt) {
  var most = READING.swayMost, by = READING.sway * 180 / Math.PI;
  function eased(was, to) {
    to = runtimeState.reducedMotion ? 0 : Math.max(-most, Math.min(most, to));
    return was + (to - was) * (1 - Math.exp(-dt / 0.12));
  }
  // Which way the boat leans, seen from where you face.
  var c = Math.cos(player.yaw), s = Math.sin(player.yaw);
  book.swayX = eased(book.swayX || 0, -(boatState.roll * c - boatState.pitch * s) * by);
  book.swayY = eased(book.swayY || 0, -(boatState.pitch * c + boatState.roll * s) * by);
  book.shift.x = Math.round(book.swayX);
  book.shift.y = Math.round(book.swayY);
}

function poseBeforeEyes(book, by) {
  var cam = sceneState.camera, group = book.prop.group;
  cam.updateMatrixWorld();
  cam.matrixWorld.extractBasis(_z, _x, _y);   // right, up, back to the eye
  _turn.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  // So far off that a line of the page is a line of the picture. The spine is in the middle.
  var away = pageDistance(cam.fov);
  _at.setFromMatrixPosition(cam.matrixWorld).addScaledVector(_y, -away)
    .addScaledVector(_z, NOTEBOOK.w / 2 + book.shift.x * LINE).addScaledVector(_x, book.shift.y * LINE);
  group.position.lerp(_at, by);
  group.quaternion.slerp(_turn, by);
}

/** Once per frame, when the camera and the things held are where they now are. */
export function updateReading(dt) {
  var book = worldState.notebook;
  if (!physicsState.ready) return;
  var hold = heldClose(book), tipping = tippingOver();
  if (book.reading) {
    if (!hold) close(book);
    else if (tipping) shutBook();
  } else {
    book.ready = hold && !tipping && runtimeState.started ? book.ready + dt : 0;
    if (book.ready >= READING.settle) open(book, hold);
  }
  var way = book.reading ? 1 : -1;
  book.up = Math.max(0, Math.min(1, book.up + way * dt / READING.upTime));
  book.lid = Math.max(0, Math.min(1, book.lid + way * dt / READING.lidTime));
  // On its way into the pocket or there, it is seen where that puts it (interaction/pocket.js).
  if (book.prop.pocketedSide || pocketAnimForProp(book.prop)) book.up = 0;
  stepSheets(book, dt);
  swayNow(book, dt);
  zoom(book, dt);
  if (book.up > 0) poseBeforeEyes(book, smooth(book.up));
  var lid = smooth(book.lid);
  book.left.rotation.x = Math.PI * (1 - lid);
  book.spine.rotation.x = Math.PI / 2 * lid;
  book.band.visible = book.lid === 0;
  showPages(book);
}
