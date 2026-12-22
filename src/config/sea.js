/**
 * @module config/sea
 * Coastal swell wave spectrum (shared single source of truth for JS buoyancy
 * and the GLSL water vertex shader), tugboat hydrostatic/mooring parameters,
 * payload weight-shift constants, sea-legs footing tuning, and wet-deck
 * friction values.
 */

/* ================= Coastal swell wave spectrum =================
   Four non-collinear components (wavelengths ~26–48 m, periods ~6.2–9.2 s)
   yielding organic multi-wave sets: ~±0.25–0.40 m heave, ~±4°–6° roll
   (with occasional deeper ~6.5°–7.5° sets), and ~±2°–3° pitch. */
export var SEA_WAVES = [
  { dx: 0.92, dz: 0.39, k: 0.17, omega: 0.84, amp: 0.20, phase: 0.0 },
  { dx: 0.80, dz: -0.60, k: 0.21, omega: 1.02, amp: 0.14, phase: 1.3 },
  { dx: -0.26, dz: 0.965, k: 0.16, omega: 0.68, amp: 0.18, phase: 2.7 },
  { dx: -0.95, dz: -0.31, k: 0.24, omega: 0.76, amp: 0.08, phase: 4.1 }
];

/* ================= Boat rigid body & hydrostatics =================
   Principal axes in boat-local space (world-scale metres):
   +X starboard, +Y up, +Z stern (-Z bow).
   Roll = about Z, Pitch = about X, Yaw = about Y. */
export var BOAT_MASS = 7500;           // kg
export var BOAT_I_PITCH = 420000;      // kg·m² (about X)
export var BOAT_I_YAW = 320000;        // kg·m² (about Y)
export var BOAT_I_ROLL = 150000;       // kg·m² (about Z -> ~7.2 s natural roll period)

// 12 symmetric hull buoyancy sample points (6 z stations, port & starboard).
export var BOAT_BUOYANCY_STATIONS = [
  { z: -8.5, weight: 0.72 },
  { z: -5.0, weight: 1.05 },
  { z: -1.5, weight: 1.18 },
  { z: 2.0,  weight: 1.18 },
  { z: 5.5,  weight: 1.05 },
  { z: 9.2,  weight: 0.82 }
];
export var BOAT_BUOYANCY_X_FRAC = 0.72;
export var BOAT_HEAVE_K = 24000;       // N/m total vertical hydrostatic stiffness
export var BOAT_ROLL_K = 115000;       // N·m/rad hydrostatic roll righting stiffness
export var BOAT_PITCH_K = 670000;      // N·m/rad hydrostatic pitch righting stiffness
export var BOAT_SUBMERGE_MIN = -1.5;   // m
export var BOAT_SUBMERGE_MAX = 2.0;    // m

// Hydrodynamic damping (tuned for slow resonant coastal roll ζ_roll ~0.22,
// pitch ζ_pitch ~0.32, heave ζ_heave ~0.50).
export var BOAT_HEAVE_C = 13500;       // N·s/m
export var BOAT_ROLL_C = 58000;        // N·m·s/rad
export var BOAT_PITCH_C = 340000;      // N·m·s/rad

// Soft station-keeping mooring springs & wave surge/sway coupling.
export var MOOR_K_XZ = 16000;          // N/m
export var MOOR_C_XZ = 14000;          // N·s/m
export var MOOR_K_YAW = 180000;        // N·m/rad
export var MOOR_C_YAW = 140000;        // N·m·s/rad
export var WAVE_SURGE_GAIN = 2400;     // N per unit surface slope

// Safety clamps against extreme impulses or numerical spikes.
export var MAX_BOAT_ROLL = 20 * Math.PI / 180;
export var MAX_BOAT_PITCH = 12 * Math.PI / 180;
export var MAX_BOAT_LINVEL = 4.0;      // m/s
export var MAX_BOAT_ANGVEL = 1.5;      // rad/s

/* ================= Two-way payload weight shift ================= */
export var PLAYER_WEIGHT_KG = 80;      // ~1.3°–1.5° list at port/starboard rail
export var CARGO_WEIGHT_GAIN = 3.0;    // subtle perceptible heel for loose props
export var LANDING_IMPULSE_GAIN = 1.2; // heave/heel kick when heavy props land on deck
export var LANDING_MIN_SPEED = 1.2;    // m/s downward deck-relative speed threshold

/* ================= Physicalized sea-legs footing ================= */
export var WALK_SLOPE_GAIN = 1.6;
export var WALK_SLOPE_MAX = 0.25;      // ±25% uphill/downhill speed bias
export var WALK_LATERAL_SLIP = 0.16;   // gentle cross-slope drift while walking
export var FOOTING_DEADZONE_DEG = 4.2;
export var FOOTING_DEADZONE_G = 9.81 * Math.sin(FOOTING_DEADZONE_DEG * Math.PI / 180);
export var FOOTING_DRIFT_GAIN = 0.45;
export var FOOTING_DRIFT_MAX = 0.45;   // m/s

/* ================= Wet-deck friction tuning ================= */
export var DECK_FRICTION = 0.18;       // combined w/ bucket (0.05) ~0.115, crate (0.90) ~0.54
export var STRUCTURE_FRICTION = 0.55;
export var ROPE_COIL_FRICTION = 0.75;
