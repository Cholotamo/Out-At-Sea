/**
 * @module config/interaction
 * Physics step size, reach/depth clamps, pocketing, throw, clutch/mode,
 * carry-yaw stabilization, touch gesture (parallel-drag clutch & breakout),
 * prop weight-tier and player impact-knockback tuning, speed-gated CCD
 * thresholds, and joystick tuning constants.
 */

export var PHYS_DT = 1 / 60;
export var GRAB_REACH = 1.4;        // metres from the eye

export var FLOOR_REACH = 2.1;            // eye-to-point activation
export var FLOOR_POINT_MAX_H = 0.45;     // tapped point above feet
export var FLOOR_POINT_MIN_H = -0.55;    // ...and no lower than this
export var FLOOR_PROP_TOP_MAX_H = 0.40;  // whole prop top above feet
export var FLOOR_REACH_HORIZ = 1.35;     // horizontal lean limit

export var DEPTH_MIN = 0.36;            // default close stop (small / pocketable tools)
export var DEPTH_MAX = 0.95;            // compact max carried depth for free props
export var CONSTRAINED_DEPTH_MIN = 0.55;
export var CONSTRAINED_DEPTH_MAX = 1.5;

// The hip pocket, from the middle of the hips of the player's figure: out to its `side`, `up` and `back`. Things come
// over its mouth (that far `over`, `out` and `before` it) and shrink to `small` on the way in.
export var POCKET_AT = { side: 0.17, up: -0.08, back: -0.1, over: 0.24, out: 0.05, before: 0.06, small: 0.35 };
export var POCKET_OVERSHOOT = 0.55;       // m past the clamp to commit (~100px spread)
export var POCKET_DWELL_MS = 200;         // at the clamp before commit seals
export var POCKET_GAP_MS = 1200;          // pause restarts the dwell
export var POCKET_RETRIEVE_PINCH = 0.40;  // empty-hand pinch / scroll-out to commit (~73px)
export var POCKET_DEPTH_EPS = 0.02;       // actual hand depth within this of min depth
export var POCKET_GRAB_EPS = 0.12;        // actual grab point within this of the hand target
export var POCKET_RETRIEVE_GAP_MS = 900;  // kept for the test hook read-out
export var POCKET_SETTLE_MS = 260;        // longest commit/abort settle
export var POCKET_SCRUB_WHEEL_ABORT_MS = 550; // scroll stop = fingers lifted
export var POCKET_SCRUB_OMEGA = 28;       // critically-damped rad/s during active scrub
export var POCKET_SETTLE_OMEGA = 20;      // critically-damped rad/s during commit/abort settle
export var POCKET_START_OFF_TAU = 0.14;   // s to decay entry start-pose offset
export var POCKET_START_OFF_FAR = 0.35;   // m: a larger one takes that much longer
export var POCKET_SCALE_RECOVER_TAU = 0.045; // s to ease residual scale back to 1.0
export var POCKET_RESTORE_GUARD_MS = 150; // ms depenetration velocity cap after restore
export var POCKET_HANDOFF_LIN_CAP = 4.5;  // m/s cap on seeded handoff linear velocity
export var POCKET_HANDOFF_ANG_CAP = 6.0;  // rad/s cap on seeded handoff angular velocity
export var POCKET_RESTORE_LIN_CAP = 5.0;  // m/s cap during post-restore guard
export var POCKET_RESTORE_ANG_CAP = 8.0;  // rad/s cap during post-restore guard

export var MODE_CUE_HOLD_MS = 1500;
export var MODE_CUE_FADE_MS = 450;

export var THROW_PUSH_MIN_SPEED = 5.2;  // m/s of depth increase (pinch & wheel)
export var THROW_SPEED_WINDOW_MS = 95;  // trailing window it must sustain over
export var THROW_PUSH_RANGE_FRAC = 0.82; // push must span >= 82% of item depth range
export var THROW_WINDUP_MAX_GAP_MS = 500; // longest pull->push pause that still throws
// Things on hinges are pushed, not launched, and must really move to be thrown.
export var JOINT_THROW_PUSH_S = 0.3;        // how long the push lasts
export var JOINT_THROW_CHECK_S = 0.1;       // by when the free edge must have moved...
export var JOINT_THROW_MIN_TRAVEL = 0.05;   // ...this far, m
export var JOINT_THROW_STOP_TRAVEL = 0.01;  // m, enough if it ran into its own stop (a slam)

/* Things in an open drawer come before the drawer (`itemFirst`): how far from one, in
   screen px, a tap (or a click) still takes it, on the drawer's inside and on its front. */
export var ITEM_FIRST = { touch: { inside: 90, front: 16 }, desktop: { inside: 45, front: 0 } };

export var OBLONG_RX = 0.78;
export var OBLONG_RY = 0.42;   // NDC radii

