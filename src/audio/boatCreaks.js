/**
 * @module audio/boatCreaks
 * Slice 2 roll-reactive hull creaks and occasional deck-impact knocks routed
 * into `audioState.buses.boatBus`:
 *   - `hull_creak_weak_rocking.mp3`   gentle swell creak (~12-25 s cadence)
 *   - `hull_creak_strong_rocking.mp3` peak roll / weight-shift creak (~18-30 s)
 *   - `hull_creak_weak_impact.mp3`    occasional footsteps & prop deck landings
 *
 * Reads `boatState` and `audioState.metrics.rollRate` (never imports
 * `boatPhysics.js` or `movement.js`) so the module graph stays acyclic.
 */

import weakRockingUrl from "../assets/sounds/boat/hull_creak_weak_rocking.mp3";
import strongRockingUrl from "../assets/sounds/boat/hull_creak_strong_rocking.mp3";
import weakImpactUrl from "../assets/sounds/boat/hull_creak_weak_impact.mp3";
import {
  BOAT_CREAK_VESTIBULE_BOOST,
  CREAK_FOOT_CHANCE_BASE,
  CREAK_FOOT_CHANCE_CARRY_BONUS,
  CREAK_FOOT_COOLDOWN_MAX,
  CREAK_FOOT_COOLDOWN_MIN,
  CREAK_FOOT_GAIN_MAX,
  CREAK_FOOT_GAIN_MIN,
  CREAK_FOOT_MIN_SPEED,
  CREAK_FOOT_PAN,
  CREAK_FOOT_STRIDE_M,
  CREAK_GAIN_JITTER,
  CREAK_IMPACT_COOLDOWN_SEC,
  CREAK_IMPACT_PAN_MAX,
  CREAK_INIT_STRONG_DELAY_MAX,
  CREAK_INIT_STRONG_DELAY_MIN,
  CREAK_INIT_WEAK_DELAY_MAX,
  CREAK_INIT_WEAK_DELAY_MIN,
  CREAK_ONESHOT_FADEIN_SEC,
  CREAK_ONESHOT_OFFSET_SEC,
  CREAK_PITCH_JITTER,
  CREAK_PROP_GAIN_MAX,
  CREAK_PROP_GAIN_MIN,
  CREAK_ROCK_MAX_PAN,
  CREAK_ROCK_PAN_JITTER,
  CREAK_STRONG_COOLDOWN_MAX,
  CREAK_STRONG_COOLDOWN_MIN,
  CREAK_STRONG_GAIN_MAX,
  CREAK_STRONG_GAIN_MIN,
  CREAK_STRONG_RATE,
  CREAK_STRONG_ROLL_RAD,
  CREAK_WEAK_COOLDOWN_MAX,
  CREAK_WEAK_COOLDOWN_MIN,
  CREAK_WEAK_GAIN_MAX,
  CREAK_WEAK_GAIN_MIN,
  CREAK_WEAK_RATE,
  CREAK_WEAK_ROLL_RAD,
  audioTuning
} from "../config/audio.js";
import { audioState } from "../state/audio.js";
import { boatState } from "../state/boat.js";
import { handState } from "../state/hands.js";
import { player } from "../state/player.js";
import {
  computeBoatLocalPan,
  loadBuffer,
  playOneShot,
  smoothParam
} from "./engine.js";

var BUFFER_KEYS = {
  weak: "boat_weak_rocking",
  strong: "boat_strong_rocking",
  impact: "boat_weak_impact"
};

function clamp(v, lo, hi) {
  if (v <= lo) return lo;
  if (v >= hi) return hi;
  return v;
}

function clamp01(v) {
  return clamp(v, 0, 1);
}

