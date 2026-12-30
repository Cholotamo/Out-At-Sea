/**
 * @module audio/engine
 * Reusable Web Audio foundation for Out-At-Sea: offline-safe asset decoding
 * (inlined base64 data URIs with zero fetch() calls, plus HTTP fallback for
 * Vite dev), master bus graph (warmth lowpass, safety limiter, fade/mute/
 * background gains, pre-wired future slice buses), equal-power crossfade
 * looping for MP3 beds, lifecycle unlock/suspend recovery, and future-slice
 * helpers (non-repeating variant picker, one-shot player, boat-local pan).
 */

import {
  AUDIO_BG_RAMP_SEC,
  AUDIO_FADE_IN_SEC,
  AUDIO_LOOP_LOOKAHEAD_SEC,
  AUDIO_LOOP_TRIM_SEC,
  AUDIO_LOOP_XFADE_SEC,
  AUDIO_MASTER_LOWPASS_HZ,
  AUDIO_MASTER_LOWPASS_Q,
  AUDIO_MUTE_RAMP_SEC,
  AUDIO_PARAM_TAU,
  OUTDOOR_FILTER_Q,
  OUTDOOR_OPEN_CUTOFF_HZ,
  audioTuning
} from "../config/audio.js";
import { audioState } from "../state/audio.js";
import { player } from "../state/player.js";

var _curvesReady = false;
var _fadeInCurve = new Float32Array(64);
var _fadeOutCurve = new Float32Array(64);
var _bgSuspendTimer = null;
var _listenersBound = false;

function ensureCrossfadeCurves() {
  if (_curvesReady) return;
  var n = _fadeInCurve.length;
  for (var i = 0; i < n; i++) {
    var t = i / (n - 1);
    _fadeInCurve[i] = Math.sin(t * Math.PI * 0.5);
    _fadeOutCurve[i] = Math.cos(t * Math.PI * 0.5);
  }
  _curvesReady = true;
}

function getAudioContextCtor() {
  return window.AudioContext || window.webkitAudioContext || null;
}

function base64DataUriToArrayBuffer(dataUri) {
  var commaIdx = dataUri.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Malformed audio data URI");
  }
  var b64 = dataUri.slice(commaIdx + 1);
  var bin = atob(b64);
  var len = bin.length;
  var bytes = new Uint8Array(len);
  for (var i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function decodeAudioBuffer(ctx, arrayBuffer) {
  return new Promise(function (resolve, reject) {
    var settled = false;
    function ok(buf) {
      if (settled) return;
      settled = true;
      resolve(buf);
    }
    function fail(err) {
      if (settled) return;
      settled = true;
      reject(err);
    }
    try {
      var res = ctx.decodeAudioData(arrayBuffer, ok, fail);
      if (res && typeof res.then === "function") {
        res.then(ok, fail);
      }
    } catch (err) {
      fail(err);
    }
  });
}

export function decodeAssetUrl(ctx, url) {
  if (!url) return Promise.reject(new Error("Empty audio URL"));
  if (url.indexOf("data:") === 0) {
    try {
      var buf = base64DataUriToArrayBuffer(url);
      return decodeAudioBuffer(ctx, buf);
    } catch (err) {
      return Promise.reject(err);
    }
  }
  return fetch(url)
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status + " loading audio");
      return res.arrayBuffer();
    })
    .then(function (buf) {
      return decodeAudioBuffer(ctx, buf);
    });
}

export function loadBuffer(key, url) {
  if (audioState.buffers[key]) {
    return Promise.resolve(audioState.buffers[key]);
  }
  var ctx = audioState.ctx;
  if (!ctx) return Promise.resolve(null);
  return decodeAssetUrl(ctx, url).then(
    function (audioBuf) {
      audioState.buffers[key] = audioBuf;
      audioState.decodedCount += 1;
      return audioBuf;
    },
    function (err) {
      audioState.decodeErrors += 1;
      if (typeof console !== "undefined" && console.warn) {
        console.warn("[audio] Failed to decode " + key + ":", err);
      }
      return null;
    }
  );
}

export function smoothParam(param, value, now, tau) {
  if (!param) return;
  try {
    param.setTargetAtTime(value, now, tau != null ? tau : AUDIO_PARAM_TAU);
  } catch (err) {}
}

