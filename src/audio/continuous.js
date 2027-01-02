/**
 * @module audio/continuous
 * Slice 4 continuous dynamic-rate loops routed into
 * `audioState.buses.worldContinuousBus`:
 *   - `dragging_wood_01..03.mp3`  crate (and, lighter, the chair) sliding on surfaces
 *   - `dragging_metal_01..03.mp3` bucket sliding / skidding
 *   - `dragging_small_01..03.mp3` wrench (and future small/light props)
 *   - `dragging_fabric_01..03.mp3` any prop sliding on the mattress
 *     (and a rope rubbing, higher)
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

import { FABRIC, PROP_SOUNDS } from "../config/propSounds.js";
import { fullness } from "../physics/liquids.js";
import { clamp01, lerp, logLerp, smooth } from "../lib/maths.js";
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
  BURNER_WALL,
  BOIL_GAIN,
  FILL_GAIN,
  FILL_RATE,
  KETTLE_POUR_GAIN,
  SPILL_RATE,
  TAP_GAIN,
  WHISTLE_GAIN,
  WHISTLE_RATE,
  WHISTLE_THROUGH,
  POUR_GAIN,
  WRITE_BED_RMS,
  WRITE_CUT,
  WRITE_GAIN,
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
  DRAG_FABRIC_BED_RMS,
  DRAG_METAL_BED_RMS,
  DRAG_RELEASE_TAU,
  DRAG_SMALL_BED_RMS,
  DRAG_STOP_HOLD_SEC,
  DRAG_WOOD_BED_RMS,
  audioTuning
} from "../config/audio.js";
import { isInsideCabin } from "../config/cabin.js";
import { audioState } from "../state/audio.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { playSound } from "./impacts.js";
import { rubOf } from "./ropeSounds.js";
import { buildDragBed, cutScrapes } from "./dragBed.js";
import {
  bakeSeamlessLoopBuffer,
  computeBoatLocalPan,
  createPannerIfSupported,
  loadBuffer,
  pickVariant,
  smoothParam
} from "./engine.js";

/** How a loop goes through the cabin's wall, [door open, door shut], unless its row says otherwise. Shut, `hz` is
    `audioTuning.cabinShutCutoffHz`, as for all else. */
var WALL = { hz: [CONT_CROSS_DOOR_OPEN_HZ], mul: [CONT_CROSS_DOOR_OPEN_MUL, CONT_CROSS_DOOR_SHUT_MUL] };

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
    wall: BURNER_WALL,
    trims: [1.0]
  },
  tap: { keys: ["cont_tap"], urls: [tapUrl], xfade: 0.6, trims: [1.0] },
  fill: { keys: ["cont_fill"], urls: [fillUrl], xfade: 0.6, trims: [1.0] },
  boil: { keys: ["cont_boil"], urls: [boilUrl], xfade: 1, trims: [1.0] },
  whistle: { keys: ["cont_whistle"], urls: [whistleUrl], xfade: 0.8, trims: [1.0] }
};

/** `wall`: as `WALL`, of a loop that brings its own. */
function computeContinuousSpatial(localX, localZ, isDoorThreshold, localY, wall) {
  var dist = Math.hypot(localX - player.x, localZ - player.z);
  var distT = clamp01((dist - CONT_DIST_NEAR_M) /
    Math.max(0.01, CONT_DIST_FAR_M - CONT_DIST_NEAR_M));
  var distMul = lerp(1.0, CONT_DIST_FAR_MUL, distT);
  var pan = computeBoatLocalPan(localX, localZ, CONT_MAX_PAN);

  var playerIn = audioState.metrics.insideFactor > 0.5;
  var sourceIn = isInsideCabin(localX, localZ, localY);
  var crossDoor = !isDoorThreshold && (playerIn !== sourceIn);
  // How much of the wall is between: it comes on across the threshold, not at once.
  var inside = audioState.metrics.insideFactor, between = isDoorThreshold ? 0 : sourceIn ? 1 - inside : inside;
  var shutFactor = 1 - audioState.metrics.doorOpen, through = wall || WALL;
  var shutHz = Math.min(audioTuning.cabinShutCutoffHz, through.hz[1] || through.hz[0]);
  var cutoffHz = logLerp(18000, logLerp(through.hz[0], shutHz, shutFactor), between);
  var muffleGain = lerp(1, lerp(through.mul[0], through.mul[1], shutFactor), between);
  if (through.fade) muffleGain *= 1 - between * smooth((dist - through.fade[0]) / (through.fade[1] - through.fade[0]));

  return {
    pan: pan,
    distMul: distMul,
    crossDoor: crossDoor,
    cutoffHz: cutoffHz,
    muffleGain: muffleGain
  };
}

