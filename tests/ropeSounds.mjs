/**
 * The rope's own sounds (docs/rope-design.md, Sound), against the built ./index.html?test=1 with sound on. It creaks as a full bucket comes onto it, is hauled and swings, lower and louder the heavier;
 * not with an empty one, nor with a full one that lies on the deck, floats or is in the hand. It rubs while it is dragged or runs into the hand as it is coiled, all of it with one voice; lying there,
 * carried or in the swell it is silent.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const browser = await launchBrowser(), errors = [];
const scene = () => {
  const { t, P, segs, drop, look, frame } = window.haul, k = window.kit, V = k.V, B = t.vessels.find((v) => v.prop.name === 'bucket'), b = B.prop, place = t.tyingPlaces.find((p) => p.prop === b), none = { x: 0, y: 0, z: 0 };
  const im = () => t.getAudioState().impacts;
  /** Every creak as it comes, whatever goes on. */
  const all = [], clock = window.testClock, plain = clock.frame.bind(clock); let seen = im().counts.ropeCreak;
  clock.frame = (...a) => { const r = plain(...a), now = im(); if (now.counts.ropeCreak > seen) { seen = now.counts.ropeCreak; all.push(now.lastLabel === 'ropeCreak' ? { rate: now.lastRate, gain: now.lastGain } : {}); } return r; };
  /** What is heard over `n` frames, in beats of 20, as sounds end in real time and only so many play at once. */
  const hear = async (n, each) => { const c = all.length, o = { creaks: 0, rub: 0, voices: 0 };
    let at = 0; for (let i = 0; i < n; i += 20) { frame(20, () => { if (each) each(at++); const a = t.getAudioState().continuous, l = a.activeSummary.split(',').filter((s) => /rope/i.test(s)); if (l.length) o.rub++; o.voices = Math.max(o.voices, l.length); }); o.creaks = all.length - c; await window.testClock.real(60); }
    return o; };
  const handle = () => new V(0, 0.46, 0).applyQuaternion(b.body.rotation()).add(b.body.translation());
  /** Hanging from the hand by the rope, `litres` in it, over the deck. */
  const hang = async (litres) => {
    k.cancelAll(); drop(); t.respawnProp(segs[0]); t.respawnProp(b); frame(40); b.body.setTranslation({ x: 1, y: 1.95, z: 6.5 }, true); b.body.setLinvel(none, true); frame(40); k.stand(1, 5.6, Math.PI, -0.2); t.setLitres(B, litres); await window.testClock.real(900);
    k.give(segs[0], 1, 0.6); frame(20); const aim = () => { const e = t.eyePos(), a = handle(); P.yaw = Math.atan2(-(a.x - e.x), -(a.z - e.z)); P.pitch = Math.atan2(a.y - e.y, Math.hypot(a.x - e.x, a.z - e.z)); };
    await hear(120, aim); return !!place.tied;
  };
  /** From the hand over the starboard rail, two pieces of it outside, tied as it is. */
  const over = async (litres) => { const set = (q, x, y, turn) => { q.setTranslation({ x, y, z: 1 }, true); q.setRotation(turn, true); q.setLinvel(none, true); q.setAngvel(none, true); }, q = Math.SQRT1_2;
    drop(); Object.assign(P, { x: 3.43, z: 1, yaw: -Math.PI / 2, pitch: -1, vx: 0, vz: 0 }); await hear(80); segs.forEach((s, i) => (i < 2 ? set(s.body, 4.35, 2.3 + i * 0.6, { x: 0, y: 0, z: 1, w: 0 }) : set(s.body, 4.05 - 0.6 * (i - 2), 3.2, { x: 0, y: 0, z: -q, w: q })));
    set(b.body, 4.35, 1.54, { ...none, w: 1 }); window.haul.take(1, 1); await hear(60); t.setLitres(B, litres); await hear(240); };
  window.sounds = { t, P, segs, drop, look, frame, k, V, B, b, place, none, hear, hang, over, all };
};
const open = async () => { const { page } = await openGame(browser, { viewport: { width: 956, height: 440 }, mode: 'touch', audio: true, errors }); await page.evaluate(installKit); await page.evaluate(setUp); await page.evaluate(scene); return page; };
const plays = {
  creaks: async () => { const { P, b, k, drop, hear, hang, over, all } = window.sounds, out = {};
    for (const l of [0, 3, 8]) { all.length = 0; const o = out[l] = { tied: await hang(l) }; await hear(300, (i) => { if (i < 60) P.pitch += (0.5 - P.pitch) * 0.1; }); o.on = all.slice();
      const to = P.yaw; o.swing = await hear(400, (i) => { P.yaw = to + 0.6 * Math.sin(i / 60 * Math.PI); });
      drop(); await hear(160); o.lies = await hear(200);
      await over(l); o.still = await hear(300); const c = all.length; for (let n = 0; n < 4; n++) { await window.testClock.real(700); k.pinch(n % 2 ? -120 : 150, 400); await hear(80); } o.hauled = { creaks: all.length - c }; }
    await hang(8); drop(); k.give(b, 1, 0.7); P.pitch = -0.2; await hear(60); out.held = await hear(200, (i) => { P.yaw += 0.02 * Math.sin(i / 15); }); return out; },
  floats: async () => { const { t, B, segs, b, place, none, drop, hear, hang } = window.sounds, set = (q, x, y, z, turn) => { q.setTranslation({ x, y, z }, true); q.setRotation(turn, true); q.setLinvel(none, true); q.setAngvel(none, true); }, q = Math.SQRT1_2;
    await hang(0); drop(); segs.forEach((s, i) => (i < 5 ? set(s.body, 4.45, 0.8 + 0.55 * i, 1, { x: 0, y: 0, z: 1, w: 0 }) : set(s.body, 4.05 - 0.6 * (i - 5), 3.1, 1, { x: 0, y: 0, z: -q, w: q }))); set(b.body, 4.9, 0.1, 1, { ...none, w: 1 }); t.setLitres(B, 6); await hear(60);
    const o = await hear(240); return { o, tied: !!place.tied, wet: b.inWater }; },
  rubs: async () => { const { t, P, segs, drop, k, frame, hear } = window.sounds, out = {}, r = t.ropes[0];
    drop(); t.respawnProp(segs[0]); await hear(100); out.lies = await hear(120); k.stand(-1.7, 5.9, Math.PI, -0.9); k.give(segs[0], 1, 0.7); await hear(60); k.stick(0, -0.8); out.dragged = await hear(120); k.stick(0, 0); await hear(100); out.stands = await hear(100);
    t.setActiveHand(1); window.game.key('f', true); frame(1); window.game.key('f', false); out.coiling = await hear(40); out.coiled = r.coiled; await hear(60); out.hangs = await hear(100); void P;
    t.setSeaCalm(false); drop(); await hear(200); out.swell = await hear(400); return out; }
};
try {
  const got = {}; await Promise.all(Object.keys(plays).map(async (n) => { const page = await open(); got[n] = await page.evaluate(plays[n]); await page.close(); }));
  console.log(JSON.stringify(got, null, 1)); const c = got.creaks, r = got.rubs, quiet = (o) => o.creaks === 0;
  assert.ok([0, 3, 8].every((l) => c[l].tied), 'the bucket is on the rope'); assert.ok(!c[0].on.length && ['swing', 'lies', 'still', 'hauled'].every((n) => quiet(c[0][n])), 'an empty bucket does not creak');
  const of = (l, what) => { const a = c[l].on.map((x) => x[what]).filter(Boolean); return a.reduce((x, y) => x + y, 0) / a.length; };
  assert.ok(c[3].on.length && c[8].on.length && of(3, 'rate') > of(8, 'rate') && of(3, 'gain') < of(8, 'gain'), `it creaks as weight comes on, lighter higher and softer ${JSON.stringify([c[3].on, c[8].on])}`);
  assert.ok(c[3].swing.creaks > 0 && c[8].hauled.creaks > 0, `and as that swings, and is hauled ${c[3].swing.creaks} ${c[8].hauled.creaks}`); assert.ok([3, 8].every((l) => quiet(c[l].lies) && c[l].still.creaks <= 3 && c[l].swing.creaks <= 6), 'not lying there, hardly as it hangs still, and never on and on');
  assert.ok(quiet(c.held), 'the bucket itself in the hand: silent'); assert.ok(got.floats.tied && got.floats.wet && quiet(got.floats.o), 'afloat: silent');
  assert.ok(r.lies.rub === 0 && r.stands.rub < 20 && r.hangs.rub === 0 && r.swell.rub < 40, `lying, held still and in the swell: silent ${r.lies.rub} ${r.stands.rub} ${r.hangs.rub} ${r.swell.rub}`);
  assert.ok(r.dragged.rub > 60 && r.coiled && r.coiling.rub > 15, 'dragged and coiled it rubs'); assert.ok([r.dragged, r.coiling, r.swell].every((o) => o.voices <= 1), 'with one voice');
  assert.deepEqual(errors, []); console.log('rope sounds: PASS');
} finally { await browser.close(); }
