/**
 * @module audio/index
 * Public facade for Out-At-Sea's audio system (Slice 1: foundation + spatial
 * surroundings; Slice 2: roll-reactive boat creaks, deck knocks & lap swell;
 * opt-in `?audioDebug=1` tuner).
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
import { initAudioDebugPanel, updateAudioDebugPanel } from "./debugPanel.js";

export {
  notifyDeckPropLanding,
  resetCreakCooldowns,
  setAudioMuted,
  toggleAudioMute,
  triggerBoatCreak
};

export function initAudioSystem() {
  initAudio();
  initAudioDebugPanel();
  computeSurroundingsMix();
  updateBoatCreaks(0);
}

export function startAudioOnPlay() {
  unlockAndStartAudio(function (ctx) {
    startSurroundings(ctx);
    startBoatCreaks(ctx);
  });
}

export function updateAudio(dt) {
  updateSurroundings(dt);
  updateBoatCreaks(dt);
  updateAudioDebugPanel();
}

export function getAudioSnapshot() {
  var m = audioState.metrics;
  var c = audioState.creaks;
  return {
    supported: audioState.supported,
    ctxState: audioState.ctx ? audioState.ctx.state : "none",
    unlocked: audioState.unlocked,
    started: audioState.started,
    muted: audioState.muted,
    backgrounded: audioState.backgrounded,
    buffersReady: audioState.buffersReady,
    boatBuffersReady: audioState.boatBuffersReady,
    decodedCount: audioState.decodedCount,
    decodeErrors: audioState.decodeErrors,
    tuning: {
      masterGain: audioTuning.masterGain,
      mainGain: audioTuning.mainGain,
      engineGain: audioTuning.engineGain,
      waterLapScale: audioTuning.waterLapScale,
      boatCreaksGain: audioTuning.boatCreaksGain,
      masterCutoffHz: audioTuning.masterCutoffHz,
      vestibuleShutCutoffHz: audioTuning.vestibuleShutCutoffHz
    },
    creaks: {
      lastType: c.lastType,
      activeUntil: c.activeUntil,
      footDist: c.footDist,
      counts: {
        weak: c.counts.weak,
        strong: c.counts.strong,
        impact: c.counts.impact
      }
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
      rollDeg: m.rollDeg,
      rollRate: m.rollRate
    }
  };
}
