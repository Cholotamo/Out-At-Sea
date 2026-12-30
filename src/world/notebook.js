/**
 * @module world/notebook
 * The notebook's model: two halves that meet at the spine, and the pages that turn.
 * Seen as you read it, +x is up the page, +z to the right and +y towards you. Its
 * middle is that of the shut book, whose right half (the back cover) stays put; the
 * left half swings round the spine. The pages' faces lie in the plane y = 0.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { LINE, PAGE, PAGE_TURN } from "../config/book.js";
import { NOTEBOOK as N } from "../config/drawers.js";
import { worldState } from "../state/world.js";
import { psxMaterial } from "../render/ps1Material.js";
import { mergeGeos, part } from "./buildHelpers.js";

var BOARD = 0.0025, ALONG = 10, UP = 4;
var W = PAGE.w * LINE, H = PAGE.h * LINE;
export var SPINE_Z = -N.w / 2;

function slab(x, y, z, atY, atZ) {
  return [new THREE.BoxGeometry(x, y, z), new THREE.Matrix4().makeTranslation(0, atY, atZ)];
}

/** A page as a net of points; `mirrored` for the side seen once it has been turned. */
function pageNet(mirrored) {
  var geo = new THREE.BufferGeometry(), uv = [], index = [], n = (ALONG + 1) * (UP + 1);
  for (var j = 0; j <= UP; j++) {
    for (var i = 0; i <= ALONG; i++) {
      uv.push(mirrored ? 1 - i / ALONG : i / ALONG, j / UP);
      if (i === ALONG || j === UP) continue;
      var a = j * (ALONG + 1) + i, b = a + 1, c = a + ALONG + 1, d = c + 1;
      if (mirrored) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c);
    }
  }
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

/** Lay a net out from the spine: `t` 0 flat on the right, 1 flat on the left; `bend` curls it; `skew` puts its bottom ahead. */
export function bendPage(sheet, t, bend, skew, above) {
  var pos = sheet.front.geometry.attributes.position, back = sheet.back.geometry.attributes.position, k = 0;
  var over = Math.sin(Math.PI * t);
  for (var j = 0; j <= UP; j++) {
    var row = Math.max(0, Math.min(1, t + skew * (0.5 - j / UP) * over)), curl = bend * Math.sin(Math.PI * row);
    var y = 0, z = 0;
    for (var i = 0; i <= ALONG; i++, k++) {
      if (i) {
        var turn = Math.max(0, Math.min(Math.PI, Math.PI * row + curl * (2 * (i - 0.5) / ALONG - 1)));
        y += Math.sin(turn) * W / ALONG; z += Math.cos(turn) * W / ALONG;
      }
      pos.setXYZ(k, (j / UP - 0.5) * H, y * PAGE_TURN.height + above, z);
    }
  }
  back.copy(pos);
  pos.needsUpdate = back.needsUpdate = true;
  sheet.front.geometry.computeVertexNormals();
  sheet.back.geometry.computeVertexNormals();
}

function pageMesh(mirrored) {
  // The map is there from the start: a material made without one would stay without.
  var mesh = new THREE.Mesh(pageNet(mirrored), psxMaterial({ map: new THREE.Texture() }));
  mesh.frustumCulled = false;
  return mesh;
}
/** One sheet: the side you turn away, and the one that comes up behind it. */
function newSheet() {
  var group = new THREE.Group(), sheet = { group: group, front: pageMesh(false), back: pageMesh(true) };
  sheet.back.layers.set(LAYER_NO_SHADOW);   // the front casts for both
  group.add(sheet.front, sheet.back);
  group.position.z = SPINE_Z;
  group.userData.moves = true;
  group.visible = false;
  return sheet;
}

/** Builds it into `g` and leaves its parts in `worldState.notebook`; gives the materials that glow in reach. */
export function buildNotebookModel(g) {
  var coverMat = psxMaterial({ color: 0x37503f }), pageMat = psxMaterial({ color: 0xe6dcc0 }), bandMat = psxMaterial({ color: 0x8c3b2a });
  var block = N.h / 2 - BOARD - 0.0004, deep = W - 0.001;
  function half(into, side, spineZ) {
    part(into, mergeGeos([slab(N.d, BOARD, N.w, -N.h / 2 + BOARD / 2, spineZ + side * N.w / 2)]), coverMat, 0, 0, 0);
    part(into, mergeGeos([slab(H - 0.001, block, deep, -0.0004 - block / 2, spineZ + side * (deep / 2 + 0.0004))]), pageMat, 0, 0, 0);
  }
  half(g, 1, SPINE_Z);
  var left = new THREE.Group(), spine = new THREE.Group(), band = new THREE.Group();
  [left, spine, band].forEach(function (o) { o.userData.moves = true; g.add(o); });
  left.position.z = spine.position.z = SPINE_Z;
  half(left, -1, 0);
  part(spine, mergeGeos([slab(N.d - 0.011, N.h - 0.001, 0.003, 0, 0.0025)]), coverMat, 0, 0, 0);
  // An elastic keeps it shut.
  part(band, mergeGeos([slab(N.d + 0.0016, N.h + 0.0016, 0.007, 0, N.w * 0.32)]), bandMat, 0, 0, 0);
  // The two pages lying open.
  var flat = [0, 1].map(function (right) {
    var page = pageMesh(!right), pos = page.geometry.attributes.position;
    for (var j = 0, k = 0; j <= UP; j++) {
      for (var i = 0; i <= ALONG; i++, k++) pos.setXYZ(k, (j / UP - 0.5) * H, 0, (right ? 1 : -1) * W * i / ALONG);
    }
    page.geometry.computeVertexNormals();
    page.layers.set(LAYER_NO_SHADOW);   // the pages under it cast
    page.visible = false;
    page.userData.moves = true;
    if (right) { page.position.z = SPINE_Z; g.add(page); } else left.add(page);
    return page;
  });
  var sheets = [];
  for (var s = 0; s < PAGE_TURN.inAir; s++) {
    sheets.push(newSheet());
    g.add(sheets[s].group);
  }
  worldState.notebook = {
    prop: null, left: left, spine: spine, band: band, flat: flat, sheets: sheets,
    // Ink (interaction/ink.js), changes to it, where the pen is on each pair of pages, what was scribbled there, and whether in draw mode.
    // Both as { side: 0 left, 1 right, line, x: dots from the page's left }, a scribble with its width `w`.
    pages: new Array(PAGE.count).fill(null), inked: new Array(PAGE.count).fill(0),
    places: Array.from({ length: PAGE.count / 2 }, function () { return { side: 0, line: 0, x: PAGE.margin }; }),
    scribbles: Array.from({ length: PAGE.count / 2 }, function () { return []; }), drawing: false,
    spread: 0, reading: false, ready: 0, up: 0, lid: 0, turning: [], shift: { x: 0, y: 0 }
  };
  return [coverMat, pageMat, bandMat];
}