function smooth01(v) {
  var t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function randRange(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

// Mirrors heldWalkFactor() in player/movement.js without importing it
// (keeps physics/boatPhysics -> audio/boatCreaks acyclic).
function computeCarryFrac() {
  var total = 0;
  var sides = [-1, 1];
  for (var i = 0; i < sides.length; i++) {
    var side = sides[i];
    var h = handState.hands[side];
    if (h && h.prop && h.prop.kind === "free") {
      var load = (h.prop.tuning && h.prop.tuning.walkLoad) || 0;
      total += h.prop.mass * load;
    }
    var p = handState.pockets[side];
    if (p) {
      var pLoad = (p.tuning && p.tuning.walkLoad) || 0;
      total += p.mass * pLoad;
    }
  }
  var walkFactor = 1 / (1 + total);
  return clamp01((1 - walkFactor) / 0.25);
}

function rockingPan(maxPan) {
  // Boat-local roll about +Z: roll < 0 dips starboard (+X), roll > 0 dips port (-X).
  var dipSign = boatState.roll === 0 ? 0 : -Math.sign(boatState.roll);
  var base = dipSign * Math.cos(player.yaw) * maxPan;
  var jitter = (Math.random() * 2 - 1) * CREAK_ROCK_PAN_JITTER;
  return clamp(base + jitter, -0.5, 0.5);
}

export function startBoatCreaks(ctx) {
  if (audioState.boatDecodePromise) return audioState.boatDecodePromise;

  var c = audioState.creaks;
  var now = ctx.currentTime;
  c.activeUntil = 0;
  c.weakCooldownUntil = now + randRange(CREAK_INIT_WEAK_DELAY_MIN, CREAK_INIT_WEAK_DELAY_MAX);
  c.strongCooldownUntil = now + randRange(CREAK_INIT_STRONG_DELAY_MIN, CREAK_INIT_STRONG_DELAY_MAX);
  c.impactCooldownUntil = 0;
  c.footCooldownUntil = 0;
  c.peakRollRate = 0;
  c.footDist = 0;
  c.footPrevX = player.x;
  c.footPrevZ = player.z;

  var pWeak = loadBuffer(BUFFER_KEYS.weak, weakRockingUrl);
  var pStrong = loadBuffer(BUFFER_KEYS.strong, strongRockingUrl);
  var pImpact = loadBuffer(BUFFER_KEYS.impact, weakImpactUrl);

  audioState.boatDecodePromise = Promise.all([pWeak, pStrong, pImpact]).then(function (results) {
    audioState.boatBuffersReady = !!(results[0] && results[1] && results[2]);
  }).catch(function (err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[audio] Boat creaks startup error:", err);
    }
  });

  return audioState.boatDecodePromise;
}

export function triggerBoatCreak(type, opts) {
  var ctx = audioState.ctx;
  var bus = audioState.buses.boatBus;
  var key = BUFFER_KEYS[type];
  if (!ctx || !bus || !key || !audioState.started) return false;
  var buf = audioState.buffers[key];
  if (!buf) return false;

  opts = opts || {};
  var defaultGain = type === "strong"
    ? CREAK_STRONG_GAIN_MAX
    : type === "weak"
      ? CREAK_WEAK_GAIN_MAX
      : CREAK_PROP_GAIN_MIN;
  var gain = opts.gain != null ? opts.gain : defaultGain;
  var pan = opts.pan != null ? opts.pan : (type === "impact" ? 0 : rockingPan(CREAK_ROCK_MAX_PAN));

  var src = playOneShot(buf, bus, {
    gain: gain,
    pan: pan,
    rate: opts.rate != null ? opts.rate : 1,
    pitchJitter: opts.pitchJitter != null ? opts.pitchJitter : CREAK_PITCH_JITTER,
    gainJitter: opts.gainJitter != null ? opts.gainJitter : CREAK_GAIN_JITTER,
    offset: CREAK_ONESHOT_OFFSET_SEC,
    fadeIn: CREAK_ONESHOT_FADEIN_SEC
  });
  if (!src) return false;

  var c = audioState.creaks;
  var now = ctx.currentTime;
  c.lastType = type;
  c.lastAt = now;
  if (c.counts[type] != null) c.counts[type] += 1;
  if (type === "weak" || type === "strong") {
    c.activeUntil = now + Math.max(0.25, buf.duration - CREAK_ONESHOT_OFFSET_SEC) * 0.9;
  }
  return true;
}

export function resetCreakCooldowns() {
  var c = audioState.creaks;
  c.activeUntil = 0;
  c.weakCooldownUntil = 0;
  c.strongCooldownUntil = 0;
  c.impactCooldownUntil = 0;
  c.footCooldownUntil = 0;
  c.peakRollRate = 0;
}

export function notifyDeckPropLanding(prop, impactJ, localX, localZ, opts) {
  var ctx = audioState.ctx;
  if (!audioState.started || !audioState.boatBuffersReady || !ctx) return false;
  if (!prop || !(impactJ > 0)) return false;

  opts = opts || {};
  var c = audioState.creaks;
  var nowSec = ctx.currentTime;
  var norm = smooth01((impactJ - 1.0) / 11.0);

  if (!opts.force) {
    if (nowSec < c.impactCooldownUntil) return false;
    var chance = clamp(0.14 + 0.64 * norm, 0.14, 0.85);
    if (Math.random() >= chance) return false;
  }

  var gain = lerp(CREAK_PROP_GAIN_MIN, CREAK_PROP_GAIN_MAX, norm);
  var pan = computeBoatLocalPan(localX || 0, localZ || 0, CREAK_IMPACT_PAN_MAX);
  var played = triggerBoatCreak("impact", {
    gain: gain,
    pan: pan,
    pitchJitter: 0.08,
    gainJitter: 0.08
  });
  if (played) {
    c.impactCooldownUntil = nowSec + CREAK_IMPACT_COOLDOWN_SEC;
  }
  return played;
}

export function updateBoatCreaks(dt) {
  var c = audioState.creaks;
  var m = audioState.metrics;
  var boatBusGain = Math.max(
    0,
    audioTuning.boatCreaksGain * (1 + BOAT_CREAK_VESTIBULE_BOOST * m.insideFactor)
  );
  m.boatBusGain = boatBusGain;

  var ctx = audioState.ctx;
  if (ctx && audioState.started && audioState.buses.boatBus) {
    smoothParam(audioState.buses.boatBus.gain, boatBusGain, ctx.currentTime);
  }

  // Footstep occasional deck-impact creak (active even when seaCalm is flat).
  if (c.footPrevX == null || c.footPrevZ == null) {
    c.footPrevX = player.x;
    c.footPrevZ = player.z;
  } else {
    var stepDist = Math.hypot(player.x - c.footPrevX, player.z - c.footPrevZ);
    c.footPrevX = player.x;
    c.footPrevZ = player.z;
    if (stepDist <= 0.8 && dt > 0 && stepDist / dt >= CREAK_FOOT_MIN_SPEED) {
      c.footDist += stepDist;
      while (c.footDist >= CREAK_FOOT_STRIDE_M) {
        c.footDist -= CREAK_FOOT_STRIDE_M;
        c.footSide = -c.footSide;
        if (ctx && audioState.started && audioState.boatBuffersReady) {
          var footNow = ctx.currentTime;
          if (footNow >= c.footCooldownUntil && footNow >= c.impactCooldownUntil) {
            var carryFrac = computeCarryFrac();
            var footChance = CREAK_FOOT_CHANCE_BASE + CREAK_FOOT_CHANCE_CARRY_BONUS * carryFrac;
            if (Math.random() < footChance) {
              var footGain = lerp(CREAK_FOOT_GAIN_MIN, CREAK_FOOT_GAIN_MAX, carryFrac);
              if (triggerBoatCreak("impact", { gain: footGain, pan: c.footSide * CREAK_FOOT_PAN })) {
                c.footCooldownUntil = footNow + randRange(CREAK_FOOT_COOLDOWN_MIN, CREAK_FOOT_COOLDOWN_MAX);
                c.impactCooldownUntil = footNow + 1.2;
              }
            }
          }
        }
      }
    }
  }

  // Roll-reactive rocking creaks (silent when seaCalm freezes the hull flat).
  if (boatState.seaCalm) {
    c.peakRollRate = 0;
    return;
  }
  if (!ctx || !audioState.started || !audioState.boatBuffersReady) return;

  var safeDt = dt > 0 ? dt : 0;
  var absRoll = Math.abs(boatState.roll);
  var absRate = Math.abs(m.rollRate);
  c.peakRollRate = Math.max(absRate, c.peakRollRate * Math.exp(-safeDt / 1.8));

  var nowSec = ctx.currentTime;
  if (nowSec < c.activeUntil) return;

  if (absRoll >= CREAK_STRONG_ROLL_RAD &&
      c.peakRollRate >= CREAK_STRONG_RATE &&
      nowSec >= c.strongCooldownUntil) {
    var sIntensity = clamp01(
      ((absRoll - CREAK_STRONG_ROLL_RAD) / (4.0 * Math.PI / 180)) * 0.65 +
      ((c.peakRollRate - CREAK_STRONG_RATE) / 0.06) * 0.35
    );
    var sGain = lerp(CREAK_STRONG_GAIN_MIN, CREAK_STRONG_GAIN_MAX, sIntensity);
    if (triggerBoatCreak("strong", { gain: sGain, pan: rockingPan(CREAK_ROCK_MAX_PAN) })) {
      c.strongCooldownUntil = nowSec + randRange(CREAK_STRONG_COOLDOWN_MIN, CREAK_STRONG_COOLDOWN_MAX);
      c.weakCooldownUntil = Math.max(c.weakCooldownUntil, nowSec + 10);
    }
  } else if ((absRoll >= CREAK_WEAK_ROLL_RAD || c.peakRollRate >= CREAK_WEAK_RATE) &&
             nowSec >= c.weakCooldownUntil) {
    var wIntensity = clamp01((absRoll - CREAK_WEAK_ROLL_RAD) / (2.0 * Math.PI / 180));
    var wGain = lerp(CREAK_WEAK_GAIN_MIN, CREAK_WEAK_GAIN_MAX, wIntensity);
    if (triggerBoatCreak("weak", { gain: wGain, pan: rockingPan(0.28) })) {
      c.weakCooldownUntil = nowSec + randRange(CREAK_WEAK_COOLDOWN_MIN, CREAK_WEAK_COOLDOWN_MAX);
    }
  }
}
