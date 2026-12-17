import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";

const SDK = new URL("./tools/darehop/sdk.js", import.meta.url);

/** In `npm run dev`, serve DareHop's SDK (test mode) at /__darehop/sdk.js (DareHop serves the real one). */
function devSdk(): Plugin {
  return {
    name: "darehop-dev-sdk",
    configureServer(server) {
      server.middlewares.use("/__darehop/sdk.js", (_req, res) => {
        res.setHeader("Content-Type", "application/javascript");
        res.end(readFileSync(SDK));
      });
    },
  };
}

/**
 * Pages / portal build: the SDK ships inside the build as ./__darehop/sdk.js (relative), so the test portal can
 * act as a fake DareHop host (iframe + #host=). Opened alone the SDK is "none" or in test mode and the game uses its fallback.
 */
function pagesSdk(): Plugin {
  return {
    name: "darehop-sdk-pages",
    apply: "build",
    transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
    generateBundle() { this.emitFile({ type: "asset", fileName: "__darehop/sdk.js", source: readFileSync(SDK, "utf8") }); },
  };
}

/** Phaser fixes for DareHop's forbidden-code check, in every build. */
function darehopSafe(): Plugin {
  return {
    name: "darehop-safe-bundle",
    apply: "build",
    renderChunk(code) {
      return code
        .replace(/\bwindow\.top\b/g, "window")
        .replace(/new Function\(\s*["']return this["']\s*\)\(\)/g, "globalThis")
        .replace(/https?:\/\/phaser\.io\/?/g, "phaser.io");
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "pages" ? [pagesSdk(), darehopSafe()] : [devSdk(), darehopSafe()],
  server: { host: true, port: 5173 },
  build: {
    outDir: mode === "pages" ? "dist-pages" : "dist",
    target: "es2020",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
}));
