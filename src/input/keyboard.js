/**
 * @module input/keyboard
 * Desktop keyboard handlers (WASD/arrows, R clutch, T mode cycle, Q/E hand
 * switch, F use, Enter/Space start) and normalized movement axis helper. While a book
 * is read they write in it, given the pen, and do nothing else.
 */

import { runtimeState } from "../state/runtime.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { activeHeld, holdList, setActiveHand } from "../interaction/handHelpers.js";
import { beginClutch, cycleClutchMode, endClutch } from "../interaction/clutch.js";
import { abortPocketScrub } from "../interaction/pocket.js";
import { reading } from "../interaction/reading.js";
import { writeKey } from "../interaction/writing.js";
import { useHeld } from "../interaction/use.js";
import { menuKey } from "../startFlow.js";
import { toggleAudioMute } from "../audio/index.js";

export function initKeyboard() {
  window.addEventListener("keydown", function (e) {
    var k = e.key.toLowerCase();
    if (reading()) {   // the keys are the book's too; the browser's own shortcuts still work
      if (!e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); writeKey(e.key); }
      return;
    }
    // In the menu these keys scroll the controls and press buttons.
    if (runtimeState.started && ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].indexOf(k) !== -1) e.preventDefault();
    inputState.keys[k] = true;
    // Desktop clutch: R held while holding a prop turns
    // mouse movement into the current clutch mode's drag
    // (rotate/window/table). A fresh press only — R already
    // down before the grab (or auto-repeating after a
    // grip-break) does nothing until re-pressed, and empty
    // hands are inert, exactly like the phone clutch.
    // T cycles the mode while holding, R up or down.
    var keyHold = activeHeld();
    if (k === "r" && !e.repeat && keyHold && keyHold.mode === "desktop") {
      beginClutch(keyHold);
    }
    if (k === "t" && !e.repeat && keyHold && keyHold.mode === "desktop") {
      cycleClutchMode(keyHold);
    }
    // Desktop hand choice: mouse grab is centred, so Q/E
    // switch to that hand explicitly — before a grab or
    // mid-carry, like the phone's empty-side two-finger
    // double-tap (an item passes across to an empty
    // hand; both full, it just selects; toward a
    // full pocket the first press selects the empty
    // hand for retrieval and a second press passes
    // the item across, pocket untouched). Scroll/R/T
    // then act on that hand.
    if ((k === "q" || k === "e") && !e.repeat && runtimeState.started) {
      setActiveHand(k === "q" ? -1 : 1);
    }
    if (k === "f" && !e.repeat && runtimeState.started) useHeld(keyHold);
    if (k === "m" && !e.repeat && runtimeState.started) {
      toggleAudioMute();
    }
    if (!runtimeState.started) menuKey(e, k);
  });
  window.addEventListener("keyup", function (e) {
    var k = e.key.toLowerCase();
    inputState.keys[k] = false;
    var upHold = activeHeld();
    if (k === "r" && upHold && upHold.mode === "desktop") {
      endClutch(upHold);
    }
  });
  window.addEventListener("blur", function () {
    inputState.keys = {};
    holdList().forEach(function (hold) {
      if (hold.mode === "desktop" && hold.clutchEngaged) {
        endClutch(hold);
      }
    });
    [-1, 1].forEach(function (side) {
      var anim = handState.pocketAnims[side];
      if (anim && anim.phase === "scrub" && anim.source === "wheel") {
        abortPocketScrub(anim, performance.now());
      }
    });
  });
}

export function keyAxis() {
  var x = 0, z = 0;
  if (inputState.keys["w"] || inputState.keys["arrowup"]) z += 1;
  if (inputState.keys["s"] || inputState.keys["arrowdown"]) z -= 1;
  if (inputState.keys["d"] || inputState.keys["arrowright"]) x += 1;
  if (inputState.keys["a"] || inputState.keys["arrowleft"]) x -= 1;
  return { x: x, z: z };
}
