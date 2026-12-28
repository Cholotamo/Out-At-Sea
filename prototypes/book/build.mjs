// PROTOTYPE, throwaway: `npm run proto:book` writes prototypes/book/book-test.html, one file that works offline.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const [bundle] = await build({
  configFile: false, root: path.join(root, 'src'), publicDir: false, logLevel: 'warn',
  build: { write: false, minify: false, assetsInlineLimit: 50 * 1024 * 1024,
    lib: { entry: path.join(here, 'main.js'), name: 'BookTest', formats: ['iife'] } },
});
const js = bundle.output.find((o) => o.type === 'chunk').code.replace(/<\/script/gi, '<\\/script');
const parts = {
  '<link rel="stylesheet" href="/styles.css" />': `<style>${read('src/styles.css')}</style>`,
  '<script src="/vendor/three.min.js"></script>': `<script>${read('vendor/three.min.js')}</script>`,
  '<script src="/vendor/rapier.min.js"></script>': `<script>${read('vendor/rapier.min.js')}</script>`,
  '<script type="module" src="/main.js"></script>': `<script>${js}</script>`,
  '<title>Out At Sea - Demo</title>': '<title>Notebook writing test</title>\n    <meta name="claude:search" content="A throwaway test of a notebook in a small first-person boat game. Draw letters with a finger on the open pages and they are recognised and typed. Low-resolution retro 3D look. Has a practice round that asks for every letter.">',
  'v%VERSION%': 'Notebook test',
};
let html = read('src/index.html');
for (const [from, to] of Object.entries(parts)) {
  if (!html.includes(from)) throw new Error('missing ' + from);
  html = html.replace(from, () => to);
}
fs.writeFileSync(path.join(here, 'book-test.html'), html);
console.log('book-test.html', (html.length / 1e6).toFixed(1), 'MB');
