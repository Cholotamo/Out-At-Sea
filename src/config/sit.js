/**
 * @module config/sit
 * Sitting on the chair (docs/sitting-design.md): where it can be done, how it moves, and what ends it.
 */

export var SIT = {
  eye: 1.2,                  // m, eyes above the floor when seated
  radius: 0.15,              // the player's collision radius when seated; it grows back while standing up

  /* ----- Where the chair goes ----- */
  tableNear: 0.6,            // its front edge at most this far from the table to sit at it
  tableFacing: Math.PI / 4,  // and turned at most this far from square to it
  tableOut: 0.19,            // its middle from the edge once pulled in, the front of the seat just under the top
  tableCorner: 0.28,         // along the edge, its middle stays this far from the corners
  tableBeside: 0.35,         // and may have stood at most this far past that
  backTable: [0.38, 0.3, 0.22, 0.14],   // how far it is pulled back first: the most that fits
  backOpen: [0.1, 0.05, 0],
  legs: 0.3,                 // room for the legs ahead of the seat
  heavy: 2.5,                // kg: lighter things in the way are nudged aside

  /* ----- Sitting down ----- */
  time: 1.5, timeOpen: 1.2,  // s
  timeRound: 0.4,            // s more for the whole way round it, less for less
  timeSwing: 0.6,            // and for swinging the view right round
  timePull: 0.8,             // and for every metre it is pulled back beyond 40 cm, as from right under the table
  late: 0.8,                 // s it may take longer before it is given up
  letGo: 0.34,               // the part of the motion at which the hand lets go of the chair
  fastest: 2.4,              // m/s of the player going round it
  pitchTable: -0.35, pitchOpen: -0.08,  // where the view settles, up or down

  /* ----- Ending it ----- */
  stick: 0.25,               // of its full throw: more than this moves
  stickRest: 0.12,           // it must have been let go this far since the tap
  turnAway: Math.PI / 3,     // looking this far off by yourself while sitting down
  neck: 2 * Math.PI / 3,     // looking this far aside while seated
  shoulders: Math.PI / 2,    // from here on the shoulders turn as well
  shoulderShift: 0.12,       // m the eyes go to that side for it
  tipped: 0.44,              // rad the chair may tilt

  /* ----- Seated ----- */
  leanAhead: 0.18, leanDown: 0.05,      // m, looking down at the table
  leanFrom: 0.35, leanFull: 0.85,       // rad down
  weight: 62,                // kg of the player on the chair
  weightAt: { x: 0, y: 0.08, z: 0 },    // in the chair's space, so that a hard knock can still tip it
  weightTurn: { x: 3, y: 1.4, z: 3 },   // kg·m²

  /* ----- Standing up ----- */
  upTime: 0.6,               // s
  upFast: 0.4,               // s, when knocked over
  sinkBack: 0.8,             // s from halfway back into the seat
  pushTable: 0.45, pushOpen: 0.15,      // m the legs push it back
  asideSpeed: 1.2,           // m/s out past its side by itself

  spring: 15                 // 1/s: how closely the eyes follow all this
};

/* The hands and legs on the chair, per kg of it: they hold it to its way, and give up against anything heavy. */
export var SEAT_SERVO = { kp: 250, kd: 30, most: 170, turnKp: 30, turnKd: 2.5, turnMost: 12, lower: 0.9 };
