import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** Dev / preview: serve DareHop's SDK at /__darehop/sdk.js (debug mode); DareHop build: keep the tag absolute. */
const darehopSdk = (): Plugin => ({
  name: "darehop-sdk-dev",
  configureServer(server) {
    server.middlewares.use("/__darehop/sdk.js", (_req, res) => {
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync("tools/darehop/sdk.js"));
    });
  },
  configurePreviewServer(server) {
    server.middlewares.use("/__darehop/sdk.js", (_req, res) => {
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync("tools/darehop/sdk.js"));
    });
  },
  transformIndexHtml: {
    order: "post",
    handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="/__darehop/sdk.js"></script>'),
  },
});

/**
 * Pages / portal build: the SDK ships inside the build as ./__darehop/sdk.js (relative), so the test portal can act
 * as a fake DareHop host (iframe + #host=). Opened alone the SDK is "none" (github.io) or debug (localhost).
 */
const pagesSdk = (): Plugin => ({
  name: "darehop-sdk-pages",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>'),
  },
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "__darehop/sdk.js", source: readFileSync("tools/darehop/sdk.js", "utf8") });
  },
});

/** Phaser bundle fixes DareHop's checks need (also done again by tools/postbuild.mjs for the DareHop zip). */
const darehopSafe = (): Plugin => ({
  name: "darehop-safe-bundle",
  apply: "build",
  renderChunk(code) {
    return code
      .replace(/\bwindow\.top\b/g, "window")
      .replace(/new Function\(\s*["']return this["']\s*\)\(\)/g, "globalThis")
      .replace(/https?:\/\/phaser\.io\/?/g, "phaser.io");
  },
});

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "pages" ? [pagesSdk(), darehopSafe()] : [darehopSdk(), darehopSafe()],
  server: { host: true, port: 5173 },
  build: {
    target: "es2020",
    outDir: mode === "pages" ? "dist-pages" : "dist",
    assetsDir: "assets",
    chunkSizeWarningLimit: 2500,
    sourcemap: false,
  },
}));
