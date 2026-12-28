/**
 * PROTOTYPE, throwaway. Two questions (docs/book-design.md, slice 1):
 * can a page be read at 240 lines in the swell, and is handwriting understood?
 * It is the real game with a book put before the camera; nothing of it is kept.
 */
import "../../src/main.js";
import { THREE } from "../../src/lib/three.js";
import { sceneState } from "../../src/state/scene.js";
import { runtimeState } from "../../src/state/runtime.js";
import { RT_H } from "../../src/config/boat.js";
import { psxMaterial } from "../../src/render/ps1Material.js";
import { glyph } from "./font.js";
import { boxOf, command, learn, loneLine, recognise, sideways } from "./recognise.js";

var PW = 148, PH = 212, MARGIN = 9, BOOK_H = 0.2;      // a page in pixels of the 240 lines; its height in metres
var SIZES = ["Small", "Large"], SWAYS = ["Soft", "Off", "With tilt"], WAITS = [500, 700, 350];
var ui = { open: true, size: 0, sway: 0, wait: 0, practice: null };
var SAMPLE = "Tuesday. Woke before the sun and heard rain on the wheelhouse. Swell from the west, gentle. " +
  "I made coffee on the little stove and it slid off the table, as always.\n\nBy 10 it had cleared. " +
  "Oiled the lantern, fixed the drawer that sticks. Saw 3 gulls and a seal! Where do they sleep?\n\n" +
  "Tomorrow I'll look at the anchor chain.";
var text = "", at = 0, capital = false, caps = false;      // at: where in the text the pen is

/* ---------- the page ---------- */
function letter(g, ch, x, y) {      // draws if g; gives the width
  if (ch === " ") return [3, 6][ui.size];
  var cols = glyph(ch), k = ui.size ? 2 : 1;
  if (!cols) return 0;
  if (g) cols.forEach(function (c, i) {
    for (var b = 0; b < 8; b++) if (c >> b & 1) g.fillRect(x + i * k, y + b * k, k, k);
  });
  return (cols.length + 1) * k;
}

/** Word-wrapped; gives the place of every sign, and of the one after the last. */
function layText(g, str) {
  var line = [10, 19][ui.size], x = MARGIN, y = MARGIN, right = PW - MARGIN, spots = [];
  str.split(/(\n| )/).forEach(function (word) {
    if (word === "\n") { spots.push({ x: x, y: y }); x = MARGIN; y += line; return; }
    var w = 0;
    for (var i = 0; i < word.length; i++) w += letter(null, word[i], 0, 0);
    if (word !== " " && x + w > right && x > MARGIN) { x = MARGIN; y += line; }
    for (var j = 0; j < word.length; j++) {
      spots.push({ x: x, y: y });
      x += letter(y + line <= PH - 4 ? g : null, word[j], x, y);
    }
  });
  spots.push({ x: x, y: y });
  return spots;
}
function Page(left) {
  var c = document.createElement("canvas");
  c.width = PW; c.height = PH;
  this.g = c.getContext("2d", { willReadFrequently: true });
  this.left = left;
  this.tex = new THREE.CanvasTexture(c);
  this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
  this.tex.generateMipmaps = false;
}
Page.prototype.draw = function (str, mini, where) {
  var g = this.g;
  g.fillStyle = "#e6dcc0"; g.fillRect(0, 0, PW, PH);
  g.fillStyle = "#cdbf9d"; g.fillRect(this.left ? PW - 4 : 0, 0, 4, PH);
  g.fillStyle = "#b8a883"; g.fillRect(this.left ? PW - 1 : 0, 0, 1, PH);
  g.fillStyle = "#26303c";
  var spots = layText(g, str), at = spots[where || 0];
  if (where != null && caps) g.fillRect(at.x, at.y - 1, 3, 1);      // underlined while the lock is on
  if (where != null && capital !== caps) {      // a little roof over the place: a capital comes next
    g.fillRect(at.x, at.y - 2, 1, 1); g.fillRect(at.x + 1, at.y - 3, 1, 1); g.fillRect(at.x + 2, at.y - 2, 1, 1);
  }
  if (mini) mini.forEach(function (p) { g.fillRect(Math.round(at.x + p[0]), Math.round(at.y + p[1]), 1, 1); });
  this.tex.needsUpdate = true;
  return spots;
};

