/**
 * @module audio/gulls
 * Gulls heard now and then, never seen. A call is one to four cries from one bird at a random spot
 * out over the water: it moves between the ears as you turn, and the farther it is the quieter and
 * duller. It goes through the outdoor filter, so the cabin muffles it like the harbour.
 * How often they call is the `gulls` amount in `audio/ambienceCues.js`. Turned off mid-call, the cry
 * being heard finishes and the rest are dropped. Settings are `GULL_*` in `config/audio.js`.
 */

import cry01Url from "../assets/sounds/gulls/gull_cry_01.mp3";
import cry02Url from "../assets/sounds/gulls/gull_cry_02.mp3";
import cry03Url from "../assets/sounds/gulls/gull_cry_03.mp3";
import cry04Url from "../assets/sounds/gulls/gull_cry_04.mp3";
import cry05Url from "../assets/sounds/gulls/gull_cry_05.mp3";
import soft01Url from "../assets/sounds/gulls/gull_cry_soft_01.mp3";
import soft02Url from "../assets/sounds/gulls/gull_cry_soft_02.mp3";
import {
  GULL_BACK_WAIT_SEC,
  GULL_CRY_COUNT_ODDS,
  GULL_CRY_GAP_SEC,
  GULL_DIST_M,
  GULL_FAR,
  GULL_FIRST_WAIT_SEC,
  GULL_MAX_PAN,
  GULL_NEAR,
  GULL_PITCH,
  GULL_PITCH_JITTER,
  GULL_SOFT_CHANCE,
  GULL_WAIT_SEC,
  audioTuning
} from "../config/audio.js";
import { audioState } from "../state/audio.js";
import { ambienceRate } from "./ambienceCues.js";
import {
  computeBoatLocalPan,
  createPannerIfSupported,
  loadBuffer,
  pickVariant,
  playOneShot,
  smoothParam
} from "./engine.js";

var CRIES = {
  full: [cry01Url, cry02Url, cry03Url, cry04Url, cry05Url],
  soft: [soft01Url, soft02Url]
};

// One bird calls at a time, so one set of nodes: distance filter -> panner -> gain.
var nodes = null;

function between(range) {
  return range[0] + Math.random() * (range[1] - range[0]);
}

function buildNodes(ctx) {
  nodes = { far: ctx.createBiquadFilter(), pan: createPannerIfSupported(ctx), gain: ctx.createGain() };
  nodes.far.type = "lowpass";
  nodes.gain.gain.value = 0;
  if (nodes.pan) {
    nodes.far.connect(nodes.pan);
    nodes.pan.connect(nodes.gain);
  } else {
    nodes.far.connect(nodes.gain);
  }
  nodes.gain.connect(audioState.buses.ambienceOutdoorFilter);
}

export function startGulls(ctx) {
  var g = audioState.gulls;
  if (g.decodePromise) return g.decodePromise;
  buildNodes(ctx);
  g.wait = between(GULL_FIRST_WAIT_SEC);
  var tasks = [];
  Object.keys(CRIES).forEach(function (kind) {
    CRIES[kind].forEach(function (url, i) {
      tasks.push(loadBuffer("gull_" + kind + "_" + (i + 1), url));
    });
  });
  g.decodePromise = Promise.all(tasks).then(function (bufs) {
    g.buffersReady = bufs.every(Boolean);
  });
  return g.decodePromise;
}

// A soft cry only ever follows a full one, as in the recording.
function composeCall() {
  var roll = Math.random();
  var count = 1;
  while (count < GULL_CRY_COUNT_ODDS.length && roll >= GULL_CRY_COUNT_ODDS[count - 1]) {
    roll -= GULL_CRY_COUNT_ODDS[count - 1];
    count++;
  }
  var kinds = ["full"];
  while (kinds.length < count) {
    var afterFull = kinds[kinds.length - 1] === "full";
    kinds.push(afterFull && Math.random() < GULL_SOFT_CHANCE ? "soft" : "full");
  }
  return kinds;
}

/** Begins a call now, from a new spot. False when gulls are off or the sounds are not ready. */
export function startGullCall() {
  var g = audioState.gulls;
  if (!g.buffersReady || !audioState.started || ambienceRate("gulls") <= 0) return false;
  var bearing = Math.random() * Math.PI * 2;
  var far = Math.random();
  g.x = Math.cos(bearing) * GULL_DIST_M;
  g.z = Math.sin(bearing) * GULL_DIST_M;
  g.loudness = GULL_NEAR.gain + (GULL_FAR.gain - GULL_NEAR.gain) * far;
  g.pitch = between(GULL_PITCH);
  g.queue = composeCall();
  g.nextCry = 0;
  g.counts.call += 1;
  nodes.far.frequency.value = GULL_NEAR.cutoffHz * Math.pow(GULL_FAR.cutoffHz / GULL_NEAR.cutoffHz, far);
  // Placed at once: the bird before it is silent, so there is nothing to glide from.
  place();
  if (nodes.pan) nodes.pan.pan.value = g.pan;
  nodes.gain.gain.value = g.gain;
  return true;
}

// Where and how loud the bird is to the player as they stand and face now.
function place() {
  var g = audioState.gulls;
  g.pan = computeBoatLocalPan(g.x, g.z, GULL_MAX_PAN);
  g.gain = audioTuning.gullGain * g.loudness * audioState.metrics.outdoorLevel;
}

function playCry(kind) {
  var g = audioState.gulls;
  var key = "gull_" + kind + "_" + (pickVariant("gull_" + kind, CRIES[kind]) + 1);
  var buf = audioState.buffers[key];
  playOneShot(buf, nodes.far, { rate: g.pitch, pitchJitter: GULL_PITCH_JITTER, fadeIn: 0.004 });
  g.counts[kind] += 1;
  return buf.duration / g.pitch;
}

export function updateGulls(dt) {
  var g = audioState.gulls;
  var ctx = audioState.ctx;
  // While the sound is suspended its clock stands still, and cries would pile up on one moment.
  if (!g.buffersReady || !ctx || ctx.state !== "running" || !(dt > 0)) return;

  place();
  if (nodes.pan) smoothParam(nodes.pan.pan, g.pan, ctx.currentTime);
  smoothParam(nodes.gain.gain, g.gain, ctx.currentTime);

  var rate = ambienceRate("gulls");
  if (rate <= 0) {
    g.queue.length = 0;
    g.off = true;
    return;
  }
  if (g.off) {
    g.off = false;
    g.wait = between(GULL_BACK_WAIT_SEC);
  }
  if (g.queue.length) {
    g.nextCry -= dt;
    if (g.nextCry > 0) return;
    g.nextCry = playCry(g.queue.shift()) + between(GULL_CRY_GAP_SEC);
    if (!g.queue.length) g.wait = between(GULL_WAIT_SEC);
    return;
  }
  g.wait -= dt * rate;
  if (g.wait <= 0) startGullCall();
}
