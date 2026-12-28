/**
 * @module audio/ambienceCues
 * How an event changes the ambient sounds. Nothing in the game starts one yet; the switches of
 * `?audioDebug=1` do.
 *
 *   startAmbienceCue("storm", { gulls: 0, water: 1.8 }, { fade: 20 });
 *   endAmbienceCue("storm");
 *
 * Sounds: `harbour`, `engine`, `water` (the amount is how loud), `creaks`, `gulls` (how often).
 * 0 is off, 1 normal, 2 twice as much. A sound a cue does not name is left alone. Cues on the same
 * sound multiply, so off wins and the order of events never matters. Starting a cue again under the
 * same name replaces it. `fade` is in seconds, and ending a cue takes as long as starting it did
 * unless told otherwise. Only loudness fades: how often a sound comes changes at once.
 */

import { AMBIENCE_AMOUNT_MAX, AMBIENCE_FADE_SEC } from "../config/audio.js";
import { audioState } from "../state/audio.js";

function pickFade(opts, otherwise) {
  return opts && opts.fade >= 0 ? opts.fade : otherwise;
}

function retarget(fade) {
  var a = audioState.ambience;
  Object.keys(a.sounds).forEach(function (id) {
    var target = 1;
    Object.keys(a.cues).forEach(function (name) {
      var amount = a.cues[name].amounts[id];
      if (amount != null) target *= amount;
    });
    target = Math.min(AMBIENCE_AMOUNT_MAX, target);
    var s = a.sounds[id];
    if (target === s.target) return;   // a fade another cue began runs on
    s.target = target;
    s.perSec = fade > 0 ? Math.abs(target - s.level) / fade : Infinity;
  });
}

export function startAmbienceCue(name, amounts, opts) {
  var a = audioState.ambience;
  var known = {};
  Object.keys(amounts).forEach(function (id) {
    if (!a.sounds[id] || !Number.isFinite(amounts[id])) {
      console.warn("[audio] Cue " + name + ": no such ambient sound or amount: " + id);
      return;
    }
    known[id] = Math.max(0, amounts[id]);
  });
  var fade = pickFade(opts, AMBIENCE_FADE_SEC);
  a.cues[name] = { amounts: known, fade: fade };
  retarget(fade);
}

export function endAmbienceCue(name, opts) {
  var a = audioState.ambience;
  var cue = a.cues[name];
  if (!cue) return;
  delete a.cues[name];
  retarget(pickFade(opts, cue.fade));
}

/** How loud a sound is right now, partway through a fade. */
export function ambienceLevel(id) {
  return audioState.ambience.sounds[id].level;
}

/** How often a sound comes; 0 is never. */
export function ambienceRate(id) {
  return audioState.ambience.sounds[id].target;
}

export function updateAmbienceCues(dt) {
  if (!(dt > 0)) return;
  var sounds = audioState.ambience.sounds;
  Object.keys(sounds).forEach(function (id) {
    var s = sounds[id];
    if (s.level === s.target) return;
    var step = s.perSec * dt;
    if (Math.abs(s.target - s.level) <= step) s.level = s.target;
    else s.level += s.target > s.level ? step : -step;
  });
}