export function createPannerIfSupported(ctx) {
  if (typeof ctx.createStereoPanner === "function") {
    try {
      return ctx.createStereoPanner();
    } catch (err) {}
  }
  return null;
}

function buildBusGraph(ctx) {
  var b = audioState.buses;
  if (b.masterGain) return b;

  b.visibilityGain = ctx.createGain();
  b.visibilityGain.gain.value = audioState.backgrounded ? 0 : 1;

  b.muteGain = ctx.createGain();
  b.muteGain.gain.value = audioState.muted ? 0 : 1;

  b.masterGain = ctx.createGain();
  b.masterGain.gain.value = 0;

  if (typeof ctx.createDynamicsCompressor === "function") {
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -6;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.12;
    b.masterCompressor = comp;
  } else {
    b.masterCompressor = null;
  }

  b.masterLowpass = ctx.createBiquadFilter();
  b.masterLowpass.type = "lowpass";
  b.masterLowpass.frequency.value = audioTuning.masterCutoffHz || AUDIO_MASTER_LOWPASS_HZ;
  b.masterLowpass.Q.value = AUDIO_MASTER_LOWPASS_Q;

  b.ambienceOutdoorFilter = ctx.createBiquadFilter();
  b.ambienceOutdoorFilter.type = "lowpass";
  b.ambienceOutdoorFilter.frequency.value = OUTDOOR_OPEN_CUTOFF_HZ;
  b.ambienceOutdoorFilter.Q.value = OUTDOOR_FILTER_Q;

  b.ambienceOutdoorGain = ctx.createGain();
  b.ambienceOutdoorGain.gain.value = 1;

  b.ambienceEngineGain = ctx.createGain();
  b.ambienceEngineGain.gain.value = 1;

  // Pre-wired buses for Slices 2–5 (creaks, props/water impacts, continuous drag/roll/hinge, player SFX).
  b.boatBus = ctx.createGain();
  b.boatBus.gain.value = 1;
  b.worldBus = ctx.createGain();
  b.worldBus.gain.value = 1;
  b.worldContinuousBus = ctx.createGain();
  b.worldContinuousBus.gain.value = 1;
  b.playerBus = ctx.createGain();
  b.playerBus.gain.value = 1;

  b.ambienceOutdoorFilter.connect(b.ambienceOutdoorGain);
  b.ambienceOutdoorGain.connect(b.masterLowpass);
  b.ambienceEngineGain.connect(b.masterLowpass);
  b.boatBus.connect(b.masterLowpass);
  b.worldBus.connect(b.masterLowpass);
  b.worldContinuousBus.connect(b.masterLowpass);
  b.playerBus.connect(b.masterLowpass);

  if (b.masterCompressor) {
    b.masterLowpass.connect(b.masterCompressor);
    b.masterCompressor.connect(b.masterGain);
  } else {
    b.masterLowpass.connect(b.masterGain);
  }
  b.masterGain.connect(b.muteGain);
  b.muteGain.connect(b.visibilityGain);
  b.visibilityGain.connect(ctx.destination);
  return b;
}

/**
 * Strips MP3 encoder padding from both ends and bakes an equal-power sin/cos
 * overlap from tail onto head so dynamic-rate `loop = true` voices wrap with
 * zero seam clicks or scheduler drift.
 */
export function bakeSeamlessLoopBuffer(ctx, srcBuffer, trimSec, xfadeSec) {
  if (!ctx || !srcBuffer || typeof ctx.createBuffer !== "function") return srcBuffer;
  var sr = srcBuffer.sampleRate;
  var total = srcBuffer.length;
  var channels = srcBuffer.numberOfChannels;
  var trimSamples = Math.min(Math.floor((trimSec || 0) * sr), Math.floor(total * 0.10));
  var start = trimSamples;
  var usable = total - trimSamples * 2;
  if (usable < 128) return srcBuffer;
  var xfadeSamples = Math.min(Math.floor((xfadeSec || 0) * sr), Math.floor(usable * 0.25));
  if (xfadeSamples < 16) return srcBuffer;
  var outLen = usable - xfadeSamples;
  if (outLen < 64) return srcBuffer;
  try {
    var outBuf = ctx.createBuffer(channels, outLen, sr);
    var denom = Math.max(1, xfadeSamples - 1);
    for (var ch = 0; ch < channels; ch++) {
      var src = srcBuffer.getChannelData(ch);
      var dst = outBuf.getChannelData(ch);
      for (var i = 0; i < xfadeSamples; i++) {
        var t = i / denom;
        var fadeIn = Math.sin(t * Math.PI * 0.5);
        var fadeOut = Math.cos(t * Math.PI * 0.5);
        dst[i] = src[start + outLen + i] * fadeOut + src[start + i] * fadeIn;
      }
      for (var j = xfadeSamples; j < outLen; j++) {
        dst[j] = src[start + j];
      }
    }
    return outBuf;
  } catch (err) {
    return srcBuffer;
  }
}

