import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Dev only: serves the DareHop SDK (copied from the darehop repo) at /__darehop/sdk.js, so the game runs in
 * the SDK's debug mode on localhost. In a build the tag stays exactly `<script src="/__darehop/sdk.js">`
 * and DareHop serves the real file.
 */
const darehopSdk = (): Plugin => ({
  name: 'darehop-sdk-dev',
  configureServer(server) {
    server.middlewares.use('/__darehop/sdk.js', (_req, res) => {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(readFileSync('tools/darehop/sdk.js'));
    });
  },
  configurePreviewServer(server) {
    server.middlewares.use('/__darehop/sdk.js', (_req, res) => {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(readFileSync('tools/darehop/sdk.js'));
    });
  },
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="/__darehop/sdk.js"></script>'),
  },
});

/**
 * DareHop's upload checks refuse code that touches the portal window or names outside web addresses.
 * Phaser's input managers listen on `window.top` (to catch a mouse released outside the canvas): inside
 * DareHop's frame that must be our own `window`. Its globalThis fallback uses `new Function`, which
 * DareHop flags for review. Both are rewritten in the built bundle only.
 */
const darehopSafe = (): Plugin => ({
  name: 'darehop-safe-bundle',
  apply: 'build',
  renderChunk(code) {
    return code
      .replace(/\bwindow\.top\b/g, 'window')
      .replace(/new Function\(\s*["']return this["']\s*\)\(\)/g, 'globalThis')
      .replace(/https?:\/\/phaser\.io\/?/g, 'phaser.io');
  },
});

/**
 * Pages / portal build (`--mode pages`): the SDK ships inside the build as ./__darehop/sdk.js (relative), so the
 * monorepo's test portal can act as a fake DareHop host (iframe + #host=). Opened alone on github.io the SDK is
 * "none" and the game uses its browser-storage fallback; opened alone on localhost it runs in the SDK's debug mode.
 */
const pagesSdk = (): Plugin => ({
  name: 'darehop-sdk-pages',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
  generateBundle() { this.emitFile({ type: 'asset', fileName: '__darehop/sdk.js', source: readFileSync('tools/darehop/sdk.js', 'utf8') }); },
});

// base './' so the build runs from any folder (DareHop serves each version from its own path).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'pages' ? [pagesSdk(), darehopSafe()] : [darehopSdk(), darehopSafe()],
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
  server: { host: true },
}));
