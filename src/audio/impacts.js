/**
 * @module audio/impacts
 * Slice 3 surface-aware & prop-paired material impacts, door/hatch closing and
 * open-stop slams, and water splashes routed into `audioState.buses.worldBus`
 * with stereo pan, deck distance rolloff, and cross-door bulkhead muffling.
 *
 * Strictly avoids importing `physics/world.js`, `physics/boatPhysics.js`, or
 * `physics/jointForces.js` so the module graph stays acyclic.
 */

import crateImpact01Url from "../assets/sounds/props/crate_impact_01.mp3";
import crateImpact02Url from "../assets/sounds/props/crate_impact_02.mp3";
import crateImpact03Url from "../assets/sounds/props/crate_impact_03.mp3";
import metalClankBig01Url from "../assets/sounds/props/metal_clank_big_01.mp3";
import metalClankBig02Url from "../assets/sounds/props/metal_clank_big_02.mp3";
import metalClankBig03Url from "../assets/sounds/props/metal_clank_big_03.mp3";
import metalClankSmall01Url from "../assets/sounds/props/metal_clank_small_01.mp3";
import metalClankSmall02Url from "../assets/sounds/props/metal_clank_small_02.mp3";
import metalClankSmall03Url from "../assets/sounds/props/metal_clank_small_03.mp3";
import wrenchDrop01Url from "../assets/sounds/props/wrench_drop_01.mp3";
import wrenchDrop02Url from "../assets/sounds/props/wrench_drop_02.mp3";
import wrenchDrop03Url from "../assets/sounds/props/wrench_drop_03.mp3";
import beddingThump01Url from "../assets/sounds/props/bedding_thump_01.mp3";
import beddingThump02Url from "../assets/sounds/props/bedding_thump_02.mp3";
import beddingThump03Url from "../assets/sounds/props/bedding_thump_03.mp3";
import glassTink01Url from "../assets/sounds/props/glass_tink_01.mp3";
import glassTink02Url from "../assets/sounds/props/glass_tink_02.mp3";
import glassTink03Url from "../assets/sounds/props/glass_tink_03.mp3";
import windowTink01Url from "../assets/sounds/props/window_tink_01.mp3";
import windowTink02Url from "../assets/sounds/props/window_tink_02.mp3";
import windowTink03Url from "../assets/sounds/props/window_tink_03.mp3";
import burnerCatchUrl from "../assets/sounds/galley/burner_catch.mp3";
import lighterClick01Url from "../assets/sounds/props/lighter_click_01.mp3";
import lighterClick02Url from "../assets/sounds/props/lighter_click_02.mp3";
import lighterClick03Url from "../assets/sounds/props/lighter_click_03.mp3";
import doorSlamUrl from "../assets/sounds/door-hatch/door_slam.mp3";
import hatchSlamUrl from "../assets/sounds/door-hatch/hatch_slam.mp3";
import splashBig01Url from "../assets/sounds/water/splash_big_01.mp3";
import splashBig02Url from "../assets/sounds/water/splash_big_02.mp3";
import splashSmall01Url from "../assets/sounds/water/splash_small_01.mp3";
import slosh01Url from "../assets/sounds/water/slosh_01.mp3";
import slosh02Url from "../assets/sounds/water/slosh_02.mp3";
import slosh03Url from "../assets/sounds/water/slosh_03.mp3";
import slosh04Url from "../assets/sounds/water/slosh_04.mp3";
import slosh05Url from "../assets/sounds/water/slosh_05.mp3";
import spill01Url from "../assets/sounds/water/spill_splash_01.mp3";
import spill02Url from "../assets/sounds/water/spill_splash_02.mp3";
import spill03Url from "../assets/sounds/water/spill_splash_03.mp3";
import spill04Url from "../assets/sounds/water/spill_splash_04.mp3";
import spill05Url from "../assets/sounds/water/spill_splash_05.mp3";
import spill06Url from "../assets/sounds/water/spill_splash_06.mp3";
import spill07Url from "../assets/sounds/water/spill_splash_07.mp3";
import powder01Url from "../assets/sounds/galley/powder_01.mp3";
import powder02Url from "../assets/sounds/galley/powder_02.mp3";
import powder03Url from "../assets/sounds/galley/powder_03.mp3";
import powder04Url from "../assets/sounds/galley/powder_04.mp3";
import powder05Url from "../assets/sounds/galley/powder_05.mp3";
import powder06Url from "../assets/sounds/galley/powder_06.mp3";
import powder07Url from "../assets/sounds/galley/powder_07.mp3";

