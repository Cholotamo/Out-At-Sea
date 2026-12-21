/**
 * @module world/superstructure
 * Wheelhouse, aft cabin and vestibule, funnel/roof gear, aft mast with flag
 * and rigging, deck gear (bollards, rope coils, winch drum), and fenders.
 */

import { THREE } from "../lib/three.js";
import { DECK_Y } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { flatGeo, psxMaterial, std } from "../render/ps1Material.js";
import { addCollider, addWorldCollider, box, cyl, localBox, part, tubeBetween } from "./buildHelpers.js";
import { deckHalfWidth } from "./hull.js";

export function buildSuperstructure() {
  function windowPanel(w, h, x, y, z, rotY) {
    var g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = rotY;
    sceneState.boat.add(g);
    localBox(g, w + 0.11, h + 0.11, 0.07, sceneState.materials.creamMat, 0, 0, 0);
    localBox(g, w, h, 0.09, sceneState.materials.glassMat, 0, 0, 0.012);
    localBox(g, 0.045, h, 0.05, sceneState.materials.creamMat, 0, 0, 0.055);
    localBox(g, w, 0.045, 0.05, sceneState.materials.creamMat, 0, 0, 0.055);
    return g;
  }
  function porthole(x, y, z, rotY) {
    var g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = rotY;
    sceneState.boat.add(g);
    var disc = part(g, flatGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 14)), sceneState.materials.glassMat, 0, 0, 0.01);
    disc.rotation.x = Math.PI / 2;
    part(g, flatGeo(new THREE.TorusGeometry(0.16, 0.035, 6, 16)), sceneState.materials.brassMat, 0, 0, 0.035);
    return g;
  }
  function lifeRing(x, y, z, rotY) {
    var g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = rotY;
    sceneState.boat.add(g);
    part(g, flatGeo(new THREE.TorusGeometry(0.34, 0.095, 8, 18)), sceneState.materials.orangeMat, 0, 0, 0);
    [[0, 0.34], [0, -0.34], [0.34, 0], [-0.34, 0]].forEach(function (p) {
      var strap = localBox(g, 0.16, 0.16, 0.21, sceneState.materials.whiteMat, p[0], p[1], 0);
      strap.rotation.z = Math.atan2(p[1], p[0]);
    });
    return g;
  }
  function door(x, y, z, rotY, mat) {
    var g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = rotY;
    sceneState.boat.add(g);
    localBox(g, 0.8, 1.32, 0.07, sceneState.materials.creamMat, 0, 0, 0);
    localBox(g, 0.68, 1.2, 0.09, mat, 0, 0, 0.012);
    var disc = part(g, flatGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 14)), sceneState.materials.glassMat, 0, 0.32, 0.05);
    disc.rotation.x = Math.PI / 2;
    part(g, flatGeo(new THREE.TorusGeometry(0.155, 0.03, 6, 16)), sceneState.materials.brassMat, 0, 0.32, 0.075);
    part(g, flatGeo(new THREE.SphereGeometry(0.045, 8, 6)), sceneState.materials.brassMat, 0.24, -0.05, 0.09);
    return g;
  }

  // Rust-red lower deckhouse, built as panels so the aft
  // face has a real doorway (local x -0.933..-0.307, the
  // old painted door's spot) into a small dark vestibule.
  // Exterior dimensions are unchanged: x ±1.475, deck to
  // y 2.5, z -2.0..2.6 local. The hinged door itself is a
  // constrained interactable built in world units below
  // (buildCabinDoor); the vestibule is enclosed on all
  // sides so peeking in reads as a dark entry, not the
  // hollow shell of the deckhouse.
  box(0.09, 1.38, 4.6, sceneState.materials.rustMat, -1.43, DECK_Y + 0.69, 0.3);   // port wall
  box(0.09, 1.38, 4.6, sceneState.materials.rustMat, 1.43, DECK_Y + 0.69, 0.3);    // starboard wall
  box(2.95, 1.38, 0.09, sceneState.materials.rustMat, 0, DECK_Y + 0.69, -1.955);   // fore wall
  box(0.542, 1.38, 0.09, sceneState.materials.rustMat, -1.204, DECK_Y + 0.69, 2.555); // aft, port of door
  box(1.782, 1.38, 0.09, sceneState.materials.rustMat, 0.584, DECK_Y + 0.69, 2.555);  // aft, starboard of door
  box(0.627, 0.1, 0.09, sceneState.materials.rustMat, -0.62, 2.45, 2.555);         // header over door
  // Skirting, split around the doorway so the threshold
  // stays a low step, not a 30cm sill.
  box(0.13, 0.2, 4.72, sceneState.materials.darkMat, -1.475, DECK_Y + 0.1, 0.3);
  box(0.13, 0.2, 4.72, sceneState.materials.darkMat, 1.475, DECK_Y + 0.1, 0.3);
  box(3.08, 0.2, 0.13, sceneState.materials.darkMat, 0, DECK_Y + 0.1, -2.0);
  box(0.61, 0.2, 0.13, sceneState.materials.darkMat, -1.235, DECK_Y + 0.1, 2.6);
  box(1.85, 0.2, 0.13, sceneState.materials.darkMat, 0.615, DECK_Y + 0.1, 2.6);
  box(3.25, 0.13, 4.9, sceneState.materials.roofMat, 0, 2.53, 0.3);                    // deckhouse roof
  [[-1.46, -1.98], [1.46, -1.98], [-1.46, 2.58], [1.46, 2.58]].forEach(function (p) {
    box(0.13, 1.38, 0.13, std(0x5d3428), p[0], DECK_Y + 0.69, p[1]);
  });
  // Vestibule interior: dark panelled entry, local z
  // 1.68..2.6 (world 2.52..3.9, about 1.38m deep), wide
  // enough to step in and turn. A lantern and coat hooks
  // on the back wall give the peek something to find.
  var vestMat = std(0x2e3a34);
  var vestDarkMat = std(0x1c2420);
  box(0.04, 1.32, 0.92, vestMat, -0.953, 1.78, 2.14);
  box(0.04, 1.32, 0.92, vestMat, -0.287, 1.78, 2.14);
  box(0.71, 1.32, 0.04, vestMat, -0.62, 1.78, 1.7);
  box(0.71, 0.04, 0.92, vestDarkMat, -0.62, 2.46, 2.14);
  box(0.67, 0.013, 0.92, std(0x4a3a28), -0.62, 1.1265, 2.14);
  box(0.5, 0.9, 0.02, vestDarkMat, -0.62, 1.72, 1.725);       // back panel
  box(0.56, 0.04, 0.03, sceneState.materials.brassMat, -0.62, 2.19, 1.73);         // hook rail
  [-0.8, -0.62, -0.44].forEach(function (x) {
    part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.028, 8, 6)),
      sceneState.materials.brassMat, x, 2.13, 1.76);
  });
  var vestLamp = part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.055, 10, 8)),
    std(0x554a30, 0xd8a85a), -0.62, 2.32, 1.8);
  vestLamp.scale.set(1, 1.25, 1);
  cyl(0.012, 0.012, 0.1, sceneState.materials.blackMat, -0.62, 2.42, 1.8, 6);
  // Player collision (world units): solid forward of the
  // vestibule back wall, and either side of the doorway
  // aft of it. The doorway gap itself is guarded by the
  // door's own swinging segment blocker, so a shut door
  // keeps you out and an open one lets you step in.
  addWorldCollider(-2.2125, 2.2125, -3.0, 2.52);
  addWorldCollider(-2.2125, -1.4, 2.52, 3.92);
  addWorldCollider(-0.46, 2.2125, 2.52, 3.92);

  // Ochre wooden wheelhouse with a curved overhanging roof.
  box(3.1, 1.58, 2.5, sceneState.materials.ochreMat, 0, 3.38, -1.15);
  [[-1.53, -2.38], [1.53, -2.38], [-1.53, 0.08], [1.53, 0.08]].forEach(function (p) {
    box(0.13, 1.58, 0.13, std(0x7a5a2e), p[0], 3.38, p[1]);
  });
  addCollider(0, -1.15, 3.1, 2.5);
  (function wheelhouseRoof() {
    var s = new THREE.Shape();
    s.moveTo(-1.84, 0);
    s.quadraticCurveTo(-1.84, 0.26, -1.42, 0.32);
    s.quadraticCurveTo(0, 0.5, 1.42, 0.32);
    s.quadraticCurveTo(1.84, 0.26, 1.84, 0);
    s.lineTo(1.84, -0.13); s.lineTo(-1.84, -0.13); s.closePath();
    var geo = new THREE.ExtrudeGeometry(s, { depth: 2.86, bevelEnabled: false, curveSegments: 10 });
    var roof = new THREE.Mesh(flatGeo(geo), sceneState.materials.roofMat);
    roof.position.set(0, 4.17, -2.58);
    sceneState.boat.add(roof);
  })();

  // Wheelhouse windows: four across the front, three a side, two aft.
  [-1.17, -0.39, 0.39, 1.17].forEach(function (x) {
    windowPanel(0.6, 0.8, x, 3.66, -2.41, Math.PI);
  });
  [-1.95, -1.15, -0.35].forEach(function (z) {
    windowPanel(0.58, 0.78, 1.56, 3.66, z, Math.PI / 2);
    windowPanel(0.58, 0.78, -1.56, 3.66, z, -Math.PI / 2);
  });
  windowPanel(0.56, 0.74, -0.98, 3.66, 0.11, 0);
  windowPanel(0.56, 0.74, 0.98, 3.66, 0.11, 0);
  door(0, 3.24, 0.11, 0, sceneState.materials.ochreMat);

  // Name boards.
  var nameMat = psxMaterial({ map: sceneState.textures.nameTex });
  box(1.75, 0.38, 0.05, nameMat, 0, 3.02, -2.43);
  var boardR = box(1.75, 0.38, 0.05, nameMat, 1.58, 3.02, -1.15); boardR.rotation.y = Math.PI / 2;
  var boardL = box(1.75, 0.38, 0.05, nameMat, -1.58, 3.02, -1.15); boardL.rotation.y = -Math.PI / 2;
  var sternBoard = box(1.5, 0.34, 0.05, psxMaterial({ map: sceneState.textures.sternTex }), 0, 1.62, 7.3);
  sternBoard.rotation.y = Math.PI;

  // Portholes along the rust-red deckhouse, life rings.
  // (The aft door is the real hinged cabin door below.)
  [-1.45, -0.35, 0.65, 1.5].forEach(function (z) {
    porthole(1.49, 1.92, z, Math.PI / 2);
    porthole(-1.49, 1.92, z, -Math.PI / 2);
  });
  porthole(-0.75, 1.92, -2.01, Math.PI);
  porthole(0.75, 1.92, -2.01, Math.PI);
  porthole(0.72, 1.92, 2.61, 0);
  lifeRing(1.56, 1.95, 2.15, Math.PI / 2);
  lifeRing(-1.56, 1.95, 2.15, -Math.PI / 2);

  // Ladder up the aft face of the deckhouse.
  tubeBetween(new THREE.Vector3(0.98, DECK_Y, 2.68), new THREE.Vector3(0.98, 2.62, 2.68), 0.028, sceneState.materials.darkMat);
  tubeBetween(new THREE.Vector3(1.34, DECK_Y, 2.68), new THREE.Vector3(1.34, 2.62, 2.68), 0.028, sceneState.materials.darkMat);
  for (var rung = 0; rung < 5; rung++) {
    tubeBetween(new THREE.Vector3(0.98, DECK_Y + 0.28 + rung * 0.3, 2.68),
                new THREE.Vector3(1.34, DECK_Y + 0.28 + rung * 0.3, 2.68), 0.022, sceneState.materials.darkMat);
  }

}

