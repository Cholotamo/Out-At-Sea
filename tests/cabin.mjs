/**
 * Automated Playwright regression suite for the cabin and its furniture: walking the
 * companionway in and out, props resting on its treads, carrying the crate in,
 * walls that hold thrown props and block grabs (porthole glass included), and
 * the open-door muffling fade, then furniture: every surface holds a prop within
 * reach, blocks hands and feet, and the stools are loose; against the built ./index.html?test=1.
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
      const DECK = 1.68, FLOOR = 1.33;
      const door = t.constrained.find((c) => c.name === 'cabin door');
      const prop = (n) => t.props.find((p) => p.name === n);
      const wrench = prop('wrench'), crate = prop('crate'), bucket = prop('bucket');
      const stools = [prop('fore stool'), prop('aft stool')];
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
      // Aim the camera at a boat-local point and ask what the hand would take.
      function pickAt(x, y, z) {
        const e = t.eyePos();
        t.player.yaw = Math.atan2(-(x - e.x), -(z - e.z));
        t.player.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z));
        t.syncBoatVisual();
        t.syncCameraAndShadow();
        t.camera.updateMatrixWorld(true);
        t.boatRoot.updateMatrixWorld(true);
        t.props.concat(t.constrained).forEach((p) => {
          const q = p.body.translation(), o = p.body.rotation();
          p.group.position.set(q.x, q.y, q.z);
          p.group.quaternion.set(o.x, o.y, o.z, o.w);
          p.group.updateMatrixWorld(true);
        });
        const hit = t.pickProp(0, 0);
        return hit ? hit.prop.name : null;
      }
      const out = {};

      // 1. In over the steps to the bow end, then back out.
      place(crate, 2.5, 2.0, 7.5); place(bucket, -2.5, 2.0, 7.5); place(wrench, 2.5, 2.0, 6.5);
      stools.forEach((s, i) => place(s, -2.5, 2.0, 5.5 + i));
      setDoor(1.84);
      setPlayer(-0.93, 5.0);
      // The funnel casing stands in line with the door: step round its corner.
      const legs = (...list) => list.map(([n, yaw]) => walk(n, yaw)).reduce((a, b) => ({
        ...b, maxStep: Math.max(a.maxStep, b.maxStep), reversals: a.reversals + b.reversals }));
      out.walkIn = legs([130, 0], [35, -Math.PI / 2], [220, 0]);
      setPlayer(-0.3, t.player.z);
      out.walkOut = legs([170, Math.PI], [25, Math.PI / 2], [200, Math.PI]);

      // 2. Lean on every wall and round the step boards; feet never jump.
      setPlayer(0, 0);
      out.roam = { maxStep: 0, minX: 9, maxX: -9, minZ: 9, maxZ: -9 };
      setDoor(0);
      for (let i = 0; i < 24; i++) {
        const w = walk(110, i * 2.4);
        const o = out.roam;
        o.maxStep = Math.max(o.maxStep, w.maxStep);
        o.minX = Math.min(o.minX, w.x); o.maxX = Math.max(o.maxX, w.x);
        o.minZ = Math.min(o.minZ, w.z); o.maxZ = Math.max(o.maxZ, w.z);
      }
      // Wedged between shelf and steps: pushing in must not buzz.
      setPlayer(-1.42, 2.6);
      walk(90, Math.PI);
      key('w', true);
      let lo = 9, hi = -9;
      step(60, () => { lo = Math.min(lo, t.player.x + t.player.z); hi = Math.max(hi, t.player.x + t.player.z); });
      key('w', false);
      out.wedgeJitter = hi - lo;

      // 3. The wrench rests on each tread and is grabbable from both ends.
      setDoor(1.84);
      out.treads = [3.59, 3.31].map((z) => {
        setPlayer(1.5, -1);
        place(wrench, -0.93, 2.0, z);
        step(150);
        const p = wrench.body.translation();
        setPlayer(-0.93, 4.1);   // in the doorway, feet still at deck level
        const fromDeck = pickAt(p.x, p.y, p.z);
        setPlayer(-0.93, 2.6);
        const fromCabin = pickAt(p.x, p.y, p.z);
        return { y: p.y, z: p.z, fromDeck, fromCabin };
      });
      // Tossed in from the deck it tumbles down and settles inside.
      setPlayer(1.5, -1);
      place(wrench, -0.93, 2.3, 4.2, { x: 0, y: 0, z: -1.6 });
      step(240);
      out.tumble = { ...wrench.body.translation() };

      // 4. Carry the crate in with both hands.
      place(wrench, 2.5, 2.0, 6.5);
      setPlayer(-0.93, 5.6);
      place(crate, -0.93, 1.98, 4.75);
      step(30);
      const c0 = crate.body.translation();
      const pick = { prop: crate, point: t.eyePos().clone().set(c0.x, c0.y + 0.2, c0.z + 0.27), dist: 1.2 };
      t.grabProp(pick, 'mouse');
      t.player.pitch = -0.35;
      out.crateHeldAtStart = t.holdsForProp(crate).length;
      // Down the steps, then bear right past the casing.
      key('w', true);
      step(400, () => {
        if (t.player.z < 2.9) t.player.yaw = Math.max(-0.95, t.player.yaw - 0.03);
        if (t.player.z < 1.9) key('w', false);
      });
      key('w', false);
      const cw = { z: t.player.z, feet: t.playerFeetY() };
      out.crateIn = { held: t.holdsForProp(crate).length, playerZ: cw.z, feet: cw.feet, ...crate.body.translation() };
      t.releaseGrab(true);
      if (t.holdsForProp(crate).length) t.releaseGrab(true);
      step(150);
      out.crateRest = { ...crate.body.translation() };
      place(crate, 2.5, 2.0, 7.5);

      // 5. No reaching through a wall or the porthole glass; the same reach
      //    works with nothing between. Porthole at world z 2.25, y 2.88.
      const grab = (px, pz, wx, wy, wz) => { setPlayer(px, pz); place(wrench, wx, wy, wz); return pickAt(wx, wy, wz); };
      out.reach = {
        clear: grab(0.9, 2.25, 1.85, 2.88, 2.25),
        glass: grab(1.7, 2.25, 2.5, 2.86, 2.25),
        glassFromDeck: grab(2.65, 2.25, 1.8, 2.86, 2.25),
        wall: grab(1.7, 0.1, 2.5, 2.86, 0.1),
        board: grab(0.1, 3.4, -0.6, 1.62, 3.4),
      };

      // 6. Hard throws at walls, corners, glass, floor and ceiling stay inside.
      setPlayer(0, 0); setDoor(0);
      out.escaped = [];
      const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [1, 0, -1], [-1, 0, 1], [0.6, 0, 1], [0, -1, 0], [0, 1, 0], [1, 0.31, 0.49], [0.1, 0, 1]];   // never at the door: a hard hit rightly bursts it open
      for (const p of [wrench, bucket, crate, ...stools]) {
        for (const d of dirs) {
          const l = Math.hypot(...d), v = 13 / l;
          place(p, 0.6, 2.5, 0.4, { x: d[0] * v, y: d[1] * v, z: d[2] * v });
          step(70);
          const q = p.body.translation();
          if (Math.abs(q.x) > 2.04 || q.z < -2.83 || q.z > 3.73 || q.y < 1.32 || q.y > 3.65) {
            out.escaped.push({ prop: p.name, d, q: { ...q } });
          }
        }
        place(p, 2.5, 2.2, 5 + t.props.indexOf(p));
      }

      // 7. Every surface holds the wrench, even at its far edge, and gives it back.
      const spot = (name, x, z, y, px, pz) => {
        setPlayer(1.5, 5); place(wrench, x, y + 0.12, z); step(110);
        const q = { ...wrench.body.translation() };
        setPlayer(px, pz);
        return { name, dy: q.y - y, moved: Math.hypot(q.x - x, q.z - z), stood: Math.hypot(t.player.x - px, t.player.z - pz), got: pickAt(q.x, q.y, q.z) };
      };
      out.spots = [
        spot('bunk, wall side', 1.76, -1.8, FLOOR + 0.75, 0.95, -1.8),
        spot('counter, wall side', -1.76, -2.0, FLOOR + 0.85, -1.18, -2.0),
        spot('table', 0.8, 0.4, FLOOR + 0.75, 0.14, 0.4),
        spot('under the table', 0.75, 0.1, FLOOR, -0.35, 0.1),
        spot('shelf, bottom', -1.9, 1.9, FLOOR + 0.12, -0.9, 1.9),
        spot('shelf, middle', -1.9, 1.9, FLOOR + 0.62, -1.2, 1.9),
        spot('shelf, top', -1.9, 1.9, FLOOR + 1.15, -1.2, 1.9),
        spot('drawer unit', 1.76, 3.2, FLOOR + 0.9, 1.2, 3.2),
        spot('corner behind the steps', -1.75, 3.45, FLOOR, -1.42, 2.8),
      ];
      // The bucket stands upright on the deeper tops.
      out.bucketUp = [['counter', -1.7, -2.0, 0.85], ['table', 0.8, 0.4, 0.75], ['drawers', 1.765, 3.2, 0.9], ['shelf', -1.77, 2.0, 1.15]].map(([n, x, z, h]) => {
        place(wrench, 2.5, 2.0, 6.5); setPlayer(1.5, 5);
        place(bucket, x, FLOOR + h + 0.26, z); step(150);
        const o = bucket.body.rotation(), q = bucket.body.translation();
        return { n, up: 1 - 2 * (o.x * o.x + o.z * o.z), dy: q.y - (FLOOR + h) };
      });
      place(bucket, -2.5, 2.0, 7.5);

      // 8. No hand reaches through furniture; bedding is felt as bedding.
      const through = (px, pz, wx, wy, wz) => { setPlayer(px, pz); place(wrench, wx, wy, wz); return pickAt(wx, wy, wz); };
      out.through = {
        casing: through(-1.15, 1.76, -1.15, 2.6, 0.42),
        bunk: through(0.95, -1.8, 1.6, FLOOR + 0.3, -1.8),
        counter: through(-1.18, -2.0, -1.8, FLOOR + 0.4, -2.0),
      };
      place(wrench, 1.6, FLOOR + 0.9, -1.8); step(12);
      wrench.body.setLinvel({ x: 0, y: 0, z: 0.8 }, true); step(2);
      out.onBedding = wrench.audioMotion.onBedding;
      place(wrench, 0.8, FLOOR + 0.8, 0.4); step(12);
      wrench.body.setLinvel({ x: 0, y: 0, z: 0.8 }, true); step(2);
      out.onTable = { touching: wrench.audioMotion.contactActive, bedding: wrench.audioMotion.onBedding };
      place(wrench, 2.5, 2.0, 6.5);

      // 9. Walk right round the table with the stools out of the way.
      setPlayer(0.1, 1.7);
      out.lap = [[1.6, 1.6], [1.6, 0.4], [1.45, -0.48], [0.8, -0.55], [0.1, -0.5], [0.1, 1.7]].map(([x, z]) => {
        key('w', true);
        let n = 0;
        while (n++ < 200 && Math.hypot(t.player.x - x, t.player.z - z) > 0.08) {
          t.player.yaw = Math.atan2(-(x - t.player.x), -(z - t.player.z));
          step(1);
        }
        key('w', false); step(10);
        return n < 200;
      });

      // 10. Stools: stand where they spawn, come up in one hand, and slide on a steep list.
      stools.forEach((s) => place(s, s.spawn.x, s.spawn.y, s.spawn.z));
      setPlayer(1.6, 1.9); step(90);
      const stand = stools.map((s) => { const q = s.body.translation(); return Math.hypot(q.x - s.spawn.x, q.y - s.spawn.y, q.z - s.spawn.z); });
      setPlayer(0.8, 1.8);
      const sq = stools[1].body.translation();
      const seen = pickAt(sq.x, sq.y + 0.225, sq.z);
      t.grabProp({ prop: stools[1], point: t.eyePos().clone().set(sq.x, sq.y + 0.22, sq.z + 0.1), dist: 1.3 }, 'mouse');
      const hands = t.holdsForProp(stools[1]).length;
      t.player.pitch = -0.3; step(60);
      const lifted = stools[1].body.translation().y - stools[1].spawn.y;
      t.releaseGrab(true); step(60);
      out.stool = { stand, seen, hands, lifted };
      stools.forEach((s) => place(s, s.spawn.x, s.spawn.y, s.spawn.z));
      // A 20 degree list (the boat's limit), as a sideways pull on each prop:
      // fiddles hold what is on a surface while loose stools slide.
      place(crate, 2.5, 2.0, 7.5);
      setPlayer(0, 2.4);
      t.setBoatPose({}, {}); t.setSeaCalm(false);   // level and awake
      out.list = [1, -1].map((sign) => {
        place(wrench, 0.8, FLOOR + 0.78, 0.4); place(bucket, -1.72, FLOOR + 1.09, -2.0);
        stools.forEach((s, i) => place(s, i ? 0.8 : 0, FLOOR + 0.23, i ? 1.6 : -1.5));
        step(60);
        const a = sign * 20 * Math.PI / 180;
        step(200, (n) => [wrench, bucket, ...stools].forEach((p) => {
          const f = Math.min(1, n / 60) * a, m = p.body.mass() * 9.81 * dt;
          p.body.applyImpulse({ x: m * Math.sin(f), y: m * (1 - Math.cos(f)), z: 0 }, true);
        }));
        return { wrench: { ...wrench.body.translation() }, bucket: { ...bucket.body.translation() }, stool: stools[0].body.translation().x * sign };
      });
      place(wrench, 2.5, 2.0, 6.5); place(bucket, -2.5, 2.0, 7.5);
      t.setBoatPose(null); t.setSeaCalm(true); step(5);

      // 11. Muffling: full when shut everywhere, deeper toward the bow when open.
      const enc = (z, th) => { setDoor(th); setPlayer(0.4, z); t.updateAudio(dt); return t.getAudioState().metrics.enclosure; };
      out.enc = { openAft: enc(3.2, 1.84), openMid: enc(0.5, 1.84), openFore: enc(-2.5, 1.84), shutAft: enc(3.2, 0), shutFore: enc(-2.5, 0) };
      setPlayer(2.65, 0); t.updateAudio(dt);
      out.enc.sideDeck = t.getAudioState().metrics.enclosure;
      return out;
    });

    const DECK = 1.68, FLOOR = 1.33;
    const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: got ${a}, expected ${b}`);

    near(r.walkIn.feet, FLOOR, 1e-6, 'feet on cabin floor');
    assert.ok(r.walkIn.z < -2.4, `walked to the bow end (z=${r.walkIn.z})`);
    near(r.walkOut.feet, DECK, 1e-6, 'feet back on deck');
    assert.ok(r.walkOut.z > 4.2, `walked back out (z=${r.walkOut.z})`);
    for (const w of [r.walkIn, r.walkOut]) {
      assert.ok(w.maxStep < 0.025, `feet move smoothly (max ${w.maxStep} m/frame)`);
      assert.equal(w.reversals, 0, 'slope never bounces');
    }
    console.log(`[PASS] Companionway in and out (max feet move ${(r.walkIn.maxStep * 1000).toFixed(1)} mm/frame)`);

    assert.ok(r.roam.maxStep < 0.025, `no height jump anywhere in the cabin (${r.roam.maxStep})`);
    assert.ok(r.roam.minX > -1.76 && r.roam.maxX < 1.76 && r.roam.minZ > -2.55 && r.roam.maxZ < 3.62,
      `walls hold the player ${JSON.stringify(r.roam)}`);
    assert.ok(r.wedgeJitter < 0.004, `no buzz beside the steps (${r.wedgeJitter})`);
    console.log('[PASS] Walls and step boards hold the player without jumps or jitter');

    r.treads.forEach((w, i) => {
      const top = DECK - (i + 1) * 0.35 / 3;
      assert.ok(w.y > top && w.y < top + 0.06, `wrench rests on tread ${i + 1} (y=${w.y}, tread ${top})`);
      assert.equal(w.fromDeck, 'wrench', `tread ${i + 1} reachable from the deck`);
      assert.equal(w.fromCabin, 'wrench', `tread ${i + 1} reachable from the cabin floor`);
    });
    assert.ok(r.tumble.z < 3.73 && r.tumble.y < 1.62, `tossed wrench tumbles inside ${JSON.stringify(r.tumble)}`);
    console.log('[PASS] Wrench rests on each tread, reachable from deck and cabin, and tumbles down');

    assert.equal(r.crateHeldAtStart, 2, 'crate grabbed two-handed');
    assert.equal(r.crateIn.held, 2, `crate still held inside ${JSON.stringify(r.crateIn)}`);
    assert.ok(r.crateIn.z < 2.5 && r.crateIn.feet < FLOOR + 1e-6, `crate carried in ${JSON.stringify(r.crateIn)}`);
    assert.ok(r.crateRest.y > 1.55 && r.crateRest.y < 1.68, `crate rests on the cabin floor ${JSON.stringify(r.crateRest)}`);
    console.log('[PASS] Crate carried in through the door and set on the cabin floor');

    assert.deepEqual(r.reach, { clear: 'wrench', glass: null, glassFromDeck: null, wall: null, board: null });
    console.log('[PASS] Walls, step boards and porthole glass block grabs');

    assert.deepEqual(r.escaped, []);
    console.log('[PASS] 50 hard throws stay inside the cabin');

    for (const s of r.spots) {
      assert.ok(s.dy > 0 && s.dy < 0.08 && s.moved < 0.3, `wrench rests: ${JSON.stringify(s)}`);
      assert.ok(s.stood < 0.02 && s.got === 'wrench', `wrench comes back: ${JSON.stringify(s)}`);
    }
    console.log(`[PASS] Wrench rests on and is reachable from ${r.spots.length} furniture spots`);
    for (const b of r.bucketUp.slice(0, 3)) assert.ok(b.up > 0.98, `bucket upright: ${JSON.stringify(b)}`);
    console.log(`[PASS] Bucket stands on counter, table and drawers (shelf top: ${JSON.stringify(r.bucketUp[3])})`);
    assert.deepEqual(r.through, { casing: null, bunk: null, counter: null });
    assert.equal(r.onBedding, true, 'mattress reads as bedding');
    assert.deepEqual(r.onTable, { touching: true, bedding: false });
    assert.ok(r.lap.every(Boolean), `walk round the table ${JSON.stringify(r.lap)}`);
    console.log('[PASS] Furniture blocks hands, the mattress is bedding, and the table can be circled');
    assert.ok(r.stool.stand.every((d) => d < 0.02), `stools stand ${JSON.stringify(r.stool)}`);
    assert.equal(r.stool.seen, 'aft stool');
    assert.equal(r.stool.hands, 1, 'one hand carries a stool');
    assert.ok(r.stool.lifted > 0.15, `stool lifts ${JSON.stringify(r.stool)}`);
    for (const l of r.list) {
      assert.ok(l.wrench.y > FLOOR + 0.75, `fiddles hold the wrench on the table ${JSON.stringify(l)}`);
      assert.ok(l.bucket.y > FLOOR + 1.0, `fiddles hold the bucket on the counter ${JSON.stringify(l)}`);
      assert.ok(l.stool > 0.5, `loose stool slides downhill ${JSON.stringify(l)}`);
    }
    console.log('[PASS] Stools stand, lift in one hand and slide at a 20 degree list; fiddles hold wrench and bucket');

    near(r.enc.openAft, 0.45, 0.03, 'half muffled by the open door');
    assert.ok(r.enc.openMid > r.enc.openAft + 0.05 && r.enc.openFore > r.enc.openMid + 0.05, `fades toward the bow ${JSON.stringify(r.enc)}`);
    near(r.enc.openFore, 0.7, 0.02, 'bow end with door open');
    near(r.enc.shutAft, 1, 0.01, 'shut, by the door');
    near(r.enc.shutFore, 1, 0.01, 'shut, bow end');
    assert.equal(r.enc.sideDeck, 0, 'side deck is outside');
    console.log('[PASS] Cabin muffling');

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL CABIN CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