export var ROTATE_SENS_TOUCH = 0.005;     // rad per px of drag
export var ROTATE_SENS_DESKTOP = 0.0045;
export var ROTATE_SETTLE_MS = 280;
export var CARRY_YAW_KP = 6.5;              // yaw spring stiffness per scaled kg
export var CARRY_YAW_KD = 1.2;              // yaw damping per scaled kg
export var CARRY_YAW_MAX_TORQUE = 3.8;      // max yaw torque cap per scaled kg
export var CARRY_YAW_PAIR_SERVO_MUL = 0.85; // two-handed servo scale (hand springs add turn boost)
export var CARRY_YAW_PAIR_LEAD = 0.35;      // ~20° max pair-offset world-Y lead
export var CARRY_YAW_MAX_LEAD = 1.05;       // ~60° max lead before slipping when stalled/wedged
export var CARRY_YAW_STALL_SPEED = 0.6;     // rad/s closing speed threshold for stall detection
export var CARRY_YAW_STALL_TIME = 0.16;     // seconds stalled beyond max lead before slipping
export var MOVE_SENS_TOUCH = 0.0032;      // metres of offset per px of wipe
export var MOVE_SENS_DESKTOP = 0.0026;
export var OFFSET_LAT_MAX = 0.55;         // free-prop lateral offset clamp, metres
export var OFFSET_VERT_MIN = -0.45;
export var OFFSET_VERT_MAX = 0.55;
export var HAND_REACH_MAX = 1.10;         // free-prop depth+offsets combined ceiling
export var CONSTRAINED_OFFSET_LAT_MAX = 0.8;
export var CONSTRAINED_OFFSET_VERT_MIN = -0.6;
export var CONSTRAINED_OFFSET_VERT_MAX = 0.8;
export var CONSTRAINED_HAND_REACH_MAX = 1.8;

export var HIP_DRIFT_START = 0.75;        // free props stay centred above this depth
export var HIP_DRIFT_LAT = 0.18;          // tight lateral hip drift at close stop
export var HIP_DRIFT_VERT = -0.13;        // tight vertical hip drift at close stop
export var FREE_STRAIN_DIST = 0.75;       // free-prop grip strain distance, metres
export var FREE_BREAK_DIST = 1.35;        // free-prop grip break distance, metres

export var MANIP_VIEW_MARGIN = 0.84;      // fraction of half-view tangent
export var MANIP_LAT_TAN_MAX = Math.tan(38 * Math.PI / 180);
export var MANIP_VERT_UP_TAN_MAX = Math.tan(34 * Math.PI / 180);
export var MANIP_VERT_DOWN_TAN_MAX = Math.tan(40 * Math.PI / 180);
export var MANIP_FLOOR_H = 0.18;          // target height floor, above feet
export var MANIP_CEIL_H = 2.05;           // free-prop target height ceiling, above feet
export var CONSTRAINED_MANIP_CEIL_H = 2.3;
export var MANIP_CEIL_MIN_UP = 0.12;      // eff. up allowance when looking up
export var MANIP_SOFT_KNEE = 0.72;        // resistance starts at this fraction
export var MANIP_SOFT_MIN = 0.1;          // outward speed factor at the edge
export var CLUTCH_MODES = ["window", "table", "rotate"];   // in turn; a new hold starts in the first

// "dragged" hold class (the chair): slides upright on the floor, see physics/dragHold.js.
export var DRAG_LIFT_HAND_H = 1.72;       // hand this high above the feet lifts it (just over eye level)
export var DRAG_LIFT_RISE = 0.28;         // ...or raised this much, quickly...
export var DRAG_LIFT_RISE_TIME = 0.4;     // ...within this many seconds...
export var DRAG_LIFT_WIPE = 0.18;         // ...or wiped up this far in window mode
export var DRAG_LIFT_MIN_GAP = 0.25;      // both only with the hand this far above the grip
export var DRAG_LIFT_RAMP = 0.5;          // seconds for the hand to take its full weight
export var DRAG_SET_DOWN_H = 0.95;        // a lowered hand sets it down again from here...
export var DRAG_SET_DOWN_GAP = 0.18;      // ...or once its feet are this close to the floor
export var DRAG_BODY_GAP = 0.62;          // its middle never comes closer to you than this
export var DRAG_YAW_LEVER = 0.25;         // how much an off-centre grip makes it trail round
export var DRAG_UPRIGHT_KP = 45;          // upright servo per kg, ramped in over DRAG_RIGHT_TIME
export var DRAG_UPRIGHT_KD = 3.5;
export var DRAG_UPRIGHT_MAX_TORQUE = 25;  // per kg: must beat the pull catching its feet
export var DRAG_RIGHTING_MAX_TORQUE = 11; // gentler while standing a fallen one up
export var DRAG_RIGHT_TIME = 0.5;         // seconds to stand a fallen one up
export var DRAG_FALL_SPEED = 1.0;         // m/s lowering cap, so steps knock without slamming
export var DRAG_CLIMB_MAX = 0.18;         // tallest step it bumps up