export function buildFunnelAndRoofGear() {
  box(0.85, 0.22, 0.85, sceneState.materials.darkMat, -0.85, 2.68, 0.65);
  cyl(0.32, 0.39, 1.35, sceneState.materials.blackMat, -0.85, 3.42, 0.65, 14);
  cyl(0.345, 0.36, 0.3, std(0x8a3b2a), -0.85, 3.78, 0.65, 14);
  var funnelRim = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.32, 0.045, 6, 16)), sceneState.materials.darkMat, -0.85, 4.1, 0.65);
  funnelRim.rotation.x = Math.PI / 2;
  var funnelMouth = part(sceneState.boat, new THREE.CircleGeometry(0.3, 14), sceneState.materials.blackMat, -0.85, 4.09, 0.65);
  funnelMouth.rotation.x = -Math.PI / 2;
  cyl(0.07, 0.07, 0.95, sceneState.materials.darkMat, -0.18, 3.05, 0.55, 8); // exhaust pipe

  [-1.08, 1.08].forEach(function (x) { // mushroom vents on the deckhouse roof
    cyl(0.09, 0.11, 0.5, sceneState.materials.rustMat, x, 2.84, 2.05, 10);
    var cap = part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.185, 10, 7)), sceneState.materials.creamMat, x, 3.12, 2.05);
    cap.scale.set(1, 0.62, 1);
  });
  // Searchlight + horn on the wheelhouse roof.
  cyl(0.06, 0.08, 0.3, sceneState.materials.darkMat, 0.88, 4.72, -2.1, 8);
  var lampDrum = cyl(0.2, 0.2, 0.3, sceneState.materials.darkMat, 0.88, 4.98, -2.1, 12);
  lampDrum.rotation.x = Math.PI / 2;
  var lampLens = part(sceneState.boat, new THREE.CircleGeometry(0.165, 12),
    std(0x554a30, 0xd8c49a), 0.88, 4.98, -2.26);
  lampLens.rotation.y = Math.PI;
  [0.32, 0.52].forEach(function (x) {
    var horn = part(sceneState.boat, flatGeo(new THREE.ConeGeometry(0.09, 0.34, 10)), sceneState.materials.brassMat, x, 4.78, -2.05);
    horn.rotation.x = -Math.PI / 2.4;
  });

}