/* ---------- the book before the camera ---------- */
var left = new Page(true), right = new Page(false), caret = { x: 0, y: 0 }, spots = [], shift = [0, 0];
var book = new THREE.Group(), pen = new THREE.Group();
function slab(w, h, d, mat, x, y, z) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
(function build() {
  var pageGeo = new THREE.PlaneGeometry(PW, PH);
  var l = new THREE.Mesh(pageGeo, psxMaterial({ map: left.tex })), r = new THREE.Mesh(pageGeo, psxMaterial({ map: right.tex }));
  l.position.set(-PW / 2, 0, 0); r.position.set(PW / 2, 0, 0);
  book.add(l, r, slab(PW * 2 + 6, PH + 6, 3, psxMaterial({ color: 0x37503f }), 0, 0, -8),
    slab(PW * 2 - 2, PH - 2, 5, psxMaterial({ color: 0xd8ccac }), 0, 0, -4));
  var body = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 110, 7), psxMaterial({ color: 0x2b2f3a }));
  body.position.y = 67;
  var nib = new THREE.Mesh(new THREE.CylinderGeometry(3, 0.4, 12, 7), psxMaterial({ color: 0xb58d3c }));
  nib.position.y = 6;
  pen.add(body, nib);
  pen.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.28, -0.8, 0.5).normalize());
  book.add(pen);
  book.visible = false;
  sceneState.scene.add(book);
})();

var finger = null, held = [0, 0];
function placeBook() {
  book.visible = ui.open && runtimeState.started;
  document.getElementById("proto").hidden = !runtimeState.started;
  var W = sceneState.rt.width;
  if (W % 2) {                       // else every texel lies on the edge between two pixels
    sceneState.rt.setSize(W + 1, RT_H); sceneState.SNAP.set((W + 1) / 2, RT_H / 2);
    sceneState.finalUniforms.uRtSize.value.set(W + 1, RT_H);
  }
  if (!book.visible) return;
  var cam = sceneState.camera, t = runtimeState.elapsed;
  var px = BOOK_H / PH, d = px * RT_H / 2 / Math.tan(cam.fov * Math.PI / 360);
  var move = ui.sway === 1 ? 0 : 1;
  var x = Math.round(move * 3 * Math.sin(t * 0.9)), y = Math.round(move * 2.4 * Math.sin(t * 1.3 + 1)) - 2;
  cam.updateMatrixWorld();
  book.quaternion.copy(cam.quaternion);
  if (ui.sway === 2) book.quaternion.multiply(new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.05 + 0.03 * Math.sin(t * 1.1), 0.03 * Math.sin(t * 0.7), 0.025 * Math.sin(t * 0.9))));
  shift = [x, y];
  book.scale.setScalar(px);
  book.position.set(x * px, y * px, -d).applyMatrix4(cam.matrixWorld);
  var want = finger ? [(finger[0] / innerWidth - 0.5) * 16, (finger[1] / innerHeight - 0.5) * 12] : [2, -3];
  held[0] += (want[0] - held[0]) * 0.5; held[1] += (want[1] - held[1]) * 0.5;
  pen.position.set(caret.x + 2 + held[0], PH / 2 - caret.y - 6 - held[1], finger ? 1 : 5);
}
var render = sceneState.renderer.render;
sceneState.renderer.render = function (scene, camera) {
  if (camera === sceneState.camera) placeBook();
  return render.call(sceneState.renderer, scene, camera);
};
// The shadow pass comes first in a frame, so the book has to be placed before that too.
var shadowUpdate = sceneState.shadowCam.updateProjectionMatrix;
sceneState.shadowCam.updateProjectionMatrix = function () { placeBook(); return shadowUpdate.call(sceneState.shadowCam); };

