/**
 * @module config/figure
 * The figure: its limbs and joints, measured standing upright in metres from the
 * floor between its feet, facing -z like the player, its eyes at the player's
 * eye height (EYE, 1.65). One list drives what is drawn, collided and jointed.
 *
 * `FIGURE_*` is the NPC; `PLAYER_FIGURE` the player's own body.
 */

import { DECK_WORLD_Y } from "./boat.js";

/* Limbs: `at` is the centre. `capsule` is [radius, half length of its straight
   part] along y, `box` half extents. `side` 0 is modelled once; the others twice,
   for x (right, starboard when facing the bow) and -x. `ahead` limbs measure
   their angles from pointing straight ahead instead of hanging down: a ball
   joint's limits go wrong near half a turn, and arms reach right overhead. Masses add up to 45 kg,
   the weight the boat gives the player (PLAYER_WEIGHT_KG). */
export var FIGURE_LIMBS = [
  { name: "pelvis", at: [0, 1.0, 0], box: [0.145, 0.095, 0.09], mass: 7.4, torso: true },
  { name: "chest", at: [0, 1.29, 0], box: [0.16, 0.175, 0.1], mass: 11.4, torso: true },
  { name: "head", at: [0, 1.64, -0.01], capsule: [0.095, 0.025], mass: 3.6 },
  { name: "upper arm", at: [0.215, 1.275, 0], capsule: [0.045, 0.1], mass: 1.6, sides: true, ahead: true },
  { name: "forearm", at: [0.215, 0.92, 0], capsule: [0.04, 0.165], mass: 1.4, sides: true, ahead: true },
  { name: "thigh", at: [0.09, 0.71, 0], capsule: [0.07, 0.14], mass: 4.6, sides: true },
  { name: "shin", at: [0.09, 0.295, 0], capsule: [0.052, 0.15], mass: 2.5, sides: true },
  { name: "foot", at: [0.09, 0.042, -0.05], box: [0.045, 0.04, 0.125], mass: 1.2, sides: true }
];

/* Joints: [parent, child, where, limits]. Angles turn the child about the
   figure's axes, in radians: `x` positive swings a hanging limb forward (and tips
   the head and chest back), `y` twists, `z` positive swings a right limb outward.
   For the shoulder zero is
   straight ahead, so -x lowers the arm, -y swings a right arm outward, z twists.
   `hinge` bends about x only. Left limbs mirror y and z. `ease` is where the
   joint rests when nothing pulls on it: close to how a body floats when
   weightless, a little bent everywhere. `stand` is where it aims when
   braced, and `hold` how hard (1/s²). A joint with `reach` (N·m per rad, and at
   most that many N·m) turns there by the shortest way instead: arms hauled
   overhead can be twisted half round, where single angles mean nothing. */
export var FIGURE_JOINTS = [
  { a: "pelvis", b: "chest", at: [0, 1.1, 0], x: [-1.0, 0.35], y: [-0.5, 0.5], z: [-0.45, 0.45], ease: [-0.12, 0, 0], stand: [0, 0, 0], hold: 700 },
  { a: "chest", b: "head", at: [0, 1.5, 0], x: [-0.8, 0.6], y: [-1.0, 1.0], z: [-0.5, 0.5], ease: [-0.35, 0, 0], stand: [0, 0, 0], hold: 1200, reach: 40 },
  { a: "chest", b: "upper arm", at: [0.215, 1.42, 0], x: [-2.3, 1.5], y: [-1.9, 0.7], z: [-1.2, 1.2], ease: [-0.95, -0.35, 0], stand: [-1.5, -0.1, 0], hold: 120, reach: 22, sides: true },
  { a: "upper arm", b: "forearm", at: [0.215, 1.13, 0], hinge: [0, 2.4], ease: [1.2], stand: [0.25], hold: 120, sides: true },
  { a: "pelvis", b: "thigh", at: [0.09, 0.92, 0], x: [-0.4, 1.9], y: [-0.5, 0.5], z: [-0.2, 0.8], ease: [0.8, 0, 0.15], stand: [0.05, 0, 0.03], hold: 1500, sides: true },
  { a: "thigh", b: "shin", at: [0.09, 0.5, 0], hinge: [-2.3, 0], ease: [-0.8], stand: [-0.07], hold: 2500, sides: true },
  { a: "shin", b: "foot", at: [0.09, 0.085, 0], x: [-0.6, 0.5], y: [-0.35, 0.35], z: [-0.25, 0.25], ease: [-0.35, 0, 0], stand: [0.02, 0, -0.03], hold: 1500, sides: true }
];