export function buildAftMast() {
  box(0.5, 0.35, 0.5, sceneState.materials.darkMat, 0, DECK_Y + 0.17, 3.0);
  var mastTopY = 7.95;
  for (var band = 0; band < 12; band++) {
    var by = DECK_Y + 0.3 + band * 0.565;
    var br = 0.088 - band * 0.0028;
    cyl(br - 0.004, br, 0.575, band % 2 ? sceneState.materials.whiteMat : sceneState.materials.blackMat, 0, by + 0.28, 3.0, 10);
  }
  box(1.2, 0.07, 0.07, sceneState.materials.darkMat, 0, 6.95, 3.0);   // cross-tree
  box(0.85, 0.06, 0.06, sceneState.materials.darkMat, 0, 5.95, 3.0);
  part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.11, 10, 8)),
    std(0x554a30, 0xe8c98a), 0.55, 6.78, 3.0);   // mast lamp
  cyl(0.035, 0.035, 0.22, sceneState.materials.darkMat, 0.55, 6.95, 3.0, 6);
  sceneState.flagGroup = new THREE.Group();
  sceneState.flagGroup.position.set(0, 7.62, 3.0);
  sceneState.boat.add(sceneState.flagGroup);
  (function buildFlag() {
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(
      [0, 0, 0, 0.88, -0.15, 0, 0, -0.36, 0], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 0.6, 0, 0], 2));
    geo.setIndex([0, 1, 2]);
    geo.computeVertexNormals();
    sceneState.flagGroup.add(new THREE.Mesh(geo, sceneState.materials.redMat));
  })();
  var rigMat = std(0x22282a);
  // Forestay: masthead eye collar to a stemhead eye on a chainplate
  // bolted to the stem post. Both ends sit higher than the old wire
  // (7.85,3.0)->(1.95,-6.5), which crossed the wheelhouse roof
  // (crown y=4.58, front edge z=-2.58) at y=4.39 — inside the roof.
  // The straight wire now passes the front edge at y=4.77, about
  // 0.19 clear of the crown, and ends in the brass eye above the
  // straw fender instead of reading as tied to its lashing.
  var foreMasthead = new THREE.Vector3(0, 8.14, 3.0);
  var foreEye = new THREE.Vector3(0, 2.24, -6.76);
  var mastCollar = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.066, 0.018, 6, 14)),
    sceneState.materials.brassMat, foreMasthead.x, foreMasthead.y, foreMasthead.z);
  mastCollar.rotation.x = Math.PI / 2;
  tubeBetween(foreMasthead, foreEye, 0.015, rigMat);
  // Chainplate on the aft face of the stem post, leaning with it.
  var stemPlate = box(0.16, 0.44, 0.05, std(0xa8b0b2), 0, 1.98, -6.76);
  stemPlate.rotation.x = 0.11;
  [1.86, 2.08].forEach(function (by) {   // bolt heads
    part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.026, 8, 6)),
      sceneState.materials.blackMat, 0, by, -6.72 + (by - 1.98) * 0.11);
  });
  // Brass eye at the plate's top, in the wire's vertical plane,
  // linked down into the plate; turnbuckle sleeved over the wire.
  var foreRing = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.05, 0.016, 6, 14)),
    sceneState.materials.brassMat, foreEye.x, foreEye.y, foreEye.z);
  foreRing.rotation.y = Math.PI / 2;
  tubeBetween(foreEye, new THREE.Vector3(0, 2.13, -6.74), 0.02, sceneState.materials.brassMat);
  var foreDir = foreMasthead.clone().sub(foreEye).normalize();
  tubeBetween(foreEye.clone().addScaledVector(foreDir, 0.07),
              foreEye.clone().addScaledVector(foreDir, 0.32), 0.028, sceneState.materials.brassMat);
  tubeBetween(foreEye.clone().addScaledVector(foreDir, 0.32),
              foreEye.clone().addScaledVector(foreDir, 0.42), 0.019, rigMat);
  // Backstays land on chainplates bolted to the inner bulwark at
  // the aft quarters (not the mooring bollards). Their old lower
  // ends stopped at x=±1.95, inboard of the bulwark's inner face
  // (x≈±2.12 at z=5.35), so they floated. Each wire now ends at
  // an eye + turnbuckle on a plate overlapping the bulwark face.
  [-1, 1].forEach(function (sign) {
    var anchorZ = 5.35;
    // Bulwark centreline here: station segment z 4.5-6.0 (half-width
    // 2.46 -> 2.16), centreline inset 0.09, thickness 0.17, top
    // y≈1.85 under the cap rail.
    var centre = new THREE.Vector3(sign * (deckHalfWidth(anchorZ) - 0.09), 0, anchorZ);
    var along = new THREE.Vector3(sign * -0.196, 0, 0.981);   // along bulwark, aft
    var inboard = new THREE.Vector3(sign * -0.981, 0, -0.196);
    // Chainplate flush on the inner face, top just under the cap rail.
    var plateC = centre.clone().addScaledVector(inboard, 0.105);
    var plate = box(0.05, 0.32, 0.25, std(0xa8b0b2), plateC.x, 1.6, plateC.z);
    plate.rotation.y = Math.atan2(along.x, along.z);
    [-0.08, 0.08].forEach(function (off) {   // bolt heads
      [1.5, 1.7].forEach(function (by) {
        var bp = plateC.clone().addScaledVector(along, off)
          .addScaledVector(inboard, 0.035);
        part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.026, 8, 6)),
          sceneState.materials.blackMat, bp.x, by, bp.z);
      });
    });
    // Eye at the top of the plate, proud of the inner face; the
    // wire terminates in it and a link ties it into the plate.
    var eye = centre.clone().addScaledVector(inboard, 0.19);
    eye.y = 1.82;
    var masthead = new THREE.Vector3(0, 7.85, 3.0);
    tubeBetween(masthead, eye, 0.015, rigMat);
    var plateTop = plateC.clone().addScaledVector(inboard, 0.02);
    plateTop.y = 1.74;
    tubeBetween(eye, plateTop, 0.02, sceneState.materials.brassMat);
    var ring = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.042, 0.015, 6, 14)),
      sceneState.materials.brassMat, eye.x, eye.y, eye.z);
    var horiz = eye.clone().sub(masthead); horiz.y = 0; horiz.normalize();
    var ringNormal = new THREE.Vector3()
      .crossVectors(new THREE.Vector3(0, 1, 0), horiz).normalize();
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ringNormal);
    // Turnbuckle barrel sleeved over the wire's lower end.
    var wireDir = masthead.clone().sub(eye).normalize();
    tubeBetween(eye.clone().addScaledVector(wireDir, 0.06),
                eye.clone().addScaledVector(wireDir, 0.29), 0.027, sceneState.materials.brassMat);
    tubeBetween(eye.clone().addScaledVector(wireDir, 0.29),
                eye.clone().addScaledVector(wireDir, 0.38), 0.018, rigMat);
  });
  tubeBetween(new THREE.Vector3(-0.58, 6.95, 3.0), new THREE.Vector3(-1.45, 4.3, -2.2), 0.012, rigMat);
  tubeBetween(new THREE.Vector3(0.58, 6.95, 3.0), new THREE.Vector3(1.45, 4.3, -2.2), 0.012, rigMat);
  addCollider(0, 3.0, 0.5, 0.5);

}

