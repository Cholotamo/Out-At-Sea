/**
 * @module character/deckhand
 * The first character model, the player's own look: dark parted hair, a loose jacket with a tall
 * open collar over a high-neck, straight trousers, chunky boots. Where each shape lies on its
 * texture is listed in src/assets/character/README.md.
 */

import { eachLimb } from "../figure/shape.js";
import { mirrored, sheet, tube } from "./sculpt.js";

var TAU = Math.PI * 2;
// Places on the textures: left, top, right, bottom, size of the texture.
var FACE = [0, 0, 64, 56, 64], SKIN = [2, 58, 62, 63, 64], HAIR = [0, 0, 32, 32, 32];
var BODY = [0, 0, 128, 56, 128], SKIRT = [0, 56, 128, 84, 128], SLEEVE = [0, 84, 56, 128, 128], CUFF = [56, 84, 112, 128, 128],
  COLLAR = [113, 85, 127, 105, 128], KNIT = [113, 107, 127, 127, 128];
var THIGH = [0, 0, 64, 32, 64], SHIN = [0, 32, 64, 64, 64], BOOT = [0, 0, 64, 64, 64];

function head() {
  var skull = tube("face", FACE, [
    [0.285, 0, 0, 0], [0.25, 0.066, 0.08, 0.085], [0.2, 0.079, 0.1, 0.1],
    [0.168, 0.078, 0.102, 0.099], [0.148, 0.076, 0.095, 0.097], [0.118, 0.075, 0.099, 0.088], [0.088, 0.072, 0.1, 0.072],
    [0.058, 0.066, 0.098, 0.052], [0.034, 0.046, 0.09, 0.03]
  ], 10, { from: 0.2, to: 0.8 });
  var nose = sheet("face", [30, 26, 34, 40, 64], [
    [[0.009, 0.16, -0.097, 0, 0], [0, 0.162, -0.103, 0.5, 0], [-0.009, 0.16, -0.097, 1, 0]],
    [[0.021, 0.108, -0.095, 0, 0.8], [0, 0.112, -0.122, 0.5, 0.8], [-0.021, 0.108, -0.095, 1, 0.8]],
    [[0.021, 0.108, -0.095, 0, 0.8], [0, 0.101, -0.1, 0.5, 1], [-0.021, 0.108, -0.095, 1, 0.8]]
  ]);
  var ear = tube("face", SKIN, [[0.158, 0, 0, 0, 0.084], [0.15, 0.009, 0.014, 0.018, 0.085], [0.118, 0.007, 0.01, 0.01, 0.08], [0.108, 0, 0, 0, 0.077]], 4);
  var neck = tube("face", SKIN, [[0.09, 0.046, 0.05, 0.05, 0, 0.012], [-0.03, 0.05, 0.05, 0.052, 0, 0.012]], 6);
  return [skull, nose, ear, mirrored(ear), neck, hair()];
}

/* Hair: a thick cap that falls from a parting on top down to its own edge. The
   edge is high in the middle of the forehead and falls in two curtains, standing forward of it, past the
   brows to the eyes, then rises over the ears. Each: share of the way round from the back, height of the edge, how far the hair stands off there. */
var EDGE = [[0, 0.035, 0], [0.11, 0.04, 0], [0.17, 0.062, 0], [0.225, 0.135, 0.002], [0.28, 0.152, 0.008], [0.33, 0.13, 0.016],
  [0.375, 0.15, 0.03], [0.42, 0.194, 0.034], [0.465, 0.23, 0.03], [0.5, 0.244, 0.014]];