// Limp: joints only drag a little, so limbs settle instead of flapping.
export var FIGURE_JOINT_DRAG = 3.0;
/* Joint pulls are per unit of inertia (1/s²), so one number suits every limb. */
export var FIGURE_EASE_PULL = 10;          // towards `ease`; far too weak to hold a limb up
export var FIGURE_SOFT_STOP = 0.3;         // the last part of a joint's range, which pushes back
export var FIGURE_SOFT_STOP_MAX = 0.35;    // rad, the most that part may be
export var FIGURE_SOFT_STOP_PULL = 100;
export var FIGURE_SOFT_STOP_DRAG = 80;     // added by the time it reaches the hard stop
export var FIGURE_SOLVER_ITERATIONS = 8;   // extra, so thirteen linked limbs stay together

// Lying on its back across the open aft deck, just ahead of where the player starts.
export var FIGURE_SPAWN = { x: 0.35, y: DECK_WORLD_Y + 0.12, z: 7.75, yaw: 1.35 };

/* A hand on the figure has a real strength in newtons instead of one that grows
   with what it holds. The figure weighs 441 N: one hand lifts a limb or drags it
   all, two together heave it up slowly. Much less, and it slides back
   from the rail more often than it goes over. */
export var FIGURE_HAND_FORCE = 280;
export var FIGURE_HAND_KP = 1100;          // N per metre the grip lags behind
export var FIGURE_HAND_KD_MAX = 90;        // N per m/s, less for light limbs
export var FIGURE_STRAIN_DIST = 1.15;      // m behind the hand before the grip starts to slip
export var FIGURE_STRAIN_TIME = 0.9;       // s of that before it does
export var FIGURE_BREAK_DIST = 1.6;        // m behind and it slips at once
export var FIGURE_WALK_LOAD = 1.1;         // walking slows by this much when a hand pulls its hardest

export var FIGURE_TORSO_PUSH_FORCE = 300;  // N, leaning on it slowly shifts it
export var FIGURE_LIMB_SCOOT_FORCE = 45;   // N, limbs give way underfoot
export var FIGURE_RESPAWN_DELAY = 5.0;     // s afloat before it is back aboard

/* Braced: on its feet and balancing. It braces when held up straight with a foot
   on the floor, and goes limp when knocked, tipped too far, or off its feet. */
export var FIGURE_BRACE = {
  upright: 0.8,          // cosine of the lean its torso may have to start
  fallen: 0.64,          // and at which it gives up
  minHeight: 0.62,       // m, hips above the floor to start
  maxHeight: 1.12,
  dropHeight: 0.5,       // and below which it gives up
  maxSpeed: 1.0,         // m/s over the deck, to start
  footReach: 0.15,       // m from a foot's middle to the floor; on its toes still counts
  settle: 0.2,           // s all of that must last
  offFeet: 0.3,          // s with neither foot down before it gives up
  ramp: 0.35,            // s for its muscles to come fully on
  daze: 1.5,             // s limp after going down
  knock: 28,             // N·s of a blow it cannot stay up from, and
  floor: 48,             // of one that puts it out at once
  knockFade: 0.1         // s over which hits count as the same blow
};
/* The hidden steadying push, all of it limited. It shares the feet's grip on the
   deck: off its feet there is none. */
export var FIGURE_STEADY = {
  heel: 0.03,           // m from the middle of a foot back to where it carries the weight
  height: 0.975,         // m, hips above the floor when standing
  lift: 2600, liftDrag: 420, liftMax: 260,     // N/m, N per m/s, N; it weighs 441 N
  slide: 420, slideDrag: 230, slideMax: 85,    // keeps its weight over its feet
  turn: 110, turnDrag: 7, turnMax: 40          // N·m/rad, per rad/s, N·m; keeps its torso upright
};

