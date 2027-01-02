/**
 * @module knotRecorder
 * For finding out on a phone why a rope end does not tie (`?knots=1`), absent in normal play. While a rope is in the hand, a line at the top says what tying makes of it
 * now, from what tying itself says it did (`handState.knotting`, written in `interaction/tying.js`), and the nearest tying place is marked on the screen: the dot is where the
 * hand is aimed, and has to be in the ring. Grey: aimed elsewhere; orange: aimed there, but something is in the way; green: on its way or tied. MISSED marks
 * a moment it should have tied; COPY and SAVE give all of it as text, with where everything was. It only looks on.
 */

import { THREE } from "./lib/three.js";
import { KNOT } from "./config/knots.js";
import { boatWorldToLocalPoint } from "./physics/boatPhysics.js";
import { placePoint } from "./physics/chain.js";
import { eyePos, lookDir } from "./player/eyes.js";
import { aimedOff } from "./interaction/tying.js";
import { handAim } from "./interaction/handPlace.js";
import { holdList } from "./interaction/holds.js";
import { allInteractables } from "./world/interactables.js";
import { makeRecorderPanel } from "./recorderPanel.js";
import { handState } from "./state/hands.js";
import { physicsState } from "./state/physics.js";
import { player } from "./state/player.js";
import { runtimeState } from "./state/runtime.js";
import { sceneState } from "./state/scene.js";
import { worldState } from "./state/world.js";

var KEEP = 400, LOOK_BACK_MS = 6000, WORTH_MS = 300, SHOWN_MS = 5000, STUCK_MS = 700, SAID_MS = 100;
var panel = null, ring = null, dot = null, label = null;
/** Runs of the same thing going on: { t, end, why, place, hand, piece, side, ... }, and the marks between them. */
var rows = [], marks = 0, quietUntil = 0, said = null;

/* ================= What goes on ================= */

/** How the hand is aimed past that place, as `aimedOff` in `interaction/tying.js` counts it: `aside` (a vector), `along` and `over` (beyond reach), m; `room`, how far aside it may be. */
function aimed(hold, place) {
  var at = placePoint(place), look = lookDir(), off = handAim(hold).sub(at), along = off.dot(look), eyes = eyePos().distanceTo(at), over = Math.max(0, eyes - KNOT.aim.reach);
  var left = KNOT.aim.gone - over, deep = KNOT.aim.deep * along;
  return { at: at, aside: off.addScaledVector(look, -along), along: along, eyes: eyes, over: over, room: left > Math.abs(deep) ? Math.sqrt(left * left - deep * deep) : 0 };
}
/** The place nearest to where the hand is aimed, as tying itself has it; or `onlyAside`, whatever the distance, which is the one the player seems to mean. */
function nearest(hold, onlyAside) {
  var best = null;
  worldState.tyingPlaces.forEach(function (place) {
    var a = aimed(hold, place), off = onlyAside ? a.aside.length() + (a.eyes > 4 ? a.eyes : 0) : aimedOff(hold, a.at);
    if (!best || off < best.off) best = { place: place, off: off, a: a };
  });
  return best;
}
/** What that piece is up against. */
function touches(prop) {
  var names = [], world = physicsState.world;
  prop.colliders.forEach(function (own) {
    world.contactPairsWith(own, function (other) {
      var met = false, body = other.parent();
      world.contactPair(own, other, function (m) { met = met || m.numContacts() > 0; });
      if (!met) return;
      var it = allInteractables().filter(function (p) { return p.body && body && p.body.handle === body.handle; })[0], name = it ? it.name : "the boat";
      if (names.indexOf(name) < 0) names.push(name);
    });
  });
  return names;
}
/** What tying last said of that hold. Not every frame has a step of the physics in it, and then it says nothing new. */
function lastSaid(hold, t) {
  handState.knotting.forEach(function (n) { if (n.hold === hold) said = { n: n, t: t }; });
  return said && said.n.hold === hold && t - said.t < SAID_MS ? said.n : null;
}
/** Now, of the rope end in hand, or else of the piece in hand. Null without any. */
function now(t) {
  function fromEnd(h) { var i = h.prop.whole.indexOf(h.prop); return Math.min(i, h.prop.whole.length - 1 - i); }
  var held = holdList().filter(function (h) { return h.prop.whole && h.prop.tuning.ties; }).sort(function (a, b) { return fromEnd(a) - fromEnd(b) || (a.handSide === handState.activeHand ? -1 : 1); }), hold = held[0];
  if (!hold) return null;
  var said = lastSaid(hold, t), near = nearest(hold), place = hold.prop.tiedTo || said && said.place || near.place;
  var why = fromEnd(hold) ? "middle" : hold.prop.tiedTo ? "tied" : near.place.tied && near.off <= KNOT.aim.gone ? "full" : said ? said.why : "busy";
  if (why === "full") place = near.place;
  if (why === "off") place = nearest(hold, true).place;
  return { why: why, place: place, hold: hold, piece: hold.prop.whole.indexOf(hold.prop), fromEnd: fromEnd(hold), a: aimed(hold, place), amount: said && said.amount || 0, gap: said && said.gap != null ? said.gap : null,
    pulled: place.pulled || 0, touch: why === "comes" || why === "weak" ? touches(hold.prop) : [] };
}
function cm(m) { return Math.round(m * 100) + " cm"; }
var WHY = {
  middle: function (n) { return "only an end ties, and this is piece " + (n.fromEnd + 1) + " from the end: take the last one"; },
  tied: function (n) { return n.pulled > 0.01 ? "tied; this pull has undone " + Math.round(100 * n.pulled / KNOT.undo) + "%" : "tied"; },
  full: function () { return "there is a knot on it already"; },
  busy: function () { return "the hand is doing something else"; },
  off: function (n) {
    if (n.a.over > 0 && n.a.room < n.a.aside.length()) return "too far away, " + n.a.eyes.toFixed(2) + " m from your eyes; within " + KNOT.aim.reach + " is best" + (n.a.room ? "" : ", " + (KNOT.aim.reach + KNOT.aim.gone).toFixed(2) + " the most");
    return "aimed " + cm(n.a.aside.length()) + " past it; it takes less than " + cm(n.a.room);
  },
  picked: function () { return "you took hold, or untied it, right beside it: aim away from it once, then back"; },
  leads: function () { return "that hand is hauling, or at your hip: push it out and keep it there"; },
  taken: function () { return "that hand took this piece by itself: let go, and take it yourself"; },
  close: function () { return "the hand is right in at your body: push it out a little"; },
  weak: function (n) { return "only just aimed at it, drawn " + Math.round(100 * n.amount) + "%: aim nearer to it" + (n.touch.length ? "; the end touches " + n.touch.join(", ") : ""); },
  comes: function (n) { return "on its way, " + cm(n.gap) + " to go" + (n.stuck ? ", and no nearer" + (n.touch.length ? "; the end touches " + n.touch.join(", ") : "") : ""); }
};
function words(n) { return (n.why === "middle" || n.why === "busy" ? "" : n.place.spec.name + ": ") + WHY[n.why](n); }
function kindOf(n) { return n.why === "tied" || n.why === "comes" && !n.stuck ? "yes" : n.why === "off" || n.why === "middle" ? "" : "no"; }

