/**
 * Builds compare/walks.html, a page to choose the figure's walk from: the same
 * mannequin walking on the spot to several recordings. Not part of the game.
 *
 *   node tools/walks.mjs <folder with the .bvh files>
 */
import fs from 'node:fs';
import path from 'node:path';
import { ground, LIMBS, readBvh, repoRoot, retarget, walkLoop } from './motion.mjs';

const WALKS = [
  ['104_44', 'Swagger', 'Wide feet, rolling hips and shoulders'],
  ['104_35', 'Slow', 'Unhurried, wide feet, hips roll a lot'],
  ['104_19', 'Casual', 'Relaxed, a bit quicker'],
  ['91_33', 'Macho', 'Heavy shoulders, long slow steps'],
  ['07_04', 'Easy', 'Plain slow walk, weight shifts side to side'],
  ['137_16', 'Tipsy', 'Drunk walk: slow, widest sway'],
];
const from = process.argv[2];
if (!from) { console.error('usage: node tools/walks.mjs <folder with the .bvh files>'); process.exit(1); }
const read = (f) => fs.readFileSync(path.join(repoRoot, f), 'utf8');
const round = (x) => Math.round(x * 1000) / 1000;

const walks = WALKS.map(([clip, name, about], i) => {
  const loop = ground(walkLoop(retarget(readBvh(path.join(from, clip + '.bvh')))));
  return { id: 'ABCDEF'[i], name, about, clip, dt: loop.dt, speed: round(loop.speed),
    frames: loop.frames.map((f) => [...f.hips.toArray(), ...f.turns.flatMap((q) => q.toArray())].map(round)) };
});
// The game's own shapes, so that this is the same mannequin.
const source = read('src/world/figure.js');
const shapes = source.slice(source.indexOf('var PALE'), source.indexOf('export function buildFigure'));
if (!shapes.includes('var SHAPES')) throw new Error('src/world/figure.js no longer has its shapes where this looks for them');

const fill = { THREE: read('vendor/three.min.js'), SHAPES: shapes, LIMBS: JSON.stringify(LIMBS), WALKS: JSON.stringify(walks) };
const page = read('tools/walks.template.html').replace(/\/\*%(\w+)%\*\//g, (_, k) => fill[k]);
fs.writeFileSync(path.join(repoRoot, 'compare/walks.html'), page);
console.log('compare/walks.html', Math.round(page.length / 1024) + ' KB', walks.map((w) => `${w.id} ${w.name} ${w.frames.length} frames ${w.speed} m/s`).join(', '));
