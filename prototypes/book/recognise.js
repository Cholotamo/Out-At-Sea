/**
 * PROTOTYPE, throwaway: which letter do these strokes make?
 * A drawing and every template are fitted into the same box and laid over each
 * other; the closest wins, by place and by direction of the line. The order and
 * direction of the strokes, and drawing a line twice, make no difference.
 * Capital or small does not matter: either form gives the small letter.
 */
import { PAIRS } from "./pairs.js";

// 0 is right, 90 down, 180 left, -90 up.
function arc(cx, cy, rx, ry, from, to) {
  var n = 16, out = [];
  for (var i = 0; i <= n; i++) {
    var a = (from + (to - from) * i / n) * Math.PI / 180;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}
function ring(cx, cy, rx, ry) { return arc(cx, cy, rx, ry, 0, 360); }

var STEM = [[0, 0], [0, 1]];
var T = [
  ["A", [[.5, 0], [0, 1]], [[.5, 0], [1, 1]], [[.2, .62], [.8, .62]]],
  ["a", ring(.45, .5, .45, .5), [[.9, 0], [.9, 1]]],
  ["a", [[.08, .15]].concat(arc(.45, .25, .4, .25, -150, 0), [[.85, 1]]), arc(.45, .72, .42, .28, 0, -360)],
  ["B", STEM, [[0, 0]].concat(arc(.4, .24, .42, .24, -90, 90), [[0, .48]]), [[0, .48]].concat(arc(.45, .74, .5, .26, -90, 90), [[0, 1]])],
  ["b", STEM, ring(.32, .7, .32, .3)],
  ["c", arc(.5, .5, .5, .5, -45, -315)],
  ["c", arc(.6, .5, .6, .5, -80, -280)],
  ["D", STEM, [[0, 0]].concat(arc(.25, .5, .5, .5, -90, 90), [[0, 1]])],
  ["d", [[.64, 0], [.64, 1]], ring(.32, .7, .32, .3)],
  ["E", STEM, [[0, 0], [.65, 0]], [[0, .5], [.55, .5]], [[0, 1], [.65, 1]]],
  ["e", [[.04, .5], [1, .5]].concat(arc(.5, .5, .5, .5, 0, -315))],
  ["e", [[.1, .62], [.9, .35]].concat(arc(.5, .5, .45, .5, -20, -315))],
  ["F", STEM, [[0, 0], [.65, 0]], [[0, .48], [.55, .48]]],
  ["f", arc(.55, .2, .25, .2, -20, -180).concat([[.3, 1]]), [[0, .42], [.65, .42]]],
  ["G", arc(.5, .5, .5, .5, -45, -350).concat([[1, .55], [.55, .55]])],
  ["G", arc(.5, .5, .5, .5, -45, -320), [[.55, .55], [.95, .55], [.95, 1]]],
  ["g", ring(.32, .3, .32, .3), [[.64, 0], [.64, .75]].concat(arc(.34, .75, .3, .25, 0, 160))],
  ["H", STEM, [[.7, 0], [.7, 1]], [[0, .5], [.7, .5]]],
  ["h", STEM, [[0, .7]].concat(arc(.3, .65, .3, .22, -180, 0), [[.6, 1]])],
  ["I", [[.35, 0], [.35, 1]], [[0, 0], [.7, 0]], [[0, 1], [.7, 1]]],
  ["J", [[.6, 0], [.6, .75]].concat(arc(.3, .75, .3, .25, 0, 170))],
  ["J", [[.6, 0], [.6, .75]].concat(arc(.3, .75, .3, .25, 0, 170)), [[.25, 0], [.95, 0]]],
  ["k", STEM, [[.62, 0], [0, .55]], [[.1, .47], [.65, 1]]],
  ["k", STEM, [[.5, .35], [0, .7]], [[.12, .62], [.55, 1]]],
  ["l", [[0, 0], [0, 1], [.6, 1]]],
  ["M", [[0, 1], [0, 0], [.5, .65], [1, 0], [1, 1]]],
  ["M", [[0, 1], [.18, 0], [.5, .8], [.82, 0], [1, 1]]],
  ["m", STEM, [[0, .4]].concat(arc(.25, .32, .25, .32, -180, 0), [[.5, 1]]), [[.5, .4]].concat(arc(.75, .32, .25, .32, -180, 0), [[1, 1]])],
  ["N", [[0, 1], [0, 0], [.7, 1], [.7, 0]]],
  ["n", STEM, [[0, .4]].concat(arc(.4, .38, .4, .38, -180, 0), [[.8, 1]])],
  ["o", ring(.5, .5, .48, .5)],
  ["p", STEM, [[0, 0]].concat(arc(.3, .27, .35, .27, -90, 90), [[0, .54]])],
  ["p", STEM, ring(.32, .3, .32, .3)],
  ["Q", ring(.5, .48, .48, .48), [[.6, .65], [1, 1]]],
  ["q", ring(.32, .3, .32, .3), [[.64, 0], [.64, 1], [.95, .8]]],
  ["R", STEM, [[0, 0]].concat(arc(.3, .25, .35, .25, -90, 90), [[0, .5]]), [[.2, .5], [.68, 1]]],
  ["r", STEM, [[0, .4]].concat(arc(.35, .35, .35, .33, -180, -40))],
  ["s", arc(.4, .25, .38, .25, -30, -270).concat(arc(.4, .75, .4, .25, -90, 150))],
  ["T", [[0, 0], [.8, 0]], [[.4, 0], [.4, 1]]],
  ["t", [[.35, 0], [.35, 1]], [[0, .3], [.7, .3]]],
  ["t", [[.3, 0], [.3, .8]].concat(arc(.5, .8, .2, .2, 180, 40)), [[0, .3], [.65, .3]]],
  ["u", [[0, 0], [0, .6]].concat(arc(.4, .6, .4, .4, 180, 0), [[.8, 0]])],
  ["u", [[0, 0], [0, .6]].concat(arc(.4, .6, .4, .4, 180, 0), [[.8, 0], [.8, 1]])],
  ["v", [[0, 0], [.42, 1], [.84, 0]]],
  ["w", [[0, 0], [.25, 1], [.5, .2], [.75, 1], [1, 0]]],
  ["w", [[0, 0]].concat(arc(.25, .65, .25, .35, 180, 0), [[.5, .25]], arc(.75, .65, .25, .35, 180, 0), [[1, 0]])],
  ["x", [[0, 0], [.8, 1]], [[.8, 0], [0, 1]]],
  ["y", [[0, 0], [.4, .5]], [[.8, 0], [.4, .5], [.4, 1]]],
  ["y", [[0, 0], [.38, .58]], [[.76, 0], [.12, 1]]],
  ["y", [[0, 0], [0, .3]].concat(arc(.33, .3, .33, .27, 180, 0)), [[.66, 0], [.66, .78]].concat(arc(.36, .78, .3, .22, 0, 150))],
  ["z", [[0, 0], [.8, 0], [0, 1], [.8, 1]]],
  ["z", [[0, 0], [.8, 0], [0, 1], [.8, 1]], [[.15, .5], [.65, .5]]],
  ["0", ring(.35, .5, .35, .5), [[.02, .5], [.68, .5]]],
  ["0", ring(.35, .5, .35, .5), [[.6, .15], [.1, .85]]],
  ["1", [[0, .28], [.3, 0], [.3, 1]]],
  ["1", [[0, .28], [.3, 0], [.3, 1]], [[0, 1], [.6, 1]]],
  ["2", arc(.35, .28, .33, .28, -170, 30).concat([[0, 1], [.7, 1]])],
  ["3", arc(.3, .25, .32, .25, -150, 90).concat(arc(.3, .74, .37, .26, -90, 150))],
  ["3", [[0, 0], [.6, 0], [.25, .4]].concat(arc(.25, .7, .38, .3, -80, 150))],
  ["4", [[.5, 0], [0, .65], [.75, .65]], [[.5, 0], [.5, 1]]],
  ["4", [[.05, 0], [0, .5], [.65, .5]], [[.55, 0], [.55, 1]]],
  ["5", [[.65, 0], [.08, 0], [.04, .42]].concat(arc(.3, .68, .37, .32, -110, 140))],
  ["6", [[.55, 0], [.2, .28]].concat(arc(.33, .68, .33, .32, -165, -525))],
  ["6", arc(.6, .55, .6, .55, -80, -180).concat(arc(.33, .68, .33, .32, 180, -180))],
  ["7", [[0, 0], [.7, 0], [.2, 1]]],
  ["7", [[0, 0], [.7, 0], [.2, 1]], [[.15, .5], [.65, .5]]],
  ["8", ring(.35, .25, .3, .25), ring(.35, .75, .35, .25)],
  ["8", arc(.35, .25, .3, .25, -30, -270).concat(arc(.35, .75, .35, .25, -90, 270), arc(.35, .25, .3, .25, 90, -30))],
  ["9", ring(.32, .3, .32, .3), [[.64, .1], [.64, 1]]],
  ["9", ring(.32, .3, .32, .3), [[.64, .1], [.5, 1]]],
  ["i^", [[0, 0], [0, 1]]],
  ["j^", [[.5, 0], [.5, .75]].concat(arc(.25, .75, .25, .25, 0, 160))],
  ["!_", [[0, 0], [0, 1]]],
  ["?_", arc(.35, .3, .35, .3, -170, 60).concat([[.35, .75], [.35, 1]])],
  ["l", [[0, 0], [0, 1]]],
  ["l", [[0, 0], [0, .8]].concat(arc(.2, .8, .2, .2, 180, 40))],
  ["a", arc(.45, .5, .45, .5, -40, -330).concat([[.88, 0], [.88, 1]])],
  ["b", [[0, 0], [0, 1]].concat(arc(.32, .7, .32, .3, 180, 500))],
  ["f", STEM, [[0, 0], [.65, 0]], [[0, .35], [.5, .35]]],
  ["e", arc(.5, .25, .4, .25, -30, -270).concat(arc(.5, .75, .45, .25, -90, -330))],
  ["g", arc(.5, .5, .5, .5, -45, -360).concat([[.6, .5]])],
  ["g", arc(.32, .3, .32, .3, -40, -330).concat([[.64, 0], [.64, .75]], arc(.34, .75, .3, .25, 0, 160))],
  ["k", [[.62, 0], [0, .5], [.65, 1]], STEM],
  ["m", [[0, 1], [0, .1]].concat(arc(.25, .35, .25, .35, -180, 0), [[.5, 1]], arc(.75, .35, .25, .35, -180, 0), [[1, 1]])],
  ["n", [[0, 1], [0, .3]].concat(arc(.4, .4, .4, .4, -180, 0), [[.8, 1]])],
  ["r", [[0, 0], [0, 1], [0, .4]].concat(arc(.35, .4, .35, .36, -180, -30))],
  ["s", [[.75, .05], [.1, .25], [.7, .7], [0, .97]]],
  ["w", [[0, 0], [.25, 1], [.5, 0], [.75, 1], [1, 0]]],
  ["x", [[0, 0], [.6, 1]], [[.6, 0], [0, 1]]],
  ["-", [[0, 0], [1, 0]]]
];

var N = 40;

function pathLength(s) {
  var d = 0;
  for (var i = 1; i < s.length; i++) d += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  return d;
}
export function boxOf(strokes) {
  var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  strokes.forEach(function (s) {
    s.forEach(function (p) {
      b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]);
      b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]);
    });
  });
  b.w = b.x1 - b.x0; b.h = b.y1 - b.y0;
  return b;
}