/* Staggering: when its weight is heading past its feet it steps to catch it. */
export var FIGURE_STAGGER = {
  foresee: 0.3,          // s of its own speed it looks ahead; about how fast something its height tips
  reach: 0.12,           // m its weight may head past the middle of its feet before it steps
  tidy: 0.17,            // m a foot may be out of place once it is steady before it is brought in
  steadySpeed: 0.2,      // m/s, below which it counts as steady
  time: 0.22,            // s for a step
  lift: 0.07,            // m the foot comes up
  long: 0.55,            // m, the longest step ahead of its weight
  extra: 0.04,           // m beyond, so the step stops it
  halfStance: 0.1,       // m from its middle to each foot
  most: 7,               // steps in one stagger before its legs give way
  led: 2,                // times as many while you pull it along, and until it is steady again
  recover: 0.8,          // s steady before that count starts again
  lost: 0.8,             // m past its feet, too far for any step
  guide: 1500, guideDrag: 40, guideMax: 90   // N/m, N per m/s, N; helps the swinging foot there
};

/* Getting up by itself, after a recording. The hidden push is stronger here than standing. */
export var FIGURE_RISE = {
  wait: 2.2,             // s lying still before it gets up
  waitOrdered: 0.6,      // and when it has been told to come
  stillSpeed: 0.5,       // m/s
  headroom: 1.3,         // m free above its hips, or it stays down
  skip: 1.0,             // s into a recording it may start, if that looks more like how it lies
  later: 0.3,            // rad of difference each second skipped has to be worth
  ramp: 0.6,             // s for its muscles to come on
  behind: 0.25,          // m its hips, and
  turned: 1.2,           // rad its torso may lag before the movement waits for it
  slowest: 0.15,         // of its pace, at least
  dragged: 0.25,         // m off its place before it gets up from there instead
  up: 0.8,               // m, hips above the floor when it stands, and
  steady: 0.2,           // m/s its weight may still be moving
  giveUp: 2.5,           // s longer than recorded, then it lies down again for a moment
  tries: 4,              // failed get-ups before it lies still until moved, held or called
  moved: 0.5,            // m that counts as moved
  belly: 0.7,            // rad it prefers the push-up by after wriggling loose
  another: 1.5,          // rad worse another way up may look when one has just failed
  knock: 12,             // N·s of a blow that puts it down again
  lift: 6000, liftDrag: 420, liftMax: 480,
  slide: 2400, slideDrag: 800, slideMax: 260,
  turn: 200, turnDrag: 25, turnMax: 110
};
/* Wriggling to where it can get up: it rocks back, swings a leg and an arm over, rests, and again harder. */
export var FIGURE_WRIGGLE = {
  onTop: 0.2,            // m over the deck: lying on something, not on the deck
  reach: 2,              // m, how far it looks for a clear spot
  drop: 1.6,             // m below its hips it dares to roll down to
  tight: 1,              // m further it would rather go for each side of the spot that is hemmed in
  headroom: 1.3,         // m free above that spot
  overboard: 0.4,        // of its weight hanging over the sea, and it keeps still
  back: 0.35, swing: 0.45, rest: 0.3,   // s of each part of a kick
  ramp: 0.15,            // s for its muscles to come on and off
  first: 0.5,            // how hard the first kick is; the last is 1
  kicks: 4,              // without getting anywhere, then it gives this direction up
  most: 9,               // kicks one way at all
  rounds: 3,             // directions before it lies still
  catchBreath: 1.6,      // s of the wait to get up already served once loose
  twist: 0.4,            // rad its chest turns ahead of its hips
  spin: 4,               // rad/s it rolls at, at most, and the hidden help with that:
  torque: 90,            // N·m
  push: 220, speed: 0.9, lift: 120,  // N along up to that m/s, and N taken off its weight
  pull: 380              // N instead, pulling itself in from the edge over the sea
};
/* Walking to an order. */
export var FIGURE_WALK = {
  speed: 0.9,            // m/s, as its walk was recorded
  quicken: 0.8,          // m/s², how fast it gets going
  slow: 1.0,             // m/s², and stops
  stop: 1.05,            // m from you, arm's length
  again: 1.5,            // m away before it follows once more
  aligned: 0.9,          // rad off course at most while it walks; beyond, it turns first
  turnSpeed: 1.5,        // rad/s on the spot
  curve: 0.9,            // rad/s while walking, so it comes round in an arc
  swerve: 3,             // rad/s², how fast it starts and stops turning
  time: 0.34,            // s for a step brought round under it
  twist: 0.5,            // rad a foot may point off its hips before it is stepped round
  look: 0.55,            // m ahead it checks for something in the way
  drop: 0.3,             // m up or down it will not step
  tapReach: 16           // m from which a tap still reaches it
};
/* Following the recordings (physics/figureMotion.js). */
export var FIGURE_MOTION = {
  blend: 0.45,           // s to change from standing to walking or turning
  legs: 3,               // how soon its legs follow the recording rather than where its feet stand
  keep: 4,               // per metre the foot it stands on is out of place, how much sooner or later it steps
  strain: 0.45,          // held back, how much of its pace its legs keep up
  turned: 0.5,           // rad it may be turned off its way before it settles for that
  lean: 0.09,            // rad into setting off and stopping
  look: 0.9,             // rad its head may turn towards where it is going
  headUp: 0.6,           // of the way from the recorded head to a level one
  arms: 45,              // N·m per rad, shoulders
  neck: 40,
  twist: 0.5,            // of what would turn one right round in a step, about a limb's own length; more shakes
  turn: 260, turnDrag: 14, turnMax: 75,   // N·m/rad, per rad/s, N·m; hips and chest, undisturbed
  lift: 6000, liftMax: 340,               // N/m, N; walking or turning
  slide: 1600, slideDrag: 420, slideMax: 130,          // keeps its weight over its feet and up to its pace
  stance: 0.16,          // m from its middle to each foot, standing
  reach: 0.3,            // m off where the recording has it before it steps to catch itself
  plant: 4000, plantDrag: 60, plantMax: 70,   // N/m, N per m/s, N; keeps a foot it stands on in place
  dragged: 0.06,         // m off before it lets that go
  ease: 0.05,            // m further it lets its weight wander while nothing has upset it
  clear: 0.035,          // m a foot clears the floor beyond what was recorded
  carry: 1.8,            // times as strongly as when it staggers, it brings a foot forward
  armsOut: 1.0,          // rad its arms go out while it staggers, with
  armsFirm: 0.4,         // of their full strength; more rocks its chest; not if
  untwist: 0.5,          // it has stood steady for less than this many s since you held it
  settle: 0.6,           // s from having got up into standing
  back: 0.8              // s to be sure of itself again after a stagger
};

