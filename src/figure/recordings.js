/**
 * @module figure/recordings
 * The recorded movement both kinds of figure use, and reading a pose from it.
 * Baked by tools/figureMotion.mjs.
 */

import { THREE } from "../lib/three.js";
import LOOPS from "../assets/motion/figure.json";

export { LOOPS };

// The order of limbs in the recordings; before them, how far the hips are to the side and how high.
export var ORDER = ["pelvis", "chest", "head", "right upper arm", "left upper arm", "right forearm", "left forearm",
  "right thigh", "left thigh", "right shin", "left shin", "right foot", "left foot"];
var _q = new THREE.Quaternion(), _p = new THREE.Quaternion();

/** Add a loop at `phase` (0..1) with this much weight; quaternions are summed and normalised at the end. */
export function addLoop(motion, loop, phase, weight) {
  if (weight < 1e-3) return;
  var frames = loop.frames, at = (phase % 1) * frames.length, i = Math.floor(at), u = at - i;
  var a = frames[i], b = frames[(i + 1) % frames.length];
  motion.side += weight * (a[0] + (b[0] - a[0]) * u);
  motion.tall += weight * (a[1] + (b[1] - a[1]) * u);
  ORDER.forEach(function (name, k) {
    var sum = motion.turns[name], j = 2 + 4 * k;
    _q.set(a[j], a[j + 1], a[j + 2], a[j + 3]); _p.set(b[j], b[j + 1], b[j + 2], b[j + 3]);
    _q.slerp(_p, u);
    var w = _q.x * sum.x + _q.y * sum.y + _q.z * sum.z + _q.w * sum.w < 0 ? -weight : weight;
    sum.set(sum.x + _q.x * w, sum.y + _q.y * w, sum.z + _q.z * w, sum.w + _q.w * w);
  });
}
