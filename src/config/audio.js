/**
 * @module config/audio
 * Tunable master mix, warmth filter, gapless crossfade looper, spatial water
 * lap, midship engine bed, and cabin / door muffling constants.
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
   engine sits ~4.5-5 dB below main on open deck (warmer in the cabin),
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
export var ENGINE_CABIN_BOOST = 0.25;
export var ENGINE_DOORWAY_POS = { x: -0.93, z: 3.94 };
export var ENGINE_DOOR_LEAK_RADIUS_M = 3.5;
export var ENGINE_DOOR_LEAK_BOOST = 0.18;

/* ================= Cabin & door muffling =================
   The muffled zone is the whole cabin (bounds in config/cabin.js), easing in
   through the doorway from the aft deck. */
export var CABIN_Z_THRESH_IN = 3.55;
export var CABIN_Z_THRESH_OUT = 4.10;
export var CABIN_DOOR_OPEN_RAD = 1.15;
// Enclosure with the door open: half muffled by the door, quieter toward the bow.
export var CABIN_OPEN_ENCLOSURE = 0.45;
export var CABIN_OPEN_ENCLOSURE_FORE = 0.70;
export var OUTDOOR_OPEN_CUTOFF_HZ = 16000;
export var OUTDOOR_FILTER_Q = 0.707;
export var CABIN_OPEN_CUTOFF_HZ = 2500;
export var CABIN_SHUT_CUTOFF_HZ = 800;
export var CABIN_MAIN_OPEN_MUL = 0.65;
export var CABIN_MAIN_SHUT_MUL = 0.28;
export var CABIN_LAP_OPEN_MUL = 0.60;
export var CABIN_LAP_SHUT_MUL = 0.20;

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
export var BOAT_CREAK_CABIN_BOOST = 0.20;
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

/* ================= Ambience cues (audio/ambienceCues.js) ================= */
export var AMBIENCE_FADE_SEC = 3;        // unless the cue says otherwise
export var AMBIENCE_AMOUNT_MAX = 4;      // however many cues ask for more

/* ================= Gulls (audio/gulls.js) =================
   gull_cry_01..05.mp3 are about -15 dB mean, gull_cry_soft_01..02.mp3 about -22 dB. */
export var GULL_GAIN = 1.0;
export var GULL_FIRST_WAIT_SEC = [15, 40];
export var GULL_WAIT_SEC = [45, 150];    // from the end of a call to the next
export var GULL_BACK_WAIT_SEC = [5, 20]; // after being turned off
export var GULL_CRY_COUNT_ODDS = [0.2, 0.3, 0.3, 0.2];   // of 1, 2, 3 and 4 cries
export var GULL_CRY_GAP_SEC = [0.06, 0.5];
export var GULL_SOFT_CHANCE = 0.4;       // that a soft cry follows a full one
export var GULL_PITCH = [0.92, 1.05];    // of a bird,
export var GULL_PITCH_JITTER = 0.015;    // and between its cries
export var GULL_DIST_M = 80;             // only for its direction; how far it sounds is below
export var GULL_MAX_PAN = 0.7;
export var GULL_NEAR = { gain: 0.15, cutoffHz: 5000 };
export var GULL_FAR = { gain: 0.05, cutoffHz: 2200 };

/* ================= Slice 3: impacts, slams & splashes =================
   Loudness-calibrated from volumedetect (mean / peak):
   - crate_impact_01..03.mp3:     -20.6/-19.5/-18.8 dB | -0.4/-2.4/-0.4 dB
   - metal_clank_big_01..03.mp3:  -22.0/-21.6/-20.1 dB | -3.8/ 0.0/-0.6 dB
   - metal_clank_small_01..03.mp3:-14.6/-32.7/-32.9 dB |  0.0/-9.0/-9.4 dB
   - wrench_drop_01..03.mp3:      -17.0/-16.2/-16.6 dB |  0.0/ 0.0/ 0.0 dB
   - door_slam.mp3:               -13.9 dB /  0.0 dB
   - hatch_slam.mp3:              -25.3 dB / -9.1 dB
   - splash_big_01..02.mp3:       -16.4/-22.1 dB |  0.0/ 0.0 dB
   - splash_small_01.mp3:         -25.9 dB / -4.0 dB */
