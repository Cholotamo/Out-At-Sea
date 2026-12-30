/**
 * @module audio/dragBed
 * Turns a material's recorded scrapes into one steady drag bed (see
 * CONTEXT.md). A scrape is a single stroke that swells and dies away, so
 * looping one directly pulses once per loop. Instead each scrape is cut down
 * to its audible stroke and levelled, then short overlapping grains drawn from
 * all of them are laid around a circular buffer, which therefore has no seam.
 * The random sequence is seeded, so every player hears the same bed.
 */

import {
  DRAG_BED_ACTIVE_FLOOR_DB,
  DRAG_BED_GRAIN_SEC,
  DRAG_BED_LEVEL_WINDOW_SEC,
  DRAG_BED_MAX_BOOST,
  DRAG_BED_OVERLAP,
  DRAG_BED_SEC,
  DRAG_BED_SEED
} from "../config/audio.js";

function seededRandom(seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rms(data, from, to) {
  var sum = 0;
  for (var i = from; i < to; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

// Sliding RMS level, centred on each sample and shortened at the ends.
function levelEnvelope(data, windowLen) {
  var n = data.length;
  var half = Math.max(1, windowLen >> 1);
  var acc = new Float64Array(n + 1);
  for (var i = 0; i < n; i++) acc[i + 1] = acc[i] + data[i] * data[i];
  var env = new Float32Array(n);
  for (var j = 0; j < n; j++) {
    var a = Math.max(0, j - half);
    var b = Math.min(n, j + half);
    env[j] = Math.sqrt((acc[b] - acc[a]) / (b - a));
  }
  return env;
}

// The audible stroke only: silence before and after it dropped, swell removed.
function levelledStroke(data, sampleRate) {
  var block = Math.max(1, Math.round(0.02 * sampleRate));
  var blocks = Math.floor(data.length / block);
  var levels = [];
  var peak = 0;
  for (var i = 0; i < blocks; i++) {
    levels[i] = rms(data, i * block, (i + 1) * block);
    if (levels[i] > peak) peak = levels[i];
  }
  if (!(peak > 0)) return null;
  var floor = peak * Math.pow(10, DRAG_BED_ACTIVE_FLOOR_DB / 20);
  var first = 0;
  var last = blocks - 1;
  while (levels[first] < floor) first++;
  while (levels[last] < floor) last--;

  var stroke = data.slice(first * block, (last + 1) * block);
  var env = levelEnvelope(stroke, Math.round(DRAG_BED_LEVEL_WINDOW_SEC * sampleRate));
  var loudest = 0;
  for (var j = 0; j < env.length; j++) if (env[j] > loudest) loudest = env[j];
  for (var k = 0; k < stroke.length; k++) {
    stroke[k] *= Math.min(1 / Math.max(env[k], 1e-9), DRAG_BED_MAX_BOOST / loudest);
  }
  return stroke;
}

/**
 * The strokes in one recording of many, the pauses between them cut out, as scrapes for `buildDragBed`.
 * `floorDb`: below the loudest, what counts as a pause; `least`: shorter ones, in seconds, are left out.
 */
export function cutScrapes(ctx, recording, floorDb, least) {
  var rate = recording.sampleRate, data = recording.getChannelData(0), block = Math.round(0.01 * rate), levels = [], cuts = [], from = -1;
  for (var i = 0; (i + 1) * block <= data.length; i++) levels.push(rms(data, i * block, (i + 1) * block));
  var floor = levels.reduce(function (a, b) { return Math.max(a, b); }, 0) * Math.pow(10, floorDb / 20);
  for (var j = 0; j <= levels.length; j++) {
    var on = j < levels.length && levels[j] >= floor;
    if (on && from < 0) from = j;
    if (on || from < 0) continue;
    if ((j - from) * block >= least * rate) {
      var part = ctx.createBuffer(1, (j - from) * block, rate);
      part.getChannelData(0).set(data.subarray(from * block, j * block));
      cuts.push(part);
    }
    from = -1;
  }
  return cuts;
}

/**
 * @param {BaseAudioContext} ctx
 * @param {AudioBuffer[]} scrapes decoded scrapes of one material (mono)
 * @param {number} targetRms overall level of the finished bed
 * @param {number} [grainSec] shorter grains than usual, for short scrapes
 * @returns {AudioBuffer|null} seamless buffer for a looping source node
 */
export function buildDragBed(ctx, scrapes, targetRms, grainSec) {
  var sampleRate = scrapes[0].sampleRate;
  var strokes = [];
  for (var i = 0; i < scrapes.length; i++) {
    var stroke = levelledStroke(scrapes[i].getChannelData(0), sampleRate);
    if (stroke) strokes.push(stroke);
  }
  if (!strokes.length) return null;

  var hop = Math.round((grainSec || DRAG_BED_GRAIN_SEC) * sampleRate / DRAG_BED_OVERLAP);
  var grainLen = hop * DRAG_BED_OVERLAP;
  var length = Math.round(DRAG_BED_SEC * sampleRate / hop) * hop;
  var random = seededRandom(DRAG_BED_SEED);
  var bed = ctx.createBuffer(1, length, sampleRate);
  var out = bed.getChannelData(0);

  // Equal-power window: unrelated grains add up to a constant level.
  var fade = new Float32Array(grainLen);
  for (var w = 0; w < grainLen; w++) fade[w] = Math.sin(Math.PI * w / grainLen);

  var prev = -1;
  for (var pos = 0; pos < length; pos += hop) {
    // Never the same scrape twice running: near-identical neighbours phase.
    var idx = Math.floor(random() * strokes.length);
    if (idx === prev && strokes.length > 1) {
      idx = (idx + 1 + Math.floor(random() * (strokes.length - 1))) % strokes.length;
    }
    prev = idx;
    var src = strokes[idx];
    var from = Math.floor(random() * Math.max(0, src.length - grainLen));
    var len = Math.min(grainLen, src.length);
    for (var g = 0; g < len; g++) {
      out[(pos + g) % length] += src[from + g] * fade[g];
    }
  }

  var scale = targetRms / Math.max(1e-9, rms(out, 0, length));
  for (var s = 0; s < length; s++) out[s] *= scale;
  return bed;
}
