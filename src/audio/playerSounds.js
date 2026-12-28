/**
 * @module audio/playerSounds
 * Slice 5 player one-shots routed into `audioState.buses.playerBus` (terms in
 * CONTEXT.md):
 *   - `footsteps_wood_01..03.mp3`  footfalls, on deck and in the cabin
 *   - `page_turn_01..03.mp3`      the notebook opened, its pages turned
 *   - `cloth_rustle_01.mp3`        a tool going into or out of a pocket, sitting down, standing up
 *   - `door_latch_click.mp3`       two clicks in one file: unlatch, then latch
 *
 * Everything is detected by watching shared state once per frame, so gameplay
 * code never calls in here. Each clip's leading silence is skipped and its
 * loudness levelled at load, because the recordings differ widely in level and
 * the steps start ~0.2 s late. Never imports `physics/world.js` or
 * `player/movement.js`, keeping the module graph acyclic.
 */

import stepWood01Url from "../assets/sounds/player/footsteps_wood_01.mp3";
import stepWood02Url from "../assets/sounds/player/footsteps_wood_02.mp3";
import stepWood03Url from "../assets/sounds/player/footsteps_wood_03.mp3";
import page01Url from "../assets/sounds/player/page_turn_01.mp3";
import page02Url from "../assets/sounds/player/page_turn_02.mp3";
import page03Url from "../assets/sounds/player/page_turn_03.mp3";
import clothUrl from "../assets/sounds/player/cloth_rustle_01.mp3";
import latchUrl from "../assets/sounds/door-hatch/door_latch_click.mp3";
import { WALK } from "../config/boat.js";
import {
  FOOTSTEP_CARRY_BOOST,
  FOOTSTEP_CARRY_RATE_DROP,
  FOOTSTEP_MIN_SPEED,
  FOOTSTEP_PAN,
  FOOTSTEP_RMS,
  FOOTSTEP_SLOW_MUL,
  LATCH_COOLDOWN_SEC,
  LATCH_HARD_DOOR_OMEGA,
  LATCH_HARD_HATCH_OMEGA,
  LATCH_DRAWER_RATE,
  LATCH_DRAWER_SEATED_M,
  LATCH_DRAWER_UNSEATED_M,
  LATCH_HATCH_RATE,
  LATCH_REGIONS,
  LATCH_RMS,
  LATCH_SEATED_RAD,
  LATCH_SEAT_SEC,
  LATCH_SLAM_MASK_SEC,
  LATCH_UNSEATED_RAD,
  RUSTLE_IN_RATE,
  RUSTLE_OUT_RATE,
  RUSTLE_RMS,
  SIT_CREAK_GAIN,
  SIT_CREAK_RATE,
  BOOK_SOUNDS,
  audioTuning
} from "../config/audio.js";
import { audioState } from "../state/audio.js";
import { handState } from "../state/hands.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { computeCarryFrac, triggerBoatCreak } from "./boatCreaks.js";
import { computeImpactSpatial } from "./impacts.js";
import { loadBuffer, pickVariant, playOneShot, smoothParam } from "./engine.js";

