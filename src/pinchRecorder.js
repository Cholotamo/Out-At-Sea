/**
 * @module pinchRecorder
 * For finding out on a phone why a pinch did not pay the rope out (`?pinches=1`), absent in normal play. Every time two fingers are down together it notes
 * where they went, what the game took that for, what the hands had, and what paying out itself says it did with it (`handState.overHand.notes`). A line at
 * the top says the outcome in words; MISSED marks one that should have worked. COPY and SAVE give all of it as text, with enough in it to play the
 * same touches again in a test. It only looks on, and nothing leaves the phone by itself.
 */

import { TWO_TOUCH_PINCH_PX } from "./config/interaction.js";
import { OVER_HAND } from "./config/handOverHand.js";
import { boatWorldToLocalPoint } from "./physics/boatPhysics.js";
import { holdMaxDepth, holdMinDepth } from "./interaction/holds.js";
import { handState } from "./state/hands.js";
import { inputState } from "./state/input.js";
import { player } from "./state/player.js";
import { runtimeState } from "./state/runtime.js";
import { worldState } from "./state/world.js";

var KEEP = 80, AFTER_MS = 700, TOGETHER_MS = 300, MARK_MS = 6000;
var panel = null, line = null, text = null;
var fingers = {}, count = 0, names = 0, now = null, done = [], recent = [], fps = 60, lastEnd = 0;

/* ================= What happens ================= */

function isRope(hold) { return !!hold && !!hold.prop.tuning.hauled; }
function sideName(side) { return side > 0 ? "right" : "left"; }
function ropeHolds() { return [-1, 1].filter(function (s) { return isRope(handState.hands[s]); }); }
/** One hand, short: what it holds (which piece of a rope), how far out it is > is to go, and who gave it that. */
function handNow(side) {
  var h = handState.hands[side];
  if (!h) return side > 0 ? "R-" : "L-";
  var what = isRope(h) ? "rope" + h.prop.whole.indexOf(h.prop) : h.prop.name;
  return (side > 0 ? "R:" : "L:") + what + "@" + h.depth.toFixed(2) + ">" + h.depthTarget.toFixed(2) +
    (h.taken ? h.taken.by === "haul" ? " along" : " waits" : "") + (h.led ? " in" + h.led.in.toFixed(2) : "") + (h.pushed ? " pushed" : "") + (h.offered ? " offered " + h.offered : "");
}
function handsNow() { return (handState.activeHand > 0 ? "R" : "L") + " active | " + handNow(-1) + " | " + handNow(1) + " | way " + handState.overHand.way; }

