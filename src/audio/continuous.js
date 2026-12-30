/**
 * @module audio/continuous
 * Slice 4 continuous dynamic-rate loops routed into
 * `audioState.buses.worldContinuousBus`:
 *   - `dragging_wood_01..03.mp3`  crate (and, lighter, the chair) sliding on surfaces
 *   - `dragging_metal_01..03.mp3` bucket sliding / skidding
 *   - `dragging_small_01..03.mp3` wrench (and future small/light props)
 *   - `dragging_fabric_01..03.mp3` any prop sliding on the mattress
 *   - `metal_rolling.mp3`         tipped bucket rolling on rim/base discs
 *   - `glass_rolling.mp3`         the oil bottle rolling, with soft tinks from `impacts.js`
 *   - `oil_pouring.mp3`           the oil bottle filling the lantern
 *   - `pen_writing.mp3`           the pen on the page: its strokes cut out and made a drag bed too
 *   - `door_hinge_creak.mp3`      cabin door & fore hatch hinges
 *   - `valve_wheel_loop.mp3`, `burner_loop.mp3`   the stove's wheel turning, and its fire
 *   - `tap_running_loop.mp3`, `kettle_filling_loop.mp3`, `kettle_boiling_loop.mp3`, `kettle_whistle_loop.mp3`   the tap and the kettle
 *
 * The dragging files are single scrapes, never looped directly: each material's
 * three are blended into one steady drag bed at load (`audio/dragBed.js`).
 * Roll and hinge use pre-baked seamless equal-power crossfade buffers. Either
 * way each active voice is a single `AudioBufferSourceNode` (`loop = true`)
 * whose gain and `playbackRate` track live slide/roll/swing speed.
 * Strictly avoids importing `physics/world.js`, `physics/boatPhysics.js`, or
 * `physics/jointForces.js` so the module graph stays acyclic.
 */

import dragWood01Url from "../assets/sounds/props/dragging_wood_01.mp3";
import dragWood02Url from "../assets/sounds/props/dragging_wood_02.mp3";
import dragWood03Url from "../assets/sounds/props/dragging_wood_03.mp3";
import dragMetal01Url from "../assets/sounds/props/dragging_metal_01.mp3";
import dragMetal02Url from "../assets/sounds/props/dragging_metal_02.mp3";
import dragMetal03Url from "../assets/sounds/props/dragging_metal_03.mp3";
import dragSmall01Url from "../assets/sounds/props/dragging_small_01.mp3";
import dragSmall02Url from "../assets/sounds/props/dragging_small_02.mp3";
import dragSmall03Url from "../assets/sounds/props/dragging_small_03.mp3";
import dragFabric01Url from "../assets/sounds/props/dragging_fabric_01.mp3";
import dragFabric02Url from "../assets/sounds/props/dragging_fabric_02.mp3";
import dragFabric03Url from "../assets/sounds/props/dragging_fabric_03.mp3";
import metalRollingUrl from "../assets/sounds/props/metal_rolling.mp3";
import glassRollingUrl from "../assets/sounds/props/glass_rolling.mp3";
import oilPouringUrl from "../assets/sounds/props/oil_pouring.mp3";
import penWritingUrl from "../assets/sounds/player/pen_writing.mp3";
import doorHingeCreakUrl from "../assets/sounds/door-hatch/door_hinge_creak.mp3";
import valveWheelUrl from "../assets/sounds/galley/valve_wheel_loop.mp3";
import burnerUrl from "../assets/sounds/galley/burner_loop.mp3";
import tapUrl from "../assets/sounds/galley/tap_running_loop.mp3";
import fillUrl from "../assets/sounds/galley/kettle_filling_loop.mp3";
import boilUrl from "../assets/sounds/galley/kettle_boiling_loop.mp3";
import whistleUrl from "../assets/sounds/galley/kettle_whistle_loop.mp3";

