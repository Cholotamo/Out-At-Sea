/**
 * Automated Playwright regression suite for sitting on the chair (src/player/sit.js): down at every side of the
 * table and in the open, never through the table and without a jump of the view, turning round halfway,
 * hands while seated, the figure that casts the shadow, the ways to stand up, being knocked over, and where it cannot be done; against the built ./index.html?test=1.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builtHtmlPath = path.join(repoRoot, 'index.html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const filePath = path.join(rootDir, safePath === '/' ? 'index.html' : safePath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function launchBrowser() {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-gpu-sandbox',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  });
}

async function run() {
  assert.ok(fs.existsSync(builtHtmlPath), 'index.html missing — run npm run build first');
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();

  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/index.html?test=1`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(
      () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
      null,
      { timeout: 15000 }
    );
    await page.waitForTimeout(100);

    const r = await page.evaluate(() => {
      const t = window.__littleTugTest, dt = 1 / 60, FLOOR = 1.33, DECK = 1.68, HALF = 0.525, P = t.player;
      const T = { x0: 0.45, x1: 1.15, z0: -0.15, z1: 0.95 };
      const prop = (n) => t.props.find((p) => p.name === n);
      const chair = prop('chair'), crate = prop('crate'), bucket = prop('bucket'), mug = prop('mug');
      t.startPlay(false);
      t.setSeaCalm(true);
      const key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k }));
      const tap = (k) => { key(k, true); key(k, false); };
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      function setPlayer(x, z, yaw = 0, pitch = 0) {
        Object.assign(P, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
        t.updatePlayer(0);
      }
      function place(p, x, y, z, yaw = 0, v = { x: 0, y: 0, z: 0 }) {
        p.body.setTranslation({ x, y, z }, true);
        p.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
        p.body.setLinvel(v, true);
        p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      // Largest change of eye speed in a frame, and how deep the standing player got into the table.
      let last = null, lastV = null, m = null;
      const measure = () => { last = lastV = null; return m = { jerk: 0, jerkAt: 0, frames: 0, fast: 0, inTable: 0, tilt: 0, turn: 0 }; };
      const at = () => chair.body.translation();
      const tilt = () => { const q = chair.body.rotation(); return Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z))); };
      const heading = () => { const q = chair.body.rotation(); return 2 * Math.atan2(q.y, q.w); };
      function step(n, each) {
        for (let i = 0; i < n; i++) {
          if (each) each(i);
          const px = P.x, pz = P.z, yaw = P.yaw;
          t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, px, pz);
          if (!m) continue;
          const e = t.eyePos(), v = last && e.clone().sub(last).divideScalar(dt);
          if (v) m.fast = Math.max(m.fast, v.length());
          m.frames++;
          if (v && lastV && v.distanceTo(lastV) > m.jerk) { m.jerk = v.distanceTo(lastV); m.jerkAt = m.frames; }
          if (last) m.turn = Math.max(m.turn, Math.abs(wrap(P.yaw - yaw)) / dt);
          last = e; lastV = v;
          m.tilt = Math.max(m.tilt, tilt());
          const dx = Math.max(T.x0 - P.x, P.x - T.x1, 0), dz = Math.max(T.z0 - P.z, P.z - T.z1, 0);
          m.inTable = Math.max(m.inTable, 0.3 - 0.151 * P.sit.low - Math.hypot(dx, dz));
        }
      }
      const eyeH = () => t.eyePos().y - t.playerFeetY();
      const neckUp = () => { const a = P.pitch * (P.pitch > 0 ? 0.5 : 1); return 0.14 * Math.cos(a) + 0.09 * Math.sin(a) - 0.14; };   // the gaze lowers them too
      function grab(x = 0, y = 1.0, z = -0.2) {
        const q = chair.body.rotation(), c = at();
        const p = t.eyePos().clone().set(x, y - HALF, z).applyQuaternion({ x: q.x, y: q.y, z: q.z, w: q.w });
        p.x += c.x; p.y += c.y; p.z += c.z;
        const e = t.eyePos();
        P.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z));
        P.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
        t.grabProp({ prop: chair, point: p, dist: p.distanceTo(e) }, 'mouse');
        step(20);
      }
      const state = () => ({ phase: P.sit.phase, eye: +(eyeH() - neckUp()).toFixed(3), x: +P.x.toFixed(3), z: +P.z.toFixed(3),
        cx: +at().x.toFixed(3), cz: +at().z.toFixed(3), cyaw: +heading().toFixed(2), tilt: +tilt().toFixed(3), held: t.holdsForProp(chair).length,
        aside: +wrap(P.yaw - heading() - Math.PI).toFixed(3) });
      function reset() {
        ['w', 'a', 's', 'd'].forEach((k) => key(k, false));
        m = null;
        while (t.getHeld()) t.releaseGrab(false);
        place(chair, -0.2, FLOOR + HALF, -1.6); setPlayer(-0.2, 1.8); step(90);
        place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5);
      }
      // Chair at (x, z) facing `yaw`, the player `d` from it at `round` (PI: behind), taken by a post or rail.
      function ready(x, z, yaw, round = Math.PI, d = 0.75, y = FLOOR) {
        reset();
        place(chair, x, y + HALF, z, yaw);
        setPlayer(x + Math.sin(yaw + round) * d, z + Math.cos(yaw + round) * d); step(20);
        grab();
      }
      const out = {};

      // 1. At each side of the table, from behind the chair, a little off and askew.
      out.table = Object.fromEntries([['aft', 0.85, 1.35, Math.PI + 0.3], ['fore', 0.75, -0.6, 0.3], ['port', 0.0, 0.5, Math.PI / 2 - 0.3], ['starboard', 1.42, 0.35, -Math.PI / 2, 2.6, 0.8]]
        .map(([name, x, z, yaw, round, d]) => {
          ready(x, z, yaw, round, d);
          const from = state(); measure(); tap('f'); step(1);
          const started = P.sit.phase; step(140);
          return [name, { ...state(), started, from, ...m }];
        }));

      // The player's figure (its shadow) goes along: fastest joint, m a frame, and how it sits. World directions.
      const figure = (n) => {
        const o = { fast: 0, part: '' }, F = P.figure; let was = null;
        step(n, () => {
          t.syncBoatVisual(); t.syncCameraAndShadow(); t.syncPropMeshes(); t.updatePlayerFigure(dt);
          const f = t.playerFeetWorld(), now = {};
          Object.entries(F.pose.limbs).forEach(([k, l]) => { now[k] = l.at.clone().add(f); });
          F.hands.all.forEach((h) => { now['hand ' + h.side] = h.at.clone().add(f); });
          if (was) Object.keys(now).forEach((k) => { const d = now[k].distanceTo(was[k]); if (d > o.fast) { o.fast = d; o.part = k + ' ' + P.sit.phase + ' ' + P.sit.low.toFixed(2); } });
          was = now;
        });
        const L = F.pose.limbs, s = Math.sin(P.sit.face), c = Math.cos(P.sit.face), ahead = (v) => -v.x * s - v.z * c;
        const eyes = L.head.at.clone().set(0, 0.15, -0.06).applyQuaternion(L.head.turn).add(L.head.at);
        const cam = t.eyePos().sub(t.eyePos().set(P.x, t.playerFeetY(), P.z));
        return { ...o, phase: P.sit.phase, hips: L.pelvis.at.y, behind: -ahead(L.pelvis.at), eyes: eyes.distanceTo(cam),
          feet: F.steps.feet.map((f) => ({ up: f.at.y - t.playerFeetY(), ahead: ahead({ x: f.at.x - P.x, z: f.at.z - P.z }) })),
          long: Math.max(...Object.values(L).map((l) => l.long)), hands: F.hands.all.map((h) => ({ up: h.at.y, ahead: ahead(h.at) })) };
      };
      out.body = {};
      ready(0.8, 1.3, Math.PI); figure(20); tap('f'); out.body.table = figure(170);
      P.pitch = -1; out.body.over = figure(60); P.pitch = 0;
      key('w', true); out.body.up = figure(60); key('w', false); figure(60); out.body.stood = figure(1);
      ready(-0.3, -0.6, Math.PI); figure(20); tap('f'); out.body.open = figure(170);
      ready(0.8, 1.3, Math.PI); figure(20); tap('f'); figure(65); key('s', true); step(0); out.body.cancel = figure(90); key('s', false);

      // 2. In the open, from the front of it: the view swings round to where the chair faces.
      ready(-0.3, -0.6, Math.PI, 0.4, 0.8);
      measure(); tap('f'); step(130);
      out.open = { ...state(), ...m };

      // 3. Seated: hands work, the chair is not taken, looking about is free up to the neck.
      ready(0.8, 1.3, Math.PI); tap('f'); step(140);
      place(mug, 0.8, 2.13, 0.45); step(10);
      P.yaw = heading() + Math.PI; P.pitch = -0.6; step(40);
      const e = t.eyePos(), mp = mug.body.translation(), d = Math.hypot(mp.x - e.x, mp.y - e.y, mp.z - e.z);
      out.reach = { d, limit: t.reachLimits.grab };
      t.grabProp({ prop: mug, point: e.clone().set(mp.x, mp.y, mp.z), dist: d }, 'mouse'); step(30);
      out.mug = { held: t.holdsForProp(mug).length, phase: P.sit.phase };
      t.releaseGrab(false);
      out.own = !!t.grabProp({ prop: chair, point: e.clone(), dist: 0.5 }, 'mouse');
      P.yaw = heading() + Math.PI + 1.9; step(30);
      out.far = { ...state(), };
      P.yaw = heading() + Math.PI + 2.2; measure(); step(1); out.neckAt = P.sit.phase; step(90);
      out.neck = { ...state(), ...m };

      // 4. Standing up by stick, each way; the chair goes back. And let go early it sinks back.
      out.up = Object.fromEntries(['w', 'a', 'd', 's'].map((k) => {
        ready(0.8, 1.3, Math.PI); tap('f'); step(140);
        P.yaw = heading() + Math.PI; step(10);
        const from = state(); measure();
        key(k, true); step(10); const early = state(); step(80); key(k, false); step(30);
        return [k, { from, early, ...state(), ...m }];
      }));
      ready(0.8, 1.3, Math.PI); tap('f'); step(140);
      measure(); key('a', true); step(12); key('a', false); out.stirAt = state(); step(70);
      out.stir = { ...state(), ...m };

      // 5. Turned round while sitting down: by the stick, early and late, and by looking away.
      out.cancel = [8, 25, 45, 65, 85].map((n) => {
        ready(0.8, 1.3, Math.PI); measure(); tap('f'); step(n);
        const mid = state(); key('s', true); step(70); key('s', false); step(30);
        return { n, mid, ...state(), ...m };
      });
      ready(0.8, 1.3, Math.PI); measure(); tap('f'); step(40); step(20, () => { P.yaw += 0.07; });
      { const phase = P.sit.phase; step(60); out.lookAway = { ...m, ...state(), phase }; }
      ready(0.8, 1.3, Math.PI); tap('f'); step(40); step(10, () => { P.yaw += 0.03; }); step(100);
      out.lookBit = state();
      // Walking on as it is tapped does not call it off.
      ready(0.8, 1.3, Math.PI); key('w', true); step(3); tap('f'); step(160); out.stickHeld = state(); key('w', false);

      // 6. A knock moves or jolts it; tipped over, the player stands.
      ready(-0.3, -0.6, Math.PI); tap('f'); step(140);
      const k0 = at(); place(bucket, -1.2, FLOOR + 0.6, at().z, 0, { x: 4, y: 0.5, z: 0 }); step(60);
      out.bucket = { ...state(), moved: Math.hypot(at().x - k0.x, at().z - k0.z) };
      chair.body.applyImpulse({ x: 90, y: 0, z: 0 }, true); step(40);
      out.slide = { ...state(), moved: Math.hypot(at().x - k0.x, at().z - k0.z), apart: Math.hypot(at().x - P.x, at().z - P.z) };
      measure();
      step(25, () => chair.body.applyTorqueImpulse({ x: 0, y: 0, z: -14 }, true)); step(90);
      out.tipped = { ...state(), ...m };

      // 7. Not everywhere: lying down, on the companionway, with the crate in the way.
      ready(-0.93, 3.3, Math.PI, Math.PI, 0.8, 1.5); tap('f'); step(30); out.steps = state();
      reset(); place(chair, 0.8, FLOOR + HALF, 1.3, Math.PI); place(crate, 0.8, FLOOR + 0.3, 0.72); setPlayer(0.8, 2.05); step(20); grab();
      tap('f'); step(30); out.crate = { ...state(), crate: { ...crate.body.translation() } };
      reset();
      out.deck = (() => {
        reset(); place(chair, 0, DECK + HALF, 7.6, 0); setPlayer(0, 6.85); step(20); grab(); tap('f'); step(140); return state(); })();
      // Lifted, it is put down first.
      ready(-0.3, -0.4, Math.PI); P.pitch = 0.14; step(80); out.liftedUp = at().y - HALF - FLOOR;
      measure(); tap('f'); step(220); out.lifted = { ...m, ...state(), up: at().y - HALF - FLOOR };
      // In a rolling sea it stays put.
      ready(0.8, 1.3, Math.PI); tap('f'); step(140); t.setSeaCalm(false); step(600); out.sea = state(); t.setSeaCalm(true);
      return out;
    });
    if (process.env.SHOW) console.log(JSON.stringify(r, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v, 1).replace(/\n\s+(?=["}\w-])/g, ' '));


    const say = (o) => JSON.stringify(o);
    const seated = (o, why) => assert.ok(o.phase === 'seated' && Math.abs(o.eye - 1.2) < 0.06 && o.held === 0 && o.tilt < 0.05, `${why} ${say(o)}`);
    const smooth = (o, why, most = 0.6) => assert.ok(o.jerk < most && o.fast < 2.7 && o.inTable < 0.02, `${why}: smooth, never in the table ${say(o)}`);
    const EDGE = { aft: ['cz', 0.95 + 0.19], fore: ['cz', -0.15 - 0.19], port: ['cx', 0.45 - 0.19], starboard: ['cx', 1.15 + 0.19] };
    for (const [name, o] of Object.entries(r.table)) {
      assert.equal(o.started, 'down', `${name}: starts at once`);
      seated(o, name); smooth(o, name);
      assert.ok(Math.abs(o[EDGE[name][0]] - EDGE[name][1]) < 0.03 && Math.abs(o.aside) < 0.03, `${name}: pulled in and facing the table ${say(o)}`);
    }
    console.log('[PASS] Sits at every side of the table, smoothly and round it');
    seated(r.open, 'in the open'); smooth(r.open, 'in the open');
    if (process.env.SHOW) console.log('body', say(r.body));
    ['table', 'over', 'open'].forEach((k) => {
      const o = r.body[k];
      assert.ok(o.phase === 'seated' && Math.abs(o.hips - 0.62) < 0.02 && Math.abs(o.behind - 0.05) < 0.02 && o.eyes < 0.22 && o.long < 1.1, `${k}: the figure sits on the seat, its head near the camera ${say(o)}`);
      o.feet.forEach((f) => assert.ok(Math.abs(f.up) < 0.02 && f.ahead > 0.1 && f.ahead < 0.4, `${k}: feet on the floor in front ${say(o)}`));
    });
    r.body.table.hands.forEach((h) => assert.ok(h.up > 0.74 && h.up < 0.86 && h.ahead > 0.25, `hands on the table ${say(r.body.table)}`));
    r.body.open.hands.forEach((h) => assert.ok(h.up > 0.55 && h.up < 0.8 && h.ahead > 0.1, `hands on its thighs ${say(r.body.open)}`));
    ['table', 'over', 'up', 'open', 'cancel'].forEach((k) => assert.ok(r.body[k].fast < 0.16, `${k}: no joint leaps ${say(r.body[k])}`));
    assert.ok(r.body.stood.hips > 0.85, `stands again ${say(r.body.stood)}`);
    assert.ok(Math.abs(r.open.aside) < 0.03 && r.open.turn < 3.5, `faces where the chair faces ${say(r.open)}`);
    seated(r.deck, 'on deck'); seated(r.lifted, 'put down first'); assert.ok(r.liftedUp > 0.3 && Math.abs(r.lifted.up) < 0.02, `lifted ${say([r.liftedUp, r.lifted])}`);
    seated(r.sea, 'in a rolling sea');
    console.log('[PASS] Sits in the open, on deck, from a lifted chair and in a rolling sea');
    assert.ok(r.reach.d < r.reach.limit && r.mug.held === 1 && r.mug.phase === 'seated' && r.own === false, `hands ${say([r.reach, r.mug, r.own])}`);
    assert.equal(r.far.phase, 'seated', 'looks well aside');
    assert.ok(r.neckAt === 'up' && !['seated', 'down', 'up'].includes(r.neck.phase) && Math.abs(r.neck.eye - 1.65) < 0.01, `too far for a neck, stands up at once ${say(r.neck)}`);
    smooth(r.neck, 'neck');
    console.log('[PASS] Hands are free, the seat is not to be taken, and looking too far round stands up');
    for (const [k, o] of Object.entries(r.up)) {
      assert.ok(Math.abs(o.eye - 1.65) < 0.05 && o.inTable < 0.02 && o.tilt < 0.05 && o.cz - o.from.cz > 0.35 && o.cz - o.from.cz < 0.5, `${k}: up, the chair pushed back ${say(o)}`);
    }
    assert.ok(r.up.a.x < 0.3 && r.up.d.x > 1.3 && r.up.s.z > 2.2, `the stick decides the way out ${say(r.up)}`);
    assert.ok(r.stirAt.phase === 'up' && r.stirAt.eye > 1.22, `stirs ${say(r.stirAt)}`); seated(r.stir, 'sinks back'); smooth(r.stir, 'sinks back');
    assert.ok(Math.abs(r.stir.cz - 1.14) < 0.05, `chair back in ${say(r.stir)}`);
    console.log('[PASS] Stands up any way, pushing the chair back, and sinks back when let go early');
    for (const o of r.cancel) {
      assert.ok(o.mid.phase === 'down' && ['', 'clear'].includes(o.phase) && o.eye > 1.6 && o.held === (o.n < 30 ? 1 : 0), `turned round after ${o.n} frames ${say(o)}`);
    }
    assert.ok(['up', 'clear'].includes(r.lookAway.phase) && r.lookAway.eye > 1.6, `looking away calls it off ${say(r.lookAway)}`); smooth(r.lookAway, 'looking away');
    seated(r.lookBit, 'a small look round does not'); seated(r.stickHeld, 'nor does a stick held since before the tap');
    console.log('[PASS] Can be called off at any moment by the stick or by looking away');
    seated(r.bucket, 'a thrown bucket');
    assert.ok(r.slide.phase === 'seated' && r.slide.moved > 0.1 && r.slide.apart < 0.05, `slides along with you ${say(r.slide)}`);
    assert.ok(!['seated', 'up'].includes(r.tipped.phase) && r.tipped.eye > 1.6 && r.tipped.fast < 3, `knocked over you stand ${say(r.tipped)}`);
    assert.ok(!r.steps.phase && !r.crate.phase && r.crate.held === 1, `not there ${say([r.steps, r.crate])}`);
    console.log('[PASS] Slides with you, knocked over you stand, and no sitting on the steps or with the crate in the way');

    // 8. With a real finger: one tap on the held chair.
    await page.evaluate(() => {
      const t = window.__littleTugTest, P = t.player, chair = t.props.find((p) => p.name === 'chair');
      ['w', 'a', 's', 'd'].forEach((key) => window.dispatchEvent(new KeyboardEvent('keyup', { key })));
      while (t.getHeld()) t.releaseGrab(false);
      t.respawnProp(chair); Object.assign(P, { x: 0.8, z: 2.0, yaw: 0, pitch: -0.55, vx: 0, vz: 0 });
      return P.sit.phase;
    });
    await page.waitForFunction(() => !window.__littleTugTest.player.sit.phase, null, { timeout: 15000 });
    await page.evaluate(() => Object.assign(window.__littleTugTest.player, { x: 0.8, z: 2.0, yaw: 0, pitch: -0.55, vx: 0, vz: 0 }));
    await page.waitForTimeout(500);
    const upright = await page.evaluate(() => { const q = window.__littleTugTest.props.find((p) => p.name === 'chair').body.rotation(); return Math.hypot(q.x, q.z); });
    assert.ok(upright < 0.01, `put back in its place it stands, not dropped onto the table's edge (${upright})`);
    const held = await page.evaluate(() => {
      const t = window.__littleTugTest, chair = t.props.find((p) => p.name === 'chair'), c = chair.body.translation(), e = t.eyePos();
      const point = e.clone().set(c.x, c.y + 0.5, c.z + 0.21);
      t.grabProp({ prop: chair, point, dist: point.distanceTo(e) }, 'touch');
      return t.holdsForProp(chair).length;
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const t = window.__littleTugTest, chair = t.props.find((p) => p.name === 'chair'), c = chair.body.translation();
      const v = t.eyePos().clone().set(c.x, c.y + 0.47, c.z + 0.2).project(t.camera);
      const at = { bubbles: true, pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: (v.x + 1) / 2 * innerWidth, clientY: (1 - v.y) / 2 * innerHeight };
      const el = t.sceneState.stage;
      el.dispatchEvent(new PointerEvent('pointerdown', at)); el.dispatchEvent(new PointerEvent('pointerup', at));
    });
    const done = await page.waitForFunction(() => window.__littleTugTest.player.sit.phase === 'seated', null, { timeout: 15000 }).then(() => true, () => false);
    assert.ok(held === 1 && done, `one tap of a finger sits down (held ${held})`);
    console.log('[PASS] One tap of a finger on the held chair sits down');

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL SITTING CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