/** Evenly spaced points in a box 1 by 1, each with the direction of its line. */
function cloud(strokes) {
  var b = boxOf(strokes), big = Math.max(b.w, b.h, 1e-6);
  var sx = Math.max(b.w, big * 0.35), sy = Math.max(b.h, big * 0.35);
  var mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  var fit = strokes.map(function (s) {
    return s.map(function (p) { return [(p[0] - mx) / sx, (p[1] - my) / sy]; });
  });
  var step = fit.reduce(function (d, s) { return d + pathLength(s); }, 0) / N, pts = [];
  fit.forEach(function (s) {
    var left = step / 2;
    for (var i = 1; i < s.length; i++) {
      var dx = s[i][0] - s[i - 1][0], dy = s[i][1] - s[i - 1][1], len = Math.hypot(dx, dy), at = left;
      if (len < 1e-9) continue;
      while (at < len) {
        pts.push([s[i - 1][0] + dx * at / len, s[i - 1][1] + dy * at / len]);
        at += step;
      }
      left = at - len;
    }
    pts.push(null);
  });
  var out = [];
  pts.forEach(function (p, i) {
    if (!p) return;
    var a = pts[i - 1] || p, c = pts[i + 1] || p, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    out.push([p[0], p[1], (c[0] - a[0]) / l, (c[1] - a[1]) / l]);
  });
  // How much of it runs in which direction, eight ways: a D is not an O.
  var ways = [0, 0, 0, 0, 0, 0, 0, 0];
  out.forEach(function (p) {
    var a = (Math.atan2(p[3], p[2]) / Math.PI + 1) % 1 * 8, i = Math.floor(a) % 8, f = a - Math.floor(a);
    ways[i] += (1 - f) / out.length; ways[(i + 1) % 8] += f / out.length;
  });
  return { pts: out, aspect: Math.log(sx / sy), ways: ways };
}
function waysApart(a, b) {
  return a.reduce(function (d, v, i) { return d + Math.abs(v - b[i]); }, 0);
}