import {
  BUCKET_ROLL_RADIUS,
  BURNER_GAIN,
  BURNER_RATE_LOW,
  BOIL_GAIN,
  FILL_GAIN,
  FILL_RATE,
  KETTLE_POUR_GAIN,
  SPILL_RATE,
  TAP_GAIN,
  WHISTLE_GAIN,
  WHISTLE_RATE,
  WHISTLE_THROUGH,
  VALVE_GAIN,
  VALVE_MAX_OMEGA,
  VALVE_MIN_OMEGA,
  VALVE_RATE_MAX,
  VALVE_RATE_MIN,
  DRAG_GLASS_MUL,
  GLASS_ROLL_TICK_RAD,
  POUR_GAIN,
  WRITE_BED_RMS,
  WRITE_CUT,
  WRITE_GAIN,
  ROLL_GLASS_GAIN,
  ROLL_GLASS_RATE_MAX,
  ROLL_GLASS_RATE_MIN,
  CONT_CROSS_DOOR_OPEN_HZ,
  CONT_CROSS_DOOR_OPEN_MUL,
  CONT_CROSS_DOOR_SHUT_MUL,
  CONT_DIST_FAR_M,
  CONT_DIST_FAR_MUL,
  CONT_DIST_NEAR_M,
  CONT_GAIN_TAU,
  CONT_LOOP_TRIM_SEC,
  CONT_LOOP_XFADE_SEC,
  CONT_MAX_PAN,
  CONT_RATE_TAU,
  CONT_STOP_HOLD_SEC,
  DRAG_DRAWER_HIGHPASS_HZ,
  DRAG_DRAWER_MAX_SPEED,
  DRAG_DRAWER_MIN_SPEED,
  DRAG_DRAWER_MUL,
  DRAG_DRAWER_RATE_MUL,
  DRAG_FABRIC_BED_RMS,
  DRAG_FABRIC_GAIN,
  DRAG_FABRIC_RATE_MAX,
  DRAG_FABRIC_RATE_MIN,
  DRAG_MAX_SPEED,
  DRAG_METAL_BED_RMS,
  DRAG_METAL_GAIN,
  DRAG_METAL_RATE_MAX,
  DRAG_METAL_RATE_MIN,
  DRAG_MIN_SPEED,
  DRAG_RELEASE_TAU,
  DRAG_SMALL_BED_RMS,
  DRAG_SMALL_GAIN,
  DRAG_SMALL_RATE_MAX,
  DRAG_SMALL_RATE_MIN,
  DRAG_CHAIR_MUL,
  DRAG_CHAIR_RATE_MUL,
  DRAG_STOP_HOLD_SEC,
  DRAG_WOOD_BED_RMS,
  DRAG_WOOD_GAIN,
  DRAG_WOOD_RATE_MAX,
  DRAG_WOOD_RATE_MIN,
  HINGE_DOOR_GAIN,
  HINGE_DOOR_MAX_OMEGA,
  HINGE_DOOR_RATE_MAX,
  HINGE_DOOR_RATE_MIN,
  HINGE_HATCH_GAIN,
  HINGE_HATCH_MAX_OMEGA,
  HINGE_HATCH_RATE_MAX,
  HINGE_HATCH_RATE_MIN,
  HINGE_MIN_OMEGA,
  ROLL_MAX_SPIN,
  ROLL_METAL_GAIN,
  ROLL_METAL_RATE_MAX,
  ROLL_METAL_RATE_MIN,
  ROLL_TIN_MUL,
  ROLL_TIN_RATE_MUL,
  ROLL_MIN_SPIN,
  audioTuning
} from "../config/audio.js";
import { isInsideCabin } from "../config/cabin.js";
import { audioState } from "../state/audio.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { fullness } from "../physics/vessels.js";
import { notifyGlassRoll } from "./impacts.js";
import { buildDragBed, cutScrapes } from "./dragBed.js";
import {
  bakeSeamlessLoopBuffer,
  computeBoatLocalPan,
  createPannerIfSupported,
  loadBuffer,
  pickVariant,
  smoothParam
} from "./engine.js";