function begin(t) {
  var at = worldState.ropes.map(function (rope) {
    return rope.segments.map(function (p) {
      var q = boatWorldToLocalPoint(p.body.translation());
      return [q.x, q.y, q.z].map(function (v) { return v.toFixed(2); }).join(",");
    }).join(" ");
  }).join(" / ");
  var held = handState.hands[handState.activeHand];
  now = { no: (done.length ? done[done.length - 1].no : 0) + 1, t: t, gap: lastEnd ? (t - lastEnd) / 1000 : 0, end: 0, missed: false,
    active: handState.activeHand, rope: isRope(held), held: held ? held.prop.name : "", ropes: ropeHolds(), most: 0, seen: [], modes: [], formed: false, thrown: false,
    raw: recent.filter(function (r) { return t - r.t < 600; }), pairs: {}, closed: 0, opened: 0, pair: null, notes: [], frames: [], last: "", reading: document.body.classList.contains("reading"),
    out: held ? (held.depthTarget - holdMinDepth(held.prop)) / (holdMaxDepth(held.prop) - holdMinDepth(held.prop)) : 0,
    place: "x " + player.x.toFixed(2) + " z " + player.z.toFixed(2) + " yaw " + player.yaw.toFixed(2) + " pitch " + player.pitch.toFixed(2) +
      " sit " + (player.sit.phase || "-") + " peek " + player.peek.by.toFixed(2), rope10: at };
  handState.overHand.notes.length = 0;
}
/** Every two fingers that are down: how much nearer together they have come. */
function measure() {
  var ids = Object.keys(fingers);
  now.most = Math.max(now.most, ids.length);
  ids.forEach(function (a, i) {
    ids.slice(i + 1).forEach(function (b) {
      var d = Math.hypot(fingers[a].x - fingers[b].x, fingers[a].y - fingers[b].y), p = now.pairs[a + " " + b];
      if (!p) p = now.pairs[a + " " + b] = { from: d, least: d, most: d, fingers: [fingers[a], fingers[b]] };
      p.least = Math.min(p.least, d); p.most = Math.max(p.most, d);
      if (p.from - p.least > now.closed) { now.closed = p.from - p.least; now.pair = p; }
      if (p.most - p.from > now.opened) { now.opened = p.most - p.from; now.pair = now.pair || p; }
    });
  });
}
function lookAtGesture() {
  var two = inputState.twoTouch;
  if (!two) return;
  now.formed = true;
  if (two.mode && now.modes[now.modes.length - 1] !== two.mode) now.modes.push(two.mode);
}
function onPointer(e) {
  if (e.pointerType !== "touch" || !runtimeState.started || panel.contains(e.target)) return;
  var t = performance.now(), kind = { pointerdown: "d", pointermove: "m", pointerup: "u", pointercancel: "c" }[e.type], f = fingers[e.pointerId];
  if (kind !== "d" && !f) return;
  if (kind === "d") {
    f = fingers[e.pointerId] = { name: "abcdefghij"[names++ % 10], downT: t, stick: e.target === inputState.joystickZone };
    count++;
  }
  f.x = e.clientX; f.y = e.clientY;
  var r = { t: t, s: f.name + kind + (kind === "d" && f.stick ? "(stick)" : "") + Math.round(f.x) + "," + Math.round(f.y) };
  recent.push(r);
  while (recent.length && t - recent[0].t > MARK_MS) recent.shift();
  if (kind === "d" && count > 1) {
    if (now && now.end) finish();
    if (!now) begin(t); else now.raw.push(r);
  } else if (now) now.raw.push(r);
  if (now && !now.end && count > 1) { measure(); if (kind !== "d") lookAtGesture(); }
  if (kind === "u" || kind === "c") {
    delete fingers[e.pointerId];
    count--;
    if (now && !now.end && count < 2) { now.end = lastEnd = t; now.cancelled = kind === "c"; }
  }
}
function forgetFingers() {   // as the game does (input/touchRecovery.js)
  fingers = {}; count = 0;
  if (now && !now.end) { now.end = lastEnd = performance.now(); now.cancelled = true; }
}

/** Once per frame, after paying out. */
export function updatePinchRecorder(t, frameMs) {
  if (!panel) return;
  fps += (1000 / Math.max(1, frameMs) - fps) * 0.05;
  var notes = handState.overHand.notes;
  if (now) {
    lookAtGesture();
    notes.forEach(function (made) { var n = made.what; if (made.by === "payout" && (!now.notes.length || now.notes[now.notes.length - 1].n !== n)) now.notes.push({ t: t, n: n }); });
    [-1, 1].forEach(function (s) { var h = handState.hands[s]; if (isRope(h) && now.seen.indexOf(h) < 0) now.seen.push(h); });
    now.thrown = now.seen.some(function (h) { return !!h.thrown; });
    var s = handsNow();
    if (s !== now.last) { now.last = s; now.frames.push({ t: t, s: s, ms: frameMs }); }
    if (now.end && t - now.end > AFTER_MS) finish();
  }
  notes.length = 0;
}

/* ================= In words ================= */