export var PINCH_K = 0.0055;        // metres of depth per px of finger travel
export var PAIR_TAP_MOVE_PX = 30;     // per-finger travel still a tap
export var PAIR_TAP_LAND_MS = 420;    // landing stagger between fingers
export var PAIR_TAP_LIFT_MS = 420;    // lifting stagger between fingers
export var PAIR_TAP_MAX_MS = 800;     // first finger down to last up
export var PAIR_DOUBLE_GAP_MS = 900;  // first pair end to second pair start

// Two-finger gesture separation: parallel drag (clutch) vs pinch/spread (depth).
// Pure distance-based entry (no time grace), with pause-reopen and rolling-window
// strong opposing-motion breakout.
export var TWO_TOUCH_PINCH_PX = 18;
export var TWO_TOUCH_CLUTCH_PX = 16;
export var TWO_TOUCH_CLUTCH_MIN_FINGER_PX = 8;
export var TWO_TOUCH_CLUTCH_MIN_COS = 0.45;
export var TWO_TOUCH_RECLASSIFY_PINCH_PX = 12;
export var TWO_TOUCH_RECLASSIFY_CLUTCH_PX = 10;
export var TWO_TOUCH_RECLASSIFY_MIN_FINGER_PX = 6;
export var TWO_TOUCH_PAUSE_MS = 150;
export var TWO_TOUCH_PAUSE_JITTER_PX = 3.5;
export var TWO_TOUCH_BREAKOUT_WINDOW_MS = 260;
export var TWO_TOUCH_BREAKOUT_PINCH_PX = 40;
export var TWO_TOUCH_BREAKOUT_CLUTCH_PX = 38;
export var TWO_TOUCH_BREAKOUT_MIN_FINGER_PX = 20;
export var TWO_TOUCH_BREAKOUT_CLUTCH_MIN_COS = 0.6;

export var JOY_R = 42;
export var JOY_IDLE_MS = 1000;
export var JOY_DEADZONE_PX = 8;
export var JOY_REVEAL_PX = 6;
export var JOY_REVEAL_DELAY_MS = 120;
export var JOY_RELEASE_FADE_MS = 350;
export var JOY_TAP_MAX_MOVE_PX = 18;
export var JOY_TAP_MAX_MS = 420;
export var JOY_EDGE_MARGIN = 10;

// Prop weight tiers & player push/impact resistance (reuses prop.mass by default;
// optional per-prop pushWeight / pushTier overrides in world/props.js).
export var PROP_TINY_MAX_MASS = 0.75;       // kg: < 0.75 walked over w/ subtle boot scoot (wrench 0.45)
export var PROP_LIGHT_MAX_MASS = 2.5;       // kg: 0.75..2.5 kicks freely, blocks only if wedged (bucket 1.2)
export var PROP_HEAVY_YIELD_MASS = 15.0;    // kg: >= 15 slowly yields a standing player by mass ratio
export var PLAYER_BRACE_MOMENTUM = 10.0;    // kg·m/s: incoming momentum threshold before knockback
export var PLAYER_KNOCKBACK_GAIN = 2.5;     // scales excess momentum / (m + PLAYER_WEIGHT_KG) into stagger speed
export var PLAYER_KNOCKBACK_DECAY = 5.5;    // 1/s exponential decay of knockback velocity
export var PLAYER_KNOCKBACK_MAX_SPEED = 3.5;// m/s safety cap on knockback velocity
export var PLAYER_IMPACT_COOLDOWN_S = 0.18; // s per prop between knockback impulses (physics time)

// Speed-gated CCD for free dynamic props (boat-relative speed / spin with hysteresis).
export var PROP_CCD_ON_SPEED = 4.5;         // m/s: enable CCD at or above this boat-relative speed
export var PROP_CCD_OFF_SPEED = 3.2;        // m/s: disable CCD once slowed below this speed
// Small loose things pass the middle of a drawer's 12 mm boards in one step at much less, the pen from 0.6 m/s:
// dropped in they fell through its floor, slammed shut they went through its back and held it open.
export var SMALL_CCD_ON_SPEED = 0.5;
export var SMALL_CCD_OFF_SPEED = 0.35;
export var PROP_CCD_ON_SPIN = 14.0;         // rad/s: enable CCD at or above this angular speed
export var PROP_CCD_OFF_SPIN = 10.0;        // rad/s: disable CCD once spin falls below this

/** A hand's pull on a loose thing: N per metre, per kg, and N per m/s, per kg. */
export var HAND_SPRING = 60, HAND_DAMP = 8;