var GROUPS = {
  dragWood: {
    keys: ["cont_drag_wood_bed"],
    scrapeUrls: [dragWood01Url, dragWood02Url, dragWood03Url],
    bedRms: DRAG_WOOD_BED_RMS,
    trims: [1.0],
    releaseTau: DRAG_RELEASE_TAU,
    stopHoldSec: DRAG_STOP_HOLD_SEC
  },
  dragMetal: {
    keys: ["cont_drag_metal_bed"],
    scrapeUrls: [dragMetal01Url, dragMetal02Url, dragMetal03Url],
    bedRms: DRAG_METAL_BED_RMS,
    trims: [1.0],
    releaseTau: DRAG_RELEASE_TAU,
    stopHoldSec: DRAG_STOP_HOLD_SEC
  },
  dragSmall: {
    keys: ["cont_drag_small_bed"],
    scrapeUrls: [dragSmall01Url, dragSmall02Url, dragSmall03Url],
    bedRms: DRAG_SMALL_BED_RMS,
    trims: [1.0],
    releaseTau: DRAG_RELEASE_TAU,
    stopHoldSec: DRAG_STOP_HOLD_SEC
  },
  dragFabric: {
    keys: ["cont_drag_fabric_bed"],
    scrapeUrls: [dragFabric01Url, dragFabric02Url, dragFabric03Url],
    bedRms: DRAG_FABRIC_BED_RMS,
    trims: [1.0],
    releaseTau: DRAG_RELEASE_TAU,
    stopHoldSec: DRAG_STOP_HOLD_SEC
  },
  rollMetal: {
    keys: ["cont_roll_metal"],
    urls: [metalRollingUrl],
    trims: [1.0]
  },
  rollGlass: {
    keys: ["cont_roll_glass"],
    urls: [glassRollingUrl],
    trims: [1.0]
  },
  pour: {
    keys: ["cont_pour"],
    urls: [oilPouringUrl],
    xfade: 0.6,   // glugs, so its ends need longer to blend
    trims: [1.0]
  },
  write: {
    keys: ["cont_write"],
    scrapeUrls: [penWritingUrl],
    cut: WRITE_CUT,
    bedRms: WRITE_BED_RMS,
    trims: [1.0]
  },
  hinge: {
    keys: ["cont_door_hinge"],
    urls: [doorHingeCreakUrl],
    trims: [1.0]
  },
  valve: {
    keys: ["cont_valve"],
    urls: [valveWheelUrl],
    xfade: 0.3,
    trims: [1.0]
  },
  burner: {
    keys: ["cont_burner"],
    urls: [burnerUrl],
    xfade: 1,
    trims: [1.0]
  },
  tap: { keys: ["cont_tap"], urls: [tapUrl], xfade: 0.6, trims: [1.0] },
  fill: { keys: ["cont_fill"], urls: [fillUrl], xfade: 0.6, trims: [1.0] },
  boil: { keys: ["cont_boil"], urls: [boilUrl], xfade: 1, trims: [1.0] },
  whistle: { keys: ["cont_whistle"], urls: [whistleUrl], xfade: 0.8, trims: [1.0] }
};