function placeOf(prop) {
  var am = prop.audioMotion;
  return am ? computeContinuousSpatial(am.localX, am.localZ, false, am.localY) : computeContinuousSpatial(prop.spawn.x, prop.spawn.z, false);
}

/** How loud and high a voice of config/propSounds.js is at a speed, and how far along its speeds that is (`share`). */
function swell(speed, voice, pitch) {
  var t = clamp01((speed - voice.from) / Math.max(0.01, voice.to - voice.from));
  return { share: t, gain: speed >= voice.from ? voice.gain * (voice.least + (1 - voice.least) * Math.pow(t, voice.bend)) : 0,
    rate: lerp(voice.rate[0], voice.rate[1], t) * (voice.rateMul || 1) * (pitch || 1) };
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
              filter.frequency.value = Math.max(80, spatial.cutoffHz);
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
        smoothParam(v.filter.frequency, Math.max(80, spatial.cutoffHz), now, CONT_GAIN_TAU);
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

/** The tap and what it fills, what runs from any vessel, and what boils and whistles. */
function updateWaterSounds(dt, activeLabels) {
  var tap = worldState.tap, lever = tap.lever.joint.anchor;
  function drive(voice, group, gain, rate, spatial) { if (driveVoice(voice, group, gain, rate, spatial, dt)) activeLabels.push(voice); }
  var there = computeContinuousSpatial(lever.x, lever.z, false, lever.y);
  drive("tap", "tap", tap.on ? TAP_GAIN * (tap.into ? 0.35 : 1) : 0, 1, there);
  // The fuller, the higher.
  drive("fill", "fill", tap.into ? FILL_GAIN : 0, lerp(FILL_RATE[0], FILL_RATE[1], tap.into ? fullness(tap.into) : 0), there);
  // One voice for all that pours or spills: the widest stream.
  var from = worldState.streams.reduce(function (a, s) { return s.on && s.heard && (!a || s.flow > a.flow) ? s : a; }, null), fm = from && from.prop.audioMotion;
  drive("spill", "pour", from ? KETTLE_POUR_GAIN : 0, from ? SPILL_RATE - 0.12 * from.heard + (from.to ? 0.3 * fullness(from.to) : 0) : SPILL_RATE,
    fm ? computeContinuousSpatial(fm.localX, fm.localZ, false, fm.localY) : there);
  // One voice, too, for all that boils: the loudest.
  var hot = worldState.vessels.reduce(function (a, v) { return v.shape.boils && (!a || v.noise > a.noise) ? v : a; }, null);
  var am = hot.prop.audioMotion || { localX: hot.prop.spawn.x, localZ: hot.prop.spawn.z }, at = computeContinuousSpatial(am.localX, am.localZ, false, am.localY);
  drive("boil", "boil", BOIL_GAIN * hot.noise, 0.92 + 0.12 * hot.noise, at);
  // So shrill a thing is heard through a shut door, where a hum would be lost.
  at.cutoffHz = Math.max(at.cutoffHz, WHISTLE_THROUGH);
  drive("whistle", "whistle", WHISTLE_GAIN * Math.pow(hot.whistle, 1.4), lerp(WHISTLE_RATE, 1, hot.whistle), at);
}

export function updateContinuous(dt) {
  var busGain = Math.max(0, audioTuning.worldContinuousGain);
  audioState.metrics.worldContinuousBusGain = busGain;
  var ctx = audioState.ctx;
  if (ctx && audioState.started && audioState.buses.worldContinuousBus) {
    smoothParam(audioState.buses.worldContinuousBus.gain, busGain, ctx.currentTime);
  }

  var activeLabels = [];

  function drive(voice, clip, sound, spatial, label, highpass) {
    if (driveVoice(voice, clip, sound.gain, sound.rate, spatial, dt, highpass)) activeLabels.push(label);
  }

  // 1. Loose things: dragged, rolling, or over bedding, by their rows in config/propSounds.js.
  worldState.props.forEach(function (prop) {
    var am = prop.audioMotion, row = PROP_SOUNDS[prop.tuning.sound];
    if (row.rub) return;
    var spatial = placeOf(prop);
    var moves = am && am.contactActive && !prop.pocketedSide && !prop.inWater;
    var slideSpeed = moves ? am.slideSpeed : 0, rollSpeed = moves ? am.rollSpeed : 0;

    // Bedding hushes the prop's own scrape and roll; only cloth is heard.
    var brushSpeed = 0;
    if (am && am.onBedding) {
      brushSpeed = Math.max(slideSpeed, rollSpeed * (prop.tuning.rollRadius || 0));
      slideSpeed = rollSpeed = 0;
    }
    drive("fabric:" + prop.name, FABRIC.clip, swell(brushSpeed, FABRIC), spatial, "fabric");
    if (row.drag) drive("drag:" + prop.name, row.drag.clip, swell(slideSpeed, row.drag), spatial, row.drag.label || prop.name);
    if (!row.roll || !prop.tuning.rollRadius) return;
    // Judged by the speed of its rim, as the spin of the bucket the roll was made for.
    var turning = swell(rollSpeed * prop.tuning.rollRadius / BUCKET_ROLL_RADIUS, row.roll, prop.tuning.pitch);
    drive("roll:" + prop.name, row.roll.clip, turning, spatial, row.roll.label || prop.name + "Roll");
    if (!row.roll.tinks || !turning.gain) return;
    am.toTick = (am.toTick || 0) - rollSpeed * dt;
    if (am.toTick <= 0) {
      am.toTick = lerp(row.roll.tinks[0], row.roll.tinks[1], Math.random());
      playSound("glassRoll", { strength: 0.1 + 0.6 * turning.share, spatial: spatial });
    }
  });

  // All of a rope, or its coil, is one thing.
  worldState.ropes.forEach(function (rope) {
    var row = PROP_SOUNDS[rope.spec.sound].rub;
    if (!row || !rope.segments[0].audioMotion) return;   // no bodies yet
    var rub = rubOf(rope);
    drive("rub:" + rope.spec.name, row.clip, swell(rub.speed, row), computeContinuousSpatial(rub.at.localX, rub.at.localZ, false, rub.at.localY), rope.spec.name + "Rub");
  });

  // 2. What moves on a joint, by its row in config/fixtures.js.
  var items = worldState.constrainedInteractables;
  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    var jm = item.audioMotion;
    var moves = item.fixture.moves;
    if (!moves) continue;
    var there = computeContinuousSpatial(jm ? jm.localX : item.joint.anchor.x, jm ? jm.localZ : item.joint.anchor.z, item.doorway, item.joint.anchor.y);
    drive(moves.voice + ":" + item.name, moves.clip, swell(jm ? jm.omegaAbs : 0, moves), there, moves.label, moves.highpass);
  }

  // 3. What pours and writes, and the stove's fire.
  drive("pour", "pour", { gain: worldState.oilBottle.pouring ? POUR_GAIN : 0, rate: 1 }, placeOf(worldState.oilBottle.prop), "pour");
  var writing = worldState.pen.noise;
  drive("write", "write", { gain: writing > 0.05 ? WRITE_GAIN * (0.35 + 0.65 * writing) : 0, rate: 0.9 + 0.25 * writing }, placeOf(worldState.pen.prop), "write");
  var stove = worldState.stove, hub = stove.wheel.joint.anchor;
  if (driveVoice("burner", "burner", BURNER_GAIN * stove.glow, stove.glow < 1 ? BURNER_RATE_LOW : 1,
    computeContinuousSpatial(hub.x, hub.z, false, hub.y, GROUPS.burner.wall), dt)) activeLabels.push("burner");
  updateWaterSounds(dt, activeLabels);

  audioState.continuous.activeCount = activeLabels.length;
  audioState.continuous.activeSummary = activeLabels.join(",");
}
