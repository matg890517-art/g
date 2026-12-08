import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** Local testing only: serves the DareHop SDK at /__darehop/sdk.js (DareHop serves it in production). */
function darehopDevSdk(): Plugin {
  const handler = (req: { url?: string }, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }, next: () => void) => {
    if (req.url?.split("?")[0] === "/__darehop/sdk.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync(new URL("./dev-sdk/sdk.js", import.meta.url), "utf8"));
      return;
    }
    next();
  };
  return {
    name: "darehop-dev-sdk",
    configureServer(s) { s.middlewares.use(handler); },
    configurePreviewServer(s) { s.middlewares.use(handler); },
  };
}

/**
 * DareHop forbids any reference to the portal window (window.top / parent / opener). Phaser's mouse and
 * touch managers try window.top first and fall back to window; this keeps only the fallback.
 */
function stayInFrame(): Plugin {
  return {
    name: "stay-in-frame",
    transform(code, id) {
      if (!id.includes("node_modules/phaser")) return null;
      return { code: code.replace(/window\.top\b/g, "window"), map: null };
    },
  };
}

/**
 * Pages build (`pnpm build:pages`, the monorepo's test site): the SDK ships inside the build as
 * ./__darehop/sdk.js (relative), so the test portal can act as a fake DareHop host (iframe + #host=).
 * Opened alone on github.io the SDK runs as "none" and the game uses its local fallback.
 */
function pagesSdk(): Plugin {
  return {
    name: "darehop-sdk-pages",
    apply: "build",
    transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
    generateBundle() { this.emitFile({ type: "asset", fileName: "__darehop/sdk.js", source: readFileSync("dev-sdk/sdk.js", "utf8") }); },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "pages" ? [pagesSdk(), stayInFrame()] : [darehopDevSdk(), stayInFrame()],
  build: {
    target: "es2020",
    outDir: mode === "pages" ? "dist-pages" : "dist",
    assetsDir: "assets",
    chunkSizeWarningLimit: 2000,
    rollupOptions: { output: { manualChunks: (id: string) => (id.includes("node_modules/phaser") ? "phaser" : undefined) } },
  },
  server: { host: true },
}));