function clamp01(v) {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function logLerp(a, b, t) {
  var safeA = Math.max(20, a);
  var safeB = Math.max(20, b);
  return Math.exp(Math.log(safeA) + (Math.log(safeB) - Math.log(safeA)) * t);
}

function computeContinuousSpatial(localX, localZ, isDoorThreshold, localY) {
  var dist = Math.hypot(localX - player.x, localZ - player.z);
  var distT = clamp01((dist - CONT_DIST_NEAR_M) /
    Math.max(0.01, CONT_DIST_FAR_M - CONT_DIST_NEAR_M));
  var distMul = lerp(1.0, CONT_DIST_FAR_MUL, distT);
  var pan = computeBoatLocalPan(localX, localZ, CONT_MAX_PAN);

  var playerIn = audioState.metrics.insideFactor > 0.5;
  var sourceIn = isInsideCabin(localX, localZ, localY);
  var crossDoor = !isDoorThreshold && (playerIn !== sourceIn);
  var cutoffHz = 18000;
  var muffleGain = 1.0;

  if (crossDoor) {
    var shutFactor = 1 - audioState.metrics.doorOpen;
    var shutHz = Math.min(audioTuning.cabinShutCutoffHz, CONT_CROSS_DOOR_OPEN_HZ);
    cutoffHz = logLerp(CONT_CROSS_DOOR_OPEN_HZ, shutHz, shutFactor);
    muffleGain = lerp(CONT_CROSS_DOOR_OPEN_MUL, CONT_CROSS_DOOR_SHUT_MUL, shutFactor);
  }

  return {
    pan: pan,
    distMul: distMul,
    crossDoor: crossDoor,
    cutoffHz: cutoffHz,
    muffleGain: muffleGain
  };
}

function getOrCreateVoiceRecord(voiceId) {
  var voices = audioState.continuous.voices;
  var v = voices[voiceId];
  if (!v) {
    v = {
      src: null,
      gain: null,
      filter: null,
      highpass: null,
      panner: null,
      active: false,
      silentFor: 0,
      variantIdx: -1,
      startOffset: 0,
      currentGain: 0,
      currentRate: 1,
      muffled: false,
      cutoffHz: 18000,
      pan: 0,
      distMul: 1
    };
    voices[voiceId] = v;
  }
  return v;
}

function releaseVoiceNodes(v) {
  if (v.src) {
    try { v.src.stop(); } catch (err) {}
    try { v.src.disconnect(); } catch (err) {}
    v.src = null;
  }
  if (v.gain) {
    try { v.gain.disconnect(); } catch (err) {}
    v.gain = null;
  }
  if (v.filter) {
    try { v.filter.disconnect(); } catch (err) {}
    v.filter = null;
  }
  if (v.highpass) {
    try { v.highpass.disconnect(); } catch (err) {}
    v.highpass = null;
  }
  if (v.panner) {
    try { v.panner.disconnect(); } catch (err) {}
    v.panner = null;
  }
  v.active = false;
}

export function stopAllContinuousVoices() {
  var voices = audioState.continuous.voices;
  var ids = Object.keys(voices);
  for (var i = 0; i < ids.length; i++) {
    var v = voices[ids[i]];
    releaseVoiceNodes(v);
    v.silentFor = 0;
    v.currentGain = 0;
  }
  audioState.continuous.activeCount = 0;
  audioState.continuous.activeSummary = "";
}

function loadDragBed(ctx, grp) {
  var key = grp.keys[0];
  var scrapeKeys = grp.scrapeUrls.map(function (url, i) { return key + "_scrape_" + (i + 1); });
  return Promise.all(grp.scrapeUrls.map(function (url, i) {
    return loadBuffer(scrapeKeys[i], url);
  })).then(function (scrapes) {
    // The raw scrapes are never played, so only the bed is kept.
    scrapeKeys.forEach(function (k) { delete audioState.buffers[k]; });
    if (!scrapes.every(Boolean)) return null;
    if (grp.cut) scrapes = cutScrapes(ctx, scrapes[0], grp.cut.floorDb, grp.cut.grain);
    if (!scrapes.length) return null;
    var bed = buildDragBed(ctx, scrapes, grp.bedRms, grp.cut && grp.cut.grain);
    if (bed) audioState.buffers[key] = bed;
    return bed;
  });
}

export function startContinuous(ctx) {
  if (audioState.continuousDecodePromise) return audioState.continuousDecodePromise;
  var tasks = [];
  var groupNames = Object.keys(GROUPS);
  for (var i = 0; i < groupNames.length; i++) {
    var grp = GROUPS[groupNames[i]];
    if (grp.scrapeUrls) {
      tasks.push(loadDragBed(ctx, grp));
      continue;
    }
    for (var j = 0; j < grp.keys.length; j++) {
      (function (key, url, xfade) {
        tasks.push(
          loadBuffer(key, url).then(function (rawBuf) {
            if (!rawBuf) return null;
            var baked = bakeSeamlessLoopBuffer(
              ctx, rawBuf, CONT_LOOP_TRIM_SEC, xfade || CONT_LOOP_XFADE_SEC
            );
            audioState.buffers[key] = baked;
            return baked;
          })
        );
      })(grp.keys[j], grp.urls[j], grp.xfade);
    }
  }
  audioState.continuousDecodePromise = Promise.all(tasks).then(function (results) {
    var allOk = true;
    for (var k = 0; k < results.length; k++) {
      if (!results[k]) {
        allOk = false;
        break;
      }
    }
    audioState.continuousBuffersReady = allOk;
  }).catch(function (err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[audio] Continuous startup error:", err);
    }
  });
  return audioState.continuousDecodePromise;
}

