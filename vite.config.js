import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(repoRoot, 'src');
const vendorDir = path.join(repoRoot, 'vendor');
const tmpOutDir = path.join(repoRoot, '.vite-tmp');

const stampVersion = (html) => html.replace('%VERSION%',
  JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version);

/**
 * Vite plugin that:
 * 1. Serves `/vendor/three.min.js` and `/vendor/rapier.min.js` in dev mode.
 * 2. On build, writes a single self-contained classic-script `index.html` at the
 *    repo root (inlining CSS, vendor bundles including Rapier WASM, and the IIFE
 *    app bundle) with zero external requests and zero `type="module"` scripts.
 * 3. Puts the version from package.json on the start screen, in dev and build.
 */
function singleFileClassicBuild() {
  return {
    name: 'out-at-sea-single-file-classic',

    transformIndexHtml: stampVersion,

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
        if (urlPath === '/vendor/three.min.js' || urlPath === '/vendor/rapier.min.js') {
          const filePath = path.join(repoRoot, urlPath.slice(1));
          if (fs.existsSync(filePath)) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }
        next();
      });
    },

    closeBundle() {
      const appJsPath = path.join(tmpOutDir, 'app.iife.js');
      if (!fs.existsSync(appJsPath)) {
        return;
      }

      const template = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
      const stylesCss = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
      const threeJs = fs.readFileSync(path.join(vendorDir, 'three.min.js'), 'utf8');
      const rapierJs = fs.readFileSync(path.join(vendorDir, 'rapier.min.js'), 'utf8');
      const appIifeJs = fs
        .readFileSync(appJsPath, 'utf8')
        .replace(/<\/script/gi, '<\\/script');

      if (/<\/script/i.test(threeJs)) {
        throw new Error('vendor/three.min.js contains literal </script');
      }
      if (/<\/script/i.test(rapierJs)) {
        throw new Error('vendor/rapier.min.js contains literal </script');
      }
      if (/\/assets\/sounds\//i.test(appIifeJs)) {
        throw new Error('app.iife.js contains an uninlined /assets/sounds/ URL');
      }

      // Use replacer functions so `$&`, `$'`, etc. inside minified bundles are never interpreted.
      let html = stampVersion(template);
      const replacements = [
        [
          '<link rel="stylesheet" href="/styles.css" />',
          () => `<style>\n${stylesCss}\n    </style>`,
        ],
        [
          '<script src="/vendor/three.min.js"></script>',
          () => `<script>\n${threeJs}\n</script>`,
        ],
        [
          '<script src="/vendor/rapier.min.js"></script>',
          () => `<script>\n${rapierJs}\n</script>`,
        ],
        [
          '<script type="module" src="/main.js"></script>',
          () => `<script>\n${appIifeJs}\n</script>`,
        ],
      ];

      for (const [needle, replacer] of replacements) {
        if (!html.includes(needle)) {
          throw new Error(`src/index.html is missing expected marker: ${needle}`);
        }
        html = html.replace(needle, replacer);
      }

      const outHtmlPath = path.join(repoRoot, 'index.html');
      fs.writeFileSync(outHtmlPath, html, 'utf8');
      fs.rmSync(tmpOutDir, { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  root: srcDir,
  publicDir: false,
  plugins: [singleFileClassicBuild()],
  build: {
    outDir: tmpOutDir,
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: 50 * 1024 * 1024,
    lib: {
      entry: path.join(srcDir, 'main.js'),
      name: 'OutAtSea',
      formats: ['iife'],
      fileName: () => 'app.iife.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'app.iife.js',
      },
    },
  },
});
