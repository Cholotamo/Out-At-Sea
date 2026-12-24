/**
 * Turns motion-capture recordings (BVH, from the CMU database; see
 * docs/figure-design.md for the source and its terms) into poses of the figure:
 * where its hips are and how each of its thirteen limbs is turned.
 *
 * The recordings start with a T-pose, which is the common reference: how far a
 * bone has turned since the T-pose is how far the figure's limb turns from
 * standing. They face +z with their left at +x; the figure faces -z.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
vm.runInThisContext(fs.readFileSync(path.join(repoRoot, 'vendor/three.min.js'), 'utf8'));
export const THREE = globalThis.THREE;
const { Vector3: V, Quaternion: Q } = THREE;

export const LIMBS = ['pelvis', 'chest', 'head', 'right upper arm', 'left upper arm', 'right forearm', 'left forearm',
  'right thigh', 'left thigh', 'right shin', 'left shin', 'right foot', 'left foot'];
const BONES = ['Hips', 'Spine1', 'Head', 'RightArm', 'LeftArm', 'RightForeArm', 'LeftForeArm',
  'RightUpLeg', 'LeftUpLeg', 'RightLeg', 'LeftLeg', 'RightFoot', 'LeftFoot'];
const LEG = 0.835, HIP_Y = 1.0;   // the figure's hip joint to ankle, and its pelvis standing
const AXES = { X: new V(1, 0, 0), Y: new V(0, 1, 0), Z: new V(0, 0, 1) };
const ABOUT = new Q(0, 1, 0, 0);   // half a turn about y: their front to ours
// From hanging down to the T-pose, for each arm.
const RAISE = { 1: new Q().setFromAxisAngle(AXES.Z, Math.PI / 2), [-1]: new Q().setFromAxisAngle(AXES.Z, -Math.PI / 2) };

export function readBvh(file) {
  const [head, motion] = fs.readFileSync(file, 'utf8').split('MOTION');
  const joints = [], stack = []; let last = -1, channel = 0;
  for (const line of head.split('\n')) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'ROOT' || w[0] === 'JOINT' || w[0] === 'End') {
      last = joints.push({ name: w[0] === 'End' ? 'end' : w[1], parent: stack.length ? stack.at(-1) : -1, channels: [] }) - 1;
    } else if (w[0] === '{') stack.push(last);
    else if (w[0] === '}') stack.pop();
    else if (w[0] === 'OFFSET') joints[stack.at(-1)].offset = new V(...w.slice(1, 4).map(Number));
    else if (w[0] === 'CHANNELS') joints[stack.at(-1)].channels = w.slice(2).map((c) => [c, channel++]);
  }
  const lines = motion.trim().split('\n');
  return { joints, dt: Number(lines[1].split(/\s+/).at(-1)), rows: lines.slice(2).map((l) => l.trim().split(/\s+/).map(Number)) };
}

function poseOf(joints, row) {
  const at = [], turn = [], q = new Q();
  joints.forEach((j, i) => {
    const o = j.offset.clone(), r = new Q();
    for (const [c, k] of j.channels) {
      if (c.endsWith('position')) o['xyz'['XYZ'.indexOf(c[0])]] += row[k];
      else r.multiply(q.setFromAxisAngle(AXES[c[0]], row[k] * Math.PI / 180));
    }
    if (j.parent < 0) { at[i] = o; turn[i] = r; return; }
    at[i] = o.applyQuaternion(turn[j.parent]).add(at[j.parent]);
    turn[i] = turn[j.parent].clone().multiply(r);
  });
  return { at, turn };
}

/** Every frame at about `fps`, as { hips: Vector3, turns: Quaternion[13], feet: [right, left ankle] }, in metres. */
export function retarget(bvh, fps = 30) {
  const index = (n) => bvh.joints.findIndex((j) => j.name === n);
  const bones = BONES.map(index), T = poseOf(bvh.joints, bvh.rows[0]);
  const leg = (s) => ['Leg', 'Foot'].reduce((sum, n) => sum + bvh.joints[index(s + n)].offset.length(), 0);
  const scale = LEG / ((leg('Left') + leg('Right')) / 2), undo = bones.map((b) => T.turn[b].clone().invert());
  const frames = [], every = Math.max(1, Math.round(1 / fps / bvh.dt));
  for (let f = 1; f < bvh.rows.length; f += every) {
    const pose = poseOf(bvh.joints, bvh.rows[f]);
    const place = (i) => pose.at[i].clone().multiplyScalar(scale).applyQuaternion(ABOUT);
    frames.push({
      hips: place(bones[0]),
      feet: [place(bones[11]), place(bones[12])],
      turns: bones.map((b, i) => {
        const r = pose.turn[b].clone().multiply(undo[i]);
        r.premultiply(ABOUT).multiply(ABOUT.clone().invert());
        const side = LIMBS[i].startsWith('right') ? 1 : -1;
        return LIMBS[i].endsWith('arm') ? r.multiply(RAISE[side]) : r;
      })
    });
  }
  return { frames, dt: every * bvh.dt };
}