function driveVoice(voiceId, groupName, targetGain, targetRate, spatial, dt, highpassHz) {
  var v = getOrCreateVoiceRecord(voiceId);
  var ctx = audioState.ctx;
  var bus = audioState.buses.worldContinuousBus;
  var grp = GROUPS[groupName];
  var now = ctx ? ctx.currentTime : 0;

  v.muffled = !!spatial.crossDoor;
  v.cutoffHz = spatial.cutoffHz;
  v.pan = spatial.pan;
  v.distMul = spatial.distMul;
  v.currentRate = targetRate;

  if (targetGain > 0.004) {
    v.silentFor = 0;
    if (!v.active && ctx && bus && grp && audioState.started && audioState.continuousBuffersReady) {
      var idx = pickVariant(groupName, grp.keys);
      if (idx >= 0) {
        var buf = audioState.buffers[grp.keys[idx]];
        if (buf) {
          try {
            var src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            src.playbackRate.value = Math.max(0.25, targetRate);

            var g = ctx.createGain();
            g.gain.setValueAtTime(0, now);

            var filter = null;
            var tail = g;
            if (typeof ctx.createBiquadFilter === "function") {
              filter = ctx.createBiquadFilter();
              filter.type = "lowpass";
              filter.Q.value = 0.707;
              filter.frequency.value = spatial.crossDoor ? Math.max(80, spatial.cutoffHz) : 18000;
              tail.connect(filter);
              tail = filter;
            }

            var highpass = null;
            if (highpassHz && typeof ctx.createBiquadFilter === "function") {
              highpass = ctx.createBiquadFilter();
              highpass.type = "highpass";
              highpass.frequency.value = highpassHz;
              tail.connect(highpass);
              tail = highpass;
            }

            var panner = createPannerIfSupported(ctx);
            if (panner) {
              panner.pan.value = Math.max(-1, Math.min(1, spatial.pan));
              tail.connect(panner);
              panner.connect(bus);
            } else {
              tail.connect(bus);
            }

            src.connect(g);
            var startOffset = buf.duration > 0.05 ? Math.random() * (buf.duration * 0.8) : 0;
            src.start(now, startOffset);

            v.src = src;
            v.gain = g;
            v.filter = filter;
            v.highpass = highpass;
            v.panner = panner;
            v.variantIdx = idx;
            v.startOffset = startOffset;
            v.active = true;
            var picks = audioState.continuous.variantPicks;
            picks[voiceId] = (picks[voiceId] || 0) + 1;
            audioState.continuous.lastActiveKey = voiceId;
          } catch (err) {
            releaseVoiceNodes(v);
          }
        }
      }
    }

    var trim = (grp && v.variantIdx >= 0 && grp.trims[v.variantIdx] != null)
      ? grp.trims[v.variantIdx] : 1.0;
    var finalGain = Math.max(0, targetGain * trim * spatial.distMul * spatial.muffleGain);
    v.currentGain = finalGain;

    if (v.active && ctx) {
      smoothParam(v.gain.gain, finalGain, now, CONT_GAIN_TAU);
      smoothParam(v.src.playbackRate, Math.max(0.25, targetRate), now, CONT_RATE_TAU);
      if (v.filter) {
        smoothParam(v.filter.frequency, spatial.crossDoor ? Math.max(80, spatial.cutoffHz) : 18000, now, CONT_GAIN_TAU);
      }
      if (v.panner) {
        smoothParam(v.panner.pan, Math.max(-1, Math.min(1, spatial.pan)), now, CONT_GAIN_TAU);
      }
    }
    return v.active;
  }

  // Silence branch: ramp down, then release once inaudible. Drags let go slower.
  v.currentGain = 0;
  if (v.active) {
    if (ctx && v.gain) {
      smoothParam(v.gain.gain, 0, now, grp.releaseTau || CONT_GAIN_TAU);
    }
    v.silentFor += Math.max(0, dt || 0);
    if (v.silentFor >= (grp.stopHoldSec || CONT_STOP_HOLD_SEC)) {
      releaseVoiceNodes(v);
      v.silentFor = 0;
    }
  }
  return v.active;
}

/** The tap, and the kettle filling, boiling, whistling, and what spills from any vessel. */
function updateWaterSounds(dt, activeLabels) {
  var tap = worldState.tap, kettle = worldState.kettle, lever = tap.lever.joint.anchor, am = kettle.prop.audioMotion || { localX: kettle.prop.spawn.x, localZ: kettle.prop.spawn.z };
  function drive(voice, group, gain, rate, spatial) { if (driveVoice(voice, group, gain, rate, spatial, dt)) activeLabels.push(voice); }
  var there = computeContinuousSpatial(lever.x, lever.z, false, lever.y);
  drive("tap", "tap", tap.on ? TAP_GAIN * (tap.into ? 0.35 : 1) : 0, 1, there);
  // The fuller, the higher.
  drive("fill", "fill", tap.into ? FILL_GAIN : 0, lerp(FILL_RATE[0], FILL_RATE[1], tap.into ? fullness(tap.into) : 0), there);
  // One voice for all that spills: the widest stream.
  var from = worldState.vessels.reduce(function (a, v) { return v.spilling && !v.drunk && (!a || v.shape.flow > a.shape.flow) ? v : a; }, null);
  if (!from && kettle.pour.on) from = kettle;
  var to = from && (from === kettle && kettle.pour.on ? kettle.pour.to : from.spillTo), fm = from && from.prop.audioMotion;
  drive("spill", "pour", from ? KETTLE_POUR_GAIN : 0, from ? SPILL_RATE - 0.12 * from.shape.flow + (to ? 0.3 * fullness(to) : 0) : SPILL_RATE,
    fm ? computeContinuousSpatial(fm.localX, fm.localZ, false, fm.localY) : there);
  var at = computeContinuousSpatial(am.localX, am.localZ, false, am.localY);
  drive("boil", "boil", BOIL_GAIN * kettle.noise, 0.92 + 0.12 * kettle.noise, at);
  // So shrill a thing is heard through a shut door, where a hum would be lost.
  if (at.crossDoor) at.cutoffHz = Math.max(at.cutoffHz, WHISTLE_THROUGH);
  drive("whistle", "whistle", WHISTLE_GAIN * Math.pow(kettle.whistle, 1.4), lerp(WHISTLE_RATE, 1, kettle.whistle), at);
}