export var WORLD_IMPACTS_GAIN = 1.0;
export var IMPACT_MAX_VOICES = 8;
export var IMPACT_SETTLE_GRACE_MS = 450;
export var IMPACT_ONESHOT_OFFSET_SEC = 0.032;
export var IMPACT_ONESHOT_FADEIN_SEC = 0.008;

export var IMPACT_MAX_PAN = 0.72;
export var IMPACT_DIST_NEAR_M = 2.0;
export var IMPACT_DIST_FAR_M = 14.0;
export var IMPACT_DIST_FAR_MUL = 0.35;
export var IMPACT_CROSS_DOOR_OPEN_HZ = 12000;
export var IMPACT_CROSS_DOOR_OPEN_MUL = 0.82;
export var IMPACT_CROSS_DOOR_SHUT_MUL = 0.32;

export var IMPACT_UNHELD_MIN_SPEED = 0.55;
export var IMPACT_UNHELD_MAX_SPEED = 5.5;
export var IMPACT_HELD_MIN_SPEED = 0.90;
export var IMPACT_UNHELD_COOLDOWN_MS = 90;
export var IMPACT_HELD_COOLDOWN_MS = 160;
export var IMPACT_SOFT_SURFACE_MUL = 0.45;
export var IMPACT_SOFT_SURFACE_LP_HZ = 2200;
/* Bedding swallows the object's own ring: every prop gives the same thump,
   heavier props lower and louder (bedding_thump_01..03.mp3: -21.0/-18.9/-19.6 dB
   mean, about -3.5 dB peak). */
export var IMPACT_THUMP_GAIN = 0.42;
export var IMPACT_THUMP_CLOTH_MUL = 0.6;     // bedding itself landing on something
export var IMPACT_THUMP_TRIMS = [1.0, 1.0, 1.2];
export var IMPACT_THUMP_MASS_BASE = 0.5;     // gain = base + slope * sqrt(kg)
export var IMPACT_THUMP_MASS_SLOPE = 0.3;
export var IMPACT_THUMP_RATE = 1.04;         // at 1 kg, falling as kg ^ -pow
export var IMPACT_THUMP_RATE_POW = 0.17;
export var IMPACT_CHAIR_MUL = 0.9;           // crate knock, a touch drier
export var IMPACT_CHAIR_RATE = 1.1;
export var IMPACT_TIN_MUL = 0.8;             // mug and can: small clank, lighter and higher
export var IMPACT_TIN_RATE = 1.2;
export var BURNER_CATCH_GAIN = 0.5;        // the stove catching (mean about -16 dB, peak 0 dB)
export var LIGHTER_CLICK_GAIN = 0.34;       // the lighter's lid and wheel, its only sound
export var GLASS_TINK_GAIN = 0.36;          // the oil bottle on anything
export var GLASS_ROLL_TICK_MUL = 0.22;      // its soft tinks as it rolls,
export var GLASS_ROLL_TICK_RAD = [2.4, 5.2]; // this far round between them
export var WINDOW_TINK_GAIN = 0.34;         // a pane, on top of the knock of what hit it
/** By what hit it: rate of the pane's tink, its loudness, and what is left of the knock. */
export var WINDOW_HIT = {
  light: { rate: 1.0, tink: 1.0, knock: 0.45 },
  middling: { rate: 0.62, tink: 0.9, knock: 0.8 },
  heavy: { rate: 0.4, tink: 0.8, knock: 1.0 }
};
export var IMPACT_BOOK_RATE = 1.35;          // notebook: a small thump with a little wood knock in it
export var IMPACT_BOOK_MUL = 0.75;
export var IMPACT_BOOK_KNOCK_RATE = 2.0;
export var IMPACT_BOOK_KNOCK_MUL = 0.3;
export var MAGNET_KNOCK_MUL = 0.7;          // chair rail meeting or rattling the door handle
export var MAGNET_CLICK_MUL = 0.45;
export var IMPACT_PAIR_SECOND_MUL = 0.72;
export var IMPACT_PITCH_JITTER = 0.07;
export var IMPACT_GAIN_JITTER = 0.08;

