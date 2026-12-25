/**
 * @module character/textures
 * The textures a character wears: one slot per part of it, each slot with named PNG files to choose
 * from (src/assets/character/, built into the page). To add one, import it and give it a name in its
 * slot; wear() changes what is worn, everywhere at once.
 */

import { THREE } from "../lib/three.js";
import { psxMaterial } from "../render/ps1Material.js";
import faceUrl from "../assets/character/face.png";
import hairUrl from "../assets/character/hair.png";
import jacketUrl from "../assets/character/jacket.png";
import trousersUrl from "../assets/character/trousers.png";
import bootsUrl from "../assets/character/boots.png";

export var TEXTURES = {
  face: { plain: faceUrl },            // all skin: hands, neck and ears too
  hair: { black: hairUrl },
  jacket: { charcoal: jacketUrl },     // and the high-neck under it
  trousers: { black: trousersUrl },
  boots: { black: bootsUrl }
};
export var SLOTS = Object.keys(TEXTURES);

var materials = null, loaded = {}, worn = {};

function load(url) {
  if (loaded[url]) return loaded[url];
  var tex = loaded[url] = new THREE.TextureLoader().load(url);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return tex;
}

/** One material per slot, in the order of SLOTS, shared by everything that shows the character. */
export function characterMaterials() {
  if (!materials) {
    materials = SLOTS.map(function (slot) {
      worn[slot] = Object.keys(TEXTURES[slot])[0];
      return psxMaterial({ map: load(TEXTURES[slot][worn[slot]]) });
    });
  }
  return materials;
}

/** Wear another of a slot's textures. False if there is no such one. */
export function wear(slot, name) {
  var url = TEXTURES[slot] && TEXTURES[slot][name];
  if (!url) return false;
  characterMaterials()[SLOTS.indexOf(slot)].uniforms.uMap.value = load(url);
  worn[slot] = name;
  return true;
}
/** What is worn: a name for each slot. */
export function wearing() { return Object.assign({}, worn); }
