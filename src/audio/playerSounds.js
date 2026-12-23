/**
 * @module audio/playerSounds
 * Slice 5 player and gesture one-shots routed into `audioState.buses.playerBus`:
 *   - `footstep_metal_01..03.mp3`  footfalls on the open deck
 *   - `footsteps_wood_01..03.mp3`  footfalls inside the cabin vestibule
 *   - `cloth_rustle_01.mp3`        pocketing, grabbing and sharp turns
 *   - `door_latch_click.mp3`       two clicks in one file: unlatch, then latch
 *
 * Everything is detected by watching shared state once per frame, so gameplay
 * code never calls in here. Each clip's leading silence is skipped and its
 * loudness levelled at load, because the recordings vary by up to 14 dB and
 * the wood steps start ~0.2 s late. Never imports `physics/world.js` or
 * `player/movement.js`, keeping the module graph acyclic.
 */

import stepMetal01Url from "../assets/sounds/player/footstep_metal_01.mp3";
import stepMetal02Url from "../assets/sounds/player/footstep_metal_02.mp3";
import stepMetal03Url from "../assets/sounds/player/footstep_metal_03.mp3";
import stepWood01Url from "../assets/sounds/player/footsteps_wood_01.mp3";
import stepWood02Url from "../assets/sounds/player/footsteps_wood_02.mp3";
import stepWood03Url from "../assets/sounds/player/footsteps_wood_03.mp3";
import clothUrl from "../assets/sounds/player/cloth_rustle_01.mp3";
import latchUrl from "../assets/sounds/door-hatch/door_latch_click.mp3";
import { WALK } from "../config/boat.js";
import {
  CLOTH_COOLDOWN_SEC,
  CLOTH_GRAB_RMS,
  CLOTH_POCKET_RMS,
  CLOTH_TURN_COOLDOWN_SEC,
  CLOTH_TURN_MIN_RAD,
  CLOTH_TURN_RMS,
  CLOTH_TURN_WINDOW_SEC,
  FOOTSTEP_CARRY_BOOST,
  FOOTSTEP_CARRY_RATE_DROP,
  FOOTSTEP_DECK_SURFACE,
  FOOTSTEP_MIN_SPEED,
  FOOTSTEP_PAN,
  FOOTSTEP_RMS,
  FOOTSTEP_SLOW_MUL,
  FOOTSTEP_VESTIBULE_SURFACE,
  LATCH_COOLDOWN_SEC,
  LATCH_HATCH_RATE,
  LATCH_REGIONS,
  LATCH_RMS,
  LATCH_SEATED_RAD,
  LATCH_UNSEATED_RAD,
  audioTuning
} from "../config/audio.js";
import { audioState } from "../state/audio.js";
import { handState } from "../state/hands.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { computeCarryFrac } from "./boatCreaks.js";
import { computeImpactSpatial } from "./impacts.js";
import { loadBuffer, pickVariant, playOneShot, smoothParam } from "./engine.js";

var CLIPS = {
  metal: {
    keys: ["step_metal_1", "step_metal_2", "step_metal_3"],
    urls: [stepMetal01Url, stepMetal02Url, stepMetal03Url]
  },
  wood: {
    keys: ["step_wood_1", "step_wood_2", "step_wood_3"],
    urls: [stepWood01Url, stepWood02Url, stepWood03Url]
  },
  cloth: { keys: ["cloth_rustle"], urls: [clothUrl] },
  latch: { keys: ["door_latch"], urls: [latchUrl] }
};
var SIDES = [-1, 1];

