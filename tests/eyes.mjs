/**
 * The camera, the hands and the player's figure agree on where the eyes are (src/player/eyes.js), in every posture and
 * on every frame of the way between: standing, walking, looking up and down, over the rail, over a drawer and seated.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

const browser = await launchBrowser();
try {
  const { page, errors } = await openGame(browser, { viewport: { width: 900, height: 415 }, calm: false });
  const r = await page.evaluate(() => {
    const { t, P, V, FLOOR, prop, fixture, stand, step, place, take, hand, drop, key } = window.game;
    const cam = t.sceneState.camera, S = -Math.PI / 2, mug = prop('mug'), out = {};
    let m;
    /** `n` frames, `each` before every one. After it: how far the camera, the hand and the painted face are from the eyes. */
    const run = (n, each) => { for (let i = 0; i < n; i++) {
      if (each) each(i);
      step();
      const eye = t.eyePos(), look = t.lookDir(), up = cam.position.clone().sub(eye);
      m.bob = Math.max(m.bob, Math.abs(P.bobY));
      m.camera = Math.max(m.camera, Math.hypot(up.x, up.y - P.bobY, up.z), look.angleTo(new V(0, 0, -1).applyQuaternion(cam.quaternion)));
      const h = t.getHeld();
      if (h && h.prop === mug) {   // straight along the look from the eyes, but for how far it is moved aside
        const { drift } = t.manipulationLimits(h), aside = t.computeHandTarget(h).sub(eye).addScaledVector(look, -h.depth);
        m.hand = Math.max(m.hand, Math.abs(aside.length() - Math.hypot(h.offsetLat + drift.lat, h.offsetVert + drift.vert)));
        m.hands++;
      } else if (!t.holdList().length) {
        const L = P.figure.pose.limbs.head, eyes = new V(0, 0.14, -0.09).applyQuaternion(L.turn).add(L.at).add(t.playerFeetWorld());
        m.face = Math.max(m.face, eyes.distanceTo(cam.position)); m.faces++;
      }
    } };
    /** The same twice: with empty hands, and with a mug in one. */
    const both = (name, get, go) => [false, true].forEach((full) => {
      m = out[name + (full ? ', holding' : '')] = { camera: 0, hand: 0, face: 0, bob: 0, hands: 0, faces: 0 };
      drop(); get();
      if (full) { hand(mug, 0.5); step(20); }
      go(); m.held = !!t.holdForProp(mug) === full;
      drop();
    });
    const nod = (i) => { P.pitch = 1.3 * Math.sin(i / 20); P.yaw += 0.01; };
    both('looking about', () => stand(1.4, 8.4), () => run(130, nod));
    both('walking', () => stand(1.4, 9, 0, -0.2), () => { key('w', true); run(80); key('w', false); run(20); });
    both('over the rail', () => { stand(3, 6, S, 0.2); step(20); }, () => {
      run(90, (i) => { P.pitch = 0.2 - i * 0.017; }); run(15); m.there = P.peek.by; run(60, (i) => { P.pitch = -1.31 + i * 0.024; });
    });
    const d = fixture('middle drawer'), a = d.joint.anchor;
    both('over a drawer', () => {
      ['notebook', 'pen'].forEach((n, i) => place(prop(n), 0, FLOOR + 0.1, 0.5 + i * 0.3));
      d.body.setTranslation({ x: a.x - 0.35, y: a.y, z: a.z }, true); d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); d.latchEngaged = false;
      stand(0.75, 3.2, S, -0.3); step(20);
    }, () => { run(90, (i) => { P.pitch = -0.3 - i * 0.01; }); m.there = P.peek.drawer.by; run(60, (i) => { P.pitch = -1.2 + i * 0.02; }); });
    const chair = prop('chair');
    both('seated', () => {
      place(chair, -0.3, FLOOR + 0.525, -0.6, { yaw: Math.PI }); stand(-0.3, 0.15); step(20);
      const q = chair.body.translation(); take(chair, { x: q.x, y: q.y + 0.45, z: q.z + 0.2 }); step(20);
      key('f', true); key('f', false); run(200);
    }, () => { m.there = P.sit.low; run(60, (i) => { P.pitch = -0.6 * Math.sin(i / 9); }); key('w', true); run(60); key('w', false); run(60); });
    return out;
  });
  assert.deepEqual(errors, []);
  if (process.env.SHOW) console.table(r);
  for (const [name, m] of Object.entries(r)) {
    const said = `${name}: ${JSON.stringify(m)}`;
    assert.ok(m.held && (m.there === undefined || m.there > 0.9), `it got there, ${said}`);
    assert.ok(m.camera < 1e-6, `the camera is at the eyes, but for the bob, ${said}`);
    assert.ok(name.endsWith('holding') ? m.hands > 90 && m.hand < 1e-6 : m.faces > 90, `the hand goes by the same eyes, ${said}`);
    // Seated, the hips are on the seat wherever that puts the head.
    assert.ok(m.face < (name.startsWith('seated') ? 0.32 : 0.16), `and the face is near them, ${said}`);
  }
  assert.ok(r.walking.bob > 0.005, 'walking bobs the camera');
  console.log(`[PASS] Camera, hands and face agree on the eyes in ${Object.keys(r).length} postures, and on the way there and back`);
} finally {
  await browser.close();
}