/** A row goes on for as long as the same thing does. */
function keep(t, n) {
  var last = rows[rows.length - 1], aside = n.a.aside.length(), same = last && last.why === n.why && last.place === n.place.spec.name && last.hold === n.hold && t - last.end < 300;
  if (!same) {
    last = { t: t, why: n.why, place: n.place.spec.name, hold: n.hold, piece: n.piece, least: aside, room: n.a.room, gap: n.gap, nearer: t, from: n.hold.depth, amount: 0, touch: [], was: where() };
    rows.push(last);
    if (rows.length > KEEP) rows.shift();
  }
  if (aside < last.least) { last.least = aside; last.room = n.a.room; }
  if (n.gap != null && !(n.gap > last.gap - 0.01)) { last.gap = n.gap; last.nearer = t; }
  last.end = t; last.eyes = n.a.eyes; last.to = n.hold.depth; last.wants = n.hold.depthTarget; last.along = n.a.along;
  last.amount = Math.max(last.amount, n.amount);
  n.touch.forEach(function (x) { if (last.touch.indexOf(x) < 0) last.touch.push(x); });
  n.stuck = n.why === "comes" && t - last.nearer > STUCK_MS;
  last.stuck = last.stuck || n.stuck;
  last.say = words(n);
}
/** Once per frame, once everything is drawn where it is. */
export function updateKnotRecorder(t) {
  if (!panel) return;
  var n = runtimeState.started ? now(t) : null;
  handState.knotting.length = 0;
  if (n) keep(t, n);
  show(n);
  if (t < quietUntil) return;
  if (n) panel.say(words(n), kindOf(n)); else panel.say("No rope in hand");
}

/* ================= On the screen ================= */

function show(n) {
  var on = !!n && n.why !== "middle" && n.why !== "busy" && n.a.eyes < 4, cam = sceneState.camera, w = window.innerWidth, h = window.innerHeight;
  function seen(p) { var v = p.clone().project(cam); on = on && v.z < 1 && v.z > -1; return { x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h }; }
  if (on) {
    var at = seen(n.a.at), aim = seen(n.a.at.clone().add(n.a.aside)), across = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    var edge = seen(n.a.at.clone().addScaledVector(across, n.a.room)), r = Math.max(4, Math.hypot(edge.x - at.x, edge.y - at.y)), kind = kindOf(n);
    ring.style.left = dot.style.left = at.x + "px"; ring.style.top = at.y + "px"; ring.style.width = ring.style.height = 2 * r + "px";
    dot.style.left = aim.x + "px"; dot.style.top = aim.y + "px";
    ring.className = dot.className = "knotMark " + kind;
    label.textContent = n.place.spec.name;
  }
  ring.hidden = dot.hidden = !on;
}