import {
  IMPACT_CRATE_GAIN,
  IMPACT_CRATE_TRIMS,
  IMPACT_CROSS_DOOR_OPEN_HZ,
  IMPACT_CROSS_DOOR_OPEN_MUL,
  IMPACT_CROSS_DOOR_SHUT_MUL,
  IMPACT_DIST_FAR_M,
  IMPACT_DIST_FAR_MUL,
  IMPACT_DIST_NEAR_M,
  IMPACT_GAIN_JITTER,
  IMPACT_HELD_COOLDOWN_MS,
  IMPACT_HELD_MIN_SPEED,
  IMPACT_MAX_PAN,
  IMPACT_MAX_VOICES,
  IMPACT_METAL_BIG_GAIN,
  IMPACT_METAL_BIG_TRIMS,
  IMPACT_METAL_SMALL_GAIN,
  IMPACT_METAL_SMALL_TRIMS,
  IMPACT_ONESHOT_FADEIN_SEC,
  IMPACT_ONESHOT_OFFSET_SEC,
  IMPACT_PAIR_SECOND_MUL,
  IMPACT_PITCH_JITTER,
  IMPACT_SOFT_SURFACE_LP_HZ,
  IMPACT_SOFT_SURFACE_MUL,
  IMPACT_BOOK_KNOCK_MUL,
  IMPACT_BOOK_KNOCK_RATE,
  IMPACT_BOOK_MUL,
  BOOK_SHUT,
  IMPACT_BOOK_RATE,
  IMPACT_CHAIR_MUL,
  IMPACT_CHAIR_RATE,
  IMPACT_TIN_MUL,
  IMPACT_TIN_RATE,
  GLASS_ROLL_TICK_MUL,
  GLASS_TINK_GAIN,
  BURNER_CATCH_GAIN,
  LID_RATTLE,
  TAP_CLICK,
  LIGHTER_CLICK_GAIN,
  WINDOW_HIT,
  WINDOW_TINK_GAIN,
  MAGNET_CLICK_MUL,
  MAGNET_KNOCK_MUL,
  IMPACT_THUMP_CLOTH_MUL,
  IMPACT_THUMP_GAIN,
  IMPACT_THUMP_MASS_BASE,
  IMPACT_THUMP_MASS_SLOPE,
  IMPACT_THUMP_RATE,
  IMPACT_THUMP_RATE_POW,
  IMPACT_THUMP_TRIMS,
  IMPACT_UNHELD_COOLDOWN_MS,
  IMPACT_UNHELD_MAX_SPEED,
  IMPACT_UNHELD_MIN_SPEED,
  IMPACT_WRENCH_GAIN,
  IMPACT_WRENCH_TRIMS,
  SLAM_COOLDOWN_MS,
  SLAM_DOOR_CLOSE_MAX_OMEGA,
  SLAM_DOOR_CLOSE_MIN_OMEGA,
  SLAM_DOOR_GAIN,
  SLAM_DRAWER_GAIN_MUL,
  SLAM_DRAWER_MAX_SPEED,
  SLAM_DRAWER_MIN_SPEED,
  SLAM_DRAWER_OPEN_GAIN_MUL,
  SLAM_DRAWER_OPEN_RATE,
  SLAM_DRAWER_RATE,
  SLAM_HATCH_CLOSE_MAX_OMEGA,
  SLAM_HATCH_CLOSE_MIN_OMEGA,
  SLAM_HATCH_CREAK_MIN_STRENGTH,
  SLAM_HATCH_GAIN,
  SLAM_HATCH_RATE,
  SLAM_OPEN_GAIN_MUL,
  SLAM_OPEN_MAX_OMEGA,
  SLAM_OPEN_MIN_OMEGA,
  SLAM_OPEN_RATE_MUL,
  SPLASH_BIG_GAIN,
  SPLASH_BIG_TRIMS,
  SPLASH_BUCKET_GAIN_MUL,
  SPLASH_BUCKET_RATE,
  SPLASH_COOLDOWN_MS,
  SPLASH_SMALL_GAIN,
  SLOSH_GAIN,
  SPILL_SPLASH_GAIN,
  POWDER_GAIN,
  SPLASH_SPEED_MAX,
  SPLASH_SPEED_MIN,
  audioTuning
} from "../config/audio.js";
import { COMPASS_LID } from "../config/compass.js";
import { isInsideCabin } from "../config/cabin.js";
import { audioState } from "../state/audio.js";
import { player } from "../state/player.js";
import {
  computeBoatLocalPan,
  loadBuffer,
  pickVariant,
  playOneShot,
  smoothParam
} from "./engine.js";
import { triggerBoatCreak } from "./boatCreaks.js";