export function updateContinuous(dt) {
  var busGain = Math.max(0, audioTuning.worldContinuousGain);
  audioState.metrics.worldContinuousBusGain = busGain;
  var ctx = audioState.ctx;
  if (ctx && audioState.started && audioState.buses.worldContinuousBus) {
    smoothParam(audioState.buses.worldContinuousBus.gain, busGain, ctx.currentTime);
  }

  var activeLabels = [];

  // 1. Free props: drag (crate/bucket/wrench) & tipped bucket roll blend.
  var props = worldState.props;
  for (var i = 0; i < props.length; i++) {
    var prop = props[i];
    var am = prop.audioMotion;
    var slideSpeed = (am && am.contactActive && !prop.pocketedSide && !prop.inWater)
      ? am.slideSpeed : 0;
    var rollSpeed = (am && am.contactActive && !prop.pocketedSide && !prop.inWater)
      ? am.rollSpeed : 0;
    var lx = am ? am.localX : prop.spawn.x;
    var lz = am ? am.localZ : prop.spawn.z;
    var spatial = computeContinuousSpatial(lx, lz, false, am ? am.localY : undefined);

    // Bedding hushes the prop's own scrape and roll; only cloth is heard.
    var brushSpeed = 0;
    if (am && am.onBedding) {
      brushSpeed = Math.max(slideSpeed, rollSpeed * (prop.tuning.rollRadius || 0));
      slideSpeed = rollSpeed = 0;
    }
    var ft = clamp01((brushSpeed - DRAG_MIN_SPEED) / Math.max(0.01, DRAG_MAX_SPEED - DRAG_MIN_SPEED));
    var fg = brushSpeed >= DRAG_MIN_SPEED ? DRAG_FABRIC_GAIN * (0.16 + 0.84 * Math.pow(ft, 0.78)) : 0;
    var fr = lerp(DRAG_FABRIC_RATE_MIN, DRAG_FABRIC_RATE_MAX, ft);
    if (driveVoice("fabric:" + prop.name, "dragFabric", fg, fr, spatial, dt)) activeLabels.push("fabric");

    if (prop.name === "crate" || prop.tuning.sound === "chair") {
      var chair = prop.name !== "crate";
      var wt = clamp01((slideSpeed - DRAG_MIN_SPEED) / Math.max(0.01, DRAG_MAX_SPEED - DRAG_MIN_SPEED));
      var wg = slideSpeed >= DRAG_MIN_SPEED ? DRAG_WOOD_GAIN * (0.16 + 0.84 * Math.pow(wt, 0.78)) : 0;
      var wr = lerp(DRAG_WOOD_RATE_MIN, DRAG_WOOD_RATE_MAX, wt);
      if (chair) { wg *= DRAG_CHAIR_MUL; wr *= DRAG_CHAIR_RATE_MUL; }
      if (driveVoice("drag:" + prop.name, "dragWood", wg, wr, spatial, dt)) {
        activeLabels.push(chair ? "chair" : "crate");
      }
    } else if (prop.tuning.sound === "glass") {
      var gt = clamp01((slideSpeed - DRAG_MIN_SPEED) / Math.max(0.01, DRAG_MAX_SPEED - DRAG_MIN_SPEED));
      var gg = slideSpeed >= DRAG_MIN_SPEED ? DRAG_SMALL_GAIN * DRAG_GLASS_MUL * (0.18 + 0.82 * Math.pow(gt, 0.78)) : 0;
      if (driveVoice("drag:" + prop.name, "dragSmall", gg, lerp(DRAG_SMALL_RATE_MIN, DRAG_SMALL_RATE_MAX, gt),
        spatial, dt)) activeLabels.push("glassDrag");
      var glassSpin = rollSpeed * prop.tuning.rollRadius / BUCKET_ROLL_RADIUS;
      var rolls = glassSpin >= ROLL_MIN_SPIN, lt = clamp01((glassSpin - ROLL_MIN_SPIN) / (ROLL_MAX_SPIN - ROLL_MIN_SPIN));
      if (driveVoice("roll:" + prop.name, "rollGlass", rolls ? ROLL_GLASS_GAIN * (0.25 + 0.75 * Math.pow(lt, 0.6)) : 0,
        lerp(ROLL_GLASS_RATE_MIN, ROLL_GLASS_RATE_MAX, lt), spatial, dt)) activeLabels.push("glassRoll");
      if (rolls) {
        am.toTick = (am.toTick || 0) - rollSpeed * dt;
        if (am.toTick <= 0) {
          am.toTick = lerp(GLASS_ROLL_TICK_RAD[0], GLASS_ROLL_TICK_RAD[1], Math.random());
          notifyGlassRoll(0.1 + 0.6 * lt, spatial);
        }
      }
      var pouring = worldState.oilBottle.prop === prop && worldState.oilBottle.pouring;
      if (driveVoice("pour", "pour", pouring ? POUR_GAIN : 0, 1, spatial, dt)) activeLabels.push("pour");
    } else if (prop.name === "wrench" || prop.tuning.sound === "tin" || prop.tuning.sound === "book") {
      var st = clamp01((slideSpeed - DRAG_MIN_SPEED) / Math.max(0.01, DRAG_MAX_SPEED - DRAG_MIN_SPEED));
      var sg = slideSpeed >= DRAG_MIN_SPEED ? DRAG_SMALL_GAIN * (0.18 + 0.82 * Math.pow(st, 0.78)) : 0;
      var sr = lerp(DRAG_SMALL_RATE_MIN, DRAG_SMALL_RATE_MAX, st);
      if (driveVoice("drag:" + prop.name, "dragSmall", sg, sr, spatial, dt)) {
        activeLabels.push(prop.name === "wrench" ? "wrDrag" : prop.name);
      }
      if (worldState.pen.prop === prop) {
        var writing = worldState.pen.noise;
        if (driveVoice("write", "write", writing > 0.05 ? WRITE_GAIN * (0.35 + 0.65 * writing) : 0, 0.9 + 0.25 * writing, spatial, dt)) activeLabels.push("write");
      }
      if (prop.tuning.rollRadius) {
        // Judged by rim speed, as the bucket's spin is at its own radius.
        var tinSpin = rollSpeed * prop.tuning.rollRadius / BUCKET_ROLL_RADIUS;
        var tt = clamp01((tinSpin - ROLL_MIN_SPIN) / Math.max(0.01, ROLL_MAX_SPIN - ROLL_MIN_SPIN));
        var tg = tinSpin >= ROLL_MIN_SPIN ? ROLL_METAL_GAIN * ROLL_TIN_MUL * (0.16 + 0.84 * Math.pow(tt, 0.75)) : 0;
        var tr = lerp(ROLL_METAL_RATE_MIN, ROLL_METAL_RATE_MAX, tt) * ROLL_TIN_RATE_MUL * (prop.tuning.pitch || 1);
        if (driveVoice("roll:" + prop.name, "rollMetal", tg, tr, spatial, dt)) activeLabels.push(prop.name + "Roll");
      }
    } else if (prop.name === "bucket") {
      var rt = clamp01((rollSpeed - ROLL_MIN_SPIN) / Math.max(0.01, ROLL_MAX_SPIN - ROLL_MIN_SPIN));
      var rg = rollSpeed >= ROLL_MIN_SPIN ? ROLL_METAL_GAIN * (0.16 + 0.84 * Math.pow(rt, 0.75)) : 0;
      var rr = lerp(ROLL_METAL_RATE_MIN, ROLL_METAL_RATE_MAX, rt);
      if (driveVoice("roll:bucket", "rollMetal", rg, rr, spatial, dt)) activeLabels.push("bktRoll");

      var mt = clamp01((slideSpeed - DRAG_MIN_SPEED) / Math.max(0.01, DRAG_MAX_SPEED - DRAG_MIN_SPEED));
      var mg = slideSpeed >= DRAG_MIN_SPEED ? DRAG_METAL_GAIN * (0.16 + 0.84 * Math.pow(mt, 0.78)) : 0;
      var mr = lerp(DRAG_METAL_RATE_MIN, DRAG_METAL_RATE_MAX, mt);
      if (driveVoice("drag:bucket", "dragMetal", mg, mr, spatial, dt)) activeLabels.push("bktDrag");
    }
  }

  // 2. Constrained fixtures: drawers sliding, cabin door & fore hatch hinge creaks.
  var items = worldState.constrainedInteractables;
  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    var jm = item.audioMotion;
    var omegaAbs = jm ? jm.omegaAbs : 0;
    var jx = jm ? jm.localX : item.joint.anchor.x;
    var jz = jm ? jm.localZ : item.joint.anchor.z;
    if (item.preset === "drawer") {
      var dt01 = clamp01((omegaAbs - DRAG_DRAWER_MIN_SPEED) / (DRAG_DRAWER_MAX_SPEED - DRAG_DRAWER_MIN_SPEED));
      var dg = omegaAbs >= DRAG_DRAWER_MIN_SPEED ? DRAG_WOOD_GAIN * DRAG_DRAWER_MUL * (0.16 + 0.84 * Math.pow(dt01, 0.78)) : 0;
      var dr = lerp(DRAG_WOOD_RATE_MIN, DRAG_WOOD_RATE_MAX, dt01) * DRAG_DRAWER_RATE_MUL;
      if (driveVoice("drag:" + item.name, "dragWood", dg, dr, computeContinuousSpatial(jx, jz, false, item.joint.anchor.y),
        dt, DRAG_DRAWER_HIGHPASS_HZ)) activeLabels.push("drawer");
      continue;
    }
    if (item.preset === "lever") continue;   // a click at either end: `impacts.js`
    if (item.preset === "valve") {
      var vt = clamp01((omegaAbs - VALVE_MIN_OMEGA) / (VALVE_MAX_OMEGA - VALVE_MIN_OMEGA));
      var vg = omegaAbs >= VALVE_MIN_OMEGA ? VALVE_GAIN * (0.25 + 0.75 * Math.pow(vt, 0.7)) : 0;
      if (driveVoice("valve:" + item.name, "valve", vg, lerp(VALVE_RATE_MIN, VALVE_RATE_MAX, vt),
        computeContinuousSpatial(jx, jz, false, item.joint.anchor.y), dt)) activeLabels.push("valve");
      continue;
    }
    var isDoor = item.name === "cabin door";
    var isHatch = item.name === "fore hatch";
    var maxW = isHatch ? HINGE_HATCH_MAX_OMEGA : HINGE_DOOR_MAX_OMEGA;
    var baseGain = isHatch ? HINGE_HATCH_GAIN : HINGE_DOOR_GAIN;
    var rMin = isHatch ? HINGE_HATCH_RATE_MIN : HINGE_DOOR_RATE_MIN;
    var rMax = isHatch ? HINGE_HATCH_RATE_MAX : HINGE_DOOR_RATE_MAX;

    var ht = clamp01((omegaAbs - HINGE_MIN_OMEGA) / Math.max(0.01, maxW - HINGE_MIN_OMEGA));
    var hg = omegaAbs >= HINGE_MIN_OMEGA ? baseGain * (0.18 + 0.82 * Math.pow(ht, 0.72)) : 0;
    var hr = lerp(rMin, rMax, ht);
    var hSpatial = computeContinuousSpatial(jx, jz, isDoor);
    if (driveVoice("hinge:" + item.name, "hinge", hg, hr, hSpatial, dt)) {
      activeLabels.push(isHatch ? "hatch" : "door");
    }
  }

  // 3. The stove's fire.
  var stove = worldState.stove, hub = stove.wheel.joint.anchor;
  if (driveVoice("burner", "burner", BURNER_GAIN * stove.glow, stove.glow < 1 ? BURNER_RATE_LOW : 1,
    computeContinuousSpatial(hub.x, hub.z, false, hub.y), dt)) activeLabels.push("burner");
  updateWaterSounds(dt, activeLabels);

  audioState.continuous.activeCount = activeLabels.length;
  audioState.continuous.activeSummary = activeLabels.join(",");
}