export var IMPACT_CRATE_GAIN = 0.58;
export var IMPACT_CRATE_TRIMS = [1.0, 1.05, 0.92];
export var IMPACT_METAL_BIG_GAIN = 0.52;
export var IMPACT_METAL_BIG_TRIMS = [1.12, 0.95, 0.92];
export var IMPACT_METAL_SMALL_GAIN = 0.50;
export var IMPACT_METAL_SMALL_TRIMS = [0.35, 1.05, 1.05];
export var IMPACT_WRENCH_GAIN = 0.42;
export var IMPACT_WRENCH_TRIMS = [0.95, 0.92, 0.95];

export var SLAM_COOLDOWN_MS = 250;
export var SLAM_DOOR_CLOSE_MIN_OMEGA = 0.55;
export var SLAM_DOOR_CLOSE_MAX_OMEGA = 4.2;
export var SLAM_HATCH_CLOSE_MIN_OMEGA = 0.45;
export var SLAM_HATCH_CLOSE_MAX_OMEGA = 3.6;
export var SLAM_OPEN_MIN_OMEGA = 1.5;
export var SLAM_OPEN_MAX_OMEGA = 4.5;
export var SLAM_OPEN_GAIN_MUL = 0.65;
export var SLAM_OPEN_RATE_MUL = 0.92;
export var SLAM_DOOR_GAIN = 0.46;
export var SLAM_HATCH_GAIN = 0.95;
export var SLAM_HATCH_RATE = 0.90;
// Drawers run in m/s. A crate knock pitched up shuts it; a softer one is the open stop.
export var SLAM_DRAWER_MIN_SPEED = 0.42;
export var SLAM_DRAWER_MAX_SPEED = 2.4;
export var SLAM_DRAWER_GAIN_MUL = 0.8;
export var SLAM_DRAWER_RATE = 1.4;
export var SLAM_DRAWER_OPEN_GAIN_MUL = 0.45;
export var SLAM_DRAWER_OPEN_RATE = 1.7;
export var SLAM_HATCH_CREAK_MIN_STRENGTH = 0.45;

export var SPLASH_COOLDOWN_MS = 350;
export var SPLASH_SPEED_MIN = 0.6;
export var SPLASH_SPEED_MAX = 6.5;
export var SPLASH_BIG_GAIN = 0.62;
export var SPLASH_BIG_TRIMS = [0.82, 1.05];
export var SPLASH_BUCKET_GAIN_MUL = 0.80;
export var SPLASH_BUCKET_RATE = 1.10;
export var SPLASH_SMALL_GAIN = 0.68;

/* ================= Slice 4: continuous drag, roll & hinge =================
   Loudness-calibrated from volumedetect (mean / peak):
   - dragging_metal_01..03.mp3: -27.3/-31.1/-31.1 dB | -10.5/-11.0/-11.8 dB
   - dragging_wood_01..03.mp3:  -28.7/-32.0/-35.4 dB | -12.6/-15.2/-20.3 dB
   - dragging_small_01..03.mp3: -44.2/-40.1/-42.9 dB | -27.1/-21.7/-28.3 dB
   - metal_rolling.mp3:         -44.0 dB / -14.8 dB
   - door_hinge_creak.mp3:      -29.5 dB /  -9.5 dB */
export var WORLD_CONTINUOUS_GAIN = 1.0;
export var CONT_LOOP_TRIM_SEC = 0.05;
export var CONT_LOOP_XFADE_SEC = 0.16;
export var CONT_STOP_HOLD_SEC = 0.25;
export var CONT_GAIN_TAU = 0.045;
export var CONT_RATE_TAU = 0.06;

/* Drag beds (audio/dragBed.js): the scrapes of each material are blended into
   one steady loop at load. DRAG_*_BED_RMS sits ~3 dB under the loudest moment
   of the old looped scrapes, since a constant sound reads as louder. */