/* ---------- the drawing ---------- */
var root = document.createElement("div");
root.id = "proto"; root.hidden = true;
root.innerHTML = '<canvas></canvas><div class="col l"></div><div class="col r"><div id="pSay" aria-live="polite"></div><div id="pInfo"></div></div>';
document.body.appendChild(root);
var css = document.createElement("style");
css.textContent = "#proto{position:fixed;inset:0;z-index:30;touch-action:none;user-select:none;-webkit-user-select:none;font:14px/1.35 system-ui,sans-serif;color:#fff}" +
  "#proto[hidden]{display:none}#proto.shut{pointer-events:none}#proto canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none}" +
  "#proto .col{position:absolute;top:calc(8px + env(safe-area-inset-top));display:flex;flex-direction:column;gap:6px;width:112px;pointer-events:none}" +
  "#proto .l{left:calc(8px + env(safe-area-inset-left))}#proto .r{right:calc(8px + env(safe-area-inset-right));text-align:right}" +
  "#proto button{pointer-events:auto;min-height:40px;border:0;border-radius:4px;background:#1c2628d9;color:#fff;font:inherit;padding:4px 8px;text-align:left}" +
  "#pSay{font-size:26px;font-weight:600;text-shadow:0 1px 3px #000}#pInfo{font-size:13px;text-shadow:0 1px 2px #000;white-space:pre-line}" +
  "body.reading #joystick,body.reading #joystickZone{display:none!important}";
document.head.appendChild(css);
var trail = root.querySelector("canvas"), tg = trail.getContext("2d");
var strokes = [], current = null, timer = 0, startAt = 0, faded = 0;

function drawTrail() {
  var h = 240, w = Math.round(h * innerWidth / innerHeight);
  if (trail.width !== w) { trail.width = w; trail.height = h; }
  tg.clearRect(0, 0, w, h);
  var all = current ? strokes.concat([current]) : strokes;
  tg.fillStyle = "#1f3a6b";
  all.forEach(function (s) {
    s.forEach(function (p, i) {
      var q = s[i - 1] || p, n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) * h / innerHeight));
      for (var k = 0; k <= n; k++) {
        tg.fillRect(Math.round((q[0] + (p[0] - q[0]) * k / n) * w / innerWidth) - 1,
          Math.round((q[1] + (p[1] - q[1]) * k / n) * h / innerHeight) - 1, 2, 2);
      }
    });
  });
}
function miniature() {
  var all = current ? strokes.concat([current]) : strokes, out = [];
  if (!all.length) return null;
  var b = boxOf(all), k = 7 * (ui.size + 1) / Math.max(b.w, b.h, innerHeight * 0.3);
  all.forEach(function (s) { s.forEach(function (p) { out.push([(p[0] - b.x0) * k, (p[1] - b.y0) * k]); }); });
  return out;
}
function redraw() {
  left.draw(SAMPLE);
  spots = right.draw(text, miniature(), at);
  caret = spots[at];
  }
function say(big, info) {
  document.getElementById("pSay").textContent = big;
  document.getElementById("pInfo").textContent = info || "";
}
function put(str, instead) {      // at the pen, in place of the last `instead` signs
  text = text.slice(0, at - (instead || 0)) + str + text.slice(at);
  at += str.length - (instead || 0);
}
function type(ch) {
  var before = text.slice(0, at);
  if (/[a-z]/.test(ch) && /[A-Za-z],$/.test(before)) put("'", 1);
  put(capital !== caps ? ch.toUpperCase() : ch);
  capital = false;
}

/* The pen moved through the text: a tap to jump, or two fingers dragged. */
function jumpTo(p) {
  var W = sceneState.rt.width;
  var x = (p[0] / innerWidth - 0.5) * W - shift[0], y = (p[1] / innerHeight - 0.5) * RT_H + shift[1] + PH / 2;
  if (x < 0 || x > PW || y < 0 || y > PH) return;
  at = nearest(x, y - 4);
  redraw();
}
function nearest(x, y) {
  var best = 0, d = Infinity;
  spots.forEach(function (s, i) {
    var e = Math.abs(s.y - y) * 100 + Math.abs(s.x - x);
    if (e < d) { d = e; best = i; }
  });
  return best;
}
/* Two fingers: dragged along they move the pen, tapped twice they lock capitals,
   pinched or spread they push the book off or pull it in. Whichever comes first, it stays that. */
