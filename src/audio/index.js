/**
 * @module audio/index
 * Public facade for Out-At-Sea's audio system (Slice 1: foundation + spatial
 * surroundings + opt-in `?audioDebug=1` tuner).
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
import { initAudioDebugPanel, updateAudioDebugPanel } from "./debugPanel.js";

export { setAudioMuted, toggleAudioMute };

export function initAudioSystem() {
  initAudio();
  initAudioDebugPanel();
  computeSurroundingsMix();
}

export function startAudioOnPlay() {
  unlockAndStartAudio(function (ctx) {
    startSurroundings(ctx);
  });
}

export function updateAudio(dt) {
  updateSurroundings(dt);
  updateAudioDebugPanel();
}

export function getAudioSnapshot() {
  var m = audioState.metrics;
  return {
    supported: audioState.supported,
    ctxState: audioState.ctx ? audioState.ctx.state : "none",
    unlocked: audioState.unlocked,
    started: audioState.started,
    muted: audioState.muted,
    backgrounded: audioState.backgrounded,
    buffersReady: audioState.buffersReady,
    decodedCount: audioState.decodedCount,
    decodeErrors: audioState.decodeErrors,
    tuning: {
      masterGain: audioTuning.masterGain,
      mainGain: audioTuning.mainGain,
      engineGain: audioTuning.engineGain,
      waterLapScale: audioTuning.waterLapScale,
      masterCutoffHz: audioTuning.masterCutoffHz,
      vestibuleShutCutoffHz: audioTuning.vestibuleShutCutoffHz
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
      engineGain: m.engineGain,
      enginePan: m.enginePan,
      doorLeak: m.doorLeak
    }
  };
}
