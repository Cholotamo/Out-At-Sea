/**
 * @module audio/index
 * Public facade for Out-At-Sea's audio system (Slice 1: foundation + spatial
 * surroundings; Slice 2: roll-reactive boat creaks, deck knocks & lap swell;
 * Slice 3: material impacts, door/hatch slams & water splashes; Slice 4:
 * continuous prop drag, bucket roll & hinge creaks; Slice 5: footsteps, pocket
 * rustles & latch clicks; opt-in `?audioDebug=1`
 * tuner).
 */

import { audioTuning } from "../config/audio.js";
import { audioState } from "../state/audio.js";
import {
  initAudio,
  setAudioMuted,
  toggleAudioMute,
  unlockAndStartAudio
} from "./engine.js";
import {
  computeSurroundingsMix,
  startSurroundings,
  updateSurroundings
} from "./surroundings.js";
import {
  notifyDeckPropLanding,
  resetCreakCooldowns,
  startBoatCreaks,
  triggerBoatCreak,
  updateBoatCreaks
} from "./boatCreaks.js";
import {
  notifyJointSlam,
  notifyCompassLid,
  notifyLighterClick,
  notifyMagnetClick,
  notifyMagnetRattle,
  notifyPropImpact,
  notifyWaterSplash,
  notifyBookShut,
  resetImpactState,
  startImpacts,
  updateImpacts
} from "./impacts.js";
import {
  startContinuous,
  stopAllContinuousVoices,
  updateContinuous
} from "./continuous.js";
import { playBookSound, startPlayerSounds, updatePlayerSounds } from "./playerSounds.js";
import { initAudioDebugPanel, updateAudioDebugPanel } from "./debugPanel.js";

export {
  notifyDeckPropLanding,
  notifyJointSlam,
  notifyCompassLid,
  notifyLighterClick,
  notifyMagnetClick,
  notifyMagnetRattle,
  notifyPropImpact,
  notifyWaterSplash,
  notifyBookShut,
  playBookSound,
  resetCreakCooldowns,
  resetImpactState,
  setAudioMuted,
  stopAllContinuousVoices,
  toggleAudioMute,
  triggerBoatCreak
};

export function initAudioSystem() {
  initAudio();
  initAudioDebugPanel();
  computeSurroundingsMix();
  updatePlayerSounds(0);
  updateBoatCreaks(0);
  updateImpacts(0);
  updateContinuous(0);
}

export function startAudioOnPlay() {
  unlockAndStartAudio(function (ctx) {
    startSurroundings(ctx);
    startBoatCreaks(ctx);
    startImpacts(ctx);
    startContinuous(ctx);
    startPlayerSounds();
  });
}

export function updateAudio(dt) {
  updateSurroundings(dt);
  updatePlayerSounds(dt);
  updateBoatCreaks(dt);
  updateImpacts(dt);
  updateContinuous(dt);
  updateAudioDebugPanel();
}

export function getAudioSnapshot() {
  var m = audioState.metrics;
  var c = audioState.creaks;
  var imp = audioState.impacts;
  var cont = audioState.continuous;
  var ps = audioState.player;
  var voicesOut = {};
  var vIds = Object.keys(cont.voices);
  for (var i = 0; i < vIds.length; i++) {
    var id = vIds[i];
    var v = cont.voices[id];
    voicesOut[id] = {
      active: !!v.active,
      currentGain: v.currentGain,
      currentRate: v.currentRate,
      muffled: !!v.muffled,
      cutoffHz: v.cutoffHz,
      pan: v.pan,
      distMul: v.distMul,
      variantIdx: v.variantIdx,
      startOffset: v.startOffset
    };
  }
  return {
    supported: audioState.supported,
    ctxState: audioState.ctx ? audioState.ctx.state : "none",
    unlocked: audioState.unlocked,
    started: audioState.started,
    muted: audioState.muted,
    backgrounded: audioState.backgrounded,
    buffersReady: audioState.buffersReady,
    boatBuffersReady: audioState.boatBuffersReady,
    impactBuffersReady: audioState.impactBuffersReady,
    continuousBuffersReady: audioState.continuousBuffersReady,
    playerBuffersReady: audioState.playerBuffersReady,
    decodedCount: audioState.decodedCount,
    decodeErrors: audioState.decodeErrors,
    tuning: {
      masterGain: audioTuning.masterGain,
      mainGain: audioTuning.mainGain,
      engineGain: audioTuning.engineGain,
      waterLapScale: audioTuning.waterLapScale,
      boatCreaksGain: audioTuning.boatCreaksGain,
      worldImpactsGain: audioTuning.worldImpactsGain,
      worldContinuousGain: audioTuning.worldContinuousGain,
      playerGain: audioTuning.playerGain,
      masterCutoffHz: audioTuning.masterCutoffHz,
      cabinShutCutoffHz: audioTuning.cabinShutCutoffHz
    },
    creaks: {
      lastType: c.lastType,
      activeUntil: c.activeUntil,
      counts: {
        weak: c.counts.weak,
        strong: c.counts.strong,
        impact: c.counts.impact
      }
    },
    impacts: {
      activeVoices: imp.activeVoices,
      lastLabel: imp.lastLabel,
      lastStrength: imp.lastStrength,
      lastMuffled: imp.lastMuffled,
      lastPan: imp.lastPan,
      lastDistMul: imp.lastDistMul,
      lastCutoffHz: imp.lastCutoffHz,
      lastGain: imp.lastGain,
      counts: {
        crate: imp.counts.crate,
        metalBig: imp.counts.metalBig,
        metalSmall: imp.counts.metalSmall,
        wrench: imp.counts.wrench,
        thump: imp.counts.thump,
        lighter: imp.counts.lighter,
        glass: imp.counts.glass,
        window: imp.counts.window,
        doorSlam: imp.counts.doorSlam,
        hatchSlam: imp.counts.hatchSlam,
        splashBig: imp.counts.splashBig,
        splashSmall: imp.counts.splashSmall
      }
    },
    continuous: {
      activeCount: cont.activeCount,
      activeSummary: cont.activeSummary,
      lastActiveKey: cont.lastActiveKey,
      variantPicks: Object.assign({}, cont.variantPicks),
      voices: voicesOut
    },
    player: {
      footSide: ps.footSide,
      clips: Object.assign({}, ps.clips),
      counts: Object.assign({}, ps.counts)
    },
    metrics: {
      insideFactor: m.insideFactor,
      doorOpen: m.doorOpen,
      enclosure: m.enclosure,
      railFactor: m.railFactor,
      lookDown: m.lookDown,
      outdoorCutoffHz: m.outdoorCutoffHz,
      masterCutoffHz: m.masterCutoffHz,
      mainGain: m.mainGain,
      waterLapGain: m.waterLapGain,
      waterLapPan: m.waterLapPan,
      waterLapRollMul: m.waterLapRollMul,
      engineGain: m.engineGain,
      enginePan: m.enginePan,
      doorLeak: m.doorLeak,
      boatBusGain: m.boatBusGain,
      worldBusGain: m.worldBusGain,
      worldContinuousBusGain: m.worldContinuousBusGain,
      rollDeg: m.rollDeg,
      rollRate: m.rollRate
    }
  };
}