var touches = {}, pair = null, slide = null, lastPairTap = 0;
function pairNow() {
  var a = touches[pair.a], b = touches[pair.b];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, apart: Math.hypot(a[0] - b[0], a[1] - b[1]) };
}
function beginPair(id) {
  var other = Object.keys(touches).filter(function (k) { return k !== String(id); })[0];
  current = null; finger = null;
  finish();                              // a letter already drawn is typed, not lost
  pair = { a: other, b: String(id), t: performance.now(), mode: null };
  pair.from = pairNow();
  drawTrail(); redraw();
}
function movePair() {
  var n = pairNow(), f = pair.from, moved = Math.hypot(n.x - f.x, n.y - f.y), wider = n.apart - f.apart;
  if (!pair.mode) {
    if (moved > 14 && moved > Math.abs(wider) * 0.7) {
      pair.mode = "slide"; slide = { x: f.x, y: f.y };
      say("\u2194", "moving the pen");
    } else if (Math.abs(wider) > 45) pair.mode = wider > 0 ? "spread" : "pinch";
  }
  if (pair.mode === "slide") slideTo(n.x, n.y);
}
function endPair() {
  var mode = pair.mode, now = performance.now(), quick = now - pair.t < 300;
  pair = null; slide = null;
  if (mode === "slide") say("");
  else if (mode === "spread") say("Spread", "in the game: into the pocket");
  else if (mode === "pinch") say("Pinch", "in the game: shuts the book");
  else if (quick && now - lastPairTap < 450) {
    caps = !caps; capital = false; lastPairTap = 0;
    say(caps ? "\u21ea" : "abc", caps ? "capitals locked" : "capitals off");
    redraw();
  } else if (quick) lastPairTap = now;
}
function slideTo(x, y) {
  var across = 13, down = 30, was = at;
  while (Math.abs(x - slide.x) >= across) {
    var s = Math.sign(x - slide.x);
    at = Math.max(0, Math.min(text.length, at + s)); slide.x += s * across;
  }
  while (Math.abs(y - slide.y) >= down) {
    var v = Math.sign(y - slide.y);
    at = nearest(spots[at].x, spots[at].y + v * [10, 19][ui.size]); slide.y += v * down;
  }
  if (at !== was) redraw();
}
function cost(r) { return r.list.length ? r.list[0][1] : r.ch ? 0 : 9; }
function finish() {
  clearTimeout(timer); timer = 0;
  if (!strokes.length) return;
  var done = strokes; strokes = [];
  var way = done.length === 1 && loneLine(done[0], innerHeight);      // nothing was added to it, so it is no T or E
  if (way) { obey(way, done[0]); return; }
  var prev = ui.practice ? before[results.length] : text[at - 1] || " ", then = null, last = done[done.length - 1];
  var t0 = performance.now(), r = recognise(done, innerHeight, prev), ms = performance.now() - t0;
  var info = r.why + (r.list.length ? "\n" + r.list.map(function (l) { return l[0] + " " + l[1].toFixed(2); }).join("  ") : "") +
    "\nheight " + Math.round(r.size * 100) + "%, " + ms.toFixed(0) + " ms";
  // A swipe right after a letter is taken for its last line, unless the letter is clearly better without.
  if (done.length > 1 && (way = sideways(last, innerHeight))) {
    var rest = done.slice(0, -1), b = boxOf(rest), alone = recognise(rest, innerHeight, prev);
    var l = boxOf([last]), mid = (b.x0 + b.x1) / 2, y = (l.y0 + l.y1) / 2;
    // Across an upright, above its middle and no wider than that is tall: a T, not an I and a space.
    var crossed = alone.ch === "i" && b.w < b.h * 0.3 && l.x0 < mid && l.x1 > mid && y < b.y0 + b.h * 0.5 && l.w < b.h * 1.2;
    if (!crossed && alone.ch && l.w > 0.8 * Math.max(b.w, b.h) && cost(alone) + 0.05 < cost(r)) { r = alone; done = rest; then = way; }
  }
  if (ui.practice) { answer(r, done, info); if (then && ui.practice) obey(then, last); return; }
  if (r.ch) type(r.ch);
  say(r.ch || "?", info);
  if (then) { obey(then, last); return; }
  drawTrail(); redraw();
}
function cancel() { clearTimeout(timer); strokes = []; current = null; finger = null; drawTrail(); redraw(); }

