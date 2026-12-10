import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const sdkPath = new URL('../../scripts/darehop-sdk.js', import.meta.url);

function dareHop(pages: boolean): Plugin {
  const sdk = () => readFileSync(sdkPath, 'utf8');
  return {
    name: 'loopline-darehop',
    configureServer(server) {
      server.middlewares.use('/__darehop/sdk.js', (_request, response) => {
        response.setHeader('Content-Type', 'text/javascript');
        response.end(sdk());
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use('/__darehop/sdk.js', (_request, response) => {
        response.setHeader('Content-Type', 'text/javascript');
        response.end(sdk());
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler: () => [{
        tag: 'script',
        attrs: { src: pages ? './__darehop/sdk.js' : '/__darehop/sdk.js' },
        injectTo: 'head-prepend',
      }],
    },
    generateBundle() {
      if (pages) this.emitFile({ type: 'asset', fileName: '__darehop/sdk.js', source: sdk() });
    },
    renderChunk(code) {
      return code
        .replace(/\bwindow\.top\b/g, 'window')
        .replace(/new Function\(\s*["']return this["']\s*\)\(\)/g, 'globalThis')
        .replace(/https?:\/\/phaser\.io\/?/g, 'phaser.io');
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [dareHop(mode === 'pages')],
  server: { host: '0.0.0.0' },
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'dist',
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [
          { name: 'phaser', test: /[\/]node_modules[\/]phaser[\/]/ },
          { name: 'three', test: /[\/]node_modules[\/]three[\/]/ },
        ] },
      },
    },
    chunkSizeWarningLimit: 1600,
  },
}));
