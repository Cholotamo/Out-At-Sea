/**
 * @module state/input
 * Live input state shared by keyboard, mouse, touch gesture recogniser,
 * pointer event handlers, and the virtual joystick.
 * Based on `checkpoint/index.html`, plus floating joystick zone/origin/reveal state.
 */

/** @type {Record<string, any>} */
export var inputState = {
  keys: {},
  locked: false,
  startOverlay: null,

  lookPointer: null,
  lookLast: { x: 0, y: 0 },
  downPos: { x: 0, y: 0 },
  dragged: false,

  tapPointers: {},
  touchPointers: {},
  twoTouch: null,
  pairTapCandidate: null,
  pairTapSeq: 0,

  joyTouches: {},
  joyPointer: null,
  lastTap: null,
  clickAt: 0,
  desktopGrabPointer: null,
  desktopGrabHold: null,
  grabPointerIds: {},

  wheelRetrieval: { travel: 0, lastT: 0 },

  joystickZone: null,
  joystick: null,
  joyKnob: null,
  joyOrigin: null,
  joyRevealed: false,
  joyRevealTimer: null,
  joyResetPosTimer: null,
  joyVec: { x: 0, z: 0, mag: 0 },
  joyFadeTimer: null
};