export function bollard(x, z) {
  cyl(0.09, 0.105, 0.46, sceneState.materials.blackMat, x - 0.14, DECK_Y + 0.23, z, 10);
  cyl(0.09, 0.105, 0.46, sceneState.materials.blackMat, x + 0.14, DECK_Y + 0.23, z, 10);
  box(0.46, 0.09, 0.2, sceneState.materials.blackMat, x, DECK_Y + 0.48, z);
}

export function ropeCoil(x, z, r) {
  for (var i = 0; i < 3; i++) {
    var coil = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(r - i * 0.045, 0.065, 7, 18)),
      sceneState.materials.ropeMat, x, DECK_Y + 0.07 + i * 0.11, z);
    coil.rotation.x = Math.PI / 2;
  }
}

export function buildDeckGear() {
  // Anchor windlass + hatch on the fore deck.
  box(1.2, 0.42, 0.75, sceneState.materials.darkMat, 0, DECK_Y + 0.21, -3.6);
  var drum = cyl(0.27, 0.27, 0.85, std(0x6e3a2c), 0, DECK_Y + 0.55, -3.6, 12);
  drum.rotation.z = Math.PI / 2;
  [-0.5, 0.5].forEach(function (x) {
    var disc = cyl(0.37, 0.37, 0.08, sceneState.materials.blackMat, x, DECK_Y + 0.55, -3.6, 14);
    disc.rotation.z = Math.PI / 2;
  });
  addCollider(0, -3.6, 1.3, 0.85);
}