function safeStopAndDisconnect(voice, stopAt) {
  if (!voice) return;
  try {
    if (stopAt != null) voice.src.stop(stopAt);
    else voice.src.stop();
  } catch (err) {}
  try {
    voice.src.onended = function () {
      try { voice.src.disconnect(); } catch (err) {}
      try { voice.gain.disconnect(); } catch (err) {}
    };
  } catch (err) {}
  if (stopAt == null) {
    try { voice.src.disconnect(); } catch (err) {}
    try { voice.gain.disconnect(); } catch (err) {}
  }
}

/**
 * Equal-power overlap crossfade looper for MP3 assets with encoder padding.
 * Trims AUDIO_LOOP_TRIM_SEC from both ends and crossfades alternating voices
 * so loops never click or align.
 */
export function createCrossfadeLoop(ctx, buffer, destNode, initialOffsetFrac) {
  ensureCrossfadeCurves();
  var dur = buffer.duration;
  var trim = Math.min(AUDIO_LOOP_TRIM_SEC, dur * 0.05);
  var loopStart = trim;
  var loopEnd = Math.max(loopStart + 0.5, dur - trim);
  var usableDur = loopEnd - loopStart;
  var xfade = Math.min(AUDIO_LOOP_XFADE_SEC, usableDur * 0.25);

  var maxInitShift = Math.max(0, usableDur - xfade - 1.0);
  var initFrac = Math.max(0, Math.min(1, initialOffsetFrac || 0));
  var initOffset = loopStart + initFrac * maxInitShift;

  var activeVoice = null;
  var nextSwitchTime = 0;

  function spawnVoice(startTime, offset, fadeInDur) {
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var gain = ctx.createGain();
    if (fadeInDur > 0) {
      gain.gain.setValueAtTime(0, startTime);
      try {
        gain.gain.setValueCurveAtTime(_fadeInCurve, startTime, fadeInDur);
      } catch (err) {
        gain.gain.linearRampToValueAtTime(1, startTime + fadeInDur);
      }
    } else {
      gain.gain.setValueAtTime(1, startTime);
    }
    src.connect(gain);
    gain.connect(destNode);
    src.start(startTime, offset);
    return { src: src, gain: gain };
  }

  function startFresh(now, offset, fadeInDur) {
    var t0 = now + 0.02;
    activeVoice = spawnVoice(t0, offset, fadeInDur);
    nextSwitchTime = t0 + Math.max(0.2, (loopEnd - offset) - xfade);
  }

  startFresh(ctx.currentTime, initOffset, 0);

  return {
    tick: function (now) {
      if (!activeVoice) {
        startFresh(now, loopStart, 0.15);
        return;
      }
      // Recover cleanly after a long tab background / iOS interruption jump.
      if (now > nextSwitchTime + xfade) {
        safeStopAndDisconnect(activeVoice, null);
        activeVoice = null;
        startFresh(now, loopStart, 0.15);
        return;
      }
      if (now >= nextSwitchTime - AUDIO_LOOP_LOOKAHEAD_SEC) {
        var t0 = Math.max(now + 0.02, nextSwitchTime);
        var oldVoice = activeVoice;
        var curVal = 1;
        try { curVal = oldVoice.gain.gain.value; } catch (err) {}
        try {
          oldVoice.gain.gain.cancelScheduledValues(t0);
          oldVoice.gain.gain.setValueAtTime(curVal, t0);
          oldVoice.gain.gain.setValueCurveAtTime(_fadeOutCurve, t0, xfade);
        } catch (err) {
          try { oldVoice.gain.gain.linearRampToValueAtTime(0, t0 + xfade); } catch (err2) {}
        }
        safeStopAndDisconnect(oldVoice, t0 + xfade + 0.05);

        activeVoice = spawnVoice(t0, loopStart, xfade);
        nextSwitchTime = t0 + Math.max(0.2, usableDur - xfade);
      }
    },
    stop: function () {
      if (activeVoice) {
        safeStopAndDisconnect(activeVoice, null);
        activeVoice = null;
      }
    }
  };
}