var GROUPS = {
  crate: {
    keys: ["imp_crate_1", "imp_crate_2", "imp_crate_3"],
    urls: [crateImpact01Url, crateImpact02Url, crateImpact03Url],
    trims: IMPACT_CRATE_TRIMS,
    gain: IMPACT_CRATE_GAIN,
    counter: "crate"
  },
  metalBig: {
    keys: ["imp_mbig_1", "imp_mbig_2", "imp_mbig_3"],
    urls: [metalClankBig01Url, metalClankBig02Url, metalClankBig03Url],
    trims: IMPACT_METAL_BIG_TRIMS,
    gain: IMPACT_METAL_BIG_GAIN,
    counter: "metalBig"
  },
  metalSmall: {
    keys: ["imp_msmall_1", "imp_msmall_2", "imp_msmall_3"],
    urls: [metalClankSmall01Url, metalClankSmall02Url, metalClankSmall03Url],
    trims: IMPACT_METAL_SMALL_TRIMS,
    gain: IMPACT_METAL_SMALL_GAIN,
    counter: "metalSmall"
  },
  wrench: {
    keys: ["imp_wrench_1", "imp_wrench_2", "imp_wrench_3"],
    urls: [wrenchDrop01Url, wrenchDrop02Url, wrenchDrop03Url],
    trims: IMPACT_WRENCH_TRIMS,
    gain: IMPACT_WRENCH_GAIN,
    counter: "wrench"
  },
  lighter: {
    keys: ["imp_lighter_1", "imp_lighter_2", "imp_lighter_3"],
    urls: [lighterClick01Url, lighterClick02Url, lighterClick03Url],
    trims: [1.0, 1.0, 1.0],
    gain: LIGHTER_CLICK_GAIN,
    counter: "lighter"
  },
  burner: {
    keys: ["imp_burner_catch"],
    urls: [burnerCatchUrl],
    trims: [1.0],
    gain: BURNER_CATCH_GAIN,
    counter: "burner"
  },
  glass: {
    keys: ["imp_glass_1", "imp_glass_2", "imp_glass_3"],
    urls: [glassTink01Url, glassTink02Url, glassTink03Url],
    trims: [1.0, 1.0, 1.0],
    gain: GLASS_TINK_GAIN,
    counter: "glass"
  },
  window: {
    keys: ["imp_window_1", "imp_window_2", "imp_window_3"],
    urls: [windowTink01Url, windowTink02Url, windowTink03Url],
    trims: [1.0, 1.0, 1.0],
    gain: WINDOW_TINK_GAIN,
    counter: "window"
  },
  thump: {
    keys: ["imp_thump_1", "imp_thump_2", "imp_thump_3"],
    urls: [beddingThump01Url, beddingThump02Url, beddingThump03Url],
    trims: IMPACT_THUMP_TRIMS,
    gain: IMPACT_THUMP_GAIN,
    counter: "thump"
  },
  doorSlam: {
    keys: ["imp_door_slam"],
    urls: [doorSlamUrl],
    trims: [1.0],
    gain: SLAM_DOOR_GAIN,
    counter: "doorSlam"
  },
  hatchSlam: {
    keys: ["imp_hatch_slam"],
    urls: [hatchSlamUrl],
    trims: [1.0],
    gain: SLAM_HATCH_GAIN,
    counter: "hatchSlam"
  },
  splashBig: {
    keys: ["imp_splash_big_1", "imp_splash_big_2"],
    urls: [splashBig01Url, splashBig02Url],
    trims: SPLASH_BIG_TRIMS,
    gain: SPLASH_BIG_GAIN,
    counter: "splashBig"
  },
  splashSmall: {
    keys: ["imp_splash_small_1"],
    urls: [splashSmall01Url],
    trims: [1.0],
    gain: SPLASH_SMALL_GAIN,
    counter: "splashSmall"
  },
  slosh: {
    keys: ["imp_slosh_1", "imp_slosh_2", "imp_slosh_3", "imp_slosh_4", "imp_slosh_5"],
    urls: [slosh01Url, slosh02Url, slosh03Url, slosh04Url, slosh05Url],
    trims: [1, 1, 1, 1, 1],
    gain: SLOSH_GAIN,
    counter: "slosh"
  },
  spill: {
    keys: ["imp_spill_1", "imp_spill_2", "imp_spill_3", "imp_spill_4", "imp_spill_5", "imp_spill_6", "imp_spill_7"],
    urls: [spill01Url, spill02Url, spill03Url, spill04Url, spill05Url, spill06Url, spill07Url],
    trims: [1, 1, 1, 1, 1, 1, 1],
    gain: SPILL_SPLASH_GAIN,
    counter: "spill"
  },
  powder: {
    keys: ["imp_powder_1", "imp_powder_2", "imp_powder_3", "imp_powder_4", "imp_powder_5", "imp_powder_6", "imp_powder_7"],
    urls: [powder01Url, powder02Url, powder03Url, powder04Url, powder05Url, powder06Url, powder07Url],
    trims: [1, 1, 1, 1, 1, 1, 1],
    gain: POWDER_GAIN,
    counter: "powder"
  }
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

function propMaterialKind(prop) {
  if (!prop) return "wood";
  if (prop.name === "crate") return "wood";
  if (prop.name === "bucket") return "metal_big";
  if (prop.name === "wrench" || prop.tuning.sound === "tin") return "metal_small";
  if (prop.tuning.sound === "bedding") return "bedding";
  if (prop.tuning.sound === "book") return "soft";
  if (prop.tuning.sound === "glass") return "glass";
  return "wood";
}

function isMetalSurface(mat) {
  return mat === "metal" || mat === "metal_big" || mat === "metal_small";
}

export function startImpacts(ctx) {
  if (audioState.impactDecodePromise) return audioState.impactDecodePromise;
  var promises = [];
  var groupNames = Object.keys(GROUPS);
  for (var i = 0; i < groupNames.length; i++) {
    var grp = GROUPS[groupNames[i]];
    for (var j = 0; j < grp.keys.length; j++) {
      promises.push(loadBuffer(grp.keys[j], grp.urls[j]));
    }
  }
  audioState.impactDecodePromise = Promise.all(promises).then(function (results) {
    var allOk = true;
    for (var k = 0; k < results.length; k++) {
      if (!results[k]) {
        allOk = false;
        break;
      }
    }
    audioState.impactBuffersReady = allOk;
  }).catch(function (err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[audio] Impacts startup error:", err);
    }
  });
  return audioState.impactDecodePromise;
}

