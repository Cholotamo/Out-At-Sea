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
var FACE = [0, 0, 128, 112, 128], SKIN = [4, 116, 124, 126, 128], HAIR = [0, 0, 64, 64, 64];
var BODY = [0, 0, 128, 56, 128], SKIRT = [0, 56, 128, 84, 128], SLEEVE = [0, 84, 56, 128, 128], CUFF = [56, 84, 112, 128, 128],
  COLLAR = [113, 85, 127, 105, 128], KNIT = [113, 107, 127, 127, 128];
var THIGH = [0, 0, 64, 32, 64], SHIN = [0, 32, 64, 64, 64], BOOT = [0, 0, 64, 64, 64];

// The skull, from the top down to the chin: see tube(). Under the hair it is small, so as never to show through.
var SKULL = [[0.268, 0, 0, 0], [0.245, 0.058, 0.07, 0.03], [0.205, 0.075, 0.096, 0.06],
  [0.172, 0.076, 0.1, 0.075], [0.148, 0.075, 0.095, 0.08], [0.118, 0.0745, 0.099, 0.08], [0.088, 0.072, 0.099, 0.074],
  [0.06, 0.066, 0.098, 0.054], [0.036, 0.047, 0.09, 0.03]];
var FACE_FROM = 0.2, FACE_TO = 0.8;     // share of the way round that the face texture covers

/** Where a point on the front of the face lies on its texture. */
function onFace(x, y) {
  var i = 1;
  while (i < SKULL.length - 1 && y < SKULL[i][0]) i++;
  var a = SKULL[i - 1], b = SKULL[i], half = a[1] + (b[1] - a[1]) * (a[0] - y) / (a[0] - b[0]);
  return [0.5 - Math.asin(x / half) / TAU / (FACE_TO - FACE_FROM), (SKULL[0][0] - y) / (SKULL[0][0] - SKULL[SKULL.length - 1][0])];
}

function head() {
  var skull = tube("face", FACE, SKULL, 10, { from: FACE_FROM, to: FACE_TO });
  // Broad and round-tipped. Rows: height, half width at the cheek and on the nose, and how far out: cheek, side, ridge.
  var nose = sheet("face", FACE, [
    [0.158, 0.013, 0.007, 0.092, 0.096, 0.098], [0.13, 0.017, 0.0095, 0.093, 0.103, 0.107], [0.115, 0.023, 0.013, 0.092, 0.111, 0.117],
    [0.106, 0.0245, 0.0135, 0.092, 0.107, 0.114], [0.101, 0.015, 0.008, 0.094, 0.097, 0.099]
  ].map(function (r) {
    return [[r[1], r[3]], [r[2], r[4]], [0, r[5]], [-r[2], r[4]], [-r[1], r[3]]].map(function (p) {
      var on = onFace(p[0], r[0]);
      return [p[0], r[0], -p[1], on[0], on[1]];
    });
  }));
  var ear = tube("face", SKIN, [[0.158, 0, 0, 0, 0.08], [0.15, 0.009, 0.014, 0.018, 0.081], [0.116, 0.007, 0.01, 0.01, 0.077], [0.104, 0, 0, 0, 0.074]], 4);
  var neck = tube("face", SKIN, [[0.09, 0.048, 0.05, 0.05, 0, 0.012], [-0.03, 0.052, 0.05, 0.052, 0, 0.012]], 6);
  return [skull, nose, ear, mirrored(ear), neck, hair()];
}

/* Hair: parted in the middle. From the parting it lifts in a wave to either side, clear of a wide open
   forehead, falls past the temples over the tops of the ears, and is longest at the neck. The cap runs from
   the crown down to its own edge. Each: share of the way round from the back, height of the edge, and how
   far the hair stands off on its way there and at the edge. */
var EDGE = [[0, 0.012, 0.004, 0.002], [0.1, 0.018, 0.004, 0.002], [0.165, 0.045, 0.004, 0.002], [0.222, 0.118, 0.006, 0.006], [0.278, 0.136, 0.01, 0.012],
  [0.325, 0.146, 0.02, 0.02], [0.365, 0.178, 0.021, 0.013], [0.41, 0.205, 0.022, 0.005], [0.455, 0.222, 0.02, 0], [0.5, 0.226, 0, 0]];
var ROUND = 18, CROWN = 0.287;
function edgeAt(share) {
  var s = Math.min(share, 1 - share), i = 1;
  while (s > EDGE[i][0]) i++;
  var a = EDGE[i - 1], b = EDGE[i], u = (s - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map(function (k) { return a[k] + (b[k] - a[k]) * u; });
}
function hair() {
  var rows = [], downs = [0, 0.16, 0.42, 0.72, 1, 1];
  downs.forEach(function (down, i) {
    var row = [], under = i === downs.length - 1;
    for (var j = 0; j <= ROUND; j++) {
      var share = (j % ROUND) / ROUND, a = share * TAU, front = Math.max(0, -Math.cos(a)), side = Math.abs(Math.sin(a)), at = edgeAt(share);
      var edge = at[0] + (j % 2 ? 0.005 : -0.004) * (side > 0.3 ? 1 : 0);   // locks end higher and lower in turn
      var y = CROWN - (CROWN - edge) * down;
      var high = Math.max(0, (y - 0.19) / (CROWN - 0.19)), out = Math.sqrt(Math.max(0, 1 - high * high));
      if (i === 1) out *= 1 - 0.16 * Math.max(0, Math.cos(a));   // round at the back
      if (y < 0.12) out *= 1 - (0.12 - y) * 3;   // in towards the neck
      var off = at[1] * Math.sin(Math.PI * down) + at[2] * down * down;
      // The two waves, and the dip of the parting between them.
      var wave = Math.sin(Math.PI * Math.min(1, down * 1.15 + 0.12));
      y += front * wave * (0.036 * Math.min(1, side * 3) - 0.008) * (i ? 1 : 0);
      if (under) { out *= 0.84; off = 0; y += 0.006; }
      row.push([Math.sin(a) * (0.092 * out + off), y, Math.cos(a) * ((Math.cos(a) < 0 ? 0.106 : 0.112) * out + off) - 0.035 * (1 - down) * (1 - out),
        1 - Math.abs(1 - 2 * share), down]);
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
  var neck = tube("jacket", KNIT, [[0.455, 0.055, 0.056, 0.064, 0, 0.008], [0.36, 0.068, 0.066, 0.07, 0, 0.004]], 6);
  // The collar stands up from the neck and folds out; in front it stays open and hangs in two points.
  var inside = [], top = [], outside = [], n = 8;
  for (var j = 0; j <= n; j++) {
    var u = j / n, b = (u - 0.5) * 2 * 2.55, open = Math.max(0, Math.abs(b) - 1.5), s = Math.sin(b), c = Math.cos(b);
    inside.push([s * 0.085, 0.385 - open * 0.035, c * 0.078 - open * 0.012, u, 1]);
    top.push([s * (0.108 + open * 0.02), 0.47 - open * 0.028, c * 0.098 + 0.004 - open * 0.012, u, 0.45]);
    outside.push([s * (0.14 + open * 0.05), 0.38 - open * 0.037, c * 0.118 + 0.004 - open * 0.02, u, 0]);
  }
  return [body, neck, sheet("jacket", COLLAR, [top, outside], true), sheet("jacket", COLLAR, [inside, top])];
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
