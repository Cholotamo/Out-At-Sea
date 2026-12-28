/**
 * PARKED with the NPC (docs/figure-design.md): not run while it is paused, and not kept passing. How it falls and gets up
 * is chaotic, so small changes elsewhere in the game flip some checks, and the first that fails hides those after it.
 * Taking the NPC up again starts here: let every group run and report, then see which failures are real.
 *
 * Automated Playwright suite for the figure: limp, it lies still and whole on a
 * calm or rolling deck, either hand holds any limb at the exact spot, one hand
 * drags it and two haul it up and over the rail, the torso stops
 * you but never traps you, limbs bend only the right way, it blocks the door,
 * goes down the steps, and comes back whole from overboard; on its feet, it balances, staggers,
 * gets up by itself and comes when tapped; against the built
 * ./index.html?test=1&figure=1; without figure=1 it must not be there at all.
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

    // In normal play it is not there: nothing drawn, simulated or taking taps.
    await page.goto(`http://127.0.0.1:${port}/index.html?test=1`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__littleTugTest && window.__littleTugTest.physicsReady(), null, { timeout: 15000 });
    const absent = await page.evaluate(() => {
      const t = window.__littleTugTest; t.startPlay(false);
      for (let i = 0; i < 60; i++) t.stepPhysics(1 / 60, t.player.x, t.player.z);
      return !t.figure && !t.props.some((p) => p.figure || p.whole);
    });
    assert.ok(absent, 'only aboard with ?figure=1');
    console.log('[PASS] Not aboard in normal play');
    await page.goto(`http://127.0.0.1:${port}/index.html?test=1&figure=1`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(
      () => window.__littleTugTest && window.__littleTugTest.physicsReady(),
      null,
      { timeout: 15000 }
    );
    await page.waitForTimeout(100);

    const r = await page.evaluate(async () => {
      const t = window.__littleTugTest, dt = 1 / 60, out = {}, l = t.player, F = t.figure;
      const L = (n) => F.byName[n], zero = { x: 0, y: 0, z: 0 };
      out.shadows = F.limbs.every((p) => p.group.children.length === 2);   // itself and its own shadow shape
      t.startPlay(false);
      t.setSeaCalm(true);
      const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(3).toLowerCase(), bubbles: true }));
      const vec = (p) => t.camera.position.clone().set(p.x, p.y, p.z);
      const quat = (q) => t.camera.quaternion.clone().set(q.x, q.y, q.z, q.w);
      const world = (b, a) => vec(a).applyQuaternion(quat(b.rotation())).add(b.translation());
      const gap = () => Math.max(...F.joints.map((j) => world(j.a.body, j.joint.anchor1()).distanceTo(world(j.b.body, j.joint.anchor2()))));
      const fastest = (f) => Math.max(...F.limbs.map((p) => { const v = p.body[f](); return Math.hypot(v.x, v.y, v.z); }));
      const pos = (n) => { const p = L(n).body.translation(); return { x: p.x, y: p.y, z: p.z }; };
      let worstGap = 0, firmGap = 0, worstSpin = 0;   // `firmGap` is on its feet
      const step = (n, each) => {
        for (let i = 0; i < n; i++) {
          t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, l.x, l.z); t.syncPropMeshes();
          worstGap = Math.max(worstGap, gap()); if (F.braced) firmGap = Math.max(firmGap, gap()); worstSpin = Math.max(worstSpin, fastest('angvel'));
          if (each) each(i);
        }
      };
      const at = (x, z, yaw, pitch) => { Object.assign(l, { x, z, yaw, pitch, vx: 0, vz: 0, knockVx: 0, knockVz: 0 }); t.updatePlayer(0); t.syncCameraAndShadow(); };
      const drop = () => { t.releaseGrab(false); t.releaseGrab(false); };
      const fresh = () => { drop(); t.respawnProp(L('pelvis')); step(150); };
      const grab = (n, side) => { const c = L(n).group.position.clone(); return t.grabProp({ prop: L(n), point: c, dist: Math.min(2, t.eyePos().distanceTo(c)) }, 'mouse', side); };
      const look = (from, to, n) => step(n, (i) => { l.pitch = from + (to - from) * (i + 1) / n; });
      // Bend of each hinge: forearms forward and shins back, never the other way.
      const wrongWay = () => Math.max(...F.joints.filter((j) => j.spec.hinge).map((j) => {
        const q = quat(j.a.body.rotation()).invert().multiply(quat(j.b.body.rotation()));
        let a = 2 * Math.atan2(q.x, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI;
        return Math.max(j.spec.hinge[0] - a, a - j.spec.hinge[1]);
      }));
      const shift = (dx, dy, dz, v = zero) => {   // the whole of it, as it lies
        for (const p of F.limbs) {
          const c = p.body.translation();
          p.body.setTranslation({ x: c.x + dx, y: c.y + dy, z: c.z + dz }, true);
          p.body.setLinvel(v, true); p.body.setAngvel(zero, true);
        }
      };

      // 1. At rest, calm and rolling.
      step(200);
      out.mass = F.limbs.reduce((m, p) => m + p.body.mass(), 0);
      out.rest = { v: fastest('linvel'), w: fastest('angvel'), y: pos('pelvis').y };
      t.setSeaCalm(false); step(200);
      const a0 = L('pelvis').audioMotion;
      const b0 = { x: a0.localX, z: a0.localZ };
      step(1200);
      out.sea = { slid: Math.hypot(a0.localX - b0.x, a0.localZ - b0.z), w: fastest('angvel') };
      t.setSeaCalm(true); step(60);

      // 2. One hand: a limb lifts, the rest does not; then dragged.
      fresh();
      at(0.35, 8.5, 0, -0.9);
      const f = pos('right forearm').y;
      out.took = !!grab('right forearm', 1);
      step(120);
      const h = t.getHeld();
      out.lift = { limb: pos('right forearm').y - f, hip: pos('pelvis').y - 1.68,
        gap: world(h.prop.body, h.local).distanceTo(t.computeHandTarget(h)), still: fastest('linvel') };
      look(-0.9, 0.4, 60); step(120);
      out.high = { held: !!t.getHeld(), hip: pos('pelvis').y - 1.68 };
      look(0.4, -0.3, 30);
      fresh(); at(0.35, 7.0, Math.PI, -0.9); grab('left forearm', 1); step(60); look(-0.9, -0.4, 20);
      const d0 = pos('pelvis'); key('keydown', 'KeyS'); step(110); key('keyup', 'KeyS');
      const d1 = pos('pelvis');
      out.drag = { held: !!t.getHeld(), moved: Math.hypot(d1.x - d0.x, d1.z - d0.z) };
      // Turning about with it.
      step(60, () => { l.yaw += 0.03; }); step(420);
      out.turned = { w: fastest('angvel') };

      // 3. Two hands under the arms: up, but not off its feet; then it falls in a heap.
      fresh();
      const c = pos('chest');
      at(c.x, Math.min(9.6, c.z + 0.75), 0, -1);
      out.both = [!!grab('left upper arm', -1), !!grab('right upper arm', 1)];
      step(60); look(-1, 0.6, 120); step(240);
      out.haul = { held: t.holdList().length, chest: pos('chest').y - 1.68,
        feet: Math.min(pos('left foot').y, pos('right foot').y) - 1.68, w: fastest('angvel') };
      out.noThird = t.freeHandSide(1);
      drop(); F.resting = true; step(240);   // or it would be getting up by now
      out.heap = { v: fastest('linvel'), wrong: wrongWay(), chest: pos('chest').y - 1.68 };

      // 4. Thrown, it is only shoved.
      fresh(); at(0.35, 8.5, 0, -0.6); grab('chest', 1); step(60);
      const s0 = pos('pelvis'); t.throwHeld({ strength: 1 }, t.getHeld()); step(180);
      const s1 = pos('pelvis'); out.shove = Math.hypot(s1.x - s0.x, s1.z - s0.z);

      // 5. Walking into the torso: stopped, but it gives way slowly.
      fresh(); const p0 = pos('chest');
      at(p0.x, p0.z + 0.75, 0, -0.3); key('keydown', 'KeyW'); step(60);
      out.stopped = p0.z + 0.75 - l.z; step(240); key('keyup', 'KeyW');
      out.shifted = p0.z - pos('chest').z;

      // 6. Aimed at from standing, it is picked by the limb you look at.
      fresh(); out.picks = {};
      for (const n of ['chest', 'head', 'left thigh', 'right foot']) {
        const q = pos(n); at(q.x, q.z + 0.8, 0, -Math.atan2(l.feetY + 1.65 - q.y, 0.8));
        t.camera.updateMatrixWorld(true); for (const p of F.limbs) p.group.updateMatrixWorld(true);   // drawing does this in play
        const k = t.pickProp(0, 0); out.picks[n] = k && k.prop.name;
      }

      // 7. Heaved up to hang over the rail with ordinary moves. Then dropped in the sea: afloat, and back on deck whole.
      fresh(); shift(1.6, 0.05, 0); step(60);
      const q = pos('chest'); at(q.x - 0.75, q.z, -Math.PI / 2, -1.05);
      grab('left upper arm', -1); grab('right upper arm', 1); step(40);
      look(-1.05, 0.55, 90); step(60); key('keydown', 'KeyW'); step(90); key('keyup', 'KeyW');
      t.holdList().forEach((x) => t.setHeldDepthTarget(1.05, 'wheel', performance.now(), x)); step(90);
      look(0.55, -0.45, 60); drop(); step(60);
      out.draped = pos('chest').y - 1.68;
      at(0, 9.8, 0, 0); step(300); out.hung = { up: F.braced || !!F.rise, hip: pos('pelvis').y - 1.68 };   // and stays so
      fresh(); shift(4.2 - pos('pelvis').x, 1, 0); step(30);
      let afloat = 0, low = 9; step(420, () => { if (L('pelvis').inWater) { afloat++; low = Math.min(low, pos('pelvis').y); } });
      step(200);
      out.over = { afloat, low, back: Math.hypot(pos('pelvis').x - 0.35, pos('pelvis').z - 7.75), y: pos('pelvis').y };

      // 8. Hard throws at everything: nothing passes through or comes apart.
      out.escaped = [];
      worstSpin = 0;
      at(1.4, 9.6, 0, 0);
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [0, -1, 0], [1, 0.2, -1], [-1, 0.2, 1]]) {
        const v = 9 / Math.hypot(...d);
        t.respawnProp(L('pelvis')); shift(0, 0.2, -0.6, { x: d[0] * v, y: d[1] * v, z: d[2] * v });
        step(90);
        for (const p of F.limbs) {
          const q = p.body.translation();
          if (Math.abs(q.x) < 3 && q.y < 1.66) out.escaped.push({ d, limb: p.name, ...q });
        }
      }

      // 9. In the cabin: lying against the steps and on the bunk side, then blocking the door.
      t.respawnProp(L('pelvis')); shift(0 - 0.35, 0.3, 1.2 - 7.75); step(500);
      out.cabin = { low: Math.min(...F.limbs.map((p) => p.body.translation().y)), v: fastest('linvel') };
      const door = t.constrained.find((x) => x.name === 'cabin door');
      const push = () => {   // swung open at 4 rad/s, unlatched
        const ax = t.camera.position.clone().set(0, door.joint.axis.y * 4, 0);
        const from = vec(door.body.translation()).sub(vec(door.joint.anchor)), v = ax.clone().cross(from);
        door.latchEngaged = false; door.latchGraceUntil = performance.now() + 5000;
        door.body.setAngvel({ x: 0, y: ax.y, z: 0 }, true); door.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
        step(90);
        const open = t.jointAngle(door);
        door.body.setTranslation(door.joint.anchor, true); door.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        door.body.setLinvel(zero, true); door.body.setAngvel(zero, true); door.latchEngaged = true;
        step(5);
        return open;
      };
      const dp = door.joint.anchor;
      t.respawnProp(L('pelvis')); shift(dp.x + 0.45 - 0.35, 0, dp.z + 0.35 - 7.75); at(1.4, 9.6, 0, 0); step(120);
      out.blocked = push();
      t.respawnProp(L('pelvis')); step(60); out.free = push();

      // 10. With no weight it swings slowly about its resting pose, bent and off every stop.
      // Kept awake, or it would freeze mid-swing; so check the middle of the swing.
      const awake = () => F.limbs.forEach((p) => p.body.wakeUp());
      const middle = F.joints.flatMap((j) => j.axes.map((x, i) => ({ j, x, i, sum: 0 })));
      fresh(); shift(0, 3, 0); F.limbs.forEach((p) => p.body.setGravityScale(0, true)); step(240, awake);
      step(600, () => {
        awake();
        middle.forEach((m) => {
          const q = t.camera.quaternion.clone().copy(m.j.a.body.rotation()).invert();
          q.multiply(t.camera.quaternion.clone().copy(m.j.b.body.rotation()));
          m.sum += (q.w < 0 ? -2 : 2) * Math.asin([q.x, q.y, q.z][m.i]) / 600;
        });
      });
      out.eased = middle.map((m) => ({ name: m.j.b.name, axis: m.i, off: Math.abs(m.sum - m.x.ease), room: Math.min(m.sum - m.x.lo, m.x.hi - m.sum) }))
        .sort((a, b) => b.off - a.off);
      out.room = Math.min(...out.eased.map((m) => m.room)); out.eased = out.eased[0];
      F.limbs.forEach((p) => p.body.setGravityScale(1, true));
      // 11. Hauled up and set on its feet, held different ways, it stands by itself.
      out.stood = [];
      const stand = (g, yaw) => {
        fresh(); const c = pos('chest');
        at(c.x + Math.sin(yaw) * 0.75, c.z + Math.cos(yaw) * 0.75, yaw, -1.05);
        grab(g[0], -1); grab(g[1], 1); step(30); look(-1.05, 0.3, 110); look(0.3, -0.3, 150); drop(); step(200);
        const hand = Math.max(pos('left forearm').y, pos('right forearm').y) - pos('chest').y;
        return { g: g.join(), yaw, braced: F.braced, hip: pos('pelvis').y - 1.68, head: pos('head').y - pos('chest').y, hand };
      };
      // About one haul in a hundred it loses its balance once let go, so one of them may be done again.
      out.rehauled = 0;
      for (const g of [['left upper arm', 'right upper arm'], ['left forearm', 'right forearm'], ['chest', 'right upper arm'], ['head', 'chest']])
        for (const yaw of [-0.4, 0.4, 3]) {
          let w = stand(g, yaw);
          if (!(w.braced && w.hip > 0.85 && w.head > 0.3 && w.hand < -0.2) && !out.rehauled++) w = stand(g, yaw);
          out.stood.push(w);
        }
      // Rolling sea: it sways but keeps its feet.
      at(1.4, 9.6, 0, 0); t.setSeaCalm(false); out.sway = { limp: 0, lean: 0 };
      step(1200, () => {
        const q = L('chest').body.rotation();
        out.sway.lean = Math.max(out.sway.lean, Math.acos(1 - 2 * (q.x * q.x + q.z * q.z)));
        if (!F.braced) out.sway.limp++;
      });
      t.setSeaCalm(true); step(300);
      // Hit from behind: a light thing bounces off, a heavy one takes its legs away.
      const hit = (name, v) => {
        const b = t.props.find((p) => p.name.includes(name)), c = pos('chest');
        b.body.setTranslation({ x: c.x, y: c.y, z: c.z + 0.8 }, true); b.body.setLinvel({ x: 0, y: 0.4, z: -v }, true);
        step(90); const r = { braced: F.braced }; step(150); r.hip = pos('pelvis').y - 1.68; t.respawnProp(b); return r;
      };
      out.mug = hit('mug', 5);
      // Left alone it stands still. Shoved from any side it steps to catch itself; far too hard, it goes down.
      let steps0 = F.steps; step(600); out.quiet = F.steps - steps0;
      const shove = (push, angle) => {   // N·s on the torso over 0.2 s
        if (!F.braced) { stand(['left upper arm', 'right upper arm'], 0.4); step(300); }
        at(1.4, 9.6, 0, 0); const b0 = pos('pelvis'), n = F.steps, was = F.braced;
        for (let i = 0; i < 12; i++) {
          for (const k of ['pelvis', 'chest']) L(k).body.applyImpulse({ x: Math.sin(angle) * push / 24, y: 0, z: Math.cos(angle) * push / 24 }, true);
          step(1);
        }
        let arms = 0, fell = 0;
        step(240, () => {
          if (F.fall) fell++;
          if (F.braced) arms = Math.max(arms, ...['left forearm', 'right forearm'].map((n) => Math.hypot(pos(n).x - pos('chest').x, pos(n).z - pos('chest').z)));
        });
        const up = F.braced; if (up) step(200);   // the last steps
        return { push, angle, arms, fell, was, up: up && F.braced, steps: F.steps - n, moved: Math.hypot(pos('pelvis').x - b0.x, pos('pelvis').z - b0.z), v: fastest('linvel') };
      };
      // Just hauled up, about one shove in fifteen fells it (v0.12.0 too), so each way gets two goes.
      out.shoves = [Math.PI, 0, Math.PI / 2, -Math.PI / 2].map((a) => {
        const s = shove(50, a);
        return s.up ? s : shove(50, a);
      });
      out.floored = shove(130, Math.PI);

      // Thrown at, no harder than the game can throw: what is hit gives, it looks round, holds where it hurts, steps back or goes down.
      const thrown = (name, v, part, yaw, keep) => {
        t.respawnProp(L('pelvis')); step(60);
        const turn = t.camera.quaternion.clone().setFromAxisAngle({ x: 0, y: 1, z: 0 }, yaw), b = t.props.find((p) => p.name.includes(name));
        for (const p of F.limbs) {
          const r = p.limb.rest.clone().applyQuaternion(turn);
          p.body.setTranslation({ x: r.x, y: r.y + 1.68, z: r.z + 7.8 }, true); p.body.setRotation(turn.clone().multiply(p.limb.stand), true);
          p.body.setLinvel(zero, true); p.body.setAngvel(zero, true);
        }
        F.daze = 0; F.resting = false; at(1.8, 10.3, 0, 0); step(120);
        const c = pos(part), was = F.braced, off = (n) => vec(pos(n)).sub(vec(pos('pelvis'))), head0 = off('head');
        const from = vec(b.body.translation());
        for (const piece of (b.pieces || []).map((q) => q.body || q)) {   // a pillow is several, thrown as they lie
          const q = vec(piece.translation()).sub(from).add(c); q.z += 0.8;
          piece.setTranslation(q, true); piece.setLinvel({ x: 0, y: 0.3, z: -v }, true);
        }
        if (!b.pieces) { b.body.setTranslation({ x: c.x, y: c.y + 0.02, z: c.z + 0.7 }, true); b.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); } b.body.setLinvel({ x: 0, y: 0.3, z: -v }, true); b.body.setAngvel(zero, true);
        const r = { name, v, part, was, head: 0, ahead: 0, look: 0, limp: 0, holds: 0, near: 9, steps: -F.steps, sore: '' };
        step(150, () => {
          touching(r);
          const now = off('head').sub(head0);
          if (F.braced) {
            r.head = Math.max(r.head, now.length()); r.ahead = Math.max(r.ahead, now.z);   // towards the thrower
            r.look = Math.max(r.look, Math.abs(F.motion.look));
          } else r.limp++;
        });
        r.steps += F.steps; r.up = F.braced; if (!keep) t.respawnProp(b); return r;
      };
      // How near its palms come to the sore spot they are meant for, and how many are on one.
      const frame = (p) => { const r = p.body.rotation(); return t.camera.quaternion.clone().set(r.x, r.y, r.z, r.w).multiply(p.limb.stand.clone().invert()); };
      const touching = (r) => {
        const on = F.pain.hands.filter((hand, i) => {
          if (!hand.want || hand.w < 0.95) return false;
          const arm = L(i ? 'left forearm' : 'right forearm'), limb = hand.want.limb;
          const palm = vec({ x: 0, y: -0.16, z: 0 }).applyQuaternion(frame(arm)).add(arm.body.translation());
          const far = palm.distanceTo(hand.want.at.clone().applyQuaternion(frame(limb)).add(limb.body.translation()));
          r.near = Math.min(r.near, far); return far < 0.15;
        });
        r.holds = Math.max(r.holds, on.length); if (F.pain.sores[0] && !r.sore) r.sore = F.pain.sores[0].where;
      };
      out.thrown = { mug: thrown('mug', 8, 'head', Math.PI), head: thrown('bucket', 9.7, 'head', Math.PI), belly: thrown('bucket', 9.7, 'pelvis', Math.PI),
        wrench: thrown('wrench', 10, 'head', Math.PI), shin: thrown('bucket', 9.7, 'left shin', Math.PI), pillow: thrown('pillow', 7.9, 'head', Math.PI) };
      // Hit all over, each hand moves from spot to spot by letting go first. The back of a shoulder it reaches over the top.
      const calm = out.calm = { sores: 0, jumps: 0, moves: 0, behind: 0 }, held = [null, null], sure = [0, 0];
      const follow = () => F.pain.hands.forEach((hand, i) => {
        calm.sores = Math.max(calm.sores, F.pain.sores.length);
        if (hand.sore && hand.sore !== held[i]) { if (held[i]) calm.moves++; if (sure[i] > 0.1) calm.jumps++; held[i] = hand.sore; }
        sure[i] = hand.w;
      });
      thrown('bucket', 8, 'head', Math.PI);
      for (const part of ['pelvis', 'right upper arm', 'left thigh']) {
        const b = t.props.find((p) => p.name.includes('bucket')), c = pos(part);
        b.body.setTranslation({ x: c.x, y: c.y + 0.05, z: c.z + 0.7 }, true); b.body.setLinvel({ x: 0, y: 0.3, z: -8 }, true); step(60, follow);
        t.respawnProp(b);
      }
      step(900, follow);
      out.shoulder = thrown('wrench', 9, 'right upper arm', 0, true);
      step(60, () => {
        const chest = L('chest'), q = chest.body.rotation(), hand = vec(pos('left forearm')).sub(vec(pos('chest')));
        hand.applyQuaternion(t.camera.quaternion.clone().set(q.x, q.y, q.z, q.w).multiply(chest.limb.stand.clone().invert()).invert());
        calm.behind = Math.max(calm.behind, hand.z);
      });
      t.respawnProp(t.props.find((p) => p.name.includes('wrench')));
      // The floor hurts too: dropped on its head from the height of the roof it is out cold, and gets up holding its head.
      t.respawnProp(L('pelvis')); step(200); out.landed = { rest: F.pain.sores.length, cold: 0, up: false };
      const upside = t.camera.quaternion.clone().setFromAxisAngle({ x: 1, y: 0, z: 0 }, Math.PI);
      for (const p of F.limbs) {
        const r = p.limb.rest.clone().applyQuaternion(upside);
        p.body.setTranslation({ x: r.x, y: r.y + 6.4, z: r.z + 7.8 }, true); p.body.setRotation(upside.clone().multiply(p.limb.stand), true);
        p.body.setLinvel({ x: 0, y: -1, z: 0 }, true); p.body.setAngvel(zero, true);
      }
      F.daze = 0; F.resting = false;
      step(1200, () => { out.landed.cold = Math.max(out.landed.cold, F.pain.cold); out.landed.up = out.landed.up || F.braced; });
      out.landed.sore = F.pain.sores.length ? F.pain.sores[0].where : '';
      // Knocked down holding its head, a wrench on the belly gets a hand too; then it gets up.
      out.floor = thrown('crate', 5.6, 'head', Math.PI); step(10);
      const tool = t.props.find((p) => p.name.includes('wrench')), over = pos('pelvis');
      tool.body.setTranslation({ x: over.x, y: over.y + 0.4, z: over.z }, true); tool.body.setLinvel({ x: 0, y: -5, z: 0 }, true); tool.body.setAngvel(zero, true);
      out.nursed = { sores: [], hands: 0, up: -1 };
      step(60, () => {
        if (F.pain.sores.length > out.nursed.sores.length) out.nursed.sores = F.pain.sores.map((s) => s.where);
        const [a, b] = F.pain.hands; if (a.want && b.want && a.want !== b.want && Math.min(a.w, b.w) > 0.95) out.nursed.hands = 2;
      });
      t.respawnProp(tool); 
      // It holds what still aches while getting up and walking, until that has worn off.
      const holding = () => F.pain.hands.some((hand) => hand.want && hand.w > 0.95), N = out.nursed;
      let rose = 0, rising = 0, went = 0, walking = 0;
      step(900, (i) => { if (F.braced && N.up < 0) N.up = i; if (F.rise) { rose++; rising += holding(); } });
      N.rising = rising / rose; N.aches = Math.max(0, ...F.pain.sores.map((s) => s.ache));
      at(0, pos('pelvis').z > 7.2 ? 4.4 : 10.3, 0, 0); t.orderFigure(F, true);
      step(300, () => { if (F.pace > 0.3) { went++; walking += holding(); } });
      N.walking = walking / went; t.orderFigure(F, false);
      F.pain.sores.forEach((s) => { s.ache = Math.min(s.ache, 7.2); }); step(240); N.after = F.pain.sores.length;
      stand(['left upper arm', 'right upper arm'], 0.4);

      // Getting up by itself: after a fall, but not from where it started, nor when hung over the rail.
      const until = (done, most) => { let i = 0; while (i < most && !done()) { step(1); i++; } return i / 60; };
      out.gotUp = [];
      for (const [push, angle] of [[130, 0], [130, Math.PI], [140, Math.PI / 2]]) {
        shove(push, angle); at(-1.4, 10, 0, 0); const fell = !F.braced;
        out.gotUp.push({ fell, took: until(() => F.braced, 1200), hip: 0 });
        step(60); out.gotUp.at(-1).hip = pos('pelvis').y - 1.68;
      }
      // However it lies it picks the recording that fits, and once up it stands without staggering. By the stern too.
      const lay = (pitch, roll, z, x = 0, y = 1.9, most = 900, yaw = 0) => {
        fresh(); F.resting = false; at(-1.4, 5, 0, 0);
        const one = t.camera.quaternion.clone().identity(), v = t.camera.position.clone();
        const turn = one.clone().setFromAxisAngle(v.clone().set(pitch ? 1 : 0, 0, roll ? 1 : 0), pitch || roll).premultiply(one.clone().setFromAxisAngle(v.clone().set(0, 1, 0), yaw));
        for (const b of F.limbs) {   // its rest pose, straight and tipped over
          b.body.setRotation(turn.clone().multiply(b.limb.stand), true);
          const at = b.limb.rest.clone().sub(L('pelvis').limb.rest).applyQuaternion(turn);
          b.body.setTranslation({ x: x + at.x, y: y + at.y, z: z + at.z }, true);
          b.body.setLinvel({ x: 0, y: 0, z: 0 }, true); b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
        let how = '', wriggled = 0, wet = false;
        const took = until(() => { if (F.rise) how = F.rise.name; if (F.wriggle) wriggled++; wet ||= L('pelvis').inWater; return F.braced; }, most);
        let stagger = 0; for (let i = 0; i < 120; i++) { step(1); stagger = Math.max(stagger, F.stagger); }
        return { how, took, stagger, up: F.braced, wriggled, wet };
      };
      out.lying = { back: lay(Math.PI / 2, 0, 8), front: lay(-Math.PI / 2, 0, 8), side: lay(0, Math.PI / 2, 8), stern: lay(Math.PI / 2, 0, 9.6) };
      // Where it cannot get up it wriggles somewhere better, but never off the cabin roof or into the sea.
      out.loose = { windlass: lay(Math.PI / 2, 0, -5.3, 0, 3.5, 1500), hatch: lay(Math.PI / 2, 0, -7.4, 0, 2.9, 1500) };
      out.roof = lay(0, Math.PI / 2, 2.2, 0, 4.2, 900); out.roof.y = pos('pelvis').y;
      out.rail = lay(Math.PI / 2, 0, 6.5, 3.56, 2.85, 1500, -1.87);
      out.outboard = lay(Math.PI / 2, 0, 6.5, 3.6, 2.85, 900, 1.87);
      fresh(); at(-1.4, 10, 0, 0); step(400); out.stayed = !F.rise && !F.braced;
      // Hit by a crate while getting up, it goes down again.
      fresh(); F.resting = false; at(-1.4, 10, 0, 0); until(() => F.rise && F.rise.t > 0.9, 600);
      out.knocked = hit('crate', 6); until(() => F.braced, 1200); out.again = F.braced;

      // A lone tap: it gets up, walks over and stops at arm's length. Again: it stays.
      const tapAt = (n, type = 'touch') => {
        const q = pos(n); t.syncCameraAndShadow(); t.camera.updateMatrixWorld(true); for (const p of F.limbs) p.group.updateMatrixWorld(true);
        const s = vec(q).project(t.camera), el = document.elementFromPoint(640, 200);
        const o = { bubbles: true, pointerId: 7, pointerType: type, button: 0, clientX: (s.x + 1) * innerWidth / 2, clientY: (1 - s.y) * innerHeight / 2 };
        el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o));
      };
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const dist = () => Math.hypot(pos('pelvis').x - l.x, pos('pelvis').z - l.z);
      fresh(); at(-0.9, 10.2, 0, 0); l.yaw = Math.atan2(-(pos('pelvis').x - l.x), -(pos('pelvis').z - l.z)); l.pitch = -0.45;
      const from = dist(); tapAt('pelvis'); const early = F.order; await wait(700);
      const told = F.order; until(() => F.arrived, 1200); step(90);
      const nose = vec(zero).set(0, 0, -1).applyQuaternion(quat(L('pelvis').body.rotation())), p = pos('pelvis');
      out.came = { early, told, from, arrived: F.arrived, up: F.braced, dist: dist(),
        facing: (nose.x * (l.x - p.x) + nose.z * (l.z - p.z)) / dist(), held: t.holdList().length };
      l.pitch = -0.2; tapAt('chest'); await wait(700); out.told2 = F.order;
      at(1.2, 6.9, 0, 0); const w0 = pos('pelvis'); step(240); out.waited = Math.hypot(pos('pelvis').x - w0.x, pos('pelvis').z - w0.z);
      // Twice is still a grab, and a full hand gives no orders.
      at(p.x, p.z + 1.1, 0, -0.2); tapAt('chest'); tapAt('chest'); await wait(700);
      out.twice = { order: F.order, held: t.holdList().length };
      tapAt('chest'); await wait(700); out.full = F.order; drop();
      // Walking as recorded: no stumbling, no foot sliding while it bears weight, a real stride, arms against legs.
      // About one walk in twelve has a foot skid once (docs/figure-design.md), so a second try is allowed.
      for (let tries = 0; tries < 2 && !(tries && out.gait.slide < 0.1); tries++) {
      stand(['left upper arm', 'right upper arm'], 0.4); at(-0.2, 10.6, 0, 0); until(() => F.braced, 1200); step(120);
      const g = out.gait = { stagger: 0, slide: 0, stride: 0, swing: 0, steps: 0 }; let bears = 0;
      t.orderFigure(F, true);
      step(240, () => {
        g.stagger = Math.max(g.stagger, F.stagger);
        if (F.motion.walk < 0.9 || F.arrived) return;
        const f = vec(zero).set(0, 0, -1).applyQuaternion(F.motion.facing), ahead = (a, b) => (pos(a).x - pos(b).x) * f.x + (pos(a).z - pos(b).z) * f.z;
        const legs = ahead('left foot', 'right foot');
        g.stride = Math.max(g.stride, Math.abs(legs)); g.swing += legs * ahead('left forearm', 'right forearm');
        ['right foot', 'left foot'].forEach((n, i) => {
          if (F.motion.swing[i] > 0.1 || F.motion.swing[1 - i] < 0.5) return;
          const v = L(n).body.linvel(); g.slide += Math.hypot(v.x, v.z); bears++;
        });
      });
      g.slide /= bears; g.arrived = F.arrived; const n0 = F.steps; step(200); g.steps = F.steps - n0; t.orderFigure(F, false);
      }
      // Something in the way: it stops and waits rather than walk into it.
      stand(['left upper arm', 'right upper arm'], 0.4); at(0, 2, 0, 0); t.orderFigure(F, true); step(900);
      out.wall = { up: F.braced, blocked: F.blocked, stagger: F.stagger }; t.orderFigure(F, false);
      t.setSeaCalm(false); fresh(); at(-1.2, 10, 0, 0); t.orderFigure(F, true); const took = until(() => F.arrived, 1500);
      out.atSea = { took, up: F.braced, dist: dist() }; t.setSeaCalm(true);
      // Now and then it catches itself, so it gets three throws.
      for (let i = 0; i < 3 && !(out.crate && !out.crate.braced); i++) {
        stand(['left upper arm', 'right upper arm'], 0.4); at(1.4, 9.6, 0, 0); step(60);
        out.crate = hit('crate', 10);   // harder than a hand can: like one swept across the deck
      }
      // Pulled off its feet it goes limp; put down again it stands.
      stand(['left upper arm', 'right upper arm'], 0.4);
      F.limbs.forEach((p) => { const c = p.body.translation(); p.body.setTranslation({ x: c.x, y: c.y + 3, z: c.z }, true); p.body.setLinvel(zero, true); });
      step(30); out.lifted = F.braced;

      t.respawnProp(L('pelvis')); step(120); out.endGap = gap(); out.worstGap = worstGap; out.firmGap = firmGap; out.worstSpin = worstSpin;
      // 10. What a step costs with it lying there and with it in hand.
      fresh(); at(0.35, 8.5, 0, -0.9); grab('chest', 1);
      const t0 = performance.now(); for (let i = 0; i < 300; i++) { t.updatePlayer(dt); t.updateHandDepth(dt); t.stepPhysics(dt, l.x, l.z); t.syncPropMeshes(); }
      out.ms = (performance.now() - t0) / 300;
      return out;
    });
    console.log(JSON.stringify(r));

    assert.ok(Math.abs(r.mass - 45) < 0.1, `weighs 45 kg ${r.mass}`);
    assert.ok(r.rest.v < 0.02 && r.sea.w < 2.5 && r.sea.slid < 0.6, JSON.stringify([r.rest, r.sea]));
    assert.ok(r.shadows, 'each limb casts its own shadow');
    console.log('[PASS] Lies still, calm or rolling');
    assert.ok(r.took && r.lift.limb > 0.35 && r.lift.hip < 0.35 && r.lift.gap < 0.35, JSON.stringify(r.lift));
    assert.ok(r.high.held && r.high.hip < 0.45, `one hand cannot lift it ${JSON.stringify(r.high)}`);
    assert.ok(r.drag.held && r.drag.moved > 0.4, JSON.stringify(r.drag));
    assert.ok(r.turned.w < 3, JSON.stringify(r.turned));
    console.log('[PASS] One hand lifts a limb and drags the rest');
    assert.deepEqual(r.both, [true, true]);
    assert.ok(r.haul.held === 2 && r.haul.chest > 0.9 && r.haul.w < 4, JSON.stringify(r.haul));
    assert.ok(r.heap.v < 0.1 && r.heap.wrong < 0.12 && r.heap.chest < 0.6, JSON.stringify(r.heap));
    console.log('[PASS] Two hands haul it up on its feet, and it falls in a heap');
    assert.ok(r.shove < 1.5, `a throw is a shove ${r.shove}`);
    assert.ok(r.stopped < 0.8 && r.shifted > 0.15 && r.shifted < 2, JSON.stringify([r.stopped, r.shifted]));
    console.log('[PASS] The torso stops you but gives way');
    for (const n in r.picks) assert.equal(r.picks[n], 'figure ' + n);
    assert.ok(r.draped > 0.9, `hangs over the rail ${r.draped}`);
    console.log('[PASS] Picked by the limb you look at, and hung over the rail');
    assert.ok(r.over.afloat > 120 && r.over.low > -1.2 && r.over.back < 0.5, JSON.stringify(r.over));
    console.log('[PASS] Floats, then comes back whole');
    assert.deepEqual(r.escaped, []);
    // Limp and hauled by both arms a shoulder gives for a single step: 8.8 cm at worst in 240 hauls, 10 in this suite.
    assert.ok(r.worstGap < 0.12 && r.firmGap < 0.03 && r.endGap < 0.003, `joints hold ${r.worstGap} ${r.firmGap} ${r.endGap}`);
    console.log('[PASS] Hard throws stay on deck and in one piece');
    assert.ok(r.cabin.low > 1.3 && r.cabin.v < 0.1, JSON.stringify(r.cabin));
    assert.ok(r.free > 0.45 && r.blocked < r.free * 0.4, `blocks the door ${r.blocked} ${r.free}`);
    console.log('[PASS] Lies in the cabin and blocks the door');
    assert.ok(r.eased.off < 0.35 && r.room > 0.1, `eases into its resting pose ${JSON.stringify([r.eased, r.room])}`);
    console.log('[PASS] Weightless, it eases into a slightly bent pose');
    for (const w of r.stood) assert.ok(w.braced && w.hip > 0.85 && w.head > 0.3 && w.hand < -0.2, `stands ${JSON.stringify(w)}`);
    console.log('[PASS] Set on its feet however it is held, it stands with arms down and head up');
    assert.ok(r.sway.limp === 0 && r.sway.lean > 0.03 && r.sway.lean < 0.45, JSON.stringify(r.sway));
    console.log('[PASS] Keeps its balance in a rolling sea');
    // By the time it looks at the hips it may be on its way up again.
    assert.ok(r.mug.braced && !r.crate.braced && r.crate.hip < 0.8, JSON.stringify([r.mug, r.crate]));
    assert.equal(r.lifted, false);
    assert.ok(r.quiet <= 1, `stands still ${r.quiet}`);
    for (const s of r.shoves) assert.ok(s.was && s.up && s.moved < 1.2 && s.v < 0.8, JSON.stringify(s));
    assert.ok(r.shoves.reduce((n, s) => n + s.steps, 0) >= 4, JSON.stringify(r.shoves));
    assert.ok(r.floored.was && !r.floored.up, JSON.stringify(r.floored));
    const { mug, head, belly, wrench, shin, pillow } = r.thrown;
    for (const k in r.thrown) assert.ok(r.thrown[k].was, k);
    assert.ok(mug.up && !mug.limp && !mug.steps && mug.holds && mug.sore === 'head', `flinches at a mug and touches its head ${JSON.stringify(mug)}`);
    assert.ok(!pillow.sore && pillow.up, `a pillow does not hurt ${JSON.stringify(pillow)}`);
    assert.ok(head.head > 0.15 && head.steps > 0 && head.holds && belly.up && belly.ahead > 0.12 && belly.steps > 0 && belly.holds,
      `reels or folds, steps back and holds it ${JSON.stringify([head, belly])}`);
    // Staggering it keeps one hand for its balance.
    assert.ok(Math.max(head.holds, belly.holds, wrench.holds) === 2, 'both hands to something bad');
    assert.ok(wrench.steps > 0 && wrench.holds && wrench.sore === 'head', `a wrench on the head hurts a lot ${JSON.stringify(wrench)}`);
    assert.ok(shin.limp > 60 && shin.holds > 0 && shin.sore === 'leg', `goes down holding its shin ${JSON.stringify(shin)}`);
    assert.ok(r.floor.limp > 60 && r.floor.sore === 'head', `a crate on the head fells it ${JSON.stringify(r.floor)}`);
    assert.ok(r.nursed.sores.length >= 2 && r.nursed.hands === 2 && r.nursed.up > 0, `a hand for each sore spot, then up ${JSON.stringify(r.nursed)}`);
    assert.ok(r.nursed.aches > 15 && r.nursed.rising > 0.5 && r.nursed.walking > 0.5 && !r.nursed.after, `holds what aches getting up and walking ${JSON.stringify(r.nursed)}`);
    assert.ok(r.calm.sores >= 3 && !r.calm.jumps && r.calm.moves < 12, `its hands do not flit from spot to spot ${JSON.stringify(r.calm)}`);
    assert.ok(r.shoulder.sore === 'arm' && r.calm.behind < 0.1, `no arm behind its back ${JSON.stringify([r.shoulder, r.calm])}`);
    assert.ok(!r.landed.rest && r.landed.cold > 0 && r.landed.up && r.landed.sore === 'head', `landing on its head hurts, lying down does not ${JSON.stringify(r.landed)}`);
    assert.ok(Math.max(...r.shoves.map((s) => s.arms)) > 0.45, `staggers with its arms out ${JSON.stringify(r.shoves)}`);
    assert.ok(r.floored.fell > 12 && r.floored.fell < 80, `reaches for the deck before it goes limp ${JSON.stringify(r.floored)}`);
    console.log('[PASS] Hit, that part gives, it holds where it hurts and looks round; hit hard, it steps back or goes down nursing it');
    console.log('[PASS] Shoved, it steps to catch itself; shoved far too hard, it goes down');
    for (const g of r.gotUp) assert.ok(g.fell && g.took < 12 && g.hip > 0.85, `gets up ${JSON.stringify(r.gotUp)}`);
    assert.ok(r.stayed && !r.hung.up && r.hung.hip > 0.9, JSON.stringify([r.stayed, r.hung]));
    assert.ok(!r.knocked.braced && r.again, JSON.stringify([r.knocked, r.again]));
    for (const [k, l] of Object.entries(r.lying)) assert.ok(l.up && l.took < 7 && l.stagger < 2, `gets up from its ${k} ${JSON.stringify(l)}`);
    assert.deepEqual([r.lying.back.how, r.lying.front.how], ['back', 'front'], 'the recording that fits how it lies');
    // On its feet in time; by the hatch it may still trip over the edge and get up again (docs/figure-design.md).
    for (const [k, l] of Object.entries(r.loose)) assert.ok(l.took < 24.9 && l.wriggled && !l.wet, `wriggles off the ${k} ${JSON.stringify(l)}`);
    assert.ok(!r.roof.wriggled && r.roof.y > 3.5, `stays on the roof ${JSON.stringify(r.roof)}`);
    assert.ok(r.rail.up && r.rail.wriggled && !r.rail.wet, `in from the rail ${JSON.stringify(r.rail)}`);
    assert.ok(!r.outboard.wriggled && !r.outboard.wet, `mostly outboard, it keeps still ${JSON.stringify(r.outboard)}`);
    console.log('[PASS] Wriggles off the windlass, the hatch and the rail to where it can get up, never off the roof');
    console.log('[PASS] Gets up by itself, unless hung over the rail; knocked on the way, it tries again');
    assert.ok(!r.came.early && r.came.told && r.came.from > 1.6 && r.came.arrived && r.came.up, JSON.stringify(r.came));
    assert.ok(r.came.dist > 0.7 && r.came.dist < 1.2 && r.came.facing > 0.95 && r.came.held === 0, JSON.stringify(r.came));
    assert.ok(!r.told2 && r.waited < 0.25, JSON.stringify([r.told2, r.waited]));
    assert.ok(r.atSea.up && r.atSea.took < 20 && r.atSea.dist < 1.2, JSON.stringify(r.atSea));
    console.log('[PASS] Tapped, it comes and stops at arm\'s length; tapped again, it stays');
    assert.deepEqual([r.twice, r.full], [{ order: false, held: 1 }, false]);
    assert.ok(r.gait.arrived && r.gait.stagger === 0 && r.gait.slide < 0.1 && r.gait.stride > 0.4 && r.gait.swing < 0 && r.gait.steps <= 2, JSON.stringify(r.gait));
    console.log('[PASS] Walks as recorded: planted feet, a real stride, arms against legs, a clean stop');
    assert.ok(r.wall.up && r.wall.blocked && r.wall.stagger === 0, JSON.stringify(r.wall));
    console.log('[PASS] A double tap still grabs, a full hand gives no orders, and walls stop it');
    console.log('[PASS] Shrugs off a mug; a hard-thrown crate or losing the floor makes it limp');
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('\nALL FIGURE CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