export function updateImpacts(_dt) {
  var worldBusGain = Math.max(0, audioTuning.worldImpactsGain);
  audioState.metrics.worldBusGain = worldBusGain;
  var ctx = audioState.ctx;
  if (ctx && audioState.started && audioState.buses.worldBus) {
    smoothParam(audioState.buses.worldBus.gain, worldBusGain, ctx.currentTime);
  }
}

export function setImpactSettleGrace(ms) {
  audioState.impacts.settleUntil = Math.max(
    audioState.impacts.settleUntil,
    performance.now() + Math.max(0, ms || 0)
  );
}

export function resetPropImpactCooldown(prop) {
  if (!prop) return;
  audioState.impacts.propCooldownUntil.delete(prop);
  audioState.impacts.splashCooldownUntil.delete(prop);
}

export function resetImpactState(settleMs) {
  var imp = audioState.impacts;
  imp.settleUntil = settleMs > 0 ? performance.now() + settleMs : 0;
  imp.propCooldownUntil = new WeakMap();
  imp.jointCooldownUntil = new WeakMap();
  imp.splashCooldownUntil = new WeakMap();
}

export function computeImpactSpatial(localX, localZ, opts) {
  opts = opts || {};
  var dist = Math.hypot(localX - player.x, localZ - player.z);
  var distT = clamp01((dist - IMPACT_DIST_NEAR_M) /
    Math.max(0.01, IMPACT_DIST_FAR_M - IMPACT_DIST_NEAR_M));
  var distMul = lerp(1.0, IMPACT_DIST_FAR_MUL, distT);
  var pan = computeBoatLocalPan(localX, localZ, IMPACT_MAX_PAN);

  var playerIn = audioState.metrics.insideFactor > 0.5;
  var sourceIn = opts.alwaysOutside ? false : isInsideCabin(localX, localZ, opts.localY);
  var crossDoor = !opts.isDoorThreshold && (playerIn !== sourceIn);
  var cutoffHz = 0;
  var muffleGain = 1.0;

  if (crossDoor) {
    var shutFactor = 1 - audioState.metrics.doorOpen;
    var shutHz = Math.min(audioTuning.cabinShutCutoffHz, IMPACT_CROSS_DOOR_OPEN_HZ);
    cutoffHz = logLerp(IMPACT_CROSS_DOOR_OPEN_HZ, shutHz, shutFactor);
    muffleGain = lerp(IMPACT_CROSS_DOOR_OPEN_MUL, IMPACT_CROSS_DOOR_SHUT_MUL, shutFactor);
  }

  return {
    pan: pan,
    distMul: distMul,
    crossDoor: crossDoor,
    cutoffHz: cutoffHz,
    muffleGain: muffleGain
  };
}

