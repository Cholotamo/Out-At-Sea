/**
 * @module render/bookPages
 * What stands on a page, drawn dot for dot (`PAGE`): its text, word-wrapped, and
 * its number in the bottom outer corner. Each page has a picture of its own, made
 * when first seen and drawn again only once its text has changed.
 */

import { THREE } from "../lib/three.js";
import { PAGE } from "../config/book.js";
import { glyph } from "./pixelFont.js";

var PAPER = "#e6dcc0", FOLD = "#cdbf9d", SPINE = "#b8a883", INK = "#26303c", FAINT = "#9c8f70", SPACE = 3;
var pictures = [];

function signWidth(ch) {
  var cols = ch === " " ? null : glyph(ch);
  return ch === " " ? SPACE : cols ? cols.length + 1 : 0;
}
function drawSign(g, ch, x, y) {
  (glyph(ch) || []).forEach(function (col, i) {
    for (var b = 0; b < 8; b++) if (col >> b & 1) g.fillRect(x + i, y + b, 1, 1);
  });
}

/** The place of every sign, and of the one after the last. */
export function layText(text) {
  var x = PAGE.margin, y = PAGE.margin, right = PAGE.w - PAGE.margin, spots = [];
  text.split(/(\n| )/).forEach(function (word) {
    if (word === "\n") { spots.push({ x: x, y: y }); x = PAGE.margin; y += PAGE.line; return; }
    var w = 0, i;
    for (i = 0; i < word.length; i++) w += signWidth(word[i]);
    if (word !== " " && x + w > right && x > PAGE.margin) { x = PAGE.margin; y += PAGE.line; }
    for (i = 0; i < word.length; i++) {
      spots.push({ x: x, y: y });
      x += signWidth(word[i]);
    }
  });
  spots.push({ x: x, y: y });
  return spots;
}

function draw(g, index, text) {
  var left = index % 2 === 0;
  g.fillStyle = PAPER; g.fillRect(0, 0, PAGE.w, PAGE.h);
  g.fillStyle = FOLD; g.fillRect(left ? PAGE.w - 4 : 0, 0, 4, PAGE.h);
  g.fillStyle = SPINE; g.fillRect(left ? PAGE.w - 1 : 0, 0, 1, PAGE.h);
  g.fillRect(left ? 0 : PAGE.w - 1, 0, 1, PAGE.h);   // its edge, to be told from the page below as it turns
  var number = String(index + 1), w = 0, i;
  for (i = 0; i < number.length; i++) w += signWidth(number[i]);
  g.fillStyle = FAINT;
  for (i = 0, w = left ? PAGE.margin : PAGE.w - PAGE.margin - w + 1; i < number.length; i++) {
    drawSign(g, number[i], w, PAGE.h - 13);
    w += signWidth(number[i]);
  }
  g.fillStyle = INK;
  layText(text).forEach(function (at, n) { if (n < text.length) drawSign(g, text[n], at.x, at.y); });
}

/** The texture of page `index` (0 is the first left one) as it now reads. */
export function pagePicture(index, text) {
  var p = pictures[index];
  if (!p) {
    var c = document.createElement("canvas");
    c.width = PAGE.w; c.height = PAGE.h;
    p = pictures[index] = { g: c.getContext("2d"), texture: new THREE.CanvasTexture(c), text: null };
    p.texture.magFilter = p.texture.minFilter = THREE.NearestFilter;
    p.texture.generateMipmaps = false;
  }
  if (p.text !== text) {
    draw(p.g, index, text);
    p.text = text;
    p.texture.needsUpdate = true;
  }
  return p.texture;
}
