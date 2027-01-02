/**
 * A rope is a row of data: a second one, a line of 20 pieces of 30 cm, thinner and lighter, is added to `ROPES` (src/config/rope.js) as the page loads it from
 * Vite, and nothing else. It is built, jointed and seen like the first; hauled and paid out hand over hand, as much rope at a time though that is two
 * of its pieces; with one of each in the hands neither takes the other for its own; and the first is hauled as if it were alone.
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, openGame } from './kit.js';
import { installKit } from './stressKit.js';
import { setUp } from './ropeKit.js';

const LINE = `\nROPES.push(Object.assign({}, ROPE, { name: "line", segments: 20, r: 0.015, seenR: 0.018, round: 0.07, mass: 3, turn: 0.002, lies: { x: 1.9, z: 7.2, r0: 0.6, r1: 0.45 } }));\n`;
const vite = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' }), browser = await launchBrowser(), errors = [];
try {
  await vite.listen();
  const from = `http://127.0.0.1:${vite.httpServer.address().port}/`;
  const open = async (which) => {
    const context = { viewport: { width: 956, height: 376 }, mode: 'touch', errors, from };
    const { page } = await openGame({ newContext: async (o) => { const c = await browser.newContext(o); await c.route('**/config/rope.js*', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + LINE }); }); return c; } }, context);
    await page.evaluate((w) => { window.haulWhich = w; }, which); await page.evaluate(installKit); await page.evaluate(setUp); return page;
  };
  const play = (page) => page.evaluate(() => {
    const { t, P, segs, at, frame, drop, who, look, take, put, deck } = window.haul, k = window.kit, out = { n: segs.length }, q = Math.SQRT1_2, n = segs.length, piece = 6 / n;
    const V = t.eyePos().constructor, end = (s, y) => new V(0, y, 0).applyQuaternion(s.body.rotation()).add(s.body.translation());
    const gap = () => Math.max(...segs.slice(1).map((s, i) => end(segs[i], -piece / 2).distanceTo(end(s, piece / 2))));
    let worst = 0; const run = (ms) => frame(Math.round(ms / 16.67), () => { worst = Math.max(worst, gap()); }), pinch = (px) => { k.pinch(px, 350); run(900); return who(); };
    frame(60); out.skins = t.sceneState.scene.children.filter((m) => m.name === 'rope' || m.name === 'line').length; out.still = gap();
    if (n === 10) deck(); else {   // as `deck()` lays the rope: 4.2 m along the deck, the rest across it, held 3.6 m along
      segs.forEach((s, i) => (i < 14 ? put(i, -1.8, 1.71, 9.15 - piece * i, { x: q, y: 0, z: 0, w: q }) : put(i, -1.65 + piece * (i - 14), 1.71, 5.1, { x: 0, y: 0, z: q, w: q })));
      Object.assign(P, { x: -1.8, z: 5, yaw: Math.PI, pitch: -0.5, vx: 0, vz: 0 }); frame(3); take(12, 1); look(Math.PI, -0.3); frame(40);
    }
    out.start = who(); out.in = [pinch(150), pinch(150), pinch(150)]; out.out = [pinch(-130), pinch(-130), pinch(-130)]; out.worst = worst;
    drop(); frame(30);
    // Both side by side on the deck before the player, a hand on each.
    const line = t.props.filter((p) => p.name.startsWith('line ')), rope = t.props.filter((p) => p.name.startsWith('rope ')), still = { x: 0, y: 0, z: 0 };
    Object.assign(P, { x: -1.8, z: 4.6, yaw: Math.PI, pitch: -0.3, vx: 0, vz: 0 });
    for (const [row, x, side] of [[n === 10 ? rope : line, -1.85, 1], [n === 10 ? line : rope, -1.75, -1]]) {
      const long = 6 / row.length; row.forEach((s, i) => { s.body.setLinvel(still, true); s.body.setAngvel(still, true); s.body.setRotation({ x: q, y: 0, z: 0, w: q }, true); s.body.setTranslation({ x, y: 1.71, z: 9.5 - long * (i + 0.5) }, true); });
      const near = row.reduce((a, b) => (Math.abs(b.body.translation().z - 5.5) < Math.abs(a.body.translation().z - 5.5) ? b : a)), point = new V().copy(near.body.translation());
      t.grabProp({ prop: near, point, dist: point.distanceTo(t.eyePos()) }, 'touch', side);
    }
    t.setActiveHand(1); frame(20); const names = () => t.holdList().map((h) => h.prop.name).sort().join(); out.each = names(); k.pinch(150, 350); frame(50); k.pinch(-130, 350); frame(50); out.after = names();
    return out;
  });
  const [line, rope] = await Promise.all([open('line').then(play), open('rope').then(play)]);
  console.log(JSON.stringify({ line, rope }));
  const pieces = (s) => s.split(' ').map((x) => parseInt(x, 10)).sort((a, b) => a - b);
  assert.deepEqual([line.n, line.skins], [20, 2], 'built and seen'); assert.ok(line.still < 0.01, 'jointed');
  for (const [r, step] of [[line, 2], [rope, 1]]) {
    for (const s of [...r.in, ...r.out]) assert.ok(pieces(s).length === 2 && pieces(s)[1] - pieces(s)[0] === step, `both hands on it, 60 cm apart: ${s}`);
    const nearer = r.in.map((s) => pieces(s)[0]), back = r.out.map((s) => pieces(s)[0]);
    assert.ok(nearer[0] - nearer[2] === 2 * step, `hauled a piece at a time ${nearer}`); assert.ok(back[2] - back[0] === 2 * step, `paid out again ${back}`);
    assert.equal(r.each.split(',').length, 2); assert.ok(r.worst < 0.1, `its joints hold ${r.worst}`); assert.equal(r.after, r.each, 'one of each in the hands: neither is let go for the other');
  }
  assert.deepEqual(errors, []); console.log('ropes: PASS');
} finally { await browser.close(); await vite.close(); }