export var DRAG_BED_SEC = 5.0;
export var DRAG_BED_GRAIN_SEC = 0.24;
export var DRAG_BED_OVERLAP = 4;
export var DRAG_BED_ACTIVE_FLOOR_DB = -12;
export var DRAG_BED_LEVEL_WINDOW_SEC = 0.06;
export var DRAG_BED_MAX_BOOST = 4;
export var DRAG_BED_SEED = 4;
// Slow release so a prop skipping off the deck does not sound chopped; the
// hold must outlast it (5x) so the voice is silent before it is stopped.
export var DRAG_RELEASE_TAU = 0.12;
export var DRAG_STOP_HOLD_SEC = 0.6;

export var CONT_MAX_PAN = 0.72;
export var CONT_DIST_NEAR_M = 2.0;
export var CONT_DIST_FAR_M = 14.0;
export var CONT_DIST_FAR_MUL = 0.35;
export var CONT_CROSS_DOOR_OPEN_HZ = 12000;
export var CONT_CROSS_DOOR_OPEN_MUL = 0.82;
export var CONT_CROSS_DOOR_SHUT_MUL = 0.32;

export var DRAG_MIN_SPEED = 0.12;
export var DRAG_MAX_SPEED = 2.4;
export var DRAG_WOOD_GAIN = 0.58;
export var DRAG_WOOD_BED_RMS = 0.040;
export var DRAG_WOOD_RATE_MIN = 0.90;
export var DRAG_WOOD_RATE_MAX = 1.15;

export var DRAG_METAL_GAIN = 0.48;
export var DRAG_METAL_BED_RMS = 0.045;
export var DRAG_METAL_RATE_MIN = 0.90;
export var DRAG_METAL_RATE_MAX = 1.15;

export var DRAG_SMALL_GAIN = 0.95;
export var DRAG_SMALL_BED_RMS = 0.010;
export var DRAG_SMALL_RATE_MIN = 0.90;
export var DRAG_SMALL_RATE_MAX = 1.15;

export var DRAG_CHAIR_MUL = 0.85;            // crate drag bed, a little lighter
export var DRAG_CHAIR_RATE_MUL = 1.04;

// A drawer on its slide: the same bed, higher and with the low rumble taken out.
export var DRAG_DRAWER_MUL = 0.7;
export var DRAG_DRAWER_RATE_MUL = 1.25;
export var DRAG_DRAWER_HIGHPASS_HZ = 180;
export var DRAG_DRAWER_MIN_SPEED = 0.04;
export var DRAG_DRAWER_MAX_SPEED = 1.6;

// Anything sliding on bedding: dragging_fabric_01..03.mp3 (about -23 dB mean, -8 dB peak).
export var DRAG_FABRIC_GAIN = 0.50;
export var DRAG_FABRIC_BED_RMS = 0.024;
export var DRAG_FABRIC_RATE_MIN = 0.85;
export var DRAG_FABRIC_RATE_MAX = 1.10;

// The stove: its wheel turning (about -24 dB) and its fire (about -27 dB).
export var VALVE_GAIN = 0.42;
export var VALVE_MIN_OMEGA = 0.12;           // rad/s
export var VALVE_MAX_OMEGA = 5;
export var VALVE_RATE_MIN = 0.85;
export var VALVE_RATE_MAX = 1.2;
export var BURNER_GAIN = 0.8;                // on high; low, by its brightness
export var BURNER_RATE_LOW = 0.92;
/** How the fire goes through the cabin's wall, with the door open and shut. It has nothing above 800 Hz, so what dulls other sounds
    leaves it as it is. `hz`: what is left of it, `mul`: how loud, `fade`: from the stove, m, over which it dies away out on deck. */
export var BURNER_WALL = { hz: [700, 300], mul: [0.5, 0.26], fade: [3, 7] };
// Tap and kettle, all between -21 and -25 dB as cut.
export var TAP_GAIN = 0.15;
export var FILL_GAIN = 0.5;
export var FILL_RATE = [0.85, 1.35];         // empty, full
export var KETTLE_POUR_GAIN = 0.14, SPILL_RATE = 1.3;   // of any vessel; lower for a wide stream, higher into a fuller vessel
export var BOIL_GAIN = 0.5;
export var WHISTLE_GAIN = 0.34;
export var WHISTLE_RATE = 0.8;               // as it starts, and as it dies away
export var WHISTLE_THROUGH = 2400;           // Hz it still has through the shut cabin
/** The bucket's water slapping its side: how hard it must swing to be heard, and at its loudest (`physics/vessels.js`, `SWING`);
    rate nearly empty and full; loudness nearly empty, 1 full; s between two. */