// Where a clip becomes audible and how loud its loudest 20 ms are, looking
// only at [fromSec, toSec).
function measureClip(buffer, fromSec, toSec) {
  var data = buffer.getChannelData(0);
  var sr = buffer.sampleRate;
  var from = Math.floor((fromSec || 0) * sr);
  var to = Math.min(data.length, toSec ? Math.floor(toSec * sr) : data.length);
  var peak = 0;
  var i;
  for (i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]));
  var onset = from;
  while (onset < to && Math.abs(data[onset]) < peak * 0.05) onset++;
  onset = Math.max(from, onset - Math.floor(0.004 * sr));

  var block = Math.max(1, Math.floor(0.02 * sr));
  var loudest = 0;
  for (i = onset; i + block <= to; i += block) {
    var sum = 0;
    for (var j = i; j < i + block; j++) sum += data[j] * data[j];
    loudest = Math.max(loudest, Math.sqrt(sum / block));
  }
  return {
    offset: onset / sr,
    duration: toSec ? (to - onset) / sr : 0,
    level: loudest
  };
}

export function startPlayerSounds() {
  if (audioState.playerDecodePromise) return audioState.playerDecodePromise;
  var ps = audioState.player;
  var tasks = [];
  Object.keys(CLIPS).forEach(function (name) {
    CLIPS[name].keys.forEach(function (key, i) {
      tasks.push(loadBuffer(key, CLIPS[name].urls[i]).then(function (buf) {
        if (!buf) return false;
        if (name === "latch") {
          ps.clips.unlatch = measureClip(buf, LATCH_REGIONS.unlatch[0], LATCH_REGIONS.unlatch[1]);
          ps.clips.latch = measureClip(buf, LATCH_REGIONS.latch[0], LATCH_REGIONS.latch[1]);
        } else {
          ps.clips[key] = measureClip(buf);
        }
        return true;
      }));
    });
  });
  audioState.playerDecodePromise = Promise.all(tasks).then(function (results) {
    audioState.playerBuffersReady = results.every(Boolean);
  }).catch(function (err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[audio] Player sounds startup error:", err);
    }
  });
  return audioState.playerDecodePromise;
}

function playClip(bufferKey, clipKey, rmsLevel, opts) {
  var buf = audioState.buffers[bufferKey];
  var clip = audioState.player.clips[clipKey];
  if (!buf || !clip || !(clip.level > 0)) return false;
  return !!playOneShot(buf, audioState.buses.playerBus, {
    gain: rmsLevel / clip.level,
    offset: clip.offset,
    duration: clip.duration,
    fadeIn: 0.003,
    rate: opts.rate,
    pan: opts.pan,
    lowpassHz: opts.lowpassHz,
    pitchJitter: 0.05,
    gainJitter: 0.10
  });
}

function playFootstep(speed) {
  var ps = audioState.player;
  var surface = audioState.metrics.insideFactor > 0.5
    ? FOOTSTEP_VESTIBULE_SURFACE : FOOTSTEP_DECK_SURFACE;
  var group = CLIPS[surface];
  var key = group.keys[pickVariant("step_" + surface, group.keys)];
  var pace = Math.min(1, speed / WALK);
  var carry = computeCarryFrac();
  var level = FOOTSTEP_RMS * (FOOTSTEP_SLOW_MUL + (1 - FOOTSTEP_SLOW_MUL) * pace) *
    (1 + FOOTSTEP_CARRY_BOOST * carry);
  if (!playClip(key, key, level, {
    rate: 1 - FOOTSTEP_CARRY_RATE_DROP * carry,
    pan: ps.footSide * FOOTSTEP_PAN
  })) return;
  ps.lastSurface = surface;
  ps.counts[surface] += 1;
}

function updateFootfalls(ready) {
  var ps = audioState.player;
  // The eye dips lowest at every half turn of bobPhase: that is the footfall.
  var index = Math.floor(player.bobPhase / Math.PI);
  var landed = ps.footIndex != null && index > ps.footIndex;
  ps.footIndex = index;
  ps.footfall = false;
  if (!landed) return;
  ps.footSide = index % 2 ? 1 : -1;
  var speed = Math.hypot(player.vx, player.vz);
  if (speed < FOOTSTEP_MIN_SPEED) return;
  ps.footfall = true;   // boatCreaks may layer a deck knock on this step
  if (ready) playFootstep(speed);
}