/* ================= As text ================= */

function spot(p) { var q = boatWorldToLocalPoint(new THREE.Vector3().copy(p)); return [q.x, q.y, q.z].map(function (v) { return v.toFixed(2); }).join(","); }
function where() {
  return "x " + player.x.toFixed(2) + " z " + player.z.toFixed(2) + " yaw " + player.yaw.toFixed(2) + " pitch " + player.pitch.toFixed(2) + " sit " + (player.sit.phase || "-") + " peek " + player.peek.by.toFixed(2);
}
function everything() {
  return worldState.ropes.map(function (rope) { return "  rope " + rope.segments.map(function (p) { return spot(p.body.translation()); }).join(" "); })
    .concat(worldState.tyingPlaces.filter(function (p) { return p.prop || p.tied; }).map(function (p) { return "  " + p.spec.name + " " + spot(placePoint(p)) + (p.tied ? " tied to " + p.tied.name : ""); })).join("\n");
}
/** Of the last piece held: what lasted longest, of the last seconds, while it was aimed at a place, other than in passing; or else how near that came. */
function missed() {
  var t = performance.now(), kept = rows.filter(function (r) { return !r.mark && t - r.end < LOOK_BACK_MS; }), hold = kept.length ? kept[kept.length - 1].hold : null;
  function long(r) { return r.end - Math.max(r.t, t - LOOK_BACK_MS); }
  var last = kept.filter(function (r) { return r.hold === hold; }), there = last.filter(function (r) { return r.why !== "off" && long(r) >= WORTH_MS; });
  var most = (there.length ? there : last).slice().sort(there.length ? function (a, b) { return long(b) - long(a); } : function (a, b) { return a.least - a.room - (b.least - b.room); })[0];
  var say = !most ? "no rope in hand in the last " + LOOK_BACK_MS / 1000 + " s" : most.why === "off" ? most.place + ": never aimed there, nearest " + cm(most.least) + " past it, and " + most.eyes.toFixed(2) + " m from your eyes" : (most.why === "middle" || most.why === "busy" ? "" : most.place + ": ") + most.say.replace(most.place + ": ", "");
  rows.push({ mark: ++marks, t: t, end: t, say: say, was: where(), all: everything() });
  panel.say("MISSED " + marks + ". " + say, "no");
  quietUntil = t + SHOWN_MS;
}
function report() {
  var version = document.getElementById("version"), t0 = rows.length ? rows[0].t : 0;
  function s(t) { return ((t - t0) / 1000).toFixed(1); }
  quietUntil = performance.now() + SHOWN_MS;
  return ["KNOTS " + (version ? version.textContent : "") + "  screen " + window.innerWidth + "x" + window.innerHeight + " @" + window.devicePixelRatio, "marked missed " + marks + ". Times in s, lengths in m."].concat(rows.map(function (r) {
    if (r.mark) return "\n[MISSED " + r.mark + "] " + s(r.t) + " " + r.say + "\n  " + r.was + "\n" + r.all + "\n";
    return s(r.t) + "-" + s(r.end) + " " + r.why + (r.stuck ? " STUCK" : "") + " | " + r.place + " | piece " + r.piece + (r.hold.handSide > 0 ? " R" : " L") + " | aside " + r.least.toFixed(2) + " of " + r.room.toFixed(2) + ", along " + r.along.toFixed(2) + ", eyes " + r.eyes.toFixed(2) +
      " | hand " + r.from.toFixed(2) + ">" + r.to.toFixed(2) + " wants " + r.wants.toFixed(2) + (r.amount ? " | drawn " + r.amount.toFixed(2) : "") + (r.gap != null ? " gap " + r.gap.toFixed(3) : "") + (r.touch.length ? " touches " + r.touch.join("+") : "") + " | " + r.was;
  })).join("\n");
}

export function initKnotRecorder() {
  if (!/[?&]knots=1/.test(window.location.search)) return;
  panel = makeRecorderPanel({ id: "knotRecorder", start: "No rope in hand", file: "knots.txt", report: report, missed: missed });
  ring = document.createElement("div"); dot = document.createElement("div"); label = document.createElement("span");
  ring.id = "knotRing"; dot.id = "knotDot"; ring.hidden = dot.hidden = true;
  ring.appendChild(label);
  document.body.appendChild(ring); document.body.appendChild(dot);
  handState.knotting = [];
}