function playImpactGroup(groupName, strength, spatial, opts) {
  var imp = audioState.impacts;
  var bus = audioState.buses.worldBus;
  var grp = GROUPS[groupName];
  if (!grp || !bus || !audioState.ctx || !audioState.started) return false;
  if (imp.activeVoices >= IMPACT_MAX_VOICES) return false;

  var idx = pickVariant(groupName, grp.keys);
  if (idx < 0) return false;
  var buf = audioState.buffers[grp.keys[idx]];
  if (!buf) return false;

  opts = opts || {};
  var trim = grp.trims[idx] != null ? grp.trims[idx] : 1.0;
  var curve = 0.22 + 0.78 * Math.pow(clamp01(strength), 0.85);
  var softMul = opts.softMul != null ? opts.softMul : 1.0;
  var layerMul = opts.layerMul != null ? opts.layerMul : 1.0;
  var gain = grp.gain * trim * curve * spatial.distMul * spatial.muffleGain * softMul * layerMul;

  var lowpassHz = 0;
  if (spatial.cutoffHz > 0) lowpassHz = spatial.cutoffHz;
  if (opts.lowpassHz > 0) {
    lowpassHz = lowpassHz > 0 ? Math.min(lowpassHz, opts.lowpassHz) : opts.lowpassHz;
  }

  var decremented = false;
  function releaseVoice() {
    if (decremented) return;
    decremented = true;
    imp.activeVoices = Math.max(0, imp.activeVoices - 1);
  }

  imp.activeVoices += 1;
  var src = playOneShot(buf, bus, {
    gain: gain,
    rate: opts.rate != null ? opts.rate : 1.0,
    pan: spatial.pan,
    pitchJitter: opts.pitchJitter != null ? opts.pitchJitter : IMPACT_PITCH_JITTER,
    gainJitter: opts.gainJitter != null ? opts.gainJitter : IMPACT_GAIN_JITTER,
    offset: IMPACT_ONESHOT_OFFSET_SEC,
    fadeIn: IMPACT_ONESHOT_FADEIN_SEC,
    lowpassHz: lowpassHz,
    duration: opts.duration,
    fadeOut: opts.fadeOut,
    onEnded: releaseVoice
  });
  if (!src) {
    releaseVoice();
    return false;
  }

  imp.counts[grp.counter] += 1;
  imp.lastLabel = opts.label || groupName;
  imp.lastStrength = clamp01(strength);
  imp.lastMuffled = !!spatial.crossDoor;
  imp.lastPan = spatial.pan;
  imp.lastDistMul = spatial.distMul;
  imp.lastCutoffHz = lowpassHz;
  imp.lastGain = gain;
  imp.lastRate = opts.rate != null ? opts.rate : 1.0;
  return true;
}

