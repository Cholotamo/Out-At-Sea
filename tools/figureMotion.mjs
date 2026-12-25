/**
 * Bakes the recordings the figure's muscles follow into src/assets/motion/figure.json.
 *
 *   node tools/figureMotion.mjs <folder with the .bvh files>
 */
import fs from 'node:fs';
import path from 'node:path';
import { ground, hinged, inStep, passage, readBvh, repoRoot, retarget, sailor, spotLoop, walkLoop } from './motion.mjs';

const from = process.argv[2];
if (!from) { console.error('usage: node tools/figureMotion.mjs <folder with the .bvh files>'); process.exit(1); }
const take = (clip, fps = 30) => retarget(readBvh(path.join(from, clip + '.bvh')), fps);
const SAILOR = 0.4;   // the user's choice in compare/walks.html: walk A at 40%

const loops = {
  stand: ground(hinged(spotLoop(take('139_02', 10), { min: 4, max: 7, blend: 0.6 }))),
  walk: inStep(ground(hinged(sailor(walkLoop(take('104_44')), SAILOR)))),
  'turn left': inStep(ground(hinged(spotLoop(take('69_16'), { min: 1.2, max: 2.6, turn: Math.PI / 2 })))),
  'turn right': inStep(ground(hinged(spotLoop(take('69_18'), { min: 1.2, max: 2.6, turn: -Math.PI / 2 }))))
};
// Standing, the person recorded swings from foot to foot; for a quiet wait it keeps their posture and this
// much of the swing and of the hips' bobbing, and takes this much longer over it.
const CALM = 0.2, SLOW = 1.6, still = loops.stand.frames, mean = still[0].turns.map((first, k) => {
  const sum = first.clone().set(0, 0, 0, 0);
  still.forEach(({ turns: { [k]: q } }) => {
    const w = q.dot(first) < 0 ? -1 : 1;
    sum.set(sum.x + w * q.x, sum.y + w * q.y, sum.z + w * q.z, sum.w + w * q.w);
  });
  return sum.normalize();
});
const tall = still.reduce((sum, f) => sum + f.hips.y, 0) / still.length;
still.forEach((f) => { f.hips.x *= CALM; f.hips.y = tall + (f.hips.y - tall) * CALM; f.turns.forEach((q, k) => q.slerp(mean[k], 1 - CALM)); });
loops.stand.dt *= SLOW;
const round = (x) => Math.round(x * 1000) / 1000, out = {};
for (const name in loops) {
  const l = loops[name];
  out[name] = { time: round(l.frames.length * l.dt), speed: round(l.speed), spin: round(l.spin || 0),
    frames: l.frames.map((f) => [f.hips.x, f.hips.y, ...f.turns.flatMap((q) => q.toArray())].map(round)) };
  console.log(name.padEnd(11), `${l.frames.length} frames, ${out[name].time} s, ${out[name].speed} m/s, ${out[name].spin} rad/s, seam ${l.error.toFixed(2)}`,
    'hips', Math.min(...l.frames.map((f) => f.hips.y)).toFixed(3), Math.max(...l.frames.map((f) => f.hips.y)).toFixed(3));
}
// Getting up: from a little before the person moves until they stand.
const rises = {
  front: passage(take('140_01'), { from: 1.0, to: 4.8, speed: 1.25 }),
  back: passage(take('140_08'), { from: 1.3, to: 5.4, speed: 1.3 }),
  side: passage(take('140_03'), { from: 1.0, to: 6.1, speed: 1.45 })
};
for (const name in rises) {
  const l = rises[name];
  out[name] = { time: round(l.time), frames: l.frames.map((f) => [...f.hips.toArray(), ...f.turns.flatMap((q) => q.toArray())].map(round)) };
  console.log(name.padEnd(11), `${l.frames.length} frames, ${out[name].time} s`, 'hips', l.frames.filter((_, i) => i % 5 === 0).map((f) => f.hips.toArray().map((x) => x.toFixed(2)).join()).join(' '));
}
const file = path.join(repoRoot, 'src/assets/motion/figure.json');
fs.writeFileSync(file, JSON.stringify(out).replace(/\[\[/g, '[\n[').replace(/\],\[/g, '],\n[') + '\n');
console.log(file, Math.round(fs.statSync(file).size / 1024) + ' KB');
