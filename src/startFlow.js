/**
 * @module startFlow
 * The start menu and its screens, and stepping from it into play: playing state
 * flag, initial joystick reveal, and optional desktop pointer-lock request.
 */

import { runtimeState } from "./state/runtime.js";
import { inputState } from "./state/input.js";
import { showJoystick, scheduleJoystickFade } from "./input/joystick.js";
import { requestLock } from "./input/mouse.js";
import { startAudioOnPlay } from "./audio/index.js";
import { characterKey, closeCharacterScreen, initCharacterScreen, openCharacterScreen } from "./character/screen.js";

export function startPlay(lock) {
  if (runtimeState.started) return;
  runtimeState.started = true;
  startAudioOnPlay();
  document.body.classList.add("playing");
  inputState.startOverlay.hidden = true;
  // Brief first showing so the stick's place is learned,
  // then it fades until a thumb lands in its zone.
  showJoystick();
  scheduleJoystickFade();
  if (lock) requestLock();
}

/* Each screen is one element in #startOverlay. `focus` is what the keyboard lands on; going back lands on
   the button that opened it. */
var SCREENS = {
  menuHome: { focus: null },
  menuCharacter: { focus: "characterBack", open: openCharacterScreen, close: closeCharacterScreen },
  menuControls: { focus: "controlsBack" }
};

var shown = "menuHome";

function showScreen(id, focus) {
  if (SCREENS[shown].close) SCREENS[shown].close();
  shown = id;
  if (SCREENS[id].open) SCREENS[id].open();
  Object.keys(SCREENS).forEach(function (key) { document.getElementById(key).hidden = key !== id; });
  var target = document.getElementById(focus || SCREENS[id].focus);
  if (target) target.focus({ preventScroll: true });
}
function goBack() { showScreen("menuHome", shown === "menuCharacter" ? "characterBtn" : "controlsBtn"); }

/** Keys while the menu is up: Enter or Space steps inside, unless they press a button; Escape goes back. */
export function menuKey(e, key) {
  var home = shown === "menuHome";
  if (key === "escape" && !home) goBack();
  if ((key === "enter" || key === " ") && home && !(e.target && e.target.closest && e.target.closest("button"))) startPlay(false);
  if (shown === "menuCharacter") characterKey(key);
}

export function initStartFlow() {
  inputState.startOverlay = document.getElementById("startOverlay");
  // A touch laptop gets the phone wording as soon as it is touched.
  inputState.startOverlay.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "touch") document.body.classList.add("touch");
  });
  function press(id, act) { document.getElementById(id).addEventListener("click", act); }
  press("startBtn", function () { startPlay(true); });
  press("characterBtn", function () { showScreen("menuCharacter"); });
  press("controlsBtn", function () {
    showScreen("menuControls");
    document.getElementById("controlsList").scrollTop = 0;
  });
  press("characterBack", goBack);
  press("controlsBack", goBack);
  initCharacterScreen(document.getElementById("characterArea"));
}