var ROUND = 18, CROWN = 0.31, PARTING = 0.004;
function edgeAt(share) {
  var s = Math.min(share, 1 - share), i = 1;
  while (s > EDGE[i][0]) i++;
  var a = EDGE[i - 1], b = EDGE[i], u = (s - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}
function hair() {
  var rows = [], downs = [0, 0.14, 0.42, 0.74, 1, 1];
  downs.forEach(function (down, i) {
    var row = [], under = i === downs.length - 1;
    for (var j = 0; j <= ROUND; j++) {
      var share = (j % ROUND) / ROUND, a = share * TAU, front = -Math.cos(a), at = edgeAt(share);
      // Locks end a little higher and lower in turn.
      var edge = at[0] + (j % 2 ? 0.006 : -0.004) * (front < 0.95 ? 1 : 0);
      var y = CROWN - (CROWN - edge) * down;
      var high = Math.max(0, (y - 0.205) / (CROWN - 0.205)), out = Math.sqrt(Math.max(0, 1 - high * high));
      if (y < 0.12) out *= 1 - (0.12 - y) * 2.2;   // in towards the nape
      var off = at[1] * Math.sin(Math.min(1, down * 1.2) * Math.PI * 0.75);
      // It rises in a wave to either side of the parting before it falls.
      if (front > 0) y += (0.034 * Math.min(1, Math.abs(Math.sin(a)) * 2.6) - 0.014) * front * (i ? 1 - down : 0);
      if (!i) y -= 0.014;   // the dip of the parting
      if (under) { out *= 0.8; y += 0.008; }
      row.push([Math.sin(a) * (0.1 * out + off * (1 - 0.8 * Math.max(0, front))) + PARTING * (1 - down), y,
        Math.cos(a) * ((front < 0 ? 0.118 : 0.114) * out + off) - 0.05 * (1 - down) * (1 - out), 1 - Math.abs(1 - 2 * share), down]);
    }
    rows.push(row);
  });
  return sheet("hair", HAIR, rows);
}

function chest() {
  var body = tube("jacket", BODY, [
    [0.4, 0.062, 0.05, 0.062], [0.385, 0.13, 0.074, 0.09], [0.35, 0.218, 0.092, 0.1], [0.25, 0.218, 0.132, 0.128],
    [0.08, 0.202, 0.138, 0.124], [-0.075, 0.194, 0.132, 0.118]
  ], 10, { square: 0.85 });
  var neck = tube("jacket", KNIT, [[0.455, 0.055, 0.056, 0.064, 0, 0.008], [0.36, 0.068, 0.066, 0.07, 0, 0.004]], 7);
  // The collar stands up from the neck and folds out; in front it stays open and hangs in two points.
  var inside = [], top = [], outside = [], n = 8;
  for (var j = 0; j <= n; j++) {
    var u = j / n, b = (u - 0.5) * 2 * 2.55, open = Math.max(0, Math.abs(b) - 1.5), s = Math.sin(b), c = Math.cos(b);
    inside.push([s * 0.085, 0.385 - open * 0.035, c * 0.078 - open * 0.012, u, 1]);
    top.push([s * (0.108 + open * 0.02), 0.47 - open * 0.028, c * 0.098 + 0.004 - open * 0.012, u, 0.45]);
    outside.push([s * (0.14 + open * 0.05), 0.405 - open * 0.062, c * 0.118 + 0.004 - open * 0.02, u, 0]);
  }
  return [body, neck, sheet("jacket", COLLAR, [top, outside], true), sheet("jacket", COLLAR, [top, inside], true)];
}

function pelvis() {
  return [tube("jacket", SKIRT, [
    [0.1, 0.17, 0.115, 0.105], [-0.03, 0.2, 0.139, 0.13], [-0.175, 0.203, 0.144, 0.138]
  ], 10, { square: 0.85 }),
  tube("trousers", THIGH, [[-0.06, 0.17, 0.11, 0.11], [-0.165, 0.165, 0.108, 0.11], [-0.18, 0, 0, 0]], 6),
  // The underside of the hem.
  tube("jacket", [0, 80, 128, 84, 128], [[-0.175, 0.203, 0.144, 0.138], [-0.17, 0.16, 0.105, 0.105]], 10, { square: 0.85 })];
}

function upperArm() {
  return [tube("jacket", SLEEVE, [
    [0.036, 0, 0, 0], [0.018, 0.05, 0.058, 0.058], [-0.07, 0.074, 0.081, 0.081],
    [-0.31, 0.064, 0.068, 0.068]
  ], 7)];
}
function forearm() {
  return [tube("jacket", CUFF, [
    [0.058, 0, 0, 0], [0.03, 0.055, 0.058, 0.058], [-0.06, 0.067, 0.071, 0.071],
    [-0.272, 0.049, 0.052, 0.052]
  ], 7),
  tube("face", SKIN, [[-0.24, 0.022, 0.028, 0.028], [-0.31, 0.02, 0.044, 0.04], [-0.36, 0.018, 0.042, 0.037], [-0.412, 0.009, 0.026, 0.022]], 5),
  tube("face", SKIN, [[-0.288, 0.01, 0.014, 0.014, 0, -0.036], [-0.35, 0, 0, 0, 0, -0.06]], 4)];
}
function thigh() {
  return [tube("trousers", THIGH, [
    [0.07, 0, 0, 0], [0.03, 0.078, 0.084, 0.084], [-0.06, 0.092, 0.096, 0.098], [-0.43, 0.069, 0.073, 0.073]
  ], 7)];
}
function shin() {
  return [tube("trousers", SHIN, [
    [0.055, 0, 0, 0], [0.02, 0.063, 0.066, 0.066], [-0.12, 0.07, 0.072, 0.077], [-0.375, 0.071, 0.074, 0.077]
  ], 7)];
}
function foot() {
  return [tube("boots", BOOT, [
    [0.075, 0.05, 0.052, 0.054], [0.005, 0.053, 0.078, 0.065], [-0.035, 0.055, 0.165, 0.071],
    [-0.06, 0.061, 0.19, 0.081], [-0.085, 0.061, 0.186, 0.081], [-0.0855, 0, 0, 0]
  ], 7, { square: 0.75 })];
}

export function buildDeckhand() {
  var make = { head: head, chest: chest, pelvis: pelvis, "upper arm": upperArm, forearm: forearm, thigh: thigh, shin: shin, foot: foot };
  var limbs = {};
  eachLimb(function (limb, name, side) {
    var shapes = make[limb.name]();
    limbs[name] = side < 0 ? shapes.map(mirrored) : shapes;
  });
  return { name: "deckhand", limbs: limbs };
}