function rustle(kind, rmsLevel, rate, pan) {
  var ps = audioState.player;
  if (ps.clock < ps.clothUntil) return;
  if (!playClip("cloth_rustle", "cloth_rustle", rmsLevel, { rate: rate, pan: pan })) return;
  ps.clothUntil = ps.clock + CLOTH_COOLDOWN_SEC;
  ps.lastCloth = kind;
  ps.counts[kind] += 1;
}

function updateCloth(dt, ready) {
  var ps = audioState.player;
  for (var i = 0; i < SIDES.length; i++) {
    var side = SIDES[i];
    var anim = handState.pocketAnims[side];
    var hold = handState.hands[side];
    var newAnim = anim && anim !== ps.prevAnims[side];
    var newHold = hold && hold !== ps.prevHolds[side];
    ps.prevAnims[side] = anim;
    ps.prevHolds[side] = hold;
    if (!ready) continue;
    if (newAnim) {
      rustle("pocket", CLOTH_POCKET_RMS, anim.dir === "in" ? 0.94 : 1.06, side * 0.25);
    } else if (newHold && !anim) {
      rustle("grab", CLOTH_GRAB_RMS, 1.12, side * 0.15);
    }
  }

  // Signed and leaky, so only a quick sustained turn adds up.
  var dYaw = ps.prevYaw == null ? 0 : player.yaw - ps.prevYaw;
  ps.prevYaw = player.yaw;
  dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
  ps.turn = ps.turn * Math.exp(-dt / CLOTH_TURN_WINDOW_SEC) + dYaw;
  if (ready && Math.abs(ps.turn) > CLOTH_TURN_MIN_RAD && ps.clock >= ps.turnUntil) {
    ps.turnUntil = ps.clock + CLOTH_TURN_COOLDOWN_SEC;
    ps.turn = 0;
    rustle("turn", CLOTH_TURN_RMS, 0.88, 0);
  }
}

function updateLatches(ready) {
  var ps = audioState.player;
  var items = worldState.constrainedInteractables;
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var jm = item.audioMotion;
    if (!item.latch || !jm || jm.theta == null) continue;
    var wasShut = ps.latched[item.name];
    // Seats when it reaches the stop, lets go on a grab or once pushed clear.
    var isShut = item.latchEngaged &&
      jm.theta < (wasShut ? LATCH_UNSEATED_RAD : LATCH_SEATED_RAD);
    // Too soon after the last click: leave the change pending rather than
    // drop it, so a quick grab-and-release still clicks twice.
    if (isShut !== wasShut && ps.clock < (ps.latchUntil[item.name] || 0)) continue;
    ps.latched[item.name] = isShut;
    if (wasShut == null || isShut === wasShut || !ready) continue;

    var isDoor = item.name === "cabin door";
    var spatial = computeImpactSpatial(jm.localX, jm.localZ, { isDoorThreshold: isDoor });
    var kind = isShut ? "latch" : "unlatch";
    if (playClip("door_latch", kind, LATCH_RMS * spatial.distMul * spatial.muffleGain, {
      rate: isDoor ? 1 : LATCH_HATCH_RATE,
      pan: spatial.pan,
      lowpassHz: spatial.cutoffHz
    })) {
      ps.latchUntil[item.name] = ps.clock + LATCH_COOLDOWN_SEC;
      ps.counts[kind] += 1;
    }
  }
}

// Must run before updateBoatCreaks, which reads this frame's footfall.
export function updatePlayerSounds(dt) {
  var ps = audioState.player;
  dt = Math.max(0, dt || 0);
  ps.clock += dt;
  var ctx = audioState.ctx;
  var bus = audioState.buses.playerBus;
  if (ctx && audioState.started && bus) {
    smoothParam(bus.gain, Math.max(0, audioTuning.playerGain), ctx.currentTime);
  }
  var ready = !!(ctx && bus && audioState.started && audioState.playerBuffersReady);
  updateFootfalls(ready);
  updateCloth(dt, ready);
  updateLatches(ready);
}
