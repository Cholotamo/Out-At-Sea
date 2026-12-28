/**
 * @module render/penTrail
 * The faint trail under the finger while a letter is drawn (#penTrail): over the
 * picture, in the same large dots. It goes once the letter has been read.
 */

import { RT_H } from "../config/boat.js";

var canvas = null, g = null;

/** Strokes as arrays of [x, y] in screen px; none, and what is there fades. */
export function drawTrail(strokes) {
  if (!canvas) { canvas = document.getElementById("penTrail"); g = canvas.getContext("2d"); }
  canvas.classList.toggle("on", strokes.length > 0);
  if (!strokes.length) return;
  var h = RT_H, w = Math.round(h * window.innerWidth / window.innerHeight), k = h / window.innerHeight;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#1f3a6b";
  strokes.forEach(function (s) {
    s.forEach(function (p, i) {
      var q = s[i - 1] || p, n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) * k));
      for (var j = 0; j <= n; j++) {
        g.fillRect(Math.round((q[0] + (p[0] - q[0]) * j / n) * k) - 1, Math.round((q[1] + (p[1] - q[1]) * j / n) * k) - 1, 2, 2);
      }
    });
  });
}
