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
 * @property {number} mainGain
 * @property {number} waterLapGain
 * @property {number} waterLapPan
 * @property {number} engineGain
 * @property {number} enginePan
 * @property {number} doorLeak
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
    mainGain: 0,
    waterLapGain: 0,
    waterLapPan: 0,
    engineGain: 0,
    enginePan: 0,
    doorLeak: 0
  }
};
