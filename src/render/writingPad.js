/**
 * @module render/writingPad
 * The writing pad (#writingPad): the fixed place on the screen where the finger scribbles in write mode, at the
 * bottom on the side of the hand that holds the pen. It shows only the scribble being made, in the picture's large dots.
 */

import { RT_H } from "../config/boat.js";

var el = null, canvas = null, g = null, shown = 0;

/** `side`: -1 left, 1 right, 0 gone. */
export function showPad(side) {
  if (side === shown) return;
  if (!el) { el = document.getElementById("writingPad"); canvas = el.firstElementChild; g = canvas.getContext("2d"); }
  shown = side;
  el.classList.toggle("on", !!side);
  if (side) el.classList.toggle("left", side < 0);
}

/** Where on the pad, 0 to 1 across and down it and beyond that outside; null while there is none. */
export function onPad(clientX, clientY) {
  if (!shown) return null;
  var r = el.getBoundingClientRect();
  return [(clientX - r.left) / r.width, (clientY - r.top) / r.height];
}

export function overPad(clientX, clientY) {
  var p = onPad(clientX, clientY);
  return !!p && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1;
}

/** Lines as arrays of places on the pad. */
export function drawPad(lines) {
  if (!el) return;
  var k = RT_H / window.innerHeight, w = Math.max(1, Math.round(el.clientWidth * k)), h = Math.max(1, Math.round(el.clientHeight * k));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#e8e4d8";
  lines.forEach(function (line) {
    line.forEach(function (p, i) {
      var q = line[i - 1] || p, n = Math.max(1, Math.ceil(Math.hypot((p[0] - q[0]) * w, (p[1] - q[1]) * h)));
      for (var j = 0; j <= n; j++) {
        g.fillRect(Math.round((q[0] + (p[0] - q[0]) * j / n) * w) - 1, Math.round((q[1] + (p[1] - q[1]) * j / n) * h) - 1, 2, 2);
      }
    });
  });
}
