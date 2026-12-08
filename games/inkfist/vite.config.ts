import { defineConfig, type Plugin } from "vite";

/** Phaser fixes for DareHop's checks (window.top, new Function, the phaser.io URL), in every build. */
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

/**
 * Pages / portal build: the SDK ships inside the build as ./__darehop/sdk.js (relative, from public/), so the
 * test portal can act as a fake DareHop host. The DareHop build (postbuild.mjs) removes that copy and makes
 * the script path absolute again.
 */
const pagesSdk = (): Plugin => ({
  name: "darehop-sdk-pages",
  apply: "build",
  transformIndexHtml: { order: "post", handler: (html) => html.replace(/src="[^"]*__darehop\/sdk\.js"/, 'src="./__darehop/sdk.js"') },
});

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "pages" ? [pagesSdk(), darehopSafe()] : [darehopSafe()],
  build: { outDir: mode === "pages" ? "dist-pages" : "dist", assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  test: { testTimeout: 240000 },
}) as any);