function playPropMaterialLayer(prop, otherMaterial, strength, spatial, opts) {
  opts = opts || {};
  var isCloth = prop.tuning.sound === "bedding";
  if (isCloth || otherMaterial === "bedding") {
    var kg = Math.max(0.1, prop.mass);
    return playImpactGroup("thump", strength, spatial, {
      rate: IMPACT_THUMP_RATE * Math.pow(kg, -IMPACT_THUMP_RATE_POW),
      layerMul: (isCloth ? IMPACT_THUMP_CLOTH_MUL : 1) * (IMPACT_THUMP_MASS_BASE + IMPACT_THUMP_MASS_SLOPE * Math.sqrt(kg)),
      label: "thump"
    });
  }
  var name = prop ? prop.name : "";
  if (otherMaterial === "window") return playWindowHit(prop, strength, spatial, opts);
  var isSoft = otherMaterial === "soft";
  var softMul = isSoft ? IMPACT_SOFT_SURFACE_MUL : 1.0;
  var lpHz = isSoft ? IMPACT_SOFT_SURFACE_LP_HZ : 0;
  var layerMul = opts.layerMul != null ? opts.layerMul : 1.0;

  if (name === "crate") {
    var okCrate = playImpactGroup("crate", strength, spatial, {
      softMul: softMul,
      lowpassHz: lpHz,
      layerMul: layerMul,
      label: isSoft ? "crate(soft)" : "crate"
    });
    if (!opts.skipAccent && isMetalSurface(otherMaterial) && strength >= 0.45) {
      playImpactGroup("metalSmall", strength * 0.7, spatial, {
        softMul: 1.0,
        layerMul: layerMul * 0.38,
        label: "crate+metal"
      });
    }
    return okCrate;
  }

  if (name === "bucket") {
    var grpName = strength >= 0.35 ? "metalBig" : "metalSmall";
    return playImpactGroup(grpName, strength, spatial, {
      softMul: softMul,
      lowpassHz: lpHz,
      layerMul: layerMul,
      label: isSoft ? "bucket(soft)" : (grpName === "metalBig" ? "bucket" : "bucketTap")
    });
  }

  if (name === "wrench") {
    var useClank = isMetalSurface(otherMaterial) || strength < 0.28;
    var wGrp = useClank ? "metalSmall" : "wrench";
    return playImpactGroup(wGrp, strength, spatial, {
      softMul: softMul,
      lowpassHz: lpHz,
      layerMul: layerMul,
      label: isSoft ? "wrench(soft)" : (wGrp === "wrench" ? "wrench" : "wrenchClank")
    });
  }

  if (prop && prop.tuning.sound === "glass") {
    return playImpactGroup("glass", strength, spatial, {
      softMul: softMul, lowpassHz: lpHz, layerMul: layerMul, label: isSoft ? "glass(soft)" : "glass"
    });
  }

  if (prop && prop.tuning.sound === "tin") {
    return playImpactGroup("metalSmall", strength, spatial, {
      rate: IMPACT_TIN_RATE * (prop.tuning.pitch || 1),
      softMul: softMul,
      lowpassHz: lpHz,
      layerMul: layerMul * IMPACT_TIN_MUL * (prop.tuning.loudness || 1),
      label: isSoft ? "tin(soft)" : "tin"
    });
  }

  if (prop && prop.tuning.sound === "book") {
    playImpactGroup("crate", strength, spatial, {
      rate: IMPACT_BOOK_KNOCK_RATE, softMul: softMul, layerMul: layerMul * IMPACT_BOOK_KNOCK_MUL, label: "bookKnock"
    });
    return playImpactGroup("thump", strength, spatial, {
      rate: IMPACT_BOOK_RATE, softMul: softMul, layerMul: layerMul * IMPACT_BOOK_MUL, label: "book"
    });
  }

  var isChair = !!prop && prop.tuning.sound === "chair";
  return playImpactGroup("crate", strength, spatial, {
    rate: isChair ? IMPACT_CHAIR_RATE : 1.0,
    softMul: softMul,
    lowpassHz: lpHz,
    layerMul: layerMul * (isChair ? IMPACT_CHAIR_MUL : 1.0),
    label: isChair ? "chair" : "prop"
  });
}

// A pane never breaks. Something soft only thumps on it; anything hard gives its own
// knock and a tink, lower the bigger it is. The oil bottle is all tink already.
function playWindowHit(prop, strength, spatial, opts) {
  var kind = propMaterialKind(prop);
  if (kind === "soft" || kind === "glass" || prop.figure) return playPropMaterialLayer(prop, "wood", strength, spatial, opts);
  var hit = WINDOW_HIT[kind === "metal_small" ? "light" : prop.mass < 3 ? "middling" : "heavy"];
  var layerMul = opts.layerMul != null ? opts.layerMul : 1.0;
  playPropMaterialLayer(prop, "wood", strength, spatial, { layerMul: layerMul * hit.knock });
  return playImpactGroup("window", strength, spatial, { rate: hit.rate, layerMul: layerMul * hit.tink, label: "window" });
}

function cooldownKey(prop) {
  return prop && prop.whole && prop.tuning.sharedThump ? prop.whole : prop;
}
export function notifyPropImpact(info) {
  if (!info || !info.propA || !audioState.started || !audioState.impactBuffersReady) {
    return false;
  }
  var imp = audioState.impacts;
  var now = performance.now();
  var force = !!info.force;

  if (!force && now < imp.settleUntil) return false;

  var anyHeld = !!(info.isHeldA || info.isHeldB);
  var minSpeed = anyHeld ? IMPACT_HELD_MIN_SPEED : IMPACT_UNHELD_MIN_SPEED;
  if (!force && !(info.impactSpeed >= minSpeed)) return false;

  var cooldownMs = anyHeld ? IMPACT_HELD_COOLDOWN_MS : IMPACT_UNHELD_COOLDOWN_MS;
  // The figure's arms and legs share one cooldown, or a fall would be a drum roll.
  var keyA = cooldownKey(info.propA), keyB = cooldownKey(info.propB);
  if (!force) {
    var untilA = imp.propCooldownUntil.get(keyA) || 0;
    if (now < untilA) return false;
    if (info.propB) {
      var untilB = imp.propCooldownUntil.get(keyB) || 0;
      if (now < untilB) return false;
    }
  }

  var strength = clamp01(
    (info.impactSpeed - minSpeed) / Math.max(0.1, IMPACT_UNHELD_MAX_SPEED - minSpeed)
  );
  var spatial = computeImpactSpatial(info.localX || 0, info.localZ || 0, {
    alwaysOutside: false,
    isDoorThreshold: false,
    localY: info.localY
  });

  var played = false;
  if (info.propB) {
    var p1 = playPropMaterialLayer(info.propA, propMaterialKind(info.propB), strength, spatial, {
      layerMul: 0.90,
      skipAccent: true
    });
    var p2 = playPropMaterialLayer(info.propB, propMaterialKind(info.propA), strength, spatial, {
      layerMul: IMPACT_PAIR_SECOND_MUL,
      skipAccent: true
    });
    played = p1 || p2;
  } else {
    played = playPropMaterialLayer(info.propA, info.surfaceMaterial || "wood", strength, spatial, {
      layerMul: 1.0
    });
  }

  if (played) {
    imp.propCooldownUntil.set(keyA, now + cooldownMs);
    if (info.propB) imp.propCooldownUntil.set(keyB, now + cooldownMs);
  }
  return played;
}

