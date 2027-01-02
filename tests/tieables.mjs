/**
 * A tying place is a row of data, whatever it is on: one on the crate, one on the back of the chair and one more on the boat are added to `TYING_PLACES` (src/config/knots.js), and a second
 * rope, a thin line of 20 pieces, to `ROPES` (src/config/rope.js), as the page loads them from Vite, and nothing else. Either rope ties to each of them by being aimed there, stays in the hand,
 * comes undone by a pull and not by a small one, its knot is seen only meanwhile, and what is tied is not lost overboard from the rail.
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const MORE = {
  rope: `\nROPES.push(Object.assign({}, ROPE, { name: "line", segments: 20, r: 0.015, seenR: 0.018, round: 0.07, mass: 3, turn: 0.002, lies: { x: 1.9, z: 7.2, r0: 0.6, r1: 0.45 } }));\n`,
  knots: `\nTYING_PLACES.push({ name: "crate lid", look: "bar", on: "crate", at: { x: 0, y: 0.3, z: 0 } }, { name: "chair back", look: "bar", on: "chair", at: { x: 0, y: 0.5, z: -0.2 } }, { name: "hook", look: "ring", at: { x: -1, y: 2.6, z: 7 } });\n`
};
const vite = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' }), browser = await launchBrowser(), errors = [];
try {
  await vite.listen();
  const from = `http://127.0.0.1:${vite.httpServer.address().port}/`;
  const more = async (o) => { const c = await browser.newContext(o); for (const [file, rows] of Object.entries(MORE)) await c.route(`**/config/${file}.js*`, async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + rows }); }); return c; };
  const play = async (which) => {
    const { page } = await openGame({ newContext: more }, { viewport: { width: 956, height: 440 }, mode: 'touch', errors, from });
    await page.evaluate((w) => { window.haulWhich = w; }, which); await page.evaluate(installKit); await page.evaluate(setUp);
    return page.evaluate(() => {
      const { t, P, segs, drop, look, frame } = window.haul, k = window.kit, V = k.V, out = {}, none = { x: 0, y: 0, z: 0 }, half = 3 / segs.length;
      for (const name of ['crate lid', 'chair back', 'hook', 'bucket handle', 'bollard 4']) {
        const place = t.tyingPlaces.find((p) => p.spec.name === name), b = place.prop && place.prop.body, o = out[name] = {};
        const spot = () => (b ? new V().copy(place.at).applyQuaternion(b.rotation()).add(b.translation()) : new V().copy(place.at));
        const aim = () => { const at = spot(), e = b ? t.eyePos() : k.eyes(); return [Math.atan2(-(at.x - e.x), -(at.z - e.z)), Math.atan2(at.y - e.y, Math.hypot(at.x - e.x, at.z - e.z))]; };
        const at = (n) => { look(...aim(), 20); frame(n, () => { [P.yaw, P.pitch] = aim(); }); };
        const gap = () => spot().distanceTo(b ? new V(0, half, 0).applyQuaternion(segs[0].body.rotation()).add(segs[0].body.translation()) : k.rel(new V(0, half, 0).applyQuaternion(segs[0].body.rotation()).add(segs[0].body.translation())));
        k.cancelAll(); drop(); t.respawnProp(segs[0]); for (const n of ['crate', 'chair', 'bucket']) t.respawnProp(t.props.find((q) => q.name === n)); frame(20);
        if (b) { b.setLinvel(none, true); b.setAngvel(none, true); b.setRotation({ ...none, w: 1 }, true); b.setTranslation({ x: 0.9, y: name === 'chair back' ? 2.22 : 2.1, z: 6.6 }, true); frame(60); }
        const p = k.rel(spot()); if (!b) p.copy(place.at);
        k.stand(p.x, p.z - 1, Math.PI + 1, -0.2); k.give(segs[0], 1, 0.6); frame(20); o.before = place.mesh.visible; at(90);
        o.tied = place.tied === segs[0]; o.held = !!t.holdForProp(segs[0]); o.seen = place.mesh.visible; o.gap = gap();
        k.pinch(24, 300); frame(60); o.small = place.tied === segs[0]; frame(60); o.still = gap();
        // Let go: a tap on it takes what it is on, or the end. Then up in the other hand, all of it.
        drop(); frame(60); o.stays = place.tied === segs[0]; o.tap = null; at(20); for (const y of [0, 0.03, -0.03, 0.06, -0.06]) { const h = t.pickProp(0, y); o.tap = o.tap || (h && h.prop.name); }
        // Overboard, with the rope lying aboard: not lost. Cut from it, it comes back.
        if (b && name !== 'chair back') { const go = () => { b.setLinvel(none, true); b.setTranslation({ x: 4.9, y: 0.3, z: 6 }, true); }; go(); frame(20 * 60); o.out = k.rel(new V().copy(b.translation())).y < 1; o.kept = place.tied === segs[0]; }
        t.respawnProp(segs[0]); frame(5); o.gone = !place.tied && !place.mesh.visible;
        if (b) { t.respawnProp(place.prop); frame(10); b.setRotation({ ...none, w: 1 }, true); b.setTranslation({ x: 0.9, y: 2.22, z: 6.6 }, true); frame(60); const q = k.rel(spot()); k.stand(q.x, q.z - 1, Math.PI + 1, -0.2); } else k.stand(p.x, p.z - 1, Math.PI + 1, -0.2);
        k.give(segs[0], 1, 0.6); frame(20); at(90); const again = place.tied === segs[0]; k.pinch(150, 400); frame(10); o.undone = again && !place.tied && !!t.holdForProp(segs[0]) && !place.mesh.visible;
      }
      return out;
    });
  };
  const got = await Promise.all(['rope', 'line'].map(play)), flaws = [];
  ['rope', 'line'].forEach((which, i) => { for (const [name, o] of Object.entries(got[i])) { console.log(which, name, JSON.stringify(o));
    const want = (ok, say) => { if (!ok) flaws.push(`${which}, ${name}: ${say}`); };
    want(!o.before && o.tied && o.held && o.seen, 'ties, and stays in the hand'); want(o.gap < 0.02 && o.still < 0.02, `its end is in the knot, ${o.gap} ${o.still}`); want(o.small && o.stays, 'a small pull or letting go does not undo it');
    want(o.undone, 'a pull does'); want(o.gone, 'put back: untied'); want(o.kept !== false, 'overboard, and the rope aboard: not lost'); } });
  assert.deepEqual(flaws, []); assert.deepEqual(errors, []); console.log('tieables: PASS');
} finally { await browser.close(); await vite.close(); }
