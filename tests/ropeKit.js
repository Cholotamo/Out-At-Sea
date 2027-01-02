/**
 * For haul.mjs, payout.mjs and ropes.mjs (`window.haulWhich`: the name of another rope). In the page, `setUp` makes `window.haul`: the rope laid out at the player's feet or over the rail, who holds which
 * piece of it, and taking hold of one.
 */
export const setUp = () => {
  const t = window.__littleTugTest, P = t.player, segs = t.props.filter((p) => p.name.startsWith((window.haulWhich || 'rope') + ' ')), still = { x: 0, y: 0, z: 0 }, q = Math.SQRT1_2;
  const at = (i) => segs[i].body.translation(), frame = (n = 1, each) => { for (let i = 0; i < n; i++) { window.testClock.frame(); if (each) each(i); } };
  const put = (i, x, y, z, turn) => { const b = segs[i].body; b.setLinvel(still, true); b.setAngvel(still, true); b.setRotation(turn, true); b.setTranslation({ x, y, z }, true); };
  const drop = () => t.holdList().slice().forEach((h) => t.releaseGrab(false, h));
  const who = () => t.holdList().map((h) => segs.indexOf(h.prop) + (h.handSide > 0 ? 'R' : 'L')).join(' ');
  const look = (yaw, pitch, n = 30) => { const a = P.yaw, b = P.pitch; frame(n, (i) => { P.yaw = a + (yaw - a) * (i + 1) / n; P.pitch = b + (pitch - b) * (i + 1) / n; }); };
  const take = (i, side) => { const p = new (t.eyePos().constructor)().copy(at(i)); t.grabProp({ prop: segs[i], point: p, dist: p.distanceTo(t.eyePos()) }, window.haulMode || 'touch', side); };
  /** Along the port side of the aft deck, its near end at the player's feet, looking along it. */
  const deck = () => {
    drop(); frame(20);
    segs.forEach((s, i) => (i < 7 ? put(i, -1.8, 1.71, 9 - 0.6 * i, { x: q, y: 0, z: 0, w: q }) : put(i, -1.5 + 0.6 * (i - 7), 1.71, 5.1, { x: 0, y: 0, z: q, w: q })));
    Object.assign(P, { x: -1.8, z: 5, yaw: Math.PI, pitch: -0.5, vx: 0, vz: 0 }); frame(3); take(6, 1); look(Math.PI, -0.3); frame(40);
  };
  /** Over the starboard rail, five pieces outside with `load` kg at the end, the rest aboard; `down`: how far the look is down, which leans out. */
  const rail = (load, down) => {
    drop(); frame(20); Object.assign(P, { x: 3.43, z: 1, yaw: -Math.PI / 2, pitch: 0, vx: 0, vz: 0 }); look(-Math.PI / 2, down, 40); frame(60);
    segs.forEach((s, i) => (i < 5 ? put(i, 4.35, 2.9 - (4 - i) * 0.6, 1, { x: 0, y: 0, z: 1, w: 0 }) : put(i, 4.05 - 0.6 * (i - 5), 3.2, 1, { x: 0, y: 0, z: -q, w: q })));
    take(4, 1); look(-Math.PI / 2, down, 20);
    const c = segs[0].colliders[0]; if (load) c.setMassProperties(load, still, { x: 0.1, y: 0.1, z: 0.1 }, { x: 0, y: 0, z: 0, w: 1 });
    frame(60);
  };
  const light = () => segs[0].colliders[0].setMassProperties(segs[0].mass, still, { x: 0.018, y: 0.018, z: 0.018 }, { x: 0, y: 0, z: 0, w: 1 });
  window.haul = { t, P, segs, at, frame, drop, who, look, take, put, deck, rail, light };
};
