/**
 * @module physics/figure/state
 * Everything one figure remembers, and the ways it changes as a whole: muscles off, on its
 * feet, and back to lying where it started.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_STEADY } from "../../config/figure.js";
import { newMotion } from "./motion.js";

/** A figure without its limbs yet (world/figure.js builds those). */
export function newFigure() {
  return { limbs: [], byName: {}, joints: [], passes: [], passing: false,
    // Balance (balance.js): `brace` is how far its muscles are on, 0 limp to 1 braced.
    braced: false, brace: 0, ready: 0, offFeet: 0, daze: 0, blow: 0,
    // Feet (steps.js): the step under way, steps in this stagger, steps ever.
    step: null, striding: false, stagger: 0, steps: 0, calm: 0, lastFoot: 0,
    // Getting up (rise.js) and orders (walk.js). `resting`: lies where it started until
    // handled or called; `order`: told to come; `go`: the walk it wants, m/s; `spin`: the turn, rad/s.
    resting: true, lie: 0, rise: null, stuck: "", failed: 0, tall: FIGURE_STEADY.height,
    // Hit reactions and falling (hits.js): what was hit and how loose it is; the fall under way.
    hits: newHits(), fall: null,
    // What hurts, and holding it (pain.js).
    pain: newPain(),
    // Wriggling loose (wriggle.js): directions tried, and where it last lay deciding.
    wriggle: null, rounds: 0, tried: [], rolled: false, gaveUp: new THREE.Vector3(),
    order: false, arrived: false, blocked: false, go: { x: 0, z: 0 }, pace: 0, spin: 0, lookOff: 0,
    // The recordings its muscles follow (motion.js), and how surely, 0 while it staggers to 1.
    motion: newMotion(), sure: 0,
    // Where each foot stands, left and right (boat-local, null while it moves).
    // The feet it brings forward while walking, left and right: how much, and where to (steps.js).
    planted: [null, null], carry: [0, 0], carryTo: [new THREE.Vector3(), new THREE.Vector3()] };
}

function newHits() {
  // `loose`: how far each limb's joint has let go, 0..1. `size`: of the blow so far, 0..1, and `where`
  // it landed. `look`: s left of looking towards `from` (boat-local).
  return { loose: {}, held: 0, size: 0, done: 0, where: null, push: new THREE.Vector3(), twist: 0,
    look: 0, from: new THREE.Vector3() };
}

function newPain() {
  return {
    // What hurts or still aches, worst first: { where, side, limb and at (where to hold it, in that limb's own
    // frame, hanging and facing -z), out (away from it there), back, shin, pain (of the last hit), all and left (s it hurts),
    // ache (of all hits there, wearing off), w (0..1), by (what hit it), seen }.
    sores: [], clock: 0,
    // What each hand (right, left) is meant to hold, since when (s), what it is on, how surely (`w`), and whether it rests.
    hands: [newHand(), newHand()],
    // The jolt a hit still has to give it, N·s over the deck, and s it still wants to step back from it.
    jolt: { x: 0, z: 0, left: 0, step: 0 },
    // Lying curled up: { t, side }. How much lower it stands and slower it walks for the pain,
    // how far it has bent over since it stood up, and whether a hit has it staggering still.
    // `cold`: s it still lies out cold, feeling nothing.
    down: null, bent: 0, low: 0, slow: 1, shaken: false, cold: 0
  };
}

function newHand() { return { want: null, since: 0, sore: null, w: 0, off: 0, rest: false }; }

/** Muscles off, at once, and for at least `daze` seconds. */
export function goLimp(figure, daze) {
  figure.braced = false;
  figure.brace = 0;
  figure.ready = figure.offFeet = figure.blow = figure.stagger = 0;
  figure.step = null;
  figure.striding = false;
  figure.rise = figure.wriggle = figure.fall = null;
  figure.hits = newHits();
  figure.motion.arms = 0;
  figure.pain.down = null;
  figure.pain.jolt.left = figure.pain.jolt.step = 0;
  figure.lie = figure.go.x = figure.go.z = figure.spin = figure.pace = figure.lookOff = figure.sure = 0;
  figure.motion.face = null;
  figure.motion.after = 0;
  figure.carry[0] = figure.carry[1] = 0;
  figure.planted[0] = figure.planted[1] = null;
  figure.motion.walk = figure.motion.turn = figure.motion.legs = 0;
  figure.tall = FIGURE_STEADY.height;
  figure.daze = daze || 0;
}

/** On its feet, muscles on. */
export function stand(figure) {
  figure.braced = true;
  figure.resting = false;
  figure.rise = figure.wriggle = null;
  figure.offFeet = 0;
  figure.tall = FIGURE_STEADY.height;
}

/** Back where it started: lying there until handled or called. */
export function layDown(figure) {
  goLimp(figure);
  figure.pain = newPain();
  figure.resting = true;
  figure.order = figure.arrived = figure.blocked = false;
}