/* ================= Reusable helpers for Slices 2–5 ================= */
export function pickVariant(groupKey, list) {
  if (!list || !list.length) return -1;
  if (list.length === 1) {
    audioState.lastVariant[groupKey] = 0;
    return 0;
  }
  var prev = audioState.lastVariant[groupKey];
  var idx = Math.floor(Math.random() * list.length);
  if (idx === prev) {
    idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  }
  audioState.lastVariant[groupKey] = idx;
  return idx;
}

export function playOneShot(buffer, bus, opts) {
  var ctx = audioState.ctx;
  if (!ctx || !buffer || !bus || !audioState.started) return null;
  opts = opts || {};
  var pitchJitter = opts.pitchJitter || 0;
  var gainJitter = opts.gainJitter || 0;
  var rate = (opts.rate != null ? opts.rate : 1) *
    (1 + (Math.random() * 2 - 1) * pitchJitter);
  var gainVal = (opts.gain != null ? opts.gain : 1) *
    (1 + (Math.random() * 2 - 1) * gainJitter);

  var now = ctx.currentTime;
  var targetGain = Math.max(0, gainVal);
  var fadeIn = opts.fadeIn > 0 ? opts.fadeIn : 0;
  var offset = opts.offset > 0
    ? Math.min(opts.offset, Math.max(0, buffer.duration - 0.05))
    : 0;

  var src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = Math.max(0.25, rate);

  var g = ctx.createGain();
  if (fadeIn > 0) {
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(targetGain, now + fadeIn);
  } else {
    g.gain.value = targetGain;
  }
  src.connect(g);

  var tail = g;
  var filter = null;
  if (opts.lowpassHz > 0 && opts.lowpassHz < 19000 &&
      typeof ctx.createBiquadFilter === "function") {
    try {
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = Math.max(80, opts.lowpassHz);
      filter.Q.value = 0.707;
      tail.connect(filter);
      tail = filter;
    } catch (err) {
      filter = null;
    }
  }

  var panner = null;
  if (opts.pan != null && Math.abs(opts.pan) > 1e-4) {
    panner = createPannerIfSupported(ctx);
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      tail.connect(panner);
      panner.connect(bus);
    } else {
      tail.connect(bus);
    }
  } else {
    tail.connect(bus);
  }

  var endedCalled = false;
  function finish() {
    if (endedCalled) return;
    endedCalled = true;
    try { src.disconnect(); } catch (err) {}
    try { g.disconnect(); } catch (err) {}
    if (filter) {
      try { filter.disconnect(); } catch (err) {}
    }
    if (panner) {
      try { panner.disconnect(); } catch (err) {}
    }
    if (typeof opts.onEnded === "function") {
      try { opts.onEnded(); } catch (err) {}
    }
  }

  src.onended = finish;
  try {
    if (opts.duration > 0) {
      // Play only part of the buffer, easing out so the cut never clicks.
      var end = now + opts.duration / src.playbackRate.value;
      g.gain.setValueAtTime(targetGain, Math.max(now + fadeIn, end - (opts.fadeOut || 0.03)));
      g.gain.linearRampToValueAtTime(0, end);
      src.start(now, offset, opts.duration);
    } else {
      src.start(now, offset);
    }
  } catch (err) {
    finish();
    return null;
  }
  return src;
}

export function computeBoatLocalPan(sourceX, sourceZ, maxPan) {
  var limit = maxPan != null ? maxPan : 0.6;
  var dx = sourceX - player.x;
  var dz = sourceZ - player.z;
  var dist = Math.hypot(dx, dz);
  if (dist < 1e-4) return 0;
  // Player right vector in boat-local coords (yaw=0 faces -Z bow).
  var rightX = Math.cos(player.yaw);
  var rightZ = -Math.sin(player.yaw);
  var sideDot = (dx * rightX + dz * rightZ) / dist;
  var pan = sideDot * limit;
  if (pan > limit) return limit;
  if (pan < -limit) return -limit;
  return pan;
}