var WHY = {
  across: "the rope lies across you or in a heap, so there is no side to let out",
  end: "that was the end of the rope",
  taut: "the rope is tied, and taut",
  far: "the next piece of rope is out of reach",
  busy: "your other hand is not free",
  "wrong side": "your other hand has the rope on the side that goes out",
  arriving: "too early: the free hand was still on its way",
  small: "too small a pinch with the arm already straight",
  done: "this pinch had had its push"
};
/** What came of it: `ok` true, false, or null when it was no pinch at all. */
function outcome(g) {
  function has(n) { return g.notes.some(function (x) { return x.n === n; }); }
  var px = Math.round(g.closed), stick = g.pair && g.pair.fingers.some(function (f) { return f.stick; });
  if (g.thrown) return { ok: false, say: "taken for a throw" };
  if (g.closed < 5 && g.opened < 5) return { ok: null, say: g.modes.length ? "dragged with two fingers" : "two fingers, hardly moved" };
  if (!g.formed && stick && Math.abs(g.pair.fingers[0].downT - g.pair.fingers[1].downT) > TOGETHER_MS) return { ok: null, say: "walking and looking, no pinch" };
  if (g.opened > g.closed) return { ok: null, say: "a spread, " + Math.round(g.opened) + " px" };
  if (!g.formed) return { ok: false, say: stick ? "one finger came down on the joystick" : g.reading ? "you were reading" : g.most > 2 ? "a third finger was down" : "the game did not take these two fingers together" };
  if (g.modes.indexOf("pinch") < 0) return { ok: false, say: g.modes.length ? "taken for dragging with two fingers, not for a pinch" : "the fingers came only " + px + " px together; it takes " + TWO_TOUCH_PINCH_PX };
  if (!g.rope) return { ok: false, say: "it went to your " + sideName(g.active) + " hand, which " + (g.held ? "holds " + g.held : "is empty") + (g.ropes.length ? "; the rope is in the other" : "; no rope in hand") };
  var left = ropeHolds().length ? "" : "; then the rope slipped from your hands", blocked = ["across", "end", "taut", "far", "busy"].filter(has)[0];
  if (has("goes") || has("changes")) {
    var h = handState.hands[handState.activeHand], out = isRope(h) ? Math.round(100 * (h.depthTarget - holdMinDepth(h.prop)) / (holdMaxDepth(h.prop) - holdMinDepth(h.prop))) : 0;
    return { ok: !left, say: (has("changes") ? "the next hand pushed" : "pushed") + (out > 99 ? ", arm straight" : ", to " + out + "% out, " + px + " px") + (has("changes") ? "" : ", from " + Math.round(100 * g.out) + "%") +
      (has("takes") ? ", free hand took hold" : blocked ? "; no next hand: " + WHY[blocked] : "") + left };
  }
  if (has("takes")) return { ok: true, say: "the arm was straight already: the free hand took hold, the next pinch pushes" + left };
  var why = blocked || ["arriving", "wrong side", "small", "done"].filter(has)[0];
  return { ok: false, say: (why ? WHY[why] : "the rope did not answer, no reason given") + left };
}
function finish() {
  var g = now, o = outcome(g);
  now = null;
  g.ok = o.ok; g.say = o.say;
  done.push(g);
  if (done.length > KEEP) done.shift();
  if (g.ok !== null) show(g);
}
function show(g) {
  line.textContent = "#" + g.no + (g.ok ? " YES " : " NO ") + g.say + (g.missed ? " [MISSED]" : "");
  line.className = g.ok ? "yes" : "no";
}
function report() {
  function at(t, from) { var d = Math.round(t - from); return (d < 0 ? "" : "+") + d; }
  var version = document.getElementById("version");
  var head = ["PINCHES " + (version ? version.textContent : "") + "  screen " + window.innerWidth + "x" + window.innerHeight + " @" + window.devicePixelRatio + "  " + Math.round(fps) + " fps",
    "counted " + done.filter(function (g) { return g.ok === true; }).length + ", not " + done.filter(function (g) { return g.ok === false; }).length +
    ", marked missed " + done.filter(function (g) { return g.missed; }).length + ". Times in ms from the second finger. Free hand arrives after " + OVER_HAND.reach * 1000 + "."];
  return head.concat(done.map(function (g) {
    var p = g.pair, out = ["", "#" + g.no + (g.missed ? " [MISSED]" : "") + (g.ok === null ? " - " : g.ok ? " YES " : " NO ") + g.say];
    if (g.mark) return out.concat("raw " + g.raw.map(function (r) { return at(r.t, g.t) + r.s; }).join(" ")).join("\n");
    return out.concat(
      "  " + (g.t / 1000).toFixed(1) + " s, " + g.gap.toFixed(2) + " s after the last; lasted " + Math.round(g.end - g.t) + (g.cancelled ? " CANCELLED" : "") + "; fingers " + g.most +
        ", closed " + Math.round(g.closed) + ", opened " + Math.round(g.opened) + " px" + (p ? ", from " + Math.round(p.from) + ", landed " + Math.round(Math.abs(p.fingers[0].downT - p.fingers[1].downT)) + " apart" : "") + "; taken for " + (g.modes.join(">") || "nothing"),
      "  " + g.place, "  rope " + g.rope10,
      "  paying out: " + (g.notes.map(function (n) { return at(n.t, g.t) + " " + n.n; }).join(", ") || "never asked"),
      "  hands: " + thin(g.frames).map(function (f) { return at(f.t, g.t) + " " + f.s; }).join("\n         "),
      "  raw " + g.raw.map(function (r) { return at(r.t, g.t) + r.s; }).join(" ")).join("\n");
  })).join("\n");
}
/** Not every frame of a hand on its way: the first, the last, and one in six. */
function thin(frames) { return frames.filter(function (f, i) { return i % 6 === 0 || i === frames.length - 1; }); }

