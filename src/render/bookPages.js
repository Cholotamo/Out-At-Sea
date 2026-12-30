/**
 * @module render/bookPages
 * What stands on a page, drawn dot for dot (`PAGE`): its ink, its number in the bottom
 * outer corner, and while the pen is on it the cell. Each page has a picture of its own,
 * made when first seen and drawn again only once something on it has changed.
 */

import { THREE } from "../lib/three.js";
import { PAGE } from "../config/book.js";
import { CELL } from "../config/pen.js";
import { hasInk } from "../interaction/ink.js";
import { glyph } from "./pixelFont.js";

var PAPER = "#e6dcc0", FOLD = "#cdbf9d", SPINE = "#b8a883", INK = "#26303c", FAINT = "#9c8f70";
var pictures = [];

function drawSign(g, ch, x, y) {
  (glyph(ch) || []).forEach(function (col, i) {
    for (var b = 0; b < 8; b++) if (col >> b & 1) g.fillRect(x + i, y + b, 1, 1);
  });
}

function draw(g, index, dots, mark) {
  var left = index % 2 === 0;
  g.fillStyle = PAPER; g.fillRect(0, 0, PAGE.w, PAGE.h);
  g.fillStyle = FOLD; g.fillRect(left ? PAGE.w - 4 : 0, 0, 4, PAGE.h);
  g.fillStyle = SPINE; g.fillRect(left ? PAGE.w - 1 : 0, 0, 1, PAGE.h);
  g.fillRect(left ? 0 : PAGE.w - 1, 0, 1, PAGE.h);   // its edge, to be told from the page below as it turns
  var number = String(index + 1), x = left ? PAGE.margin : PAGE.w - PAGE.margin - 6 * number.length + 1;
  g.fillStyle = FAINT;
  for (var i = 0; i < number.length; i++) drawSign(g, number[i], x + 6 * i, PAGE.h - 13);
  if (mark && mark.cell) {   // just outside where its ink goes
    var c = mark.cell;
    g.fillStyle = SPINE;
    g.fillRect(c.x - 1, c.y - 1, CELL.w + 1, 1); g.fillRect(c.x - 1, c.y + CELL.h - 1, CELL.w + 1, 1);
    g.fillRect(c.x - 1, c.y, 1, CELL.h - 1); g.fillRect(c.x + CELL.w - 1, c.y, 1, CELL.h - 1);
  }
  g.fillStyle = INK;
  for (var py = 0; dots && py < PAGE.h; py++) {
    for (var px = 0; px < PAGE.w; px++) if (hasInk(dots, px, py)) g.fillRect(px, py, 1, 1);
  }
  if (mark) mark.fresh.forEach(function (d) { g.fillRect(d[0], d[1], 1, 1); });
}

/** The texture of page `index` (0 is the first left one). `inked`: goes up with its ink; `mark`: the pen on it (`markOn`), new whenever `rev` is. */
export function pagePicture(index, dots, inked, mark) {
  var p = pictures[index], rev = mark ? mark.rev : 0;
  if (!p) {
    var c = document.createElement("canvas");
    c.width = PAGE.w; c.height = PAGE.h;
    p = pictures[index] = { g: c.getContext("2d"), texture: new THREE.CanvasTexture(c), dots: null, inked: -1, rev: 0 };
    p.texture.magFilter = p.texture.minFilter = THREE.NearestFilter;
    p.texture.generateMipmaps = false;
  }
  if (p.dots !== dots || p.inked !== inked || p.rev !== rev) {
    draw(p.g, index, dots, mark);
    p.dots = dots; p.inked = inked;
    p.rev = rev;
    p.texture.needsUpdate = true;
  }
  return p.texture;
}
