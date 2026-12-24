/**
 * Automated Playwright regression suite for special interactions (magnets):
 * the chair is drawn under the shut cabin door's handle only from the hand,
 * keeps the door shut by friction, survives rolling seas, shoves and thrown
 * objects, and comes away when dragged by hand; against the built
 * ./index.html?test=1.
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
      const t = window.__littleTugTest;
      const dt = 1 / 60;
      const DECK = 1.68, FLOOR = 1.33, HALF = 0.525;
      const door = t.constrained.find((c) => c.name === 'cabin door');
      const prop = (n) => t.props.find((p) => p.name === n);
      const chair = prop('chair'), wrench = prop('wrench'), crate = prop('crate'), bucket = prop('bucket');
      t.startPlay(false);
      t.setSeaCalm(true);

      const key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k }));
      function setDoor(th) {
        door.body.setRotation({ x: 0, y: -Math.sin(th / 2), z: 0, w: Math.cos(th / 2) }, true);
        door.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        door.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        door.latchEngaged = th < 0.1;
        door.openDetent = th > 1.6;
      }
      function setPlayer(x, z, yaw = 0, pitch = 0) {
        Object.assign(t.player, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 });
        t.updatePlayer(0);
      }
      function place(p, x, y, z, v = { x: 0, y: 0, z: 0 }) {
        p.body.setTranslation({ x, y, z }, true);
        p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        p.body.setLinvel(v, true);
        p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      function step(n, each) {
        for (let i = 0; i < n; i++) {
          const px = t.player.x, pz = t.player.z;
          t.updatePlayer(dt);
          t.updateHandDepth(dt);
          t.stepPhysics(dt, px, pz);
          if (each) each(i);
        }
      }
      function walk(n, yaw) {
        let last = t.playerFeetY(), maxStep = 0, reversals = 0, dir = 0;
        t.player.yaw = yaw;
        key('w', true);
        step(n, () => {
          const y = t.playerFeetY(), d = y - last;
          maxStep = Math.max(maxStep, Math.abs(d));
          if (Math.abs(d) > 1e-5) { if (dir && Math.sign(d) !== dir) reversals++; dir = Math.sign(d); }
          last = y;
        });
        key('w', false);
        return { x: t.player.x, z: t.player.z, feet: last, maxStep, reversals };
      }
      const at = () => chair.body.translation();
      const tilt = () => {
        const q = chair.body.rotation();
        return Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z)));
      };
      const heading = () => { const q = chair.body.rotation(); return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)); };
      const held = () => t.holdsForProp(chair).length;
      // Take hold of a point given in the chair's own space (y above its feet).
      function grab(x, y, z) {
        const q = chair.body.rotation(), c = at();
        const p = t.eyePos().clone().set(x, y - HALF, z).applyQuaternion({ x: q.x, y: q.y, z: q.z, w: q.w });
        p.x += c.x; p.y += c.y; p.z += c.z;
        const e = t.eyePos();
        t.player.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z));
        t.player.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
        t.grabProp({ prop: chair, point: p, dist: p.distanceTo(e) }, 'mouse');
        step(20);
      }
      function letGo() { t.releaseGrab(true); step(60); }
      place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5);
      setDoor(1.84);

      const m = t.magnets[0];
      const ang = () => t.jointAngle(door);
      const state = () => ({ on: m.connected, tilt: tilt(), x: at().x, z: at().z, feet: chair.colliders[2].friction() });
      const clear = () => {
        t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
        place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5); setDoor(0);
      };
      // Drag it up to the door the way a player does.
      const bring = (x, yaw = 0, theta = 0) => {
        clear(); setDoor(theta);
        place(chair, x, DECK + HALF, 5.4);
        chair.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
        setPlayer(x, 6.4, 0); step(30); grab(0, 0.95, -0.2);
        t.player.yaw = 0; t.player.pitch = -0.5;
        key('w', true); step(50); key('w', false); step(100);
      };
      const wedge = () => { bring(-0.8); t.releaseGrab(false); step(40); };
      const walkAt = (x, z, yaw, n) => { setPlayer(x, z, yaw); step(30); key('w', true); step(n); key('w', false); step(60); };
      const out = {};

      // 1. Forgiving to line up; stays after letting go; feet grip only while connected.
      out.offsets = [-1.1, -0.93, -0.68].map((x) => { bring(x); return m.connected; });
      out.restFriction = chair.colliderFriction;
      wedge(); out.wedged = state();

      // 2. Not with the door open, not back to front, and never without the hand.
      bring(-0.8, 0, 1.84); out.openDoor = m.connected;
      bring(-0.8, Math.PI); out.backward = m.connected;
      clear(); setPlayer(1.5, 7.5); place(chair, -0.94, DECK + HALF + 0.02, 4.42); step(60); out.loose = m.connected;

      // 3. The door: pulled, flung and shouldered from inside.
      wedge(); let most = 0; const watch = () => { most = Math.max(most, ang()); };
      setPlayer(-1.9, 4.9);
      const e = t.eyePos(), p = e.clone().set(-0.6, 2.59, 4.0);
      t.player.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z)); t.player.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
      t.grabProp({ prop: door, point: p, dist: p.distanceTo(e) }, 'mouse');
      out.doorHeld = t.holdsForProp(door).length;
      step(10, watch); t.player.yaw += Math.PI; key('w', true); step(40, watch); key('w', false);
      if (t.holdsForProp(door).length) t.throwHeld({ strength: 1 });
      step(90, watch);
      setPlayer(-0.93, 3.0, Math.PI); key('w', true); step(180, watch); key('w', false);
      out.door = { most, ...state() };

      // 3b. Thrown from inside: blocked, still in the hand, however often.
      const takeInside = () => {
        setPlayer(-0.93, 3.0, Math.PI); step(20);
        const e = t.eyePos(), p = e.clone().set(-0.68, 2.59, 3.85);
        t.player.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z)); t.player.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
        t.grabProp({ prop: door, point: p, dist: p.distanceTo(e) }, 'mouse'); step(10);
      };
      const doorHeld = () => t.holdsForProp(door).length;
      wedge(); takeInside(); most = 0; out.tries = [];
      for (const s of [0.06, 0.3, 0.6].concat(Array(12).fill(1))) { t.throwHeld({ strength: s }); step(50, watch); out.tries.push(doorHeld()); }
      step(60, watch);
      out.inside = { most, held: doorHeld(), ...state() };
      // The real gesture, scrolled in and flicked out.
      const now = performance.now(), h = t.holdsForProp(door)[0];
      for (let i = 0; i <= 10; i++) t.setHeldDepthTarget(1.1 - 0.08 * i, 'wheel', now + i * 15, h);
      let flicked = false;
      for (let i = 1; i <= 8; i++) flicked = t.setHeldDepthTarget(0.3 + 0.2 * i, 'wheel', now + 160 + i * 14, h) || flicked;
      step(90, watch);
      out.flick = { flicked, most, held: doorHeld(), on: m.connected };
      // Thrown from inside, a loose crate only bumps it.
      wedge(); setPlayer(-0.93, 2.0, Math.PI); most = 0;
      place(crate, -0.93, 2.6, 3.3, { x: 0, y: 0.5, z: 8 }); step(90, watch);
      out.insideCrate = { most, on: m.connected };
      // Nothing in the way: it flies open and leaves the hand, soft or hard,
      // even if the fingers lift straight after the flick.
      out.open = [0.06, 1, 1].map((s, i) => {
        clear(); place(chair, 1.5, DECK + HALF, 7); takeInside(); t.throwHeld({ strength: s });
        if (i === 2) { step(2); t.releaseGrab(false); }
        let frames = 0, spin = 0; step(90, () => { if (ang() < 1.2) frames++; spin = Math.max(spin, t.jointOmega(door)); });
        return { held: doorHeld(), angle: ang(), frames, spin };
      });
      // Slammed from just ajar counts too.
      clear(); setDoor(0.05); setPlayer(-0.9, 5.0); step(1);
      { const e2 = t.eyePos(), p2 = e2.clone().set(-0.68, 2.59, 4.06);
        t.player.yaw = Math.atan2(-(p2.x - e2.x), -(p2.z - e2.z)); t.player.pitch = Math.atan2(p2.y - e2.y, Math.hypot(p2.x - e2.x, p2.z - e2.z));
        t.grabProp({ prop: door, point: p2, dist: p2.distanceTo(e2) }, 'mouse'); t.throwHeld({ strength: 1 }); step(40); }
      out.slam = { held: doorHeld(), angle: ang() };
      // The hatch flings open from its handle, out of both hands.
      const lid = t.constrained.find((c) => c.name === 'fore hatch');
      clear(); setPlayer(0, -9.2, Math.PI, -0.4); step(20);
      { const e3 = t.eyePos(), p3 = e3.clone().set(0, 2.44, -8.145);
        t.player.yaw = Math.atan2(-(p3.x - e3.x), -(p3.z - e3.z)); t.player.pitch = Math.atan2(p3.y - e3.y, Math.hypot(p3.x - e3.x, p3.z - e3.z));
        t.grabProp({ prop: lid, point: p3, dist: p3.distanceTo(e3) }, 'mouse'); }
      const pair = t.holdsForProp(lid).length;
      step(5); t.player.pitch = 0.9; t.throwHeld({ strength: 1 }); step(90);
      out.hatch = { pair, held: t.holdsForProp(lid).length, angle: t.jointAngle(lid) };

      const hatch = t.constrained.find((c) => c.name === 'fore hatch');
      // Throw the hatch from the bow, looking `deg` above level, with an
      // optional load on the lid. Says how the throw itself ended.
      const throwHatch = (deg, load) => {
        clear(); place(chair, 1.5, DECK + HALF, 7);
        hatch.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); hatch.body.setAngvel({ x: 0, y: 0, z: 0 }, true); hatch.latchEngaged = true;
        if (load) { place(load, 0, load === crate ? 2.62 : 2.45, -7.4); step(60); }
        setPlayer(0, -9.2, Math.PI); step(3);
        const e = t.eyePos(), p = e.clone().set(0, 2.44, -8.145);
        t.player.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z)); t.player.pitch = Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z));
        t.grabProp({ prop: hatch, point: p, dist: p.distanceTo(e) }, 'mouse'); step(3); if (deg != null) t.player.pitch = deg / 57.3;
        hatch.throwBlocked = null; t.throwHeld({ strength: 1 });
        const force = hatch.throwPush.sign * hatch.throwPush.force;
        for (let i = 0; i < 40 && hatch.throwPush; i++) step(1);
        const o = { force: Math.round(force), held: t.holdsForProp(hatch).length, blocked: hatch.throwBlocked, angle: +t.jointAngle(hatch).toFixed(2) };
        t.holdList().slice().forEach((h) => t.releaseGrab(false, h)); return o;
      };
      // Blocked only when a loose object holds it: not aimed into its own stop,
      // not too weak a push, bare or loaded.
      out.hatchThrows = [null, wrench].map((l) => [null, 0, 45].map((d) => throwHatch(d, l)));
      const wedgedThrow = (turn) => { wedge(); takeInside(); t.player.yaw += turn; door.throwBlocked = null; t.throwHeld({ strength: 1 }); step(20); return door.throwBlocked; };
      out.wedgedThrows = [wedgedThrow(0), wedgedThrow(1.5)];

      // 4. Rolling sea, brushing past, small knocks: still wedged.
      wedge(); t.setSeaCalm(false); setPlayer(1.5, 7.5); step(1200); t.setSeaCalm(true); out.sea = state();
      wedge(); walkAt(-2.1, 5.0, 0, 60); out.brush = state();
      const kick = (x, y, z) => { wedge(); setPlayer(1.5, 7.5); chair.body.applyImpulse({ x, y, z }, true); step(120); return state(); };
      out.nudge = kick(0, 0, 5);

      // 5. Shoves and throws leave it; taking it away by hand parts them.
      wedge(); walkAt(-2.1, 4.6, -Math.PI / 2, 100); out.shove = state();
      wedge(); setPlayer(1.5, 7.5); place(crate, -2.0, 2.3, 4.5, { x: 7, y: 1, z: 0 }); step(120); out.crate = state();
      wedge(); setPlayer(-0.8, 5.6, 0); grab(0, 0.95, -0.2); key('s', true); step(60); key('s', false); step(40);
      out.away = { ...state(), held: held(), door: ang() };
      return out;
    });

    const say = (o) => JSON.stringify(o);
    assert.deepEqual(r.offsets, [true, true, true], 'connects across the width of the door');
    assert.ok(r.wedged.on && r.wedged.tilt > 0.5 && r.wedged.tilt < 0.7, `leans under the handle ${say(r.wedged)}`);
    assert.ok(r.wedged.feet > r.restFriction + 0.3, `feet grip while wedged ${say(r.wedged)}`);
    console.log('[PASS] Chair is drawn under the door handle and stays after letting go');
    assert.deepEqual([r.openDoor, r.backward, r.loose], [false, false, false], 'needs a shut door, its back to it, and a hand');
    console.log('[PASS] No connection with the door open, back to front, or by itself');
    assert.equal(r.doorHeld, 1);
    assert.ok(r.door.most < 0.03 && r.door.on, `door stays shut ${say(r.door)}`);
    console.log(`[PASS] Pulling, flinging and shouldering the door only rattles it (max ${(r.door.most * 57.3).toFixed(2)} deg)`);
    console.log(JSON.stringify({ inside: r.inside, flick: r.flick, insideCrate: r.insideCrate, open: r.open, slam: r.slam, hatch: r.hatch }));
    assert.ok(r.inside.most < 0.03 && r.inside.on && r.tries.every((n) => n === 1) && r.inside.held === 1, `thrown from inside ${say([r.inside, r.tries])}`);
    assert.ok(r.flick.flicked && r.flick.most < 0.03 && r.flick.on && r.flick.held === 1, `flicked from inside ${say(r.flick)}`);
    assert.ok(r.insideCrate.on, `crate from inside ${say(r.insideCrate)}`);
    console.log(`[PASS] Throwing the wedged door from inside is blocked and keeps the hold (max ${(r.inside.most * 57.3).toFixed(2)} deg)`);
    for (const o of r.open) assert.ok(o.held === 0 && o.angle > 1.4, `free door flies open ${say(r.open)}`);
    assert.ok(r.slam.held === 0 && r.slam.angle < 0.02, `slams ${say(r.slam)}`);
    assert.ok(r.hatch.pair === 2 && r.hatch.held === 0 && r.hatch.angle > 1.2, `hatch flies open ${say(r.hatch)}`);
    console.log('[PASS] A free door still flies open or slams when thrown, and so does the hatch');
    for (const [down, level, up] of r.hatchThrows) {
      assert.ok(down.held === 2 && down.blocked === false, `aimed down ${say(down)}`);
      assert.ok(level.held === 2 && level.blocked === false, `too weak ${say(level)}`);
      assert.ok(up.held === 0 && up.angle > 0.5, `thrown ${say(up)}`);
    }
    assert.deepEqual(r.wedgedThrows, [true, false], 'wedged door: blocked when really pushed, not when aimed aside');
    console.log('[PASS] Only a loose object holding it counts as blocked');
    assert.ok(r.sea.on && r.brush.on && r.nudge.on, `holds ${say([r.sea, r.brush, r.nudge])}`);
    console.log('[PASS] Rolling sea, a brush past and a nudge leave it wedged');
    for (const k of ['away']) {
      assert.ok(!r[k].on && Math.abs(r[k].feet - r.restFriction) < 1e-3, `${k} parts them ${say(r[k])}`);
    }
    assert.ok(r.shove.on && r.crate.on, `shove and crate leave it ${say([r.shove, r.crate])}`);
    console.log('[PASS] A steady shove and a hard thrown crate leave it wedged');
    assert.ok(r.away.held === 1 && r.away.tilt < 0.05 && r.away.z > 5 && r.away.door < 0.02, `dragged clear and upright ${say(r.away)}`);
    console.log('[PASS] Dragging it away by hand parts them, upright and still held');

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL MAGNET CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