export var SLOSH_GAIN = 0.4;
export var SLOSH = { least: 0.07, most: 0.6, rate: [1.1, 0.85], share: 0.35, gapS: 0.22 };
/** Spilled water landing: one set of clips for all. From a few drops to `litres` at once it gets louder,
    lower (`rate`) and longer (`length`, s of the clip); nothing below `least`; `gapS`: between two of one spill. */
export var SPILL_SPLASH_GAIN = 0.42;
export var SPILL_SPLASH = { least: 0.015, litres: 1.6, rate: [1.6, 0.82], length: [0.26, 0.9], fadeOut: 0.12, gapS: [0.3, 0.5] };
/** A scoop of coffee or tea landing, in a dry mug or a wet one. */
export var POWDER_GAIN = 0.3;
export var TAP_CLICK = { rate: 0.82, mul: 0.35 };
export var LID_RATTLE = { rate: 1.3, mul: 0.1 };

export var ROLL_MIN_SPIN = 0.18;
export var ROLL_MAX_SPIN = 4.5;
export var ROLL_METAL_GAIN = 1.15;
export var ROLL_METAL_RATE_MIN = 0.65;
export var ROLL_METAL_RATE_MAX = 1.45;
export var BUCKET_TIP_UP_LOW = 0.35;
export var BUCKET_TIP_UP_HIGH = 0.65;
export var ROLL_TIN_MUL = 0.4;               // the can on its side: bucket roll, small and high
export var ROLL_TIN_RATE_MUL = 1.6;
export var ROLL_GLASS_GAIN = 0.34;           // the oil bottle: only the low body of a roll
export var ROLL_GLASS_RATE_MIN = 0.85;
export var ROLL_GLASS_RATE_MAX = 1.25;
export var DRAG_GLASS_MUL = 0.5;
export var POUR_GAIN = 0.075;                // barely there
export var WRITE_CUT = { floorDb: -20, grain: 0.08 };   // its strokes are short, a tenth of a second or so
export var WRITE_BED_RMS = 0.13;
export var WRITE_GAIN = 0.05;                // the pen on the page, at its fastest
export var BUCKET_ROLL_RADIUS = 0.242;

export var HINGE_MIN_OMEGA = 0.08;
export var HINGE_DOOR_MAX_OMEGA = 2.6;
export var HINGE_DOOR_GAIN = 0.45;
export var HINGE_DOOR_RATE_MIN = 0.78;
export var HINGE_DOOR_RATE_MAX = 1.32;
export var HINGE_HATCH_MAX_OMEGA = 2.2;
export var HINGE_HATCH_GAIN = 0.48;
export var HINGE_HATCH_RATE_MIN = 0.66;
export var HINGE_HATCH_RATE_MAX = 1.08;

/* ================= Slice 5: footsteps, pocket rustles & latch clicks =================
   *_RMS is the level of a clip's loudest 20 ms; every clip is levelled to it at
   load (audio/playerSounds.js), so swapping a recording needs no new trim. */
export var PLAYER_SOUNDS_GAIN = 1.0;

export var FOOTSTEP_RMS = 0.040;
export var FOOTSTEP_SLOW_MUL = 0.45;
export var FOOTSTEP_MIN_SPEED = 0.35;
export var FOOTSTEP_PAN = 0.08;
export var FOOTSTEP_CARRY_BOOST = 0.25;
export var FOOTSTEP_CARRY_RATE_DROP = 0.06;

export var RUSTLE_RMS = 0.028;
/** The notebook in your hands (page_turn_01..03.mp3): how loud its loudest moment is, how fast. */
export var BOOK_SOUNDS = {
  open: { level: 0.03, rate: 0.82 }, turn: { level: 0.036, rate: 1 }, drop: { level: 0.018, rate: 1.12 }
};
export var BOOK_SHUT = 0.25;   // strength of its thump, shut in the hand
export var RUSTLE_IN_RATE = 0.94;
export var RUSTLE_OUT_RATE = 1.08;
// Sitting down on the chair: its wood under the weight, a deck knock pitched up, with a rustle.
export var SIT_CREAK_GAIN = 0.3;
export var SIT_CREAK_RATE = 1.25;

