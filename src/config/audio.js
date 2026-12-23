/**
 * @module config/audio
 * Tunable master mix, warmth filter, gapless crossfade looper, spatial water
 * lap, midship engine bed, and cabin vestibule / door muffling constants.
 *
 * Default bed gains compensate for the measured source levels in
 * `src/assets/sounds/ambience/` (mean / peak):
 *   - ambience_main_loop.mp3:   -31.5 dB / -11.8 dB
 *   - ambience_engine_loop.mp3: -37.7 dB / -19.2 dB (~6.2 dB quieter than main)
 *   - water_lap_loop.mp3:       -34.4 dB /  -8.4 dB (~2.9 dB quieter mean, peakier)
 *
 * `audioTuning` is mutated live only by the opt-in `?audioDebug=1` phone
 * tuner so default constants stay immutable for reset and copying back.
 */

/* ================= Master tone & lifecycle ================= */
export var AUDIO_MASTER_GAIN = 0.9;
export var AUDIO_MASTER_LOWPASS_HZ = 6500;
export var AUDIO_MASTER_LOWPASS_Q = 0.707;
export var AUDIO_FADE_IN_SEC = 1.2;
export var AUDIO_MUTE_RAMP_SEC = 0.08;
export var AUDIO_BG_RAMP_SEC = 0.05;
export var AUDIO_PARAM_TAU = 0.08;

/* ================= Gapless MP3 crossfade looping ================= */
export var AUDIO_LOOP_TRIM_SEC = 0.06;
export var AUDIO_LOOP_XFADE_SEC = 2.0;
export var AUDIO_LOOP_LOOKAHEAD_SEC = 0.35;

/* ================= Base ambience bed gains =================
   Calibrated from volumedetect so main sits softly under everything,
   engine sits ~4.5-5 dB below main on open deck (warmer in vestibule),
   and water lap sweeps from subtle mid-deck to prominent at the rail. */
export var AMBIENCE_MAIN_GAIN = 0.60;
export var AMBIENCE_ENGINE_GAIN = 0.72;
export var AMBIENCE_WATER_LAP_BASE_GAIN = 0.28;
export var AMBIENCE_WATER_LAP_RAIL_GAIN = 1.00;

/* ================= Spatial water lap (boat-local world metres) ================= */
export var WATER_LAP_EDGE_NEAR_M = 0.65;
export var WATER_LAP_EDGE_FAR_M = 3.6;
export var WATER_LAP_MAX_PAN = 0.60;
export var WATER_LAP_LOOK_DOWN_START_RAD = -0.15;
export var WATER_LAP_LOOK_DOWN_FULL_RAD = -0.85;
export var WATER_LAP_LOOK_DOWN_BOOST = 0.24;
export var WATER_LAP_CALM_MUL = 0.65;
// Matches HULL_STATIONS z range (-7.0..7.15) * BOAT_SCALE (1.5).
export var HULL_BOW_Z = -10.5;
export var HULL_STERN_Z = 10.725;

/* ================= Spatial engine bed (midship deckhouse/funnel) ================= */
export var ENGINE_POS = { x: -0.45, z: 0.75 };
export var ENGINE_NEAR_DIST_M = 2.2;
export var ENGINE_FAR_DIST_M = 10.5;
export var ENGINE_FAR_GAIN_MUL = 0.50;
export var ENGINE_MAX_PAN = 0.40;
export var ENGINE_VESTIBULE_BOOST = 0.25;
export var ENGINE_DOORWAY_POS = { x: -0.93, z: 3.94 };
export var ENGINE_DOOR_LEAK_RADIUS_M = 3.5;
export var ENGINE_DOOR_LEAK_BOOST = 0.18;

/* ================= Cabin vestibule & door muffling =================
   Matches vestibule walls in src/world/superstructure.js (world x -1.43..-0.43,
   z 2.52..3.92) and hinged cabin door in src/world/interactables.js. */
export var VESTIBULE_X_MIN = -1.43;
export var VESTIBULE_X_MAX = -0.43;
export var VESTIBULE_Z_MIN = 2.2;
export var VESTIBULE_Z_THRESH_IN = 3.55;
export var VESTIBULE_Z_THRESH_OUT = 4.10;
export var CABIN_DOOR_OPEN_RAD = 1.15;
export var VESTIBULE_OPEN_ENCLOSURE = 0.45;
export var OUTDOOR_OPEN_CUTOFF_HZ = 16000;
export var OUTDOOR_FILTER_Q = 0.707;
export var VESTIBULE_OPEN_CUTOFF_HZ = 2500;
export var VESTIBULE_SHUT_CUTOFF_HZ = 800;
export var VESTIBULE_MAIN_OPEN_MUL = 0.65;
export var VESTIBULE_MAIN_SHUT_MUL = 0.28;
export var VESTIBULE_LAP_OPEN_MUL = 0.60;
export var VESTIBULE_LAP_SHUT_MUL = 0.20;