/* Hit reactions: the part that is hit lets go for a moment and is jerked the way it was pushed. */
export var FIGURE_HIT = {
  felt: 1.5,             // N·s of a blow it reacts to at all
  full: 12,              // N·s of one that gets the whole reaction
  loose: 0.95,           // how far the joints there let go
  hold: 0.18,            // s before they tighten again, and
  tighten: 0.45,         // s for that
  snap: 18,              // rad/s a head,
  rock: 8,               // a chest is thrown back at,
  fold: 9,               // a chest folds forward at when hit in the belly,
  spin: 5,               // and it is turned at when hit off its middle
  high: 0.48, middle: 0.2, low: -0.2,   // m above its hips where head, chest and belly begin
  aside: 0.15,           // m off its middle for a hit on an arm to be only that
  look: 5.5,             // N·s from which it looks where that came from,
  notice: 0.2,           // s later, for
  lookTime: 1.3          // s in all
};
/* Falling: its hands go for the deck and its legs fold, and then it goes limp. */
export var FIGURE_FALL = {
  notice: 0.12,          // s for its arms to come on
  elbow: 0.35,           // rad its elbows stay bent
  legs: 0.75, stiff: 0.15,  // how far its legs let go, sideways or backwards and forwards
  low: 0.42,             // m its chest is over the deck when it has landed, and
  catching: 0.12,        // s it still holds itself off then
  longest: 1.3           // s
};

/* Where its arms never go, from the middle of its chest: m its elbow and hand may be behind it, and once
 * further behind than `free`, how far out to its own side they must stay. N/m, N per m/s, N at most. */
