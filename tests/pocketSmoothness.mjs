/**
 * Automated Playwright regression suite verifying the unified critically-damped
 * pocket animation engine, live hip tracking, wrench orientation, velocity-seeded
 * physics handoff, interruptible abort settles, conflicting-input resolution,
 * commit lock-in, reducedMotion handling, and pocketing what is tipped over the lantern, against ./index.html.
 */
import assert from 'node:assert/strict';
import { launchBrowser, openGame } from './kit.js';

async function installHelpers(page) {
  await page.evaluate(() => {
    const { step } = window.game;
    /** Until whatever is on its way into or out of a pocket is there. */
    const settle = () => { for (let i = 0; i < 120 && [-1, 1].some((k) => window.game.t.getPocketAnims()[k]); i++) step(); };
    const resetSceneHold = (propName = 'wrench', mode = 'rotate', depth = null) => {
      const t = window.__littleTugTest;
      settle();
      const curHeld = t.getHeld();
      if (curHeld) t.releaseGrab(false, curHeld, true);
      const hands = t.getHands();
      for (const s of [-1, 1]) {
        if (hands[String(s)]) t.releaseGrab(false, hands[String(s)], true);
      }
      const pockets = t.getPockets();
      for (const s of [-1, 1]) {
        if (pockets[String(s)]) {
          t.setActiveHand(s);
          t.retrievePocket(s, 'desktop');
          settle();
          t.releaseGrab(false, t.getHeld(), true);
        }
      }
      t.player.x = 2.1;
      t.player.z = 9.45;
      t.player.yaw = 0.18;
      t.player.pitch = 0.0;
      t.setActiveHand(1);
      const prop = t.props.find((pr) => pr.name === propName);
      if (!prop) throw new Error(`missing prop ${propName}`);
      prop.pocketScale = 1;
      prop.pocketRestoreGuardUntil = 0;
      prop.group.scale.setScalar(1);
      prop.group.visible = true;
      const d = depth != null ? depth : t.reachLimits.depthMin;
      const pos = prop.body.translation();
      const pt = t.eyePos().clone().set(pos.x, pos.y, pos.z);
      const hold = t.grabProp({ prop, point: pt, distance: d }, 'desktop', 1);
      if (!hold) throw new Error(`failed to grab ${propName}`);
      hold.depth = d;
      hold.depthTarget = d;
      hold.handBlend = 1;
      hold.offsetLat = 0;
      hold.offsetVert = 0;
      hold.pocketGuardUntil = 0;
      hold.pocketDepthGuardUntil = 0;
      const target = t.handAim(hold);
      prop.body.setTranslation({ x: target.x, y: target.y, z: target.z }, true);
      prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      prop.group.position.copy(target);
      while (hold.clutchMode !== mode) t.cycleClutchMode(hold);
      step(40);
      const settledTarget = t.handAim(hold);
      if (!t.pocketReadyAtHip(hold)) {
        prop.body.setTranslation({ x: settledTarget.x, y: settledTarget.y, z: settledTarget.z }, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        prop.group.position.copy(settledTarget);
      }
      hold.pocketGuardUntil = 0;
      hold.pocketDepthGuardUntil = 0;
      hold.pocketClampSince = 0;
      return hold;
    };

    const assertCond = (cond, msg) => {
      if (!cond) throw new Error(msg);
    };

    window.__pocketTestHelpers = { resetSceneHold, assertCond, settle };
  });
}

async function run() {
  const browser = await launchBrowser();
  const errors = [], small = { viewport: { width: 960, height: 640 }, errors };

  try {
    const { page } = await openGame(browser, small);
    await installHelpers(page);

    const pass = (name) => console.log(`[PASS] ${name}`);

    // 1. Pocket-in reverse-cancel past hip: zero teleport, scale recovery, outward depth preserved
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      const prop = hold.prop;
      const dMin = t.reachLimits.depthMin;
      t.setHeldDepthTarget(dMin - 0.36, 'wheel', performance.now(), hold);
      h.assertCond(t.getPocketAnims()['1']?.phase === 'scrub', 'expected active scrub');
      step(12);
      const animMid = t.getPocketAnims()['1'];
      h.assertCond(animMid && animMid.shownP > 0.5, `expected shownP > 0.5, got ${animMid?.shownP}`);
      const posBefore = prop.group.position.clone();
      const scaleBefore = prop.group.scale.x;
      h.assertCond(scaleBefore < 0.99, `expected scale < 0.99 during mid-pocket, got ${scaleBefore}`);

      // Reverse past hip
      t.setHeldDepthTarget(dMin + 0.55, 'wheel', performance.now(), hold);
      h.assertCond(t.getPocketAnims()['1'] === null, 'reverse past hip must hand off immediately');
      h.assertCond(prop.body.isEnabled(), 'body must be enabled after reverse handoff');
      const bodyPos = prop.body.translation();
      const jumpDist = posBefore.distanceTo(prop.group.position);
      const bodyJump = Math.hypot(bodyPos.x - posBefore.x, bodyPos.y - posBefore.y, bodyPos.z - posBefore.z);
      h.assertCond(jumpDist < 0.01 && bodyJump < 0.01, `expected zero teleport, got mesh=${jumpDist}, body=${bodyJump}`);
      h.assertCond(Math.abs(prop.group.scale.x - scaleBefore) < 0.01, 'residual scale must be preserved on handoff');
      h.assertCond(hold.depthTarget > dMin + 0.1, `expected outward depth preserved, got ${hold.depthTarget}`);

      step(25);
      h.assertCond(prop.group.scale.x > scaleBefore && prop.group.scale.x >= 0.99,
        `expected residual scale recovery to ~1.0, got ${prop.group.scale.x}`);
    });
    pass('1. Pocket-in reverse-cancel (zero teleport, residual scale recovery, outward depth)');

    // 2. Scrub -> abort settle C1 velocity continuity & zero overshoot
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      const dMin = t.reachLimits.depthMin;
      t.setHeldDepthTarget(dMin - 0.44, 'wheel', performance.now(), hold);
      const samples = [];
      for (let i = 0; i < 2; i++) {
        step();
        samples.push(t.getPocketAnims()['1'].shownP);
      }
      const prevStep = samples[1] - samples[0];
      h.assertCond(prevStep > 0.01, `expected strong forward motion before abort, got ${prevStep}`);

      // Abort while moving fast into pocket (via switching hand)
      t.setActiveHand(-1);
      const afterAbort = t.getPocketAnims()['1'];
      h.assertCond(afterAbort && afterAbort.phase === 'settle' && afterAbort.outcome === 'abort',
        'expected abort settle after hand switch');
      const pAtAbort = afterAbort.shownP;

      step();
      const a1 = t.getPocketAnims()['1'];
      h.assertCond(a1, 'abort settle must not vanish in 1 frame');
      // Because shownVel > 0 on abort entry, it smoothly decelerates before turning back (no instant snap back)
      const firstStep = a1.shownP - pAtAbort;
      h.assertCond(firstStep > -0.02 && firstStep <= prevStep + 0.02,
        `expected C1 continuous turnaround, prevStep=${prevStep}, firstStep=${firstStep}`);

      let maxP = a1.shownP;
      let minP = a1.shownP;
      for (let i = 0; i < 40; i++) {
        step();
        const cur = t.getPocketAnims()['1'];
        if (!cur) break;
        if (cur.shownP > maxP) maxP = cur.shownP;
        if (cur.shownP < minP) minP = cur.shownP;
      }
      h.assertCond(minP >= 0 && maxP <= 1, `expected zero overshoot, minP=${minP}, maxP=${maxP}`);
      h.assertCond(t.getPocketAnims()['1'] === null, 'abort settle must finish cleanly');
      h.assertCond(t.getHands()['1'] === hold, 'wrench must remain held after abort');
    });
    pass('2. Scrub -> abort settle C1 velocity continuity & zero overshoot');

    // 3. Retrieval reverse-cancel past pocket glides back via abort settle (no 1-frame vanish)
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      const prop = hold.prop;
      t.pocketHeld(hold);
      h.settle();
      h.assertCond(t.getPockets()['1'] === 'wrench', 'wrench must be pocketed');

      step(42);
      const retHold = t.tryPocketRetrieve(-0.22, 'desktop', performance.now(), {});
      h.assertCond(retHold, 'retrieval scrub must start');
      step(6);
      h.assertCond(prop.group.visible && t.getPocketAnims()['1'].shownP < 0.85,
        'wrench must be visibly sliding out before reverse');

      // Reverse past pocket mouth
      t.setHeldDepthTarget(t.reachLimits.depthMin - 0.50, 'wheel', performance.now(), retHold);
      const anim = t.getPocketAnims()['1'];
      h.assertCond(anim && anim.phase === 'settle' && anim.outcome === 'abort',
        'retrieval reverse past pocket must enter abort settle');
      h.assertCond(prop.group.visible, 'wrench must remain visible during retrieval abort settle');

      for (let i = 0; i < 40; i++) {
        step();
        if (!t.getPocketAnims()['1']) break;
      }
      h.assertCond(t.getPocketAnims()['1'] === null, 'retrieval abort settle must finish');
      h.assertCond(t.getPockets()['1'] === 'wrench', 'wrench must return to pocket');
      h.assertCond(t.getHeld() === null && !prop.group.visible, 'hand must be empty and mesh hidden');
    });
    pass('3. Retrieval reverse-cancel glides back via abort settle (no 1-frame vanish)');

    // 4. Interruptible abort settles (4a re-scrub in, 4b push out, 4c re-pinch out, 4d clutch & drop)
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const dMin = t.reachLimits.depthMin;

      // 4a: Re-scrub IN catches pocket-in abort settle in-flight
      let hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.35, 'wheel', performance.now(), hold);
      step(5);
      const posBeforeCatch = hold.prop.group.position.clone();
      t.setActiveHand(-1); // starts abort settle on hand 1
      h.assertCond(t.getPocketAnims()['1']?.phase === 'settle', '4a: expected abort settle');
      t.setHeldDepthTarget(dMin - 0.20, 'wheel', performance.now(), hold);
      const caught = t.getPocketAnims()['1'];
      h.assertCond(caught && caught.phase === 'scrub' && caught.outcome === null, '4a: must catch back into scrub');
      h.assertCond(posBeforeCatch.distanceTo(hold.prop.group.position) < 0.02, '4a: catch must not jump');

      // 4b: Pushing OUT mid pocket-in abort hands off immediately and advances depthTarget
      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.35, 'wheel', performance.now(), hold);
      step(5);
      t.setActiveHand(-1);
      h.assertCond(t.getPocketAnims()['1']?.outcome === 'abort', '4b: expected abort settle');
      t.setHeldDepthTarget(dMin + 0.25, 'wheel', performance.now(), hold);
      h.assertCond(t.getPocketAnims()['1'] === null, '4b: push out must hand off immediately');
      h.assertCond(hold.prop.body.isEnabled(), '4b: body must be enabled');
      h.assertCond(hold.depthTarget > dMin + 0.1, `4b: depthTarget must advance, got ${hold.depthTarget}`);

      // 4c: Re-pinch OUT catches retrieval abort settle in-flight
      hold = h.resetSceneHold('wrench', 'rotate');
      t.pocketHeld(hold);
      h.settle();
      step(42);
      const retHold = t.tryPocketRetrieve(-0.22, 'desktop', performance.now(), {});
      step(6);
      t.setHeldDepthTarget(dMin - 0.45, 'wheel', performance.now(), retHold);
      h.assertCond(t.getPocketAnims()['1']?.phase === 'settle' && t.getPocketAnims()['1']?.outcome === 'abort',
        '4c: expected retrieval abort settle');
      t.setHeldDepthTarget(dMin + 0.18, 'wheel', performance.now(), retHold);
      const retCaught = t.getPocketAnims()['1'];
      h.assertCond(retCaught && retCaught.phase === 'scrub' && retCaught.outcome === null,
        '4c: re-pinch out must catch retrieval back into scrub');
      h.assertCond(retHold.prop.group.visible, '4c: mesh must stay visible');

      // 4d: beginClutch and releaseGrab mid pocket-in abort hand off immediately
      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.35, 'wheel', performance.now(), hold);
      step(5);
      t.setActiveHand(-1);
      t.setActiveHand(1);
      h.assertCond(t.getPocketAnims()['1']?.outcome === 'abort', '4d-1: expected abort settle');
      t.beginClutch(hold);
      h.assertCond(t.getPocketAnims()['1'] === null && hold.clutchEngaged, '4d-1: beginClutch must hand off and engage');
      t.endClutch(hold);

      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.35, 'wheel', performance.now(), hold);
      step(5);
      t.setActiveHand(-1);
      h.assertCond(t.getPocketAnims()['1']?.outcome === 'abort', '4d-2: expected abort settle');
      t.releaseGrab(false, hold, true);
      h.assertCond(t.getPocketAnims()['1'] === null && t.getHeld() === null && hold.prop.body.isEnabled(),
        '4d-2: releaseGrab must hand off and drop cleanly');
    });
    pass('4. Interruptible abort settles (re-scrub, push out, re-pinch, clutch & drop)');

    // 5. Live hip anchor tracks camera pitch & gripClutchQuat with zero finish snap
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      t.beginClutch(hold);
      t.applyClutchDrag(50, 30, 'desktop', hold);
      t.endClutch(hold);
      t.setHeldDepthTarget(t.reachLimits.depthMin - 0.25, 'wheel', performance.now(), hold);
      step(8);
      const beforePitchPos = hold.prop.group.position.clone();
      t.player.pitch += 0.35;
      step();
      const afterPitchPos = hold.prop.group.position.clone();
      h.assertCond(afterPitchPos.distanceTo(beforePitchPos) > 0.03,
        `expected hip anchor to track live pitch, delta=${afterPitchPos.distanceTo(beforePitchPos)}`);

      t.setActiveHand(-1);
      let lastPos = hold.prop.group.position.clone();
      let maxFinishJump = 0;
      for (let i = 0; i < 45; i++) {
        step();
        const moved = hold.prop.group.position.distanceTo(lastPos);
        if (!t.getPocketAnims()['1']) {
          maxFinishJump = moved;
          break;
        }
        lastPos = hold.prop.group.position.clone();
      }
      h.assertCond(t.getPocketAnims()['1'] === null, 'expected abort to complete');
      h.assertCond(maxFinishJump < 0.02, `expected tiny finish step, got ${maxFinishJump}`);
    });
    pass('5. Live hip anchor tracks camera pitch & clutch rotation with zero landing snap');

    // 6. Physics handoff continuity: gripBlend=1, walking velocity seeded, restore cap (not throw)
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;

      // 6a: gripBlend === 1 after retrieve commit
      let hold = h.resetSceneHold('wrench', 'rotate');
      t.pocketHeld(hold);
      h.settle();
      const retHold = t.retrievePocket(1, 'desktop');
      h.settle();
      h.assertCond(retHold.gripBlend === 1, `6a: expected gripBlend === 1 after retrieve, got ${retHold.gripBlend}`);

      // 6b: walking velocity seeds restored linvel
      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(t.reachLimits.depthMin - 0.30, 'wheel', performance.now(), hold);
      for (let i = 0; i < 6; i++) {
        t.player.x += 0.032; // ~2 m/s
        step();
      }
      t.setHeldDepthTarget(t.reachLimits.depthMin + 0.50, 'wheel', performance.now(), hold);
      const seededLv = hold.prop.body.linvel();
      h.assertCond(seededLv.x > 0.25, `6b: expected seeded walking linvel.x > 0.25, got ${seededLv.x}`);

      // 6c: post-restore depenetration velocity guard caps violent spike while held
      hold.prop.body.setLinvel({ x: 30, y: 0, z: 0 }, true);
      step();
      const cappedLv = hold.prop.body.linvel();
      const cappedSpeed = Math.hypot(cappedLv.x, cappedLv.y, cappedLv.z);
      h.assertCond(cappedSpeed <= 5.05, `6c: expected restore guard cap <= 5.05, got ${cappedSpeed}`);

      // 6d: throw immediately after restore is NOT capped by depenetration guard
      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(t.reachLimits.depthMin - 0.25, 'wheel', performance.now(), hold);
      t.setHeldDepthTarget(t.reachLimits.depthMin + 0.40, 'wheel', performance.now(), hold);
      const ok = t.throwHeld({ strength: 0.85 }, hold);
      h.assertCond(ok, '6d: throwHeld must succeed after restore');
      step();
      const thrownLv = hold.prop.body.linvel();
      const thrownSpeed = Math.hypot(thrownLv.x, thrownLv.y, thrownLv.z);
      h.assertCond(thrownSpeed > 5.2, `6d: throw must bypass restore guard (> 5.2), got ${thrownSpeed}`);
    });
    pass('6. Physics handoff continuity (gripBlend=1, velocity seed, restore guard vs throw)');

    // 7. Conflicting inputs (LMB release, active clutch end, Q/E hand switch, blur)
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const dMin = t.reachLimits.depthMin;

      // 7a: desktop LMB release mid pocket-in scrub drops cleanly
      let hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.30, 'wheel', performance.now(), hold);
      h.assertCond(t.getPocketAnims()['1']?.phase === 'scrub', '7a: expected active scrub');
      t.releaseGrab(false, hold, true);
      h.assertCond(t.getPocketAnims()['1'] === null && t.getHeld() === null && hold.prop.body.isEnabled(),
        '7a: releaseGrab mid-scrub must hand off and drop cleanly');

      // 7b: starting pocket-in ends active clutch
      hold = h.resetSceneHold('wrench', 'rotate');
      t.beginClutch(hold);
      h.assertCond(hold.clutchEngaged, '7b: clutch must be engaged');
      t.setHeldDepthTarget(dMin - 0.25, 'wheel', performance.now(), hold);
      h.assertCond(!hold.clutchEngaged, '7b: pocket-in start must end clutch');

      // 7c: Q/E (setActiveHand) mid-scrub aborts scrub while switching active hand
      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.25, 'wheel', performance.now(), hold);
      step(3);
      t.setActiveHand(-1);
      h.assertCond(t.getActiveHand() === -1, '7c: activeHand must switch to -1');
      h.assertCond(t.getPocketAnims()['1']?.phase === 'settle' && t.getPocketAnims()['1']?.outcome === 'abort',
        '7c: setActiveHand must abort active scrub');

      // 7d: window blur aborts active wheel scrub
      hold = h.resetSceneHold('wrench', 'rotate');
      t.setHeldDepthTarget(dMin - 0.25, 'wheel', performance.now(), hold);
      step(3);
      h.assertCond(t.getPocketAnims()['1']?.phase === 'scrub', '7d: expected active wheel scrub');
      window.dispatchEvent(new Event('blur'));
      h.assertCond(t.getPocketAnims()['1']?.phase === 'settle' && t.getPocketAnims()['1']?.outcome === 'abort',
        '7d: blur must abort active wheel scrub');
    });
    pass('7. Conflicting inputs (LMB release, clutch end, hand switch, window blur)');

    // 8. Wrench pocket orientation: local +Z aligned with +pocketRight() across [0, 1]
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      const prop = hold.prop;
      const dMin = t.reachLimits.depthMin;
      const rightX = Math.cos(t.player.yaw);
      const rightZ = -Math.sin(t.player.yaw);
      const probe = prop.group.position.clone();
      for (const frac of [0.1, 0.25, 0.45, 0.65, 0.85, 0.98]) {
        t.setHeldDepthTarget(dMin - frac * t.pocketLimits.overshoot, 'wheel', performance.now(), hold);
        step(14);
        probe.set(0, 0, 1).applyQuaternion(prop.group.quaternion);
        const dot = probe.x * rightX + probe.z * rightZ;
        h.assertCond(dot > 0.7, `expected wrench local +Z aligned with +pocketRight at frac=${frac}, got dot=${dot}`);
        // Reset target back via hold pocket overshoot before next sample isn't needed since frac increases monotonically
        const anim = t.getPocketAnims()['1'];
        if (!anim || anim.outcome === 'commit') break;
      }
    });
    pass('8. Wrench pocket orientation (no ~180° shaft twist)');

    // 9. Commit settle lock-in: reverse depth input cannot cancel retrieval commit
    await page.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      t.pocketHeld(hold);
      h.settle();
      const retHold = t.retrievePocket(1, 'desktop');
      const commitAnim = t.getPocketAnims()['1'];
      h.assertCond(commitAnim && commitAnim.phase === 'settle' && commitAnim.outcome === 'commit',
        'expected retrieval commit settle');
      const res = t.setHeldDepthTarget(t.reachLimits.depthMin - 0.50, 'wheel', performance.now(), retHold);
      h.assertCond(res === false, 'reverse input during commit settle must return false');
      const after = t.getPocketAnims()['1'];
      h.assertCond(after && after.phase === 'settle' && after.outcome === 'commit',
        'commit settle must remain locked');
    });
    pass('9. Commit settle lock-in (cannot interrupt sealed commit)');

    // 10. reducedMotion settles cleanly without errors
    const { page: rmPage } = await openGame(browser, { ...small, reducedMotion: 'reduce' });
    await installHelpers(rmPage);
    await rmPage.evaluate(() => {
      const h = window.__pocketTestHelpers, { t, step } = window.game;
      const hold = h.resetSceneHold('wrench', 'rotate');
      t.pocketHeld(hold);
      let pa = t.getPocketAnims()['1'];
      h.assertCond(pa && pa.dur === 60, `expected reducedMotion dur=60, got ${pa?.dur}`);
      h.settle();
      h.assertCond(t.getPockets()['1'] === 'wrench' && t.getPocketAnims()['1'] === null, 'rm pocket-in must finish');
      t.retrievePocket(1, 'desktop');
      h.settle();
      h.assertCond(t.getHeld()?.prop.name === 'wrench' && t.getPocketAnims()['1'] === null, 'rm retrieve must finish');
    });
    pass('10. reducedMotion settles cleanly with zero errors');

    // 11. The bottle while it pours and the lighter leaning in to the burner turn on their way to the pocket, and do not snap
    const { page: tipPage } = await openGame(browser, small);
    const turned = await tipPage.evaluate(() => {
      const { t, stand, step, hand, drop, lookAt, prop } = window.game, lamp = t.lantern, out = {};
      for (const name of ['oil bottle', 'lighter']) {
        const thing = prop(name);
        drop(); t.respawnProp(lamp.prop); lamp.lit = false; lamp.oil = name === 'lighter' ? 1 : 0;
        stand(0.1, 0.4, 1.5, -0.1); step(5); const hold = hand(thing, 0.6); step(80);
        const { x, y, z } = lamp.prop.body.translation();
        hold.depth = hold.depthTarget = lookAt({ x, y: y - 0.04, z }) - 0.2;
        for (let i = 0; i < 400 && thing.tip.amount < 0.9; i++) step();
        const o = out[name] = { tipped: thing.tip.amount, most: 0 };
        let was = thing.group.quaternion.clone();
        t.pocketHeld(hold);
        step(40, () => { o.most = Math.max(o.most, was.angleTo(thing.group.quaternion) * 180 / Math.PI); was = thing.group.quaternion.clone(); });
        o.pocketed = t.getPockets()['1'] === name;
        t.retrievePocket(1, 'desktop'); step(60);
      }
      return out;
    });
    for (const [name, o] of Object.entries(turned)) assert.ok(o.tipped >= 0.9 && o.most < 30 && o.pocketed, `${name} snaps upright: ${JSON.stringify(o)}`);
    pass('11. Pocketed while tipped over the lantern, bottle and lighter do not snap upright');
  } finally {
    await browser.close();
  }

  assert.deepEqual(errors, []);
  console.log('\nALL 11 POCKET SMOOTHNESS SCENARIOS PASSED!');
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message || err);
  process.exit(1);
});
