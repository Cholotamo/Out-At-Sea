/**
 * @module config/sea
 * Sheltered-water swell wave spectrum (shared single source of truth for JS
 * buoyancy and the GLSL water vertex shader), tugboat hydrostatic/mooring
 * parameters, payload weight-shift constants, partial camera follow, sea-legs
 * footing tuning, and calm-sea deck friction values.
 */

/* ================= Sheltered-water swell wave spectrum =================
   Four non-collinear components (wavelengths ~37–52 m, periods ~9.2–13.1 s)
   yielding gentle organic motion: ~±1.5°–2.5° roll, ~±0.7°–1.2° pitch, and
   ~±0.12–0.18 m midship heave.
   `?roughwaves=1`, for testing only, makes them higher and quicker. Everything reads them from
   here, so the drawn water and the floating boat agree. */
export var ROUGH_WAVES = /[?&]roughwaves=1/.test(window.location.search);
var ROUGH_AMP = 2.5, ROUGH_RATE = 1.1;   // rolls it to about 5°, against 2°
export var SEA_WAVES = [
  { dx: 0.92, dz: 0.39, k: 0.145, omega: 0.58, amp: 0.082, phase: 0.0 },
  { dx: 0.80, dz: -0.60, k: 0.17, omega: 0.68, amp: 0.056, phase: 1.3 },
  { dx: -0.26, dz: 0.965, k: 0.12, omega: 0.48, amp: 0.072, phase: 2.7 },
  { dx: -0.95, dz: -0.31, k: 0.16, omega: 0.52, amp: 0.030, phase: 4.1 }
];
if (ROUGH_WAVES) SEA_WAVES.forEach(function (w) { w.amp *= ROUGH_AMP; w.omega *= ROUGH_RATE; });

/* ================= Boat rigid body & hydrostatics =================
   Principal axes in boat-local space (world-scale metres):
   +X starboard, +Y up, +Z stern (-Z bow).
   Roll = about Z, Pitch = about X, Yaw = about Y. */
export var BOAT_MASS = 7500;           // kg
export var BOAT_I_PITCH = 650000;      // kg·m² (about X)
export var BOAT_I_YAW = 320000;        // kg·m² (about Y)
export var BOAT_I_ROLL = 320000;       // kg·m² (about Z -> ~10.5 s natural roll period)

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

// Hydrodynamic damping (tuned for slow sheltered-water roll ζ_roll ~0.30,
// pitch ζ_pitch ~0.42, heave ζ_heave ~0.56).
export var BOAT_HEAVE_C = 15000;       // N·s/m
export var BOAT_ROLL_C = 115000;       // N·m·s/rad
export var BOAT_PITCH_C = 550000;      // N·m·s/rad

// Soft station-keeping mooring springs & wave surge/sway coupling.
export var MOOR_K_XZ = 16000;          // N/m
export var MOOR_C_XZ = 14000;          // N·s/m
export var MOOR_K_YAW = 180000;        // N·m·rad
export var MOOR_C_YAW = 140000;        // N·m·s/rad
export var WAVE_SURGE_GAIN = 1200;     // N per unit surface slope

// Safety clamps against extreme impulses or numerical spikes.
export var MAX_BOAT_ROLL = 20 * Math.PI / 180;
export var MAX_BOAT_PITCH = 12 * Math.PI / 180;
export var MAX_BOAT_LINVEL = 4.0;      // m/s
export var MAX_BOAT_ANGVEL = 1.5;      // rad/s

/* ================= Two-way payload weight shift ================= */
export var PLAYER_WEIGHT_KG = 45;      // ~0.5°–0.8° list at port/starboard rail
export var CARGO_WEIGHT_GAIN = 2.0;    // subtle perceptible heel for loose props
export var LANDING_IMPULSE_GAIN = 1.2; // heave/heel kick when heavy props land on deck
export var LANDING_MIN_SPEED = 1.2;    // m/s downward deck-relative speed threshold

/* ================= Soft partial camera follow ================= */
export var CAMERA_TILT_FOLLOW = 0.35;  // blend 35% of boat roll/pitch into camera horizon

/* ================= Physicalized sea-legs footing ================= */
export var WALK_SLOPE_GAIN = 2.4;
export var WALK_SLOPE_MAX = 0.20;      // ±20% uphill/downhill speed bias
export var WALK_LATERAL_SLIP = 0.10;   // gentle cross-slope drift while walking
export var FOOTING_DEADZONE_DEG = 1.5;
export var FOOTING_DEADZONE_G = 9.81 * Math.sin(FOOTING_DEADZONE_DEG * Math.PI / 180);
export var FOOTING_DRIFT_GAIN = 0.55;
export var FOOTING_DRIFT_MAX = 0.14;   // m/s

/* ================= Calm-sea deck friction tuning ================= */
export var DECK_FRICTION = 0.24;       // combined w/ bucket (0.35) ~0.295, crate (0.825 Max) = 0.825
export var STRUCTURE_FRICTION = 0.55;
export var ROPE_COIL_FRICTION = 0.75;
