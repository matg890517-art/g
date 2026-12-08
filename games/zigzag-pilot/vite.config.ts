import { defineConfig, type Plugin } from 'vite';

/**
 * Pages / portal build (`vite build --mode pages` → dist-pages): the SDK copy in public/__darehop ships with the
 * build and index.html points at it relatively (./__darehop/sdk.js), so the monorepo's test portal can act as a
 * fake DareHop host. The DareHop build (dist) keeps /__darehop/sdk.js and tools/postbuild.mjs drops the copy.
 */
const pagesSdk = (): Plugin => ({
  name: 'darehop-sdk-pages',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>'),
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'pages' ? [pagesSdk()] : [],
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    sourcemap: false,
  },
  esbuild: { legalComments: 'none' },
  server: { host: true, port: 5173 },
  test: { include: ['tests/**/*.test.ts'] },
}) as never);