const heading = (q) => { const f = new V(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The stretch of a walk that repeats best, turned to go straight ahead along -z.
 * Its end is blended into what came before its start, so it loops without a seam.
 * @returns {{ frames, dt, speed, error }} hips x and z are what is left of the walk without its travel
 */
export function walkLoop({ frames, dt }, { min = 0.8, max = 1.6, blend = 0.2, from = 0, to = Infinity } = {}) {
  const k = Math.round(blend / dt), feel = frames.map((f) => {
    const back = new Q().setFromAxisAngle(AXES.Y, -heading(f.turns[0]));
    return [...f.turns.map((q) => back.clone().multiply(q)), ...f.feet.map((p) => p.clone().sub(f.hips).applyQuaternion(back))];
  });
  const apart = (a, b) => feel[a].reduce((s, x, i) => s + (x.isQuaternion ? x.angleTo(feel[b][i]) ** 2 : 20 * x.distanceToSquared(feel[b][i])), 0);
  let best = { cost: Infinity };
  for (let a = Math.max(k, Math.round(from / dt)); a < Math.min(frames.length, to / dt); a++) {
    for (let n = Math.round(min / dt); n <= max / dt && a + n < Math.min(frames.length - 2, to / dt); n++) {
      const way = frames[a + n].hips.clone().sub(frames[a].hips).setY(0);
      if (way.length() < 0.35 * n * dt) continue;
      const turnBy = Math.abs(wrap(heading(frames[a + n].turns[0]) - heading(frames[a].turns[0])));
      const cost = apart(a, a + n) + apart(a + 2, a + n + 2) + apart(a - k, a + n - k) * 0.5 + 6 * turnBy ** 2;
      if (cost < best.cost) best = { cost, a, n, way, turnBy };
    }
  }
  const { a, n, way, cost } = best;
  const yaw = new Q().setFromAxisAngle(AXES.Y, -Math.atan2(-way.x, -way.z));
  const local = (i) => {
    const f = frames[i], along = (i - a) / n;
    return { hips: f.hips.clone().sub(frames[a].hips).setY(0).addScaledVector(way, -along).applyQuaternion(yaw).setY(f.hips.y),
      turns: f.turns.map((q) => yaw.clone().multiply(q)) };
  };
  const loop = Array.from({ length: n }, (_, i) => {
    const f = local(a + i), left = n - i;
    if (left > k) return f;
    const g = local(a + i - n), u = 1 - left / (k + 1), w = u * u * (3 - 2 * u);
    return { hips: f.hips.lerp(g.hips, w), turns: f.turns.map((q, j) => q.slerp(g.turns[j], w)) };
  });
  const mid = loop.reduce((s, f) => s.add(f.hips), new V()).multiplyScalar(1 / n);
  loop.forEach((f) => { f.hips.x -= mid.x; f.hips.z -= mid.z; });
  return { frames: loop, dt, speed: way.length() / (n * dt), error: cost, start: a * dt };
}

// Joints from src/config/figure.js, relative to the limb above.
const DOWN = { hip: new V(0.09, -0.08, 0), knee: new V(0, -0.42, 0), ankle: new V(0, -0.415, 0) };
/** Where the figure's own feet end up: ankles relative to its pelvis. */
export function ankles(turns) {
  return [[7, 9, 1], [8, 10, -1]].map(([thigh, shin, s]) => DOWN.hip.clone().setX(0.09 * s).applyQuaternion(turns[0])
    .add(DOWN.knee.clone().applyQuaternion(turns[thigh])).add(DOWN.ankle.clone().applyQuaternion(turns[shin])));
}
/** The figure's hips at the height that puts its lower foot on the floor. */
export function ground(loop) {
  loop.frames.forEach((f) => {
    const soles = ankles(f.turns).map((p, i) => Math.min(...[[-0.175, 1], [0.075, 1]].map(([z]) =>
      p.y + new V(0, -0.083, z).applyQuaternion(f.turns[11 + i]).y)));
    f.hips.y = -Math.min(...soles);
  });
  return loop;
}
export { HIP_Y };

/** A stretch of standing or turning on the spot that repeats, with its turning and drifting taken out. `turn`: how far it turns, radians. */
export function spotLoop({ frames, dt }, { min, max, turn = 0, blend = 0.25 }) {
  const k = Math.round(blend / dt), yaws = [];
  frames.forEach((f, i) => { const h = heading(f.turns[0]); yaws.push(i ? yaws[i - 1] + wrap(h - yaws[i - 1]) : h); });
  const about = (a) => new Q().setFromAxisAngle(AXES.Y, a);
  const feel = frames.map((f, i) => { const back = about(-yaws[i]); return [...f.turns.map((q) => back.clone().multiply(q)), ...f.feet.map((p) => p.clone().sub(f.hips).applyQuaternion(back))]; });
  const apart = (a, b) => feel[a].reduce((s, x, i) => s + (x.isQuaternion ? x.angleTo(feel[b][i]) ** 2 : 20 * x.distanceToSquared(feel[b][i])), 0);
  let best = { cost: Infinity };
  for (let a = k + 1; a < frames.length; a++) {
    for (let n = Math.round(min / dt); n <= max / dt && a + n < frames.length - 2; n++) {
      const cost = apart(a, a + n) + apart(a + 2, a + n + 2) + 0.5 * apart(a - k, a + n - k) + 3 * (yaws[a + n] - yaws[a] - turn) ** 2;
      if (cost < best.cost) best = { cost, a, n, turned: yaws[a + n] - yaws[a] };
    }
  }
  const { a, n, turned, cost } = best, drift = frames[a + n].hips.clone().sub(frames[a].hips);
  const middle = frames.slice(a, a + n).reduce((s, _, i) => s + yaws[a + i] - turned * i / n, 0) / n;
  const local = (i) => {
    const f = frames[i], along = (i - a) / n, back = about(-(middle + turned * along));
    return { hips: f.hips.clone().sub(frames[a].hips).addScaledVector(drift, -along).setY(0).applyQuaternion(back),
      turns: f.turns.map((q) => back.clone().multiply(q)) };
  };
  const loop = Array.from({ length: n }, (_, i) => {
    const f = local(a + i), left = n - i;
    if (left > k) return f;
    const g = local(a + i - n), u = 1 - left / (k + 1), w = u * u * (3 - 2 * u);
    return { hips: f.hips.lerp(g.hips, w), turns: f.turns.map((q, j) => q.slerp(g.turns[j], w)) };
  });
  const mid = loop.reduce((s, f) => s.add(f.hips), new V()).multiplyScalar(1 / n);
  loop.forEach((f) => { f.hips.x -= mid.x; f.hips.z -= mid.z; });
  return { frames: loop, dt, speed: 0, spin: turned / (n * dt), error: cost };
}

/** Wider feet, more weight from side to side and the torso leaning along, as the slider in compare/walks.html does; `s` 0..1. */
export function sailor(loop, s) {
  const roll = (q, by) => q.premultiply(new Q().setFromAxisAngle(AXES.Z, by));
  loop.frames.forEach((f) => {
    const more = f.hips.x * 0.9 * s; f.hips.x += more;
    LIMBS.forEach((name, i) => {
      const side = name.startsWith('left') ? -1 : 1;
      if (/thigh|shin/.test(name)) roll(f.turns[i], side * 0.09 * s - more / 0.87);
      else if (name === 'chest') roll(f.turns[i], -f.hips.x * 1.3 * s);
      else if (/arm/.test(name)) roll(f.turns[i], side * 0.12 * s - f.hips.x * 1.3 * s);
      else if (name === 'head') roll(f.turns[i], -f.hips.x * 0.4 * s);
    });
  });
  loop.dt /= 1 - 0.12 * s; loop.speed *= 1 - 0.12 * s;
  return loop;
}

/** Elbows and knees as the figure has them: the upper part twists so that the lower one only bends about x. */
export function hinged(loop) {
  loop.frames.forEach((f) => [[3, 5, 1], [4, 6, 1], [7, 9, -1], [8, 10, -1]].forEach(([up, low, way]) => {
    const upper = f.turns[up], lower = f.turns[low];
    const dir = new V(0, -1, 0).applyQuaternion(lower).applyQuaternion(upper.clone().invert());
    // Ahead is -z. Nearly straight, there is little to tell the way it bends from.
    const sure = Math.min(1, Math.hypot(dir.x, dir.z) / 0.25);
    upper.multiply(new Q().setFromAxisAngle(AXES.Y, Math.atan2(way * -dir.x, way * -dir.z) * sure));
    f.turns[low] = upper.clone().multiply(new Q().setFromAxisAngle(AXES.X, way * Math.acos(Math.max(-1, Math.min(1, -dir.y)))));
  }));
  return loop;
}

/** Start the loop where the right foot is highest, so that walking and turning keep step. */
export function inStep(loop) {
  const lift = loop.frames.map((f) => ankles(f.turns)).map(([r, l]) => r.y - l.y);
  const at = lift.indexOf(Math.max(...lift));
  loop.frames.push(...loop.frames.splice(0, at));
  return loop;
}

// The figure's limbs from src/config/figure.js: the limb each hangs on, the joint (right side), and points on its surface.
const ends = (r, a, b) => [new V(0, a, 0), new V(0, b, 0)].map((p) => ({ p, r }));
const corners = (x, y, z) => [1, -1].flatMap((i) => [1, -1].flatMap((j) => [1, -1].map((k) => ({ p: new V(i * x, y[(j + 1) / 2], z[(k + 1) / 2]), r: 0 }))));
const BODY = [
  [-1, [0, 0, 0], corners(0.145, [-0.095, 0.095], [-0.09, 0.09])],
  [0, [0, 0.1, 0], corners(0.16, [0.015, 0.365], [-0.1, 0.1])],
  [1, [0, 0.4, 0], ends(0.095, 0.115, 0.165)],
  [1, [0.215, 0.32, 0], ends(0.045, -0.245, -0.045)], [1, [-0.215, 0.32, 0], ends(0.045, -0.245, -0.045)],
  [3, [0, -0.29, 0], ends(0.04, -0.375, -0.045)], [4, [0, -0.29, 0], ends(0.04, -0.375, -0.045)],
  [0, [0.09, -0.08, 0], ends(0.07, -0.35, -0.07)], [0, [-0.09, -0.08, 0], ends(0.07, -0.35, -0.07)],
  [7, [0, -0.42, 0], ends(0.052, -0.355, -0.055)], [8, [0, -0.42, 0], ends(0.052, -0.355, -0.055)],
  [9, [0, -0.415, 0], corners(0.045, [-0.083, -0.003], [-0.175, 0.075])], [10, [0, -0.415, 0], corners(0.045, [-0.083, -0.003], [-0.175, 0.075])]
];
/** Points on the figure's surface relative to its hips, each at its lowest. */
function surface(turns) {
  const joints = [];
  return BODY.flatMap(([on, at, points], i) => {
    joints[i] = on < 0 ? new V() : new V(...at).applyQuaternion(turns[on]).add(joints[on]);
    return points.map(({ p, r }) => { const q = p.clone().applyQuaternion(turns[i]).add(joints[i]); q.y -= r; return q; });
  });
}

/**
 * A movement from `from` to `to` seconds, `speed` times as fast, sampled at `fps`: it ends at 0, 0 facing -z.
 * The figure's own lowest point is on the floor throughout, and what touches the floor does not slide.
 */
export function passage({ frames, dt }, { from, to, speed = 1, fps = 15 }) {
  const n = Math.round((to - from) / speed * fps), last = frames[Math.round(to / dt)];
  const yaw = new Q().setFromAxisAngle(AXES.Y, -heading(last.turns[0]));
  const out = Array.from({ length: n + 1 }, (_, k) => {
    const at = (from + (to - from) * k / n) / dt, i = Math.floor(at), a = frames[i], b = frames[Math.min(i + 1, frames.length - 1)];
    return { hips: new V(), turns: a.turns.map((q, j) => yaw.clone().multiply(q.clone().slerp(b.turns[j], at - i))) };
  });
  hinged({ frames: out });
  let before = null;
  out.forEach((f, k) => {
    const points = surface(f.turns), low = Math.min(...points.map((p) => p.y));
    f.hips.y = -low;
    if (before) {
      const slip = new V(); let sum = 0;
      points.forEach((p, i) => {
        const w = Math.max(0, 0.04 - (p.y - low)) * Math.max(0, 0.04 - (before.points[i].y - before.low));
        slip.addScaledVector(p.clone().sub(before.points[i]), w); sum += w;
      });
      f.hips.copy(out[k - 1].hips).addScaledVector(slip, -1 / sum).setY(-low);
    }
    before = { points, low };
  });
  const end = out[n].hips.clone().setY(0);
  out.forEach((f) => f.hips.sub(end));
  return { frames: out, dt: 1 / fps, time: n / fps };
}