var CLIPS = {
  step: {
    keys: ["step_wood_1", "step_wood_2", "step_wood_3"],
    urls: [stepWood01Url, stepWood02Url, stepWood03Url]
  },
  cloth: { keys: ["cloth_rustle"], urls: [clothUrl] },
  page: { keys: ["page_turn_1", "page_turn_2", "page_turn_3"], urls: [page01Url, page02Url, page03Url] },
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

/** `kind`: "open", "turn" a page or let it "drop" back. Shutting it is a thump (impacts.js). */
export function playBookSound(kind) {
  var ps = audioState.player, sound = BOOK_SOUNDS[kind];
  if (!audioState.started || !audioState.playerBuffersReady) return;
  var key = CLIPS.page.keys[pickVariant("page", CLIPS.page.keys)];
  if (playClip(key, key, sound.level, { rate: sound.rate, pan: 0 })) ps.counts.page += 1;
}

function playFootstep(speed) {
  var ps = audioState.player;
  var key = CLIPS.step.keys[pickVariant("step", CLIPS.step.keys)];
  var pace = Math.min(1, speed / WALK);
  var carry = computeCarryFrac();
  var level = FOOTSTEP_RMS * (FOOTSTEP_SLOW_MUL + (1 - FOOTSTEP_SLOW_MUL) * pace) *
    (1 + FOOTSTEP_CARRY_BOOST * carry);
  if (playClip(key, key, level, {
    rate: 1 - FOOTSTEP_CARRY_RATE_DROP * carry,
    pan: ps.footSide * FOOTSTEP_PAN
  })) ps.counts.step += 1;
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
  // The deck tilting you along covers ground too, but takes no steps.
  if (!player.walking || speed < FOOTSTEP_MIN_SPEED) return;
  ps.footfall = true;   // boatCreaks may layer a deck knock on this step
  if (ready) playFootstep(speed);
}

// A tool still counts as stowed while it is being drawn, until the draw commits,
// so a cancelled gesture never rustles in either direction.
function stowedProp(side) {
  var anim = handState.pocketAnims[side];
  if (anim && anim.dir === "out" && anim.outcome !== "commit") return anim.prop;
  return handState.pockets[side];
}

function updateRustles(ready) {
  var ps = audioState.player;
  for (var i = 0; i < SIDES.length; i++) {
    var side = SIDES[i];
    var was = ps.stowed[side];
    var now = stowedProp(side);
    ps.stowed[side] = now;
    if (!ready || now === was) continue;
    var hold = handState.hands[side];
    // Emptied without reaching the hand means a respawn, not a draw.
    var kind = now ? "rustleIn" : (hold && hold.prop === was ? "rustleOut" : null);
    if (kind && playClip("cloth_rustle", "cloth_rustle", RUSTLE_RMS, {
      rate: now ? RUSTLE_IN_RATE : RUSTLE_OUT_RATE,
      pan: side * 0.25
    })) ps.counts[kind] += 1;
  }
}

// The weight coming down on the chair, and coming off it again.
function updateSitting(ready) {
  var ps = audioState.player, low = player.sit.low, was = ps.seated;
  if (low > 0.8) ps.seated = true; else if (low < 0.6) ps.seated = false;
  if (!ready || !!was === ps.seated) return;
  if (ps.seated) triggerBoatCreak("impact", { gain: SIT_CREAK_GAIN, rate: SIT_CREAK_RATE });
  if (playClip("cloth_rustle", "cloth_rustle", RUSTLE_RMS, {
    rate: ps.seated ? RUSTLE_IN_RATE : RUSTLE_OUT_RATE, pan: 0
  })) ps.counts[ps.seated ? "sit" : "stand"] += 1;
}

function updateLatches(ready) {
  var ps = audioState.player;
  var items = worldState.constrainedInteractables;
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var jm = item.audioMotion;
    if (!item.latch || !jm || jm.theta == null) continue;
    var wasShut = ps.latched[item.name], drawer = item.preset === "drawer";
    // Seats when it reaches the stop, lets go on a grab or once pushed clear.
    var isShut = item.latchEngaged &&
      jm.theta < (drawer ? (wasShut ? LATCH_DRAWER_UNSEATED_M : LATCH_DRAWER_SEATED_M)
        : wasShut ? LATCH_UNSEATED_RAD : LATCH_SEATED_RAD);
    if (wasShut == null || !ready) {
      ps.latched[item.name] = isShut;
      continue;
    }
    if (isShut === wasShut) {
      ps.latchChangedAt[item.name] = null;
      continue;
    }
    // Wait out the last click, and give a slam time to register, by leaving
    // the change pending: a quick grab-and-release still clicks twice.
    if (ps.latchChangedAt[item.name] == null) ps.latchChangedAt[item.name] = ps.clock;
    if (isShut && ps.clock - ps.latchChangedAt[item.name] < LATCH_SEAT_SEC) continue;
    if (ps.clock < (ps.latchUntil[item.name] || 0)) continue;
    ps.latched[item.name] = isShut;
    ps.latchChangedAt[item.name] = null;

    var isDoor = item.name === "cabin door";
    var slam = audioState.impacts.lastCloseSlam[item.name];
    var hardOmega = isDoor ? LATCH_HARD_DOOR_OMEGA : LATCH_HARD_HATCH_OMEGA;
    // A drawer's knock is short and light: the click is heard with it.
    if (isShut && !drawer && slam && slam.omega >= hardOmega &&
        ps.clock - slam.clock < LATCH_SLAM_MASK_SEC) continue;
    var spatial = computeImpactSpatial(jm.localX, jm.localZ, { isDoorThreshold: isDoor });
    var kind = isShut ? "latch" : "unlatch";
    if (playClip("door_latch", kind, LATCH_RMS * spatial.distMul * spatial.muffleGain, {
      rate: isDoor ? 1 : drawer ? LATCH_DRAWER_RATE : LATCH_HATCH_RATE,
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
  ps.clock += Math.max(0, dt || 0);
  var ctx = audioState.ctx;
  var bus = audioState.buses.playerBus;
  if (ctx && audioState.started && bus) {
    smoothParam(bus.gain, Math.max(0, audioTuning.playerGain), ctx.currentTime);
  }
  var ready = !!(ctx && bus && audioState.started && audioState.playerBuffersReady);
  updateFootfalls(ready);
  updateRustles(ready);
  updateSitting(ready);
  updateLatches(ready);
}
