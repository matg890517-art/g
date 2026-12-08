import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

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

/** `import x from './song.mid?inline'` → a data: URL (the songs are tiny; the test-link host can't serve .mid). */
const midiInline = (): Plugin => ({
  name: 'midi-inline',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('.mid?inline')) return null;
    const b64 = readFileSync(id.slice(0, -'?inline'.length)).toString('base64');
    return `export default ${JSON.stringify(`data:audio/midi;base64,${b64}`)};`;
  },
});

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
 * Pages / portal build: the SDK ships inside the build as ./__darehop/sdk.js (relative), so the test portal can
 * act as a fake DareHop host (iframe + #host=). Opened alone on github.io the SDK is "none" and the game uses
 * its local fallback; opened alone on localhost it runs in the SDK's debug mode.
 */
const pagesSdk = (): Plugin => ({
  name: 'darehop-sdk-pages',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
  generateBundle() { this.emitFile({ type: 'asset', fileName: '__darehop/sdk.js', source: readFileSync('tools/darehop/sdk.js', 'utf8') }); },
});

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'pages' ? [midiInline(), pagesSdk(), darehopSafe()] : [midiInline(), darehopSdk(), darehopSafe()],
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
  server: { host: '127.0.0.1', port: 5177 },
  preview: { host: '127.0.0.1', port: 4177 },
}));
