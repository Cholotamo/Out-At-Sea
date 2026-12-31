/**
 * @module render/textures
 * Procedural low-resolution nearest-neighbour canvas textures (water, planks,
 * rust, straw, hull, nameboards) and shared PS1 materials for the tugboat.
 */

import { THREE } from "../lib/three.js";
import { sceneState } from "../state/scene.js";
import { psxMaterial, std } from "./ps1Material.js";

function canvasTexture(w, h, draw) {
  var c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  var tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}
function plankTexture(base, dark, light, vertical) {
  return canvasTexture(128, 128, function (g, w, h) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    var planks = 6, step = (vertical ? w : h) / planks;
    for (var i = 0; i < planks; i++) {
      g.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
      if (vertical) g.fillRect(i * step, 0, step, h); else g.fillRect(0, i * step, w, step);
      g.fillStyle = dark;
      if (vertical) g.fillRect(i * step - 1, 0, 2, h); else g.fillRect(0, i * step - 1, w, 2);
      for (var s = 0; s < 9; s++) {
        g.fillStyle = s % 2 ? light : "rgba(0,0,0,0.13)";
        if (vertical) g.fillRect(i * step + 2 + Math.random() * (step - 4), Math.random() * h, 1.4, 10 + Math.random() * 26);
        else g.fillRect(Math.random() * w, i * step + 2 + Math.random() * (step - 4), 10 + Math.random() * 26, 1.4);
      }
    }
  });
}


/** A compass's dial, N at the top: a ring, a mark every 30 degrees, longer at the quarters. */
export function dialTexture() {
  return canvasTexture(64, 64, function (g, w) {
    var c = w / 2;
    g.fillStyle = "#efe6c8"; g.fillRect(0, 0, w, w);
    g.fillStyle = g.strokeStyle = "#2c2a26";
    for (var i = 1; i < 12; i++) {
      g.save(); g.translate(c, c); g.rotate(i * Math.PI / 6);
      if (i % 3) g.fillRect(-1, -29, 2, 4); else g.fillRect(-1.5, -29, 3, 8);
      g.restore();
    }
    g.lineWidth = 3;   // drawn, not a font, so that it stays crisp
    g.beginPath(); g.moveTo(26, 18); g.lineTo(26, 4); g.lineTo(38, 18); g.lineTo(38, 4); g.stroke();
  });
}
/** Black iron with rust coming through. */
export function ironTexture() {
  return canvasTexture(64, 64, function (g, w, h) {
    g.fillStyle = "#3a3e42"; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 150; i++) {
      g.fillStyle = ["rgba(20,22,25,0.45)", "rgba(96,104,108,0.28)", "rgba(122,62,34,0.4)"][i % 5 === 4 ? 2 : i % 2];
      g.fillRect(Math.floor(Math.random() * w), Math.floor(Math.random() * h), 1 + Math.random() * 6, 1 + Math.random() * 3);
    }
  });
}
/** A maker's plate of worn brass. */
export function plateTexture(lines) {
  return canvasTexture(80, 48, function (g, w, h) {
    g.fillStyle = "#6b5226"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#b8934c"; g.fillRect(2, 2, w - 4, h - 4);
    g.fillStyle = "#2f2412"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "700 13px Arial, sans-serif";
    lines.forEach(function (line, i) { g.fillText(line, w / 2, h * (i + 0.75) / (lines.length + 0.5), w - 10); });
  });
}
function nameTexture(text, sub) {
  return canvasTexture(256, 56, function (g, w, h) {
    g.fillStyle = "#20282a"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#cbbfa4"; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = "#e8dcc0"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "700 25px Georgia, serif";
    g.fillText(text, w / 2, sub ? h / 2 - 8 : h / 2);
    if (sub) { g.font = "700 13px Georgia, serif"; g.fillText(sub, w / 2, h / 2 + 16); }
  });
}