// Two matching spots meeting (the chair's rail under the door handle): the
// prop's own knock with a small metal click on top.
function playMagnet(prop, knock, click, localX, localZ, label) {
  if (!prop || !audioState.started || !audioState.impactBuffersReady) return false;
  var spatial = computeImpactSpatial(localX, localZ, { isDoorThreshold: true });
  // Metal on a metal hook is all click.
  var a = prop.tuning.sound !== "tin" &&
    playPropMaterialLayer(prop, "wood", knock, spatial, { layerMul: MAGNET_KNOCK_MUL });
  var b = playImpactGroup("metalSmall", click, spatial, { layerMul: MAGNET_CLICK_MUL, label: label });
  return a || b;
}
export function notifyMagnetClick(prop, localX, localZ) {
  return playMagnet(prop, 0.4, 0.3, localX, localZ, "magnet");
}
export function notifyMagnetRattle(prop, shake, localX, localZ) {
  var strength = clamp01(0.1 + shake * 0.35);
  return playMagnet(prop, strength, strength, localX, localZ, "rattle");
}

export function notifyLighterClick(strength, localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("lighter", strength, computeImpactSpatial(localX, localZ, { localY: localY }), { label: "lighter" });
}

/** The stove's burner catching. */
export function notifyBurnerCatch(localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("burner", 1, computeImpactSpatial(localX, localZ, { localY: localY }), { label: "burner" });
}

/** The tap's lever at the end of its way: a small clank, lower as it shuts. */
export function notifyTapLever(on, localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("metalSmall", 0.4, computeImpactSpatial(localX, localZ, { localY: localY }),
    { rate: TAP_CLICK.rate * (on ? 1 : 0.9), layerMul: TAP_CLICK.mul, label: "tapLever" });
}

/** Water slapping the side of what it is in, and spilled water landing (`splashes.js`). */
export function notifySlosh(strength, rate, share, localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("slosh", strength, computeImpactSpatial(localX, localZ, { localY: localY }), { rate: rate, layerMul: share, label: "slosh" });
}
/** `sound`: { rate, length (s of the clip), fadeOut }. */
export function notifySpillSplash(strength, sound, localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("spill", strength, computeImpactSpatial(localX, localZ, { localY: localY }),
    { rate: sound.rate, duration: sound.length, fadeOut: sound.fadeOut, label: "spill" });
}

/** A scoop of coffee or tea landing (`splashes.js`). */
export function notifyPowder(localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("powder", 1, computeImpactSpatial(localX, localZ, { localY: localY }), { label: "powder" });
}

/** The kettle's lid, jumping as it boils. */
export function notifyLidRattle(localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("metalSmall", 0.2, computeImpactSpatial(localX, localZ, { localY: localY }),
    { rate: LID_RATTLE.rate, layerMul: LID_RATTLE.mul, label: "lidRattle" });
}

/** The compass's lid: the lighter's click, pitched below it. */
export function notifyCompassLid(strength, localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("lighter", strength, computeImpactSpatial(localX, localZ, { localY: localY }),
    { rate: COMPASS_LID.pitch, label: "compassLid" });
}

/** The notebook shut in the hand: the thump it makes when it lands, soft. */
export function notifyBookShut(localX, localZ, localY) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("thump", BOOK_SHUT, computeImpactSpatial(localX, localZ, { localY: localY }),
    { rate: IMPACT_BOOK_RATE, layerMul: IMPACT_BOOK_MUL, label: "bookShut" });
}

/** One soft tink of a bottle rolling. */
export function notifyGlassRoll(strength, spatial) {
  if (!audioState.started || !audioState.impactBuffersReady) return false;
  return playImpactGroup("glass", strength, spatial, { layerMul: GLASS_ROLL_TICK_MUL, label: "glassRoll" });
}