export var FIGURE_NATURAL = {
  elbow: { back: 0.22, free: 0.06, across: 0.17 },
  hand: { back: 0.3, free: 0.12, across: 0.02 },
  top: 0.18,             // m up from there; above its shoulders this does not hold
  over: 0.08,            // m over which either comes in
  push: 700, drag: 20, most: 60
};

/* Pain: what a hit brings (N·s) times where it lands and how hard the thing is (`hurts` in world/props.js). */
export var FIGURE_PAIN = {
  head: 1.8, chest: 1, belly: 1.1, arm: 1, leg: 1.2,
  felt: 2.2,             // less than that does not hurt
  moving: 1.2,           // m/s over the deck a thing must have to hurt it; else it bumped into that itself
  same: 0.4,             // s within which it is still the same hit
  shortest: 0.8, lasts: 0.16, longest: 4,   // s it hurts at least, s more for each further one, and at most
  fades: 0.13,           // a spot aches as much as all hits there hurt, less this each second,
  aching: 0.5,           // what only aches counts for this much of that when its hands are shared out
  acheMost: 45, mild: 7, // at most, and until that is all that is left: up to five minutes
  spots: 4,              // it keeps in mind
  both: 15,              // from which it takes both hands, and
  worst: 18,             // it cannot bend over it any further
  fells: 32,             // it goes down at once, or
  fellsLeg: 10.5,        // from a hit on the shin
  outcold: 60,           // and is out, limp
  recoils: 6.6,          // from which it is thrown back further than the blow does:
  jolt: 22, joltMore: 0.7, joltMost: 32, joltHead: 0.75, joltTime: 0.15,
                         // N·s, more for each further one, at most, part of it for the head (that tips it by itself), and s
  stepBack: 0.2, stepIn: 0.6   // m it steps back, and s it has to begin that
};
/* Landing on the floor or against something solid: from how many m/s lost at once each part hurts, and how much for each further one. */
export var FIGURE_LAND = {
  head: { from: 3.5, hurts: 5 },
  chest: { from: 4.5, hurts: 4 },
  pelvis: { from: 4.5, hurts: 4 },
  "upper arm": { from: 6, hurts: 2.5 },
  forearm: { from: 7, hurts: 2 },   // it catches itself with those
  thigh: { from: 5, hurts: 3 },
  shin: { from: 5, hurts: 3 },
  outcold: 9, cold: 7    // m/s of its head, and s
};
/* Holding a sore spot. Standing: rad its chest bends and its head bows, m it sinks, part of its pace it loses. */
export var FIGURE_NURSE = {
  notice: 0.12, reach: 0.22, bend: 0.3, easeOff: 0.4,   // s
  stay: 1.5, worse: 1.35, farWorse: 2,   // s a hand keeps to a spot, times worse that takes it elsewhere after that, or at once
  aching: 0.45,          // as hard as it does while it hurts, once it only aches,
  again: 8, keeps: 0.4,  // and its hand comes back every so many s, for that part of it and more the worse it aches
  head: { bend: 0.3, nod: 0.5, low: 0.03, slow: 0.35 },
  chest: { bend: 0.4, nod: 0.3, low: 0.03, slow: 0.35 },
  belly: { bend: 0.8, nod: 0.3, low: 0.07, slow: 0.5 },
  arm: { bend: 0.2, nod: 0.3, low: 0.02, slow: 0.25 },
  leg: { bend: 0.5, nod: 0.2, low: 0.05, slow: 0.55 },
  dip: 0.05,             // m further when it has to stand on a sore leg
  arms: 90, armDrag: 2.5,        // N·m/rad its shoulders swing an arm with, and per rad/s
  twist: 10, twistDrag: 0.5,     // the same for rolling it about its length
  elbow: 15, back: 6,            // times stiffer, less one
  near: 0.25,            // m from which palm and spot pull at each other,
  pull: 300, pullDrag: 12, pullMost: 40,   // N/m, N per m/s, and N at most
  // Lying: rad.
  lying: {
    head: { bend: 0.35, nod: 0.3, hip: 0.8, knee: 1.2 },
    chest: { bend: 0.4, nod: 0.3, hip: 0.8, knee: 1.2 },
    belly: { bend: 0.75, nod: 0.5, hip: 1.6, knee: 1.9 },
    arm: { bend: 0.3, nod: 0.3, hip: 0.6, knee: 1 },
    leg: { bend: 0.6, nod: 0.3, hip: 0.4, knee: 0.7 },
    kneeUp: { hip: 1.8, knee: 1.8 }
  },
  curl: 0.5,             // s to curl up
  firm: 0.8,             // of its strength
  shortest: 1.6, longest: 3.5,   // s
  settled: 1.2,          // m/s, once it has stopped falling
  after: 0.8,            // s from uncurling to getting up
  roll: 2.5, rock: 0.35, torque: 60   // rad/s over onto its side, and to and fro; N·m
};

