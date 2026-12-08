import { defineConfig, type Plugin, type UserConfig } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Dev only: serves DareHop's SDK (debug mode) at /__darehop/sdk.js, so `pnpm dev` runs the real SDK in debug mode. */
function darehopDevSdk(): Plugin {
  const file = resolve(import.meta.dirname, 'tools/darehop-sdk.js');
  return {
    name: 'darehop-dev-sdk',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__darehop/sdk.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(existsSync(file) ? readFileSync(file) : '/* DareHop SDK not found: the game runs with its local fallback. */');
      });
    },
  };
}

/**
 * Pages / portal build (`--mode pages`): the SDK ships inside the build as ./__darehop/sdk.js, so the monorepo's
 * test portal can act as a fake DareHop host. Opened alone the SDK answers "none" and the game uses its local fallback.
 */
const pagesSdk = (): Plugin => ({
  name: 'darehop-sdk-pages',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace(/<script([^>]*) src="\/__darehop\/sdk\.js"><\/script>/, '<script$1 src="./__darehop/sdk.js"></script>'),
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: '__darehop/sdk.js', source: readFileSync(resolve(import.meta.dirname, 'tools/darehop-sdk.js'), 'utf8') });
  },
});

// base './' so the build works from any folder (DareHop version folder, test site).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'pages' ? [darehopDevSdk(), pagesSdk()] : [darehopDevSdk()],
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  server: { host: true },
  test: { include: ['tests/**/*.test.ts'] },
}) as UserConfig);