function oneWay(a, b) {
  var sum = 0, worst = [];
  for (var i = 0; i < a.length; i++) {
    var best = 9;
    for (var j = 0; j < b.length; j++) {
      var dx = a[i][0] - b[j][0], dy = a[i][1] - b[j][1];
      var turn = Math.max(0, 1 - Math.abs(a[i][2] * b[j][2] + a[i][3] * b[j][3]));
      var d = dx * dx + dy * dy + 0.03 * turn;
      if (d < best) best = d;
    }
    best = Math.sqrt(best);
    sum += best; worst.push(best);
  }
  worst.sort(function (x, y) { return y - x; });
  var k = Math.max(1, Math.round(a.length * 0.12)), top = 0;
  for (var n = 0; n < k; n++) top += worst[n];
  return sum / a.length + 0.5 * top / k;      // a missing stroke counts, however short
}

var TEMPLATES = T.map(function (t) {
  return { name: t[0][0].toLowerCase(), dot: t[0][1] || "", cloud: cloud(t.slice(1)) };
});

export var LIMITS = { worst: 0.55, ways: 0.05, pairs: 0.012, slant: 0.015 };

/** From practice: this player's own way of writing it, until the page is reloaded. */
export function learn(name, strokes) {
  var split = apart(strokes);
  TEMPLATES.push({ name: name, dot: split.dot, cloud: cloud(split.body) });
}