/* The player's figure (player/figure/): posed round the player, never simulated. Metres, seconds, radians. */
export var PLAYER_FIGURE = {
  // Feet, walking. A step is as long as the player's stride; shares of one step are given as such.
  ahead: 0.44,           // steps ahead of the body that a foot lands
  aheadBack: 0.48,        // the same, going backwards
  standLong: 1.08,       // steps a foot stays down: hardly any overlap at a brisk pace
  standShort: 1.3,       // and with short steps, on the companionway
  track: 0.07,           // each foot from the middle line
  splay: 0.08,           // toes out
  toeOff: 0.85,          // up on its toes before it leaves the floor
  heelFirst: 0.28, toesFirst: 0.35,
  heelUp: 0.45,          // extra heel kick early in a full stride's swing
  aimSpeed: 4,           // m/s at most that a landing place moves when the walk turns off
  liftWalk: 0.06, liftTurn: 0.05,
  reach: 0.62,           // further from under the hips than this, a planted foot leaves early (less with short steps)
  behind: 0.08,          // the hips, and with them the feet, are this far behind the eyes
  slowest: 0.12,         // m/s that counts as walking
  landsAt: 0.32,         // share of the recorded walk at which its right foot lands
  // Feet, standing.
  stance: 0.1, stepTime: 0.26,
  offFar: 0.1, offRound: 0.6,   // off by either, a foot steps to where it belongs
  footAhead: 0.05, footHalf: 0.125, clear: 0.07,
  // Turning: how far the hips go towards a sideways walk, may be from the view, and draw the chest along.
  hipsRound: 1.1, twist: 1.1, chestLag: 0.3,
  peekTwist: 0.35,       // share of a look aside that the chest goes along with, leaning on the rail
  armSwing: 0.32, foreSwing: 0.42,
  // Looking down it tips its chest a little; near its own feet it bows, stepping back under its head.
  lookDown: 0.1, lookBack: 0.12, bow: 0.4, bowFrom: 0.7, bowOver: 0.75, stepBack: 0.2, neck: 0.95,
  againstRoll: 0.25,
  // Holding. Arms are comfortable up to `armEasy` metres; beyond, the shoulder turns, the body tips and
  // crouches as far as it may, a foot goes ahead, and the arm stretches for what is still left.
  spotNear: 0.24,        // a natural spot this close to where it was taken gets the hand
  handOn: 0.16, handPocket: 0.05, handPocketFar: 0.2, handFar: 0.1, handOff: 0.45, uncross: 0.12,
  armEasy: 0.58, armMost: 1.75, armMeets: 1.2, shoulderTurn: 0.45, turnTowards: 0.35, leanRate: 14, elbowRate: 12,
  elbowHeld: [0.4, -0.8, 0.6],       // the way the elbow points of an arm holding something, from the chest: aside, up, back
  elbowUp: [0.6, -0.6, -0.4],        // and with the hand up close before the face: this far over the shoulder, and this near it, m
  elbowUpFrom: -0.05, elbowUpBy: 0.12, elbowUpNear: 0.5, elbowUpFar: 0.62,
  rollIn: 1.6, rollOut: 1.15,           // rad an upper arm rolls about its length at most, forearm inwards and outwards (player/figure/joints.js)
  rollPlanted: 0.4,      // that much more for an arm leaning on the rail: the body turns over it
  trunk: { wide: 0.2, deep: 0.135, top: 0.36, bottom: -0.12 },   // the chest as arms go round it: half as wide and deep as that, heights from its joint
  head: { round: 0.12, front: -0.02, top: 0.72, bottom: 0.33 },   // and neck and head, a post on that; only for where an elbow may go
  trunkCounts: 3,        // rad beyond what a shoulder can do that a metre in there is as bad as: the shoulder first, and the arm stretches
  elbowPush: 5,          // m/s an elbow is pushed out of there at most
  handRound: 0.32,       // on its way a hand passes its own shoulder at least this far in front
  // A shoulder slides after its hand once that is further than `from`, by up to `most`: up and forward, but this little
  // out or back, and not at all with the hand on the other side (`across`: sine of that angle). m, and 1/s.
  slide: { from: 0.55, most: 0.08, across: 0.25, out: 0.02, back: 0.02, rate: 14 },
  elbowBack: 0.01,       // m from where it swings by itself, an elbow is back there
  elbowSpin: 20,         // rad/s an elbow swings round the line from shoulder to hand at most
  torso: 0.38, tipMost: 0.95, tipLeast: 0.1, tipLevel: 0.3, tipLow: 1, tipDown: 0.7, tipHips: 0.6, crouchMost: 0.45, hipsAhead: 0.2, hipsFirst: 0.6, hipsBack: 0.26,
  // Taking something from afar the body goes down for `dipTime`, then comes up over `riseTime`.
  dipTime: 0.16, riseTime: 0.38, dipShare: 0.75, quickRate: 16,
  // After a throw the arm goes on out, `throwArm` metres long, then back; the body leans after it.
  throwOut: 0.12, throwBack: 0.5, throwArm: 0.62, throwLean: 0.24, throwBody: 0.45,
  faceNear: 0.4, faceFar: 0.75,   // m from the eyes: held this close it is all before the figure's own face, or none of it
  faceOff: [0.06, 0.16],  // but not for a head swaying this little off the camera; wholly from this far off
  headRoom: 0.2, braceAhead: 0.22, braceBack: 0.05,
  armClear: 0.05,        // a free hand, and any elbow, keeps this far from walls
  airStretch: 1.04,      // a foot in the air comes along once its leg is this long
  railUp: 0.3, railBack: 0.35, railRate: 30, railHeels: 6,   // out of the rail at most, 1/s, and rad its heels come up per metre of that
  ontoCap: 0.3,          // s in which the elbow of a hand coming to rest on the cap is over that too
  elbowOverRail: [1, 0.1],   // the way the elbow points of an arm reaching out over the rail, from the chest: aside, up
  armThick: 0.06,        // an arm lying on the cap: its middle is this far off it
  // Sitting (docs/sitting-design.md). From the middle of the seat, the way it faces.
  sitHip: 0.62, sitBack: 0.05,            // its hips: over the floor, and behind that
  sitFeet: 0.25, sitStance: 0.12, sitFrom: 0.6,   // its feet; from how far down they go there
  sitTwist: 0.45,        // share of a look aside that the chest goes along with; the neck does the rest
  sitTorso: 0.5, sitTip: 0.7, sitRise: 0.3,      // hips to eyes; bent at most; and forward on the way down and up
  sitHands: 0.6,         // from how far down empty hands rest
  sitTable: { ahead: 0.36, aside: 0.17, up: 0.79 },   // on the table, or else
  sitThigh: 0.62,        // this far along the thighs, over which they are
  sitThighUp: 0.1,
  legStretch: 1.03, sinkMost: 0.3,
  lowMost: 0.48          // hips down at most, crouching and sinking together
};

/* The body view, `?body=1` (player/bodyView.js). Metres, radians, seconds, screen px. */
export var BODY_VIEW = {
  fov: 40, lines: 240,           // degrees; picture lines, as many as the whole normal view has
  whole: 2.3, close: 0.55,       // how much of the body is in the picture, zoomed out and in
  turn: 0.6, tilt: -0.25,        // starts behind it, a little to one side, looking a little down
  steepest: 1.45,
  crown: 0.3, clear: 0.25,                   // what is nearer to the camera than this before the body is cut away
  above: 0.08,
  ease: 12, scroll: 0.0011,
  tapTime: 300, tapMove: 8   // ms, px: a shorter, stiller press is a tap
};