export function initTexturesAndMaterials() {
  sceneState.textures.waterTex = canvasTexture(256, 256, function (g, w, h) {
    g.fillStyle = "#7d9494"; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 90; i++) {
      var y = Math.random() * h, len = 18 + Math.random() * 70, x = Math.random() * w;
      g.fillStyle = i % 3 ? "rgba(214,226,220,0.20)" : "rgba(43,66,70,0.22)";
      g.fillRect(x, y, len, 2);
      g.fillRect(x + 6, y + 3, len * 0.55, 1.4);
    }
    for (var j = 0; j < 500; j++) {
      g.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(20,40,44,0.08)";
      g.fillRect(Math.random() * w, Math.random() * h, 2, 1.4);
    }
  });
  sceneState.textures.waterTex.wrapS = sceneState.textures.waterTex.wrapT = THREE.RepeatWrapping;
  sceneState.textures.waterTex.repeat.set(55, 55);

  sceneState.textures.deckTex = plankTexture("#9a8266", "rgba(52,38,24,0.75)", "rgba(255,240,210,0.12)", true);
  sceneState.textures.deckTex.wrapS = sceneState.textures.deckTex.wrapT = THREE.RepeatWrapping;
  sceneState.textures.deckTex.repeat.set(0.75, 0.75);
  sceneState.textures.ochreTex = plankTexture("#c99a4e", "rgba(96,62,24,0.65)", "rgba(255,232,170,0.14)", true);
  sceneState.textures.ochreTex.wrapS = sceneState.textures.ochreTex.wrapT = THREE.RepeatWrapping;
  sceneState.textures.ochreTex.repeat.set(2, 1);
  sceneState.textures.rustTex = plankTexture("#96503c", "rgba(74,32,24,0.7)", "rgba(255,190,150,0.10)", true);
  sceneState.textures.rustTex.wrapS = sceneState.textures.rustTex.wrapT = THREE.RepeatWrapping;
  sceneState.textures.rustTex.repeat.set(3, 1);
  // Cabin: painted boards, green wainscot, varnished sole.
  sceneState.textures.cabinWallTex = plankTexture("#d9ccaa", "rgba(110,92,62,0.45)", "rgba(255,250,230,0.18)", true);
  sceneState.textures.wainscotTex = plankTexture("#41584a", "rgba(16,28,22,0.6)", "rgba(200,230,205,0.08)", true);
  sceneState.textures.cabinFloorTex = plankTexture("#8a5f3a", "rgba(44,26,12,0.7)", "rgba(255,214,150,0.12)", true);
  ["cabinWallTex", "wainscotTex", "cabinFloorTex"].forEach(function (key) {
    sceneState.textures[key].wrapS = sceneState.textures[key].wrapT = THREE.RepeatWrapping;
  });
  sceneState.textures.tickingTex = canvasTexture(64, 64, function (g, w, h) {
    g.fillStyle = "#e4dcc6"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#9aa5ab";
    for (var i = 0; i < 6; i++) g.fillRect(0, i * w / 6 + 4, w, 2);
    // Shaded toward the seam, so it looks plump in flat light.
    [[0, 0, w, 0], [w, 0, 0, 0], [0, 0, 0, h], [0, h, 0, 0]].forEach(function (d) {
      var grad = g.createLinearGradient(d[0], d[1], d[2], d[3]);
      grad.addColorStop(0, "rgba(70,60,48,0.55)");
      grad.addColorStop(0.28, "rgba(70,60,48,0)");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
  });
  // Three strands laid round each other: slanting stripes that meet at every edge.
  sceneState.textures.ropeTex = canvasTexture(32, 32, function (g, w, h) {
    for (var x = 0; x < w; x++) for (var y = 0; y < h; y++) {
      var at = (x + y) % 16;
      g.fillStyle = at < 2 ? "#8b7a56" : at < 5 || at > 13 ? "#b5a680" : at > 7 && at < 11 ? "#e6dcbc" : "#cfc29c";
      g.fillRect(x, y, 1, 1);
    }
  });
  sceneState.textures.ropeTex.wrapS = sceneState.textures.ropeTex.wrapT = THREE.RepeatWrapping;
  sceneState.textures.strawTex = canvasTexture(96, 96, function (g, w, h) {
    g.fillStyle = "#c9b183"; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 130; i++) {
      g.strokeStyle = i % 3 ? "rgba(122,92,48,0.55)" : "rgba(246,230,190,0.65)";
      g.lineWidth = 1.6;
      var x = Math.random() * w;
      g.beginPath(); g.moveTo(x, -4);
      g.quadraticCurveTo(x + (Math.random() * 10 - 5), h / 2, x + (Math.random() * 14 - 7), h + 4);
      g.stroke();
    }
  });
  sceneState.textures.strawTex.wrapS = sceneState.textures.strawTex.wrapT = THREE.RepeatWrapping;
  sceneState.textures.strawTex.repeat.set(2, 1);

  sceneState.textures.hullTex = canvasTexture(128, 128, function (g, w, h) {
    // Symmetric bands: deck edge at top/bottom, keel in the middle.
    g.fillStyle = "#252d2f"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#394446"; g.fillRect(0, 0, w, 17); g.fillRect(0, h - 17, w, 17);
    g.fillStyle = "#cbbfa4"; g.fillRect(0, 17, w, 4); g.fillRect(0, h - 21, w, 4);
    g.fillStyle = "#71392c"; g.fillRect(0, 42, w, 22); g.fillRect(0, h - 64, w, 22);
    g.fillStyle = "#4a2a22"; g.fillRect(0, 60, w, 8);
    for (var y = 0; y < h; y += 8) {
      g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(0, y, w, 1.4);
    }
    for (var i = 0; i < 260; i++) {
      g.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.14)";
      g.fillRect(Math.random() * w, Math.random() * h, 2.4, 1.4);
    }
  });
  sceneState.textures.hullTex.wrapS = THREE.RepeatWrapping;
  sceneState.textures.nameTex = nameTexture("W.O. DECKER", "1930");
  sceneState.textures.sternTex = nameTexture("RUSSELL 1", "");
  sceneState.materials.ochreMat = psxMaterial({ map: sceneState.textures.ochreTex });
  sceneState.materials.rustMat = psxMaterial({ map: sceneState.textures.rustTex });
  sceneState.materials.deckMat = psxMaterial({ map: sceneState.textures.deckTex, discardRect: [-1.02, 1.02, -8.28, -6.57] });
  sceneState.materials.strawMat = psxMaterial({ map: sceneState.textures.strawTex });
  sceneState.materials.hullMat = psxMaterial({ map: sceneState.textures.hullTex });
  sceneState.materials.darkMat = std(0x2c3335);
  sceneState.materials.bulwarkMat = std(0x394144);
  sceneState.materials.blackMat = std(0x1d2224);
  sceneState.materials.roofMat = std(0x3d474b);
  sceneState.materials.creamMat = std(0xe3d7ba);
  sceneState.materials.brassMat = std(0xb08a45);
  sceneState.materials.glassMat = std(0x18262c, 0x0d2028);
  sceneState.materials.glintMat = std(0x9fb0ac, 0x5a6664);
  sceneState.materials.cabinWallMat = psxMaterial({ map: sceneState.textures.cabinWallTex });
  sceneState.materials.wainscotMat = psxMaterial({ map: sceneState.textures.wainscotTex });
  sceneState.materials.cabinFloorMat = psxMaterial({ map: sceneState.textures.cabinFloorTex });
  sceneState.materials.cabinStepMat = std(0x7a5534);
  sceneState.materials.cabinTrimMat = std(0xb98d55);
  sceneState.materials.furnitureMat = std(0x8a6038);
  sceneState.materials.tableTopMat = std(0xa67a48);
  sceneState.materials.mattressMat = std(0x8ea4b0);
  sceneState.materials.sinkMat = std(0x8b979a);
  sceneState.materials.sinkSideMat = std(0x5e696d);
  sceneState.materials.cupboardMat = std(0x8f9f86);
  sceneState.materials.cupboardFrontMat = std(0xaebba2);
  sceneState.materials.casingMat = std(0xa8604a);
  sceneState.materials.casingBandMat = std(0x7f4738);
  sceneState.materials.orangeMat = std(0xd96a2e);
  sceneState.materials.whiteMat = std(0xe9e2d2);
  sceneState.materials.ropeMat = std(0xa68d63);
  sceneState.materials.tyreMat = std(0x1b1e1f);
  sceneState.materials.redMat = psxMaterial({ color: 0xa63a2c, side: THREE.DoubleSide });

}