export function buildFenders() {
  var bowFender = part(sceneState.boat, flatGeo(new THREE.SphereGeometry(0.62, 12, 10)),
    sceneState.materials.strawMat, 0, 1.18, -7.12);
  bowFender.scale.set(0.82, 1.35, 0.62);
  [0.72, 1.18, 1.64].forEach(function (y) {
    var wrap = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.46, 0.045, 6, 16)),
      sceneState.materials.ropeMat, 0, y, -7.14);
    wrap.scale.set(1, 0.55, 1);
  });
  // Fender lashings run in from the cap rails either side, kept
  // well clear of the forestay's stemhead eye on the centreline.
  [-1, 1].forEach(function (sign) {
    tubeBetween(new THREE.Vector3(sign * 0.72, 2.08, -6.65),
                new THREE.Vector3(sign * 0.34, 1.72, -7.08), 0.03, sceneState.materials.ropeMat);
  });
  function tyre(x, y, z, rotY) {
    var t = part(sceneState.boat, flatGeo(new THREE.TorusGeometry(0.34, 0.135, 8, 16)), sceneState.materials.tyreMat, x, y, z);
    t.rotation.y = rotY;
    return t;
  }
  [-3.9, -0.9, 2.1, 4.7].forEach(function (z) {
    [-1, 1].forEach(function (sign) {
      var w = deckHalfWidth(z);
      tyre(sign * (w + 0.16), 0.78, z, Math.PI / 2);
      tubeBetween(new THREE.Vector3(sign * (w - 0.1), 1.78, z),
                  new THREE.Vector3(sign * (w + 0.16), 1.14, z), 0.028, sceneState.materials.ropeMat);
    });
  });
  tyre(0, 0.95, 7.42, 0); // stern tyre


}