/** How unlikely a sign is after `prev`; 0 when nothing is known. */
function unlikely(name, prev) {
  if (prev == null) return 0;
  var digit = /[0-9]/.test(name), after = /[0-9]/.test(prev);
  if (digit) return after ? 2 : /[a-z]/i.test(prev) ? 8 : 4.5;
  if (after) return 6;
  var row = PAIRS[prev.toLowerCase()] || PAIRS[" "], i = name.charCodeAt(0) - 97;
  return i < 0 || i > 25 ? 3 : (row.charCodeAt(i) - 48) / 5;
}

function leaned(strokes, by) {
  return strokes.map(function (s) { return s.map(function (p) { return [p[0] + p[1] * by, p[1]]; }); });
}

/** A dot above or below the rest is what tells i, j, ! and ?. */
function apart(strokes) {
  var all = boxOf(strokes), big = Math.max(all.w, all.h), dot = "", body = strokes;
  if (strokes.length > 1) {
    var small = strokes.filter(function (s) { var b = boxOf([s]); return Math.hypot(b.w, b.h) < big * 0.22; });
    if (small.length === 1) {
      var rest = strokes.filter(function (s) { return s !== small[0]; });
      var r = boxOf(rest), d = boxOf(small), y = (d.y0 + d.y1) / 2;
      if (y < r.y0 + r.h * 0.05) { dot = "^"; body = rest; } else if (y > r.y1 - r.h * 0.03) { dot = "_"; body = rest; }
    }
  }
  return { dot: dot, body: body };
}

