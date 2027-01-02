/**
 * @module state/audio
 * Shared mutable Web Audio runtime state, bus references, decoded buffer cache,
 * non-repeating variant history (for later slices), crossfade loop voices, and
 * live spatial telemetry read by both `?audioDebug=1` and `?test=1`.
 */

/**
 * @typedef {Object} AudioBuses
 * @property {GainNode|null} masterGain
 * @property {GainNode|null} muteGain
 * @property {GainNode|null} visibilityGain
 * @property {DynamicsCompressorNode|null} masterCompressor
 * @property {BiquadFilterNode|null} masterLowpass
 * @property {GainNode|null} ambienceOutdoorGain
 * @property {BiquadFilterNode|null} ambienceOutdoorFilter
 * @property {GainNode|null} ambienceEngineGain
 * @property {GainNode|null} boatBus
 * @property {GainNode|null} worldBus
 * @property {GainNode|null} worldContinuousBus
 * @property {GainNode|null} playerBus
 */

/**
 * @typedef {Object} AudioMetrics
 * @property {number} enclosure
 * @property {number} insideFactor
 * @property {number} doorOpen
 * @property {number} railFactor
 * @property {number} lookDown
 * @property {number} outdoorCutoffHz
 * @property {number} masterCutoffHz
 * @property {number} outdoorLevel - what the cabin leaves of the loudness of things outside
 * @property {number} mainGain
 * @property {number} waterLapGain
 * @property {number} waterLapPan
 * @property {number} engineGain
 * @property {number} enginePan
 * @property {number} doorLeak
 * @property {number} boatBusGain
 * @property {number} waterLapRollMul
 * @property {number} rollDeg
 * @property {number} rollRate
 * @property {number} worldBusGain
 * @property {number} worldContinuousBusGain
 */

export var audioState = {
  supported: false,
  ctx: null,
  unlocked: false,
  started: false,
  muted: false,
  backgrounded: false,
  decodePromise: null,
  buffersReady: false,
  boatDecodePromise: null,
  boatBuffersReady: false,
  impactDecodePromise: null,
  impactBuffersReady: false,
  continuousDecodePromise: null,
  continuousBuffersReady: false,
  playerDecodePromise: null,
  playerBuffersReady: false,
  decodedCount: 0,
  decodeErrors: 0,
  buffers: Object.create(null),
  lastVariant: Object.create(null),
  /** @type {AudioBuses} */
  buses: {
    masterGain: null,
    muteGain: null,
    visibilityGain: null,
    masterCompressor: null,
    masterLowpass: null,
    ambienceOutdoorGain: null,
    ambienceOutdoorFilter: null,
    ambienceEngineGain: null,
    boatBus: null,
    worldBus: null,
    worldContinuousBus: null,
    playerBus: null
  },
  bedNodes: {
    mainGain: null,
    waterLapGain: null,
    waterLapPanner: null,
    engineGain: null,
    enginePanner: null
  },
  loops: {
    main: null,
    engine: null,
    waterLap: null
  },
  // Cues by name, and for each ambient sound the amount they add up to (`target`), where its fade
  // has got to (`level`) and how fast it moves (`perSec`). See audio/ambienceCues.js.
  ambience: {
    cues: Object.create(null),
    sounds: {
      harbour: { level: 1, target: 1, perSec: 0 },
      engine: { level: 1, target: 1, perSec: 0 },
      water: { level: 1, target: 1, perSec: 0 },
      creaks: { level: 1, target: 1, perSec: 0 },
      gulls: { level: 1, target: 1, perSec: 0 }
    }
  },
  // The bird of the last or present call: where it is (boat space), its loudness and pitch, the
  // cries still to come, how it reaches the player (`pan`, `gain`), and the seconds to the next cry and the next call.
  gulls: {
    decodePromise: null,
    buffersReady: false,
    x: 0,
    z: 0,
    loudness: 0,
    pitch: 1,
    pan: 0,
    gain: 0,
    queue: [],
    nextCry: 0,
    wait: 0,
    off: false,
    counts: { call: 0, full: 0, soft: 0 }
  },
  creaks: {
    activeUntil: 0,
    weakCooldownUntil: 0,
    strongCooldownUntil: 0,
    impactCooldownUntil: 0,
    footCooldownUntil: 0,
    peakRollRate: 0,
    lastType: null,
    lastAt: 0,
    counts: {
      weak: 0,
      strong: 0,
      impact: 0
    }
  },
  impacts: {
    activeVoices: 0,
    lastLabel: null,
    lastStrength: 0,
    lastMuffled: false,
    lastPan: 0,
    lastDistMul: 1,
    lastCutoffHz: 0,
    lastGain: 0,
    lastRate: 1,
    settleUntil: 0,
    propCooldownUntil: new WeakMap(),
    jointCooldownUntil: new WeakMap(),
    splashCooldownUntil: new WeakMap(),
    lastCloseSlam: Object.create(null),
    counts: {
      crate: 0,
      metalBig: 0,
      metalSmall: 0,
      wrench: 0,
      thump: 0,
      lighter: 0,
      burner: 0,
      glass: 0,
      window: 0,
      ropeCreak: 0,
      doorSlam: 0,
      hatchSlam: 0,
      splashBig: 0,
      splashSmall: 0,
      slosh: 0,
      spill: 0,
      powder: 0
    }
  },
  continuous: {
    voices: Object.create(null),
    activeCount: 0,
    activeSummary: "",
    variantPicks: Object.create(null),
    lastActiveKey: null
  },
  player: {
    clock: 0,
    clips: Object.create(null),
    footIndex: null,
    footSide: 1,
    footfall: false,
    stowed: { "-1": null, "1": null },
    latched: Object.create(null),
    latchChangedAt: Object.create(null),
    latchUntil: Object.create(null),
    counts: {
      step: 0,
      rustleIn: 0,
      rustleOut: 0,
      sit: 0,
      stand: 0,
      page: 0,
      latch: 0,
      unlatch: 0
    }
  },
  cabinDoorRef: null,
  insideLatched: false,
  /** @type {AudioMetrics} */
  metrics: {
    enclosure: 0,
    insideFactor: 0,
    doorOpen: 0,
    railFactor: 0,
    lookDown: 0,
    outdoorCutoffHz: 16000,
    masterCutoffHz: 6500,
    outdoorLevel: 1,
    mainGain: 0,
    waterLapGain: 0,
    waterLapPan: 0,
    engineGain: 0,
    enginePan: 0,
    doorLeak: 0,
    boatBusGain: 1,
    waterLapRollMul: 1,
    rollDeg: 0,
    rollRate: 0,
    worldBusGain: 1,
    worldContinuousBusGain: 1
  }
};
