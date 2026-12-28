/**
 * @module interaction/penOnPage
 * Where the pen is seen while it can write: its point where the next sign goes, or
 * following in miniature what is being drawn. Its body stays in the hand, as the
 * notebook's does (interaction/reading.js); only what is seen of it is moved, and
 * with that the hand of the player's figure, which goes wherever the thing it holds is.
 */

import { THREE } from "../lib/three.js";
import { LINE, PAGE } from "../config/book.js";
import { PEN, PEN_POSE } from "../config/pen.js";
import { worldState } from "../state/world.js";
import { layText } from "../render/bookPages.js";
import { SPINE_Z } from "../world/notebook.js";
import { miniature, updateWriting } from "./writing.js";

var _to = new THREE.Vector3(), _lean = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
var _turn = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** Where its point should be: lines right of the spine, up from the middle, above the paper. */
function wanted(pen, book, side) {
  var P = PEN_POSE;
  if (book.turning.length) return _to.set(side * P.aside.x, P.aside.y, P.aside.over);
  var spot = layText(book.pages[pen.page])[pen.at], mini = miniature(), last = mini[mini.length - 1];
  var x = spot.x + (last ? last[0] : P.rest.x), y = spot.y + (last ? last[1] : P.rest.y);
  return _to.set((pen.page % 2 ? 0 : -PAGE.w) + x + 0.5, PAGE.h / 2 - y - 0.5, pen.current ? 0.5 : P.rest.over);
}

/** Once per frame, after `updateReading()` has put the book where it is seen. */
export function updatePen(dt) {
  var pen = worldState.pen, book = worldState.notebook;
  if (!pen.prop.body) return;
  var hold = updateWriting(dt), group = pen.prop.group, onto = book.prop.group;
  if (hold) {
    pen.side = hold.handSide;
    var to = wanted(pen, book, pen.side);
    if (pen.up > 0) pen.point.lerp(to, 1 - Math.exp(-dt / PEN_POSE.follow)); else pen.point.copy(to);
  }
  // Pocketed or knocked away it is seen where that puts it.
  if (pen.prop.pocketedSide) pen.up = 0;
  pen.up = Math.max(0, Math.min(1, pen.up + (hold ? dt : -dt) / PEN_POSE.upTime));
  if (pen.up <= 0) return;
  // On the book, +x is up the page, +y towards you and +z to the right.
  var L = PEN_POSE.lean, by = pen.up * pen.up * (3 - 2 * pen.up);
  _lean.set(L.up, L.near, L.side * pen.side).normalize();
  _to.set(pen.point.y * LINE, pen.point.z * LINE, SPINE_Z + pen.point.x * LINE).addScaledVector(_lean, PEN.l / 2);
  _lean.negate();
  _y.set(0, 1, 0).addScaledVector(_lean, -_lean.y).normalize();
  _turn.setFromRotationMatrix(_m.makeBasis(_lean, _y, _z.crossVectors(_lean, _y))).premultiply(onto.quaternion);
  group.position.lerp(_to.applyQuaternion(onto.quaternion).add(onto.position), by);
  group.quaternion.slerp(_turn, by);
}
