/**
 * @module figure/shape
 * The limbs both kinds of figure have, and what the NPC (world/figure.js) looks like. The player's
 * figure has a look of its own (character/). Limbs, sizes and joints are listed in config/figure.js.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_LIMBS } from "../config/figure.js";

/** Every limb once per side: `each(limb, name, side, rest)`, `rest` its centre standing, facing -z. */
export function eachLimb(each) {
  FIGURE_LIMBS.forEach(function (limb) {
    (limb.sides ? [1, -1] : [0]).forEach(function (side) {
      var name = side ? (side > 0 ? "right " : "left ") + limb.name : limb.name;
      var rest = new THREE.Vector3().fromArray(limb.at);
      if (side < 0) rest.x = -rest.x;
      each(limb, name, side, rest);
    });
  });
}

function moved(geo, x, y, z) {
  return [geo, new THREE.Matrix4().makeTranslation(x, y, z)];
}
function ball(r, x, y, z) {
  return moved(new THREE.IcosahedronGeometry(r, 1), x, y, z);
}
// A limb tapering from r0 at the top to r1, `h` long, about its centre.
function taper(r0, r1, h, y) {
  return moved(new THREE.CylinderGeometry(r0, r1, h, 8), 0, y || 0, 0);
}
function squashed(entry, x, y, z) {
  entry[1].multiply(new THREE.Matrix4().makeScale(x, y, z));
  return entry;
}
// The NPC, a plain mannequin: simple solid shapes with a ball at each limb's upper joint; no face.
export var LIMB_SHAPES = {
  pelvis: function () { return [squashed(taper(0.13, 0.155, 0.19, -0.005), 1, 1, 0.68), squashed(ball(0.115, 0, 0.1, 0), 1, 0.8, 0.8)]; },
  chest: function () { return [squashed(taper(0.18, 0.13, 0.3, 0), 1.05, 1, 0.62), squashed(ball(0.178, 0, 0.13, 0), 1.05, 0.45, 0.6),
    taper(0.05, 0.058, 0.12, 0.215)]; },
  head: function () { return [squashed(ball(0.106, 0, 0.012, 0.005), 0.88, 1.02, 1), squashed(ball(0.078, 0, -0.045, -0.018), 0.88, 0.95, 1)]; },
  "upper arm": function () { return [ball(0.066, 0, 0.145, 0), taper(0.056, 0.043, 0.28, 0)]; },
  forearm: function () { return [ball(0.047, 0, 0.21, 0), taper(0.045, 0.031, 0.27, 0.075),
    squashed(ball(0.062, 0, -0.13, 0), 0.5, 1.35, 0.85)]; },
  thigh: function () { return [ball(0.09, 0, 0.205, 0), taper(0.086, 0.06, 0.41, 0)]; },
  shin: function () { return [ball(0.063, 0, 0.205, 0), taper(0.06, 0.038, 0.4, 0)]; },
  foot: function () { return [ball(0.047, 0, 0.043, 0.05),
    moved(new THREE.BoxGeometry(0.092, 0.058, 0.2), 0, -0.012, 0.02),
    squashed(ball(0.048, 0, -0.006, -0.085), 1, 0.7, 1)]; }
};