/**
 * @param strokes arrays of [x, y], y down
 * @param screenH what sizes are measured against
 * @param prev the sign before it in the text, if that should count
 * @returns {{ch: string|null, why: string, list: Array, size: number}}
 */
export function recognise(strokes, screenH, prev) {
  var all = boxOf(strokes), big = Math.max(all.w, all.h), size = all.h / screenH;
  if (big < screenH * 0.1) {
    return strokes.length === 1 && big > screenH * 0.02
      ? { ch: ",", why: "tick", list: [], size: size }
      : { ch: null, why: "too small", list: [], size: size };
  }
  var split = apart(strokes), dot = split.dot, body = split.body, box = boxOf(body);
  if (body.length === 1 && straight(body[0]) > 0.9) {
    if (box.w > box.h * 2) return { ch: null, why: "a bare line", list: [], size: size };
    if (dot) return { ch: dot === "^" ? "i" : "!", why: "", list: [], size: size };
  }
  var clouds = [0, -0.25, 0.25].map(function (by) { return { cloud: cloud(leaned(body, by)), extra: by ? LIMITS.slant : 0 }; });
  var byName = {};
  TEMPLATES.forEach(function (t) {
    if (t.dot !== dot) return;
    clouds.forEach(function (k) {
      var c = k.cloud;
      var cost = (oneWay(c.pts, t.cloud.pts) + oneWay(t.cloud.pts, c.pts)) / 2 + 0.07 * Math.abs(c.aspect - t.cloud.aspect) +
        LIMITS.ways * waysApart(c.ways, t.cloud.ways) + k.extra;
      if (!(byName[t.name] <= cost)) byName[t.name] = cost;
    });
  });
  var list = Object.keys(byName).filter(function (n) { return n !== "-"; })
    .map(function (n) { return [n, byName[n] + LIMITS.pairs * unlikely(n, prev)]; })
    .sort(function (a, b) { return a[1] - b[1]; });
  var out = { ch: null, why: "", list: list.slice(0, 3), size: size };
  if (!list.length || list[0][1] > LIMITS.worst) { out.why = "like nothing"; return out; }
  out.ch = list[0][0];
  return out;
}

function straight(s) {
  var a = s[0], b = s[s.length - 1];
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / (pathLength(s) || 1);
}
/** "back" or "space" for a line along, however slow, short or bowed; else null. No letter is only that. */
export function sideways(s, screenH) {
  var b = boxOf([s]), dx = s[s.length - 1][0] - s[0][0];
  return b.w > screenH * 0.11 && b.w > b.h * 2.2 && straight(s) > 0.82 ? (dx < 0 ? "back" : "space") : null;
}
/** A single stroke that is no letter for certain: "back", "space", "enter", "capital" or null. */
export function command(s, ms, screenW, screenH) {
  var a = s[0], b = s[s.length - 1], dx = b[0] - a[0], dy = b[1] - a[1];
  if (Math.abs(dx) > screenW * 0.35) { var way = sideways(s, screenH); if (way) return way; }
  if (ms < 450 && -dy > screenH * 0.32 && Math.abs(dx) < -dy * 0.3 && straight(s) > 0.92) return "capital";
  if (ms > 900 || dx > -screenH * 0.12 || dy < screenH * 0.12) return null;
  var far = 0, at = 0, len = Math.hypot(dx, dy);
  s.forEach(function (p, i) {
    var off = Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len;
    if (off > far) { far = off; at = i; }
  });
  if (at < 1 || at > s.length - 2) return null;
  var one = s.slice(0, at + 1), two = s.slice(at), c = s[at];
  var down = [c[0] - a[0], c[1] - a[1]], left = [b[0] - c[0], b[1] - c[1]];
  return straight(one) > 0.96 && straight(two) > 0.96 &&
    down[1] > 0 && Math.abs(down[0]) < down[1] * 0.4 &&
    left[0] < 0 && Math.abs(left[1]) < -left[0] * 0.4 && -left[0] > down[1] * 0.4 ? "enter" : null;
}

export { T as DRAWINGS };
