/**
 * @module config/boat
 * Tugboat scale, player physical dimensions, spawn pose, camera limits,
 * retro render-target resolution, shadow-map bounds, and head-bob constants.
 * Copied verbatim from `checkpoint/index.html`.
 */

/* ================= Tug scale + player constants =================
   The boat is modelled in local units (deck at DECK_Y) inside a
   group scaled uniformly about the waterline (y = 0), so her
   proportions and waterline stay exactly as modelled.
   Factor chosen from the door measurement: the aft cabin door
   top sits 1.34 local units above deck, which was 0.31m BELOW
   the 1.65m eye level. At 1.5x it stands 2.01m above deck —
   about 0.36m of clear headroom over eye level. The player's
   eye height, radius and walk speed are NOT scaled. */
export var BOAT_SCALE = 1.5;
export var DECK_Y = 1.12;          // local deck height above the water
export var DECK_WORLD_Y = DECK_Y * BOAT_SCALE;
export var EYE = 1.65;
/* The eyes from the joint of the neck, on the player's figure (its painted eyes) and so for the camera, which swings
   round that joint looking up and down (player/neck.js). Looking up, the back bends for the other share. */
export var NECK_TO_EYES = { up: 0.14, ahead: 0.09 }, NECK_BACK = 0.5;
export var RADIUS = 0.3;           // player collision radius
export var WALK = 2.025;           // m/s — a small deck, no sprinting (was 2.7, cut 25%)
// Spawn on the aft deck (world units), looking forward past the
// mast to the wheelhouse and bow so the tug reads immediately.
export var START = { x: 1.4 * BOAT_SCALE, z: 6.3 * BOAT_SCALE, yaw: 0.18, pitch: 0.0 };

export var RT_H = 240; // PS1-style vertical resolution

export var SHADOW_MAP_SIZE = 1024;
export var SHADOW_EXTENT = 12.0;               // ortho half-extent, metres
export var SHADOW_DISTANCE = 30;               // sun camera back-off

/* Render layers for walls the sun shines through (cameras are
   set up in render/ps1Material.js). A real wall with rings is so deep for its small
   openings that the high sun would never clear them, so those meshes are drawn
   but cast nothing (NO_SHADOW) and a paper-thin twin casts instead (SHADOW_ONLY).
   Merged shadows use the same pair for everything rigid (render/shadowCasters.js). */
export var LAYER_NO_SHADOW = 1;
export var LAYER_SHADOW_ONLY = 2;
export var LAYER_BODY_VIEW = 3;     // the player's own body, for the body view's camera alone (player/bodyView.js)

export var BOB_GAIT = 2.0;     // metres per full gait cycle (1.0 m/footfall,
                               // matching the ~10-12 steps/s crunch of brisk walking)
// Slower, a step is shorter as well as rarer; sideways or backwards shorter still.
export var STRIDE_SLOWER = 0.6;   // step length goes with speed to this power, 1 m at full walk
export var STRIDE_SHORTEST = 0.32;
export var STRIDE_ASIDE = 0.72;   // share of it left going sideways or backwards
export var BOB_DIP = 0.042;    // eye dips this far below baseline per footfall
export var BOB_RISE = 0.01;    // ...and rises this far between footfalls
export var BOB_HZ = 13;        // bob offset update rate (sample-and-hold)

export var PITCH_UP = 1.45;
export var PITCH_DOWN = -PITCH_UP;