/* ================= The panel ================= */

function missed() {
  if (now && now.end) finish();
  var t = performance.now(), last = done.filter(function (g) { return g.ok !== null; }).pop();
  if (!last || t - last.end > MARK_MS) {   // it never even saw one
    last = { no: (done.length ? done[done.length - 1].no : 0) + 1, t: t, end: t, mark: true, ok: false, say: "no pinch seen in the last " + MARK_MS / 1000 + " s", raw: recent.slice() };
    done.push(last);
  }
  last.missed = true;
  show(last);
}
function fill() { if (now && now.end) finish(); text.value = report(); return text.value; }
function copy() {
  var all = fill();
  function byHand() { text.hidden = false; text.focus(); text.select(); line.textContent = document.execCommand("copy") ? "Copied. Paste it in the chat." : "Hold on the text below to copy it"; }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(all).then(function () { line.textContent = "Copied. Paste it in the chat."; }, byHand); else byHand();
}
function save() {
  var file = new File([fill()], "pinches.txt", { type: "text/plain" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () {}); return; }
  var a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
}
export function initPinchRecorder() {
  if (!/[?&]pinches=1/.test(window.location.search)) return;
  panel = document.createElement("div");
  panel.id = "pinchRecorder";
  line = document.createElement("p");
  line.textContent = "Recording pinches";
  panel.appendChild(line);
  [["MISSED", missed], ["COPY", copy], ["SAVE", save]].forEach(function (b) {
    var el = document.createElement("button");
    el.type = "button"; el.textContent = b[0];
    el.addEventListener("click", b[1]);
    panel.appendChild(el);
  });
  text = document.createElement("textarea");
  text.readOnly = true; text.hidden = true;
  text.addEventListener("blur", function () { text.hidden = true; });
  panel.appendChild(text);
  document.body.appendChild(panel);
  handState.overHand.notes = [];
  // Before the game itself hears of them, so that what it made of a gesture can still be seen as the fingers lift.
  ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (type) { window.addEventListener(type, onPointer, true); });
  window.addEventListener("blur", forgetFingers);
  document.addEventListener("visibilitychange", function () { if (document.hidden) forgetFingers(); });
}