// door_latch_click.mp3 holds two separate clicks (seconds within the file).
export var LATCH_REGIONS = { unlatch: [0.29, 0.74], latch: [0.80, 1.30] };
export var LATCH_RMS = 0.060;
export var LATCH_HATCH_RATE = 0.86;
export var LATCH_SEATED_RAD = 0.02;
export var LATCH_UNSEATED_RAD = 0.06;
export var LATCH_DRAWER_RATE = 1.3;
export var LATCH_DRAWER_SEATED_M = 0.004;
export var LATCH_DRAWER_UNSEATED_M = 0.015;
export var LATCH_COOLDOWN_SEC = 0.2;
export var LATCH_SEAT_SEC = 0.06;        // must stay shut this long to latch
// A hard slam replaces the click. The latch spring alone shuts the door at up
// to ~0.9 rad/s and the hatch at ~1.6, so only faster closes count as hard.
export var LATCH_SLAM_MASK_SEC = 0.35;
export var LATCH_HARD_DOOR_OMEGA = 1.2;
export var LATCH_HARD_HATCH_OMEGA = 2.1;

/* ================= Live tuning state (?audioDebug=1) ================= */
export var audioTuning = {
  masterGain: AUDIO_MASTER_GAIN,
  mainGain: AMBIENCE_MAIN_GAIN,
  engineGain: AMBIENCE_ENGINE_GAIN,
  waterLapScale: 1.0,
  boatCreaksGain: BOAT_CREAKS_GAIN,
  gullGain: GULL_GAIN,
  worldImpactsGain: WORLD_IMPACTS_GAIN,
  worldContinuousGain: WORLD_CONTINUOUS_GAIN,
  playerGain: PLAYER_SOUNDS_GAIN,
  masterCutoffHz: AUDIO_MASTER_LOWPASS_HZ,
  cabinShutCutoffHz: CABIN_SHUT_CUTOFF_HZ
};

export function resetAudioTuning() {
  audioTuning.masterGain = AUDIO_MASTER_GAIN;
  audioTuning.mainGain = AMBIENCE_MAIN_GAIN;
  audioTuning.engineGain = AMBIENCE_ENGINE_GAIN;
  audioTuning.waterLapScale = 1.0;
  audioTuning.boatCreaksGain = BOAT_CREAKS_GAIN;
  audioTuning.gullGain = GULL_GAIN;
  audioTuning.worldImpactsGain = WORLD_IMPACTS_GAIN;
  audioTuning.worldContinuousGain = WORLD_CONTINUOUS_GAIN;
  audioTuning.playerGain = PLAYER_SOUNDS_GAIN;
  audioTuning.masterCutoffHz = AUDIO_MASTER_LOWPASS_HZ;
  audioTuning.cabinShutCutoffHz = CABIN_SHUT_CUTOFF_HZ;
}

/* ================= Ropes (`audio/ropeSounds.js`) =================
   Creaking: the pull of what hangs from it, N, evened out over `smooth` s, has to climb by `climb`: an empty bucket pulls with 12, a full one
   with some 80. At `heavy` it is as loud and as low as it gets, from `rate[0]` to `rate[1]`. A jerk counts up to `jerk` times the weight, so that an empty bucket never gets there. At
   least `quiet` s from one to the next. Something else bears it, or no longer does, once it has touched that, or not, for `rests` s. */
export var ROPE_CREAK = { climb: 15, heavy: 110, smooth: 0.2, jerk: 1.25, rests: 0.25, rate: [1.2, 0.92], quiet: [1.2, 2.6] };
export var ROPE_CREAK_GAIN = 0.35;
/** Rubbing, as cloth does but softer and higher. `coiling`: as if it slid so fast, m/s, while it runs into the hand or out. */
export var ROPE_RUB = { gain: 0.6, rate: [1.1, 1.4], coiling: 1.3 };