export function notifyJointSlam(item, stopKind, omegaAbs, localX, localZ, opts) {
  if (!item || !audioState.started || !audioState.impactBuffersReady) return false;
  opts = opts || {};
  var imp = audioState.impacts;
  var now = performance.now();
  var force = !!opts.force;

  if (!force && now < imp.settleUntil) return false;
  if (!force) {
    var until = imp.jointCooldownUntil.get(item) || 0;
    if (now < until) return false;
  }

  var isDoor = item.name === "cabin door";
  var isHatch = item.name === "fore hatch";
  var isDrawer = item.preset === "drawer";
  var isOpen = stopKind === "open";
  var minW = isDrawer ? SLAM_DRAWER_MIN_SPEED : isOpen
    ? SLAM_OPEN_MIN_OMEGA
    : (isHatch ? SLAM_HATCH_CLOSE_MIN_OMEGA : SLAM_DOOR_CLOSE_MIN_OMEGA);
  var maxW = isDrawer ? SLAM_DRAWER_MAX_SPEED : isOpen
    ? SLAM_OPEN_MAX_OMEGA
    : (isHatch ? SLAM_HATCH_CLOSE_MAX_OMEGA : SLAM_DOOR_CLOSE_MAX_OMEGA);

  if (!force && !(omegaAbs >= minW)) return false;

  var strength = clamp01((omegaAbs - minW) / Math.max(0.05, maxW - minW));
  var spatial = computeImpactSpatial(localX || 0, localZ || 0, {
    alwaysOutside: false,
    isDoorThreshold: isDoor
  });
  var grpName = isHatch ? "hatchSlam" : "doorSlam";
  var rate = (isHatch ? SLAM_HATCH_RATE : 1.0) * (isOpen ? SLAM_OPEN_RATE_MUL : 1.0);
  var layerMul = isOpen ? SLAM_OPEN_GAIN_MUL : 1.0;

  if (isDrawer) {
    grpName = "crate";
    rate = isOpen ? SLAM_DRAWER_OPEN_RATE : SLAM_DRAWER_RATE;
    layerMul = isOpen ? SLAM_DRAWER_OPEN_GAIN_MUL : SLAM_DRAWER_GAIN_MUL;
  }

  var played = playImpactGroup(grpName, strength, spatial, {
    rate: rate,
    layerMul: layerMul,
    label: (isDrawer ? "drawer" : isHatch ? "hatch" : "door") + (isOpen ? "Open" : "Slam")
  });

  if (played) {
    imp.jointCooldownUntil.set(item, now + SLAM_COOLDOWN_MS);
    if (!isOpen) {
      imp.lastCloseSlam[item.name] = { clock: audioState.player.clock, omega: omegaAbs };
    }
    if (isHatch && !isOpen && strength >= SLAM_HATCH_CREAK_MIN_STRENGTH) {
      triggerBoatCreak("impact", {
        gain: 0.32 + 0.30 * strength,
        pan: spatial.pan * 0.7
      });
    }
  }
  return played;
}

export function notifyWaterSplash(prop, entrySpeed, localX, localZ, opts) {
  if (!prop || !audioState.started || !audioState.impactBuffersReady) return false;
  opts = opts || {};
  var imp = audioState.impacts;
  var now = performance.now();
  var force = !!opts.force;

  if (!force) {
    var until = imp.splashCooldownUntil.get(prop) || 0;
    if (now < until) return false;
  }

  var strength = clamp01(
    (entrySpeed - SPLASH_SPEED_MIN) / Math.max(0.1, SPLASH_SPEED_MAX - SPLASH_SPEED_MIN)
  );
  var spatial = computeImpactSpatial(localX || 0, localZ || 0, {
    alwaysOutside: true,
    isDoorThreshold: false
  });

  var isSmall = prop.name === "wrench" || prop.tuning.sound === "tin" || prop.tuning.sound === "bedding" || prop.tuning.sound === "book";
  var isBucket = prop.name === "bucket";
  var grpName = isSmall ? "splashSmall" : "splashBig";
  var played = playImpactGroup(grpName, strength, spatial, {
    rate: isBucket ? SPLASH_BUCKET_RATE : 1.0,
    layerMul: isBucket ? SPLASH_BUCKET_GAIN_MUL : 1.0,
    label: isSmall ? "splashSm" : (isBucket ? "splashBkt" : "splashBig")
  });

  if (played) {
    imp.splashCooldownUntil.set(prop, now + SPLASH_COOLDOWN_MS);
  }
  return played;
}
