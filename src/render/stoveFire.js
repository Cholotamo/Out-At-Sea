/**
 * @module render/stoveFire
 * What is seen of the stove's fire: a crown of flames in its ring, shaped like the lighter's, with its dotted halo and
 * dotted warm bands on whatever is near (`render/lighterFlame.js`), and a little smoke from the funnel outside
 * (`render/puffs.js`). None of it casts shadows or can be tapped.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { BURNER, RING, SMOKE, STOVE_TOP } from "../config/stove.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { buildHalo, flameLeaves } from "./lighterFlame.js";
import { psxMaterial } from "./ps1Material.js";

function unseen(m) { m.layers.set(LAYER_NO_SHADOW); m.raycast = function () {}; m.userData.intangible = true; return m; }

/** In the stove's own space, one metre tall: scaled to the height of the fire. */
export function buildStoveFire() {
  var g = new THREE.Group(), B = BURNER, parts = { outer: [], inner: [] };
  g.position.set(RING.x, STOVE_TOP + 0.012, RING.z);
  for (var i = 0; i < B.count; i++) {
    var a = i * Math.PI * 2 / B.count, x = Math.cos(a) * RING.flames, z = Math.sin(a) * RING.flames, tall = i % 2 ? 0.8 : 1;
    parts.outer.push.apply(parts.outer, flameLeaves(B.r, tall, x, z));
    parts.inner.push.apply(parts.inner, flameLeaves(B.r * 1.05, tall * 0.55, x, z));
  }
  g.userData.flames = new THREE.Group();
  [["outer", 0xff8a24], ["inner", 0xffe08a]].forEach(function (p) {
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(parts[p[0]], 3));
    geo.computeVertexNormals();
    g.userData.flames.add(unseen(new THREE.Mesh(geo, psxMaterial({ color: p[1], emissive: p[1], side: THREE.DoubleSide }))));
  });
  g.add(g.userData.flames);
  // The iron round them, red hot.
  var hot = new THREE.RingGeometry(RING.flames - 0.016, RING.hole, 18).toNonIndexed();
  g.userData.hot = psxMaterial({ color: 0x5a1a0c, emissive: 0x000000 });
  unseen(part(hot, g.userData.hot)).rotation.x = -Math.PI / 2;
  g.add(unseen(buildHalo(B.halo, 0.02)));
  g.visible = false;
  return g;
  function part(geo, mat) { var m = new THREE.Mesh(geo, mat); m.position.y = -0.002; g.add(m); return m; }
}

/** After the boat has been placed for this frame. */
export function updateStoveFire(dt) {
  var stove = worldState.stove, fire = stove.flames, u = sceneState.lampUniforms, B = BURNER;
  var t = runtimeState.elapsed, still = runtimeState.reducedMotion;
  var smoke = stove.smoke, s = smoke.material.uniforms;
  // Smoke starts and ends at the funnel's mouth: what has risen drifts off.
  s.uAmount.value += ((stove.glow ? 0.4 + 0.6 * stove.glow : 0) - s.uAmount.value) * (1 - Math.exp(-dt / SMOKE.ease));
  s.uTime.value += dt * (still ? 0.35 : 1);
  smoke.visible = s.uAmount.value > 0.02;
  fire.visible = stove.glow > 0;
  if (!stove.glow) { u.uStoveTint.value.set(0, 0, 0); return; }
  var flick = still ? 0 : 0.07 * Math.sin(t * 11) + 0.05 * Math.sin(t * 19 + 2);
  // Caught, it jumps up and settles.
  var jump = 1 + 0.9 * Math.exp(-stove.litFor * 6);
  // Under a kettle it spreads, and licks out all round its foot.
  var under = worldState.vessels.some(function (v) { return v.onRing; }), wide = under ? B.spread : 1;
  fire.userData.flames.scale.set(wide, (stove.glow < 1 ? B.low : B.high) * jump * (1 + flick) * (under ? 0.75 : 1), wide);
  fire.userData.flames.rotation.y = still ? 0 : Math.floor(t * 7) * 0.7;   // hard steps, like the rest of it
  fire.userData.hot.uniforms.uEmissive.value.setRGB(0.85, 0.2, 0.05).multiplyScalar(stove.glow * (1 + flick));
  stove.group.localToWorld(u.uStovePos.value.set(RING.x, STOVE_TOP + 0.07, RING.z));
  u.uStoveTint.value.fromArray(B.tint).multiplyScalar(stove.glow * (1 + flick * 0.4));
}