/* ================= Slice 2: roll-reactive water lap ================= */
export var WATER_LAP_ROLL_REF_RAD = 2.5 * Math.PI / 180;
export var WATER_LAP_DIP_WEIGHT = 0.25;
export var WATER_LAP_MOTION_BOOST = 0.16;
export var WATER_LAP_SIDE_DIP_BOOST = 0.10;
export var WATER_LAP_ROLL_MUL_MIN = 0.92;
export var WATER_LAP_ROLL_MUL_MAX = 1.32;

/* ================= Slice 2: hull creaks & deck knocks =================
   Calibrated from volumedetect (mean / peak):
   - hull_creak_strong_rocking.mp3: -30.4 dB / -13.4 dB
   - hull_creak_weak_rocking.mp3:   -36.9 dB / -16.2 dB
   - hull_creak_weak_impact.mp3:    -45.5 dB / -16.1 dB */
export var BOAT_CREAKS_GAIN = 1.0;
export var BOAT_CREAK_VESTIBULE_BOOST = 0.20;
export var CREAK_ONESHOT_OFFSET_SEC = 0.04;
export var CREAK_ONESHOT_FADEIN_SEC = 0.018;

export var CREAK_WEAK_ROLL_RAD = 1.1 * Math.PI / 180;
export var CREAK_WEAK_RATE = 0.014;
export var CREAK_WEAK_GAIN_MIN = 0.52;
export var CREAK_WEAK_GAIN_MAX = 0.82;
export var CREAK_WEAK_COOLDOWN_MIN = 12;
export var CREAK_WEAK_COOLDOWN_MAX = 25;

export var CREAK_STRONG_ROLL_RAD = 2.1 * Math.PI / 180;
export var CREAK_STRONG_RATE = 0.022;
export var CREAK_STRONG_GAIN_MIN = 0.38;
export var CREAK_STRONG_GAIN_MAX = 0.68;
export var CREAK_STRONG_COOLDOWN_MIN = 18;
export var CREAK_STRONG_COOLDOWN_MAX = 30;

export var CREAK_ROCK_MAX_PAN = 0.32;
export var CREAK_ROCK_PAN_JITTER = 0.09;
export var CREAK_PITCH_JITTER = 0.07;
export var CREAK_GAIN_JITTER = 0.10;
export var CREAK_INIT_WEAK_DELAY_MIN = 3.0;
export var CREAK_INIT_WEAK_DELAY_MAX = 6.0;
export var CREAK_INIT_STRONG_DELAY_MIN = 8.0;
export var CREAK_INIT_STRONG_DELAY_MAX = 12.0;

/* ================= Slice 2: occasional deck-impact creak ================= */
export var CREAK_FOOT_STRIDE_M = 1.0;
export var CREAK_FOOT_MIN_SPEED = 0.35;
export var CREAK_FOOT_CHANCE_BASE = 0.15;
export var CREAK_FOOT_CHANCE_CARRY_BONUS = 0.09;
export var CREAK_FOOT_COOLDOWN_MIN = 4.0;
export var CREAK_FOOT_COOLDOWN_MAX = 6.0;
export var CREAK_FOOT_GAIN_MIN = 0.34;
export var CREAK_FOOT_GAIN_MAX = 0.46;
export var CREAK_FOOT_PAN = 0.08;
export var CREAK_IMPACT_COOLDOWN_SEC = 1.5;
export var CREAK_IMPACT_PAN_MAX = 0.55;
export var CREAK_PROP_GAIN_MIN = 0.36;
export var CREAK_PROP_GAIN_MAX = 0.88;

/* ================= Live tuning state (?audioDebug=1) ================= */
export var audioTuning = {
  masterGain: AUDIO_MASTER_GAIN,
  mainGain: AMBIENCE_MAIN_GAIN,
  engineGain: AMBIENCE_ENGINE_GAIN,
  waterLapScale: 1.0,
  boatCreaksGain: BOAT_CREAKS_GAIN,
  masterCutoffHz: AUDIO_MASTER_LOWPASS_HZ,
  vestibuleShutCutoffHz: VESTIBULE_SHUT_CUTOFF_HZ
};

export function resetAudioTuning() {
  audioTuning.masterGain = AUDIO_MASTER_GAIN;
  audioTuning.mainGain = AMBIENCE_MAIN_GAIN;
  audioTuning.engineGain = AMBIENCE_ENGINE_GAIN;
  audioTuning.waterLapScale = 1.0;
  audioTuning.boatCreaksGain = BOAT_CREAKS_GAIN;
  audioTuning.masterCutoffHz = AUDIO_MASTER_LOWPASS_HZ;
  audioTuning.vestibuleShutCutoffHz = VESTIBULE_SHUT_CUTOFF_HZ;
}