/* ================= Lifecycle, mute & background suspend ================= */
function tryResumeContext() {
  var ctx = audioState.ctx;
  if (!ctx || audioState.backgrounded) return;
  if (ctx.state === "running") {
    audioState.unlocked = true;
    return;
  }
  if (ctx.state === "suspended" || ctx.state === "interrupted") {
    try {
      var p = ctx.resume();
      if (p && typeof p.then === "function") {
        p.then(function () {
          audioState.unlocked = ctx.state === "running";
        }, function () {});
      }
    } catch (err) {}
  }
}

function enterBackground() {
  audioState.backgrounded = true;
  var ctx = audioState.ctx;
  if (!ctx) return;
  if (audioState.buses.visibilityGain) {
    var now = ctx.currentTime;
    try {
      audioState.buses.visibilityGain.gain.cancelScheduledValues(now);
      audioState.buses.visibilityGain.gain.setTargetAtTime(0, now, AUDIO_BG_RAMP_SEC * 0.35);
    } catch (err) {}
  }
  if (_bgSuspendTimer) clearTimeout(_bgSuspendTimer);
  _bgSuspendTimer = setTimeout(function () {
    _bgSuspendTimer = null;
    if (audioState.backgrounded && audioState.ctx && audioState.ctx.state === "running") {
      try {
        var p = audioState.ctx.suspend();
        if (p && typeof p.catch === "function") p.catch(function () {});
      } catch (err) {}
    }
  }, Math.round(AUDIO_BG_RAMP_SEC * 1000) + 25);
}

function leaveBackground() {
  audioState.backgrounded = false;
  if (_bgSuspendTimer) {
    clearTimeout(_bgSuspendTimer);
    _bgSuspendTimer = null;
  }
  var ctx = audioState.ctx;
  if (!ctx || !audioState.started) return;
  tryResumeContext();
  if (audioState.buses.visibilityGain) {
    var now = ctx.currentTime;
    try {
      audioState.buses.visibilityGain.gain.cancelScheduledValues(now);
      audioState.buses.visibilityGain.gain.setTargetAtTime(1, now, AUDIO_BG_RAMP_SEC * 0.45);
    } catch (err) {}
  }
}

export function initAudio() {
  audioState.supported = !!getAudioContextCtor();
  if (_listenersBound) return;
  _listenersBound = true;

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) enterBackground();
    else leaveBackground();
  });
  window.addEventListener("pagehide", enterBackground);
  window.addEventListener("pageshow", function () {
    if (!document.hidden) leaveBackground();
  });

  // Silent recovery for iOS Safari / mobile browser autoplay interruptions.
  function gestureResume() {
    if (audioState.started && audioState.ctx && !audioState.backgrounded &&
        audioState.ctx.state !== "running") {
      tryResumeContext();
    }
  }
  window.addEventListener("pointerdown", gestureResume, { passive: true });
  window.addEventListener("keydown", gestureResume, { passive: true });
}

export function unlockAndStartAudio(onReady) {
  if (audioState.started) {
    tryResumeContext();
    return;
  }
  var Ctor = getAudioContextCtor();
  if (!Ctor) {
    audioState.supported = false;
    return;
  }
  audioState.supported = true;
  try {
    var ctx = audioState.ctx || new Ctor();
    audioState.ctx = ctx;
    audioState.started = true;
    ctx.onstatechange = function () {
      audioState.unlocked = ctx.state === "running";
    };
    buildBusGraph(ctx);
    // Call resume() synchronously inside the user gesture for iOS Safari.
    tryResumeContext();

    var now = ctx.currentTime;
    var master = audioState.buses.masterGain;
    if (master) {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(0, now);
      master.gain.linearRampToValueAtTime(audioTuning.masterGain, now + AUDIO_FADE_IN_SEC);
    }
    if (typeof onReady === "function") {
      onReady(ctx);
    }
  } catch (err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[audio] Unable to start AudioContext:", err);
    }
  }
}

export function setAudioMuted(flag) {
  audioState.muted = !!flag;
  var ctx = audioState.ctx;
  var muteGain = audioState.buses.muteGain;
  if (!ctx || !muteGain) return;
  var now = ctx.currentTime;
  try {
    muteGain.gain.cancelScheduledValues(now);
    muteGain.gain.setTargetAtTime(audioState.muted ? 0 : 1, now, AUDIO_MUTE_RAMP_SEC * 0.35);
  } catch (err) {}
}

export function toggleAudioMute() {
  setAudioMuted(!audioState.muted);
  return audioState.muted;
}
