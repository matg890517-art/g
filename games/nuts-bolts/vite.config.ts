import { cpSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Nuts & Bolts is plain ES modules (no bundling): index.html's own scripts and style.css carry
// `vite-ignore`, and the build copies src/, assets/, vendor/ and style.css next to index.html as they
// are, so runtime paths (the solver worker, music files, sprite sheets) stay the same as in the zip.
// cover.png at the zip root is DareHop's store cover.
const STATIC = ['style.css', 'cover.png', 'src', 'assets', 'vendor'];
const copyStatic = (outDir: string): Plugin => ({
  name: 'nuts-bolts-static',
  apply: 'build',
  closeBundle() { for (const p of STATIC) cpSync(p, `${outDir}/${p}`, { recursive: true }); },
});

// The <img> tags in index.html point into assets/, which is copied as it is: keep Vite from adding
// hashed copies of those images.
const keepImages = (): Plugin => ({
  name: 'nuts-bolts-keep-images',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<img(?![^>]*vite-ignore)/g, '<img vite-ignore') },
});

// Dev / preview: DareHop serves /__darehop/sdk.js; here it comes from tools/darehop/sdk.js.
const serveSdk = (): Plugin => {
  const sdk = (_req: unknown, res: { setHeader(k: string, v: string): void; end(b: Buffer): void }) => {
    res.setHeader('Content-Type', 'text/javascript');
    res.end(readFileSync('tools/darehop/sdk.js'));
  };
  return {
    name: 'darehop-sdk-dev',
    configureServer(server) { server.middlewares.use('/__darehop/sdk.js', sdk); },
    configurePreviewServer(server) { server.middlewares.use('/__darehop/sdk.js', sdk); },
  };
};

// Pages / portal build: the SDK ships inside the build as ./__darehop/sdk.js (relative), so the test
// portal can act as a fake DareHop host (iframe + #host=). Same as games/stretchbug's pagesSdk.
const pagesSdk = (): Plugin => ({
  name: 'darehop-sdk-pages',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"([^>]*)><\/script>/, '<script src="./__darehop/sdk.js"$1></script>') },
  generateBundle() { this.emitFile({ type: 'asset', fileName: '__darehop/sdk.js', source: readFileSync('tools/darehop/sdk.js', 'utf8') }); },
});

export default defineConfig(({ mode }) => {
  const outDir = mode === 'pages' ? 'dist-pages' : 'dist';
  return {
    base: './',
    publicDir: false,
    plugins: mode === 'pages' ? [keepImages(), pagesSdk(), copyStatic(outDir)] : [keepImages(), serveSdk(), copyStatic(outDir)],
    build: { outDir, emptyOutDir: true, target: 'es2020', assetsInlineLimit: 0 },
    server: { host: '127.0.0.1', port: 5183 },
    preview: { host: '127.0.0.1', port: 4183 },
  };
});