root.addEventListener("pointerdown", function (e) {
  if (!ui.open || e.target.tagName === "BUTTON") return;
  e.preventDefault();
  touches[e.pointerId] = [e.clientX, e.clientY];
  try { root.setPointerCapture(e.pointerId); } catch (err) { /* gone already */ }
  var down = Object.keys(touches).length;
  if (down === 2 && !pair && !ui.practice) beginPair(e.pointerId);
  if (down > 1) { if (ui.practice) cancel(); return; }      // two fingers are never a letter
  var p = [e.clientX, e.clientY];
  if (strokes.length) {
    var b = boxOf(strokes), gap = Math.max(p[0] - b.x1, b.x0 - p[0]);
    if (gap > Math.max(innerHeight * 0.23, b.h)) finish();
  }
  clearTimeout(timer);
  current = [p]; current.id = e.pointerId; startAt = performance.now(); finger = p;
});
root.addEventListener("pointermove", function (e) {
  if (touches[e.pointerId]) touches[e.pointerId] = [e.clientX, e.clientY];
  if (pair) { movePair(); return; }
  if (!current || e.pointerId !== current.id) return;
  (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function (c) {
    var l = current[current.length - 1];
    if (Math.hypot(c.clientX - l[0], c.clientY - l[1]) >= 1.5) current.push([c.clientX, c.clientY]);
  });
  finger = [e.clientX, e.clientY];
  drawTrail(); redraw();
});
function obey(cmd, s) {
  if (ui.practice) { answer({ ch: { back: "backspace", space: "space", enter: "new line", capital: "capital (swipe up)" }[cmd] }, [s], ""); return; }
  if (cmd === "back") { if (at) put("", 1); capital = false; }
  else if (cmd === "capital") capital = !capital;
  else if (cmd === "enter") put("\n");
  else if (/[A-Za-z0-9'] $/.test(text.slice(0, at))) put(". ", 1);
  else put(" ");
  say({ back: "\u2190", space: "space", enter: "\u21b5", capital: capital !== caps ? "\u21e7" : "no capital" }[cmd]);
  drawTrail(); redraw();
}
function up(e) {
  delete touches[e.pointerId];
  if (pair && (String(e.pointerId) === pair.a || String(e.pointerId) === pair.b)) { endPair(); return; }
  if (!current || e.pointerId !== current.id) return;
  if (e.type === "pointercancel") return cancel();
  var s = current; current = null; finger = null;
  var box = boxOf([s]);
  if (!strokes.length && Math.max(box.w, box.h) < 8) {
    drawTrail();
    if (ui.practice) redraw(); else jumpTo(s[0]);
    return;
  }
  if (s.length === 1) s.push([s[0][0] + 1, s[0][1] + 1]);
  var size = Math.max(box.w, box.h), before = strokes.length ? boxOf(strokes) : null;
  var cmd = command(s, performance.now() - startAt, innerWidth, innerHeight);
  if (before) {      // right after a letter: only a swipe much larger than it is not part of it
    if (!cmd && size > innerWidth * 0.17) cmd = sideways(s, innerHeight);
    if (size < 1.5 * Math.max(before.w, before.h)) cmd = null;
    if (cmd) finish();
  }
  if (cmd) { obey(cmd, s); return; }
  strokes.push(s);
  timer = setTimeout(finish, strokes.length === 1 && loneLine(s, innerHeight) ? 300 : WAITS[ui.wait]);
  drawTrail(); redraw();
}
root.addEventListener("pointerup", up);
root.addEventListener("pointercancel", up);
document.addEventListener("visibilitychange", function () { touches = {}; pair = slide = null; cancel(); });

/* ---------- practice: says what to write, and keeps every drawing ---------- */
var HINT = { "0": "zero, dash through it", "1": "one, with its tip", ",": "a small tick" };
// Letters come as words, so that the one before counts as it does in writing.
var SENTENCE = "pack my box with five dozen liquor jugs", before = [];
var results = [], nextUp = 0;
function ask() {
  if (!ui.practice.length) { stop(); return; }
  var c = ui.practice[0], kind = /^[a-z]$/.test(c) ? "capital form" : "";
  document.getElementById("pSay").textContent = "Write " + (c.length === 1 ? c.toUpperCase() : c);
  document.getElementById("pInfo").textContent = [HINT[c] || kind, ui.practice.length + " to go"].filter(Boolean).join("\n") +
    (results.length ? "\n\nLast: " + results[results.length - 1].want + " read as " + (results[results.length - 1].got || "nothing") : "");
}
function answer(r, drawn) {
  results.push({ want: ui.practice.shift(), got: r.ch, h: innerHeight,
    s: drawn.map(function (s) {
      var step = Math.max(1, Math.floor(s.length / 20));
      return s.filter(function (p, i) { return i % step === 0 || i === s.length - 1; }).map(function (p) { return p.map(Math.round); });
    }) });
  var want = results[results.length - 1].want;
  if (/^[a-z0-9]$/.test(want) && boxOf(drawn).h > innerHeight * 0.1) learn(want, drawn);      // better from here on
  drawTrail(); redraw(); ask();
}
function stop() {
  ui.practice = null;
  var good = results.filter(function (r) { return r.want === r.got; }).length;
  var bad = results.filter(function (r) { return r.want !== r.got; }).map(function (r) { return r.want + "\u2192" + (r.got || "none"); });
  say(good + " of " + results.length, "right\n" + (bad.length ? "\nWrong: " + bad.join(", ") : "") + "\n\nPlease tap Copy results");
  buttons();
}
function copy() {
  var out = JSON.stringify({ v: 3, w: innerWidth, results: results });
  function byHand() {
    var a = document.createElement("textarea");
    a.value = out; document.body.appendChild(a); a.select();
    var ok = document.execCommand("copy"); a.remove();
    say(ok ? "Copied" : "Not copied", ok ? "Paste it in the chat" : "The browser refused");
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(out).then(function () { say("Copied", "Paste it in the chat"); }, byHand);
  } else byHand();
}

/* ---------- buttons ---------- */
function buttons() {
  var col = root.querySelector(".l");
  col.textContent = "";
  function add(label, act) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.addEventListener("click", function () { cancel(); act(); buttons(); redraw(); });
    col.appendChild(b);
  }
  document.body.classList.toggle("reading", ui.open);
  root.classList.toggle("shut", !ui.open);
  add(ui.open ? "Close book" : "Open book", function () { ui.open = !ui.open; say(""); });
  if (!ui.open) return;
  if (ui.practice) { add("Stop", stop); return; }
  add("Text: " + SIZES[ui.size], function () { ui.size = (ui.size + 1) % 2; });
  add("Sway: " + SWAYS[ui.sway], function () { ui.sway = (ui.sway + 1) % 3; });
  add("Wait: " + WAITS[ui.wait] / 1000 + " s", function () { ui.wait = (ui.wait + 1) % 3; });
  add("Clear page", function () { text = ""; at = 0; capital = caps = false; say(""); });
  add("Practice", function () {
    results = [];
    ui.practice = []; before = [];
    (SENTENCE + " 0123456789").split("").forEach(function (c, i, all) {
      if (c === " ") return;
      ui.practice.push(c); before.push(/[a-z]/.test(c) ? all[i - 1] || " " : null);
    });
    [",", "?", "!", "space", "backspace", "new line", "capital (swipe up)"].forEach(function (c) { ui.practice.push(c); before.push(null); });
    ask();
  });
  if (results.length) add("Copy results", copy);
}
buttons(); redraw();
window.__book = { ui: ui, finish: finish, get text() { return text; }, get at() { return at; }, results: results, redraw: redraw, buttons: buttons };
