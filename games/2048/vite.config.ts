import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { readFileSync } from "node:fs";

/** Dev / preview only: serves DareHop's SDK at /__darehop/sdk.js so debug mode works locally. It is never copied into a build. */
function darehopSdk(): Plugin {
  const serve = (server: { middlewares: { use: Function } }): void => {
    server.middlewares.use((req: { url?: string }, res: any, next: () => void) => {
      if (req.url?.startsWith("/__darehop/sdk.js")) {
        res.setHeader("content-type", "text/javascript");
        res.end(readFileSync(new URL("./tools/darehop/sdk.js", import.meta.url)));
      } else next();
    });
  };
  return { name: "darehop-sdk", configureServer: serve, configurePreviewServer: serve };
}

/** Artifact build: no DareHop script tag (saves stay in the browser), everything in one HTML file. */
function stripSdk(): Plugin {
  return { name: "strip-sdk", transformIndexHtml: (html) => html.replace(/<!--DAREHOP_SDK-->[\s\S]*?<!--\/DAREHOP_SDK-->/, "") };
}

/**
 * Pages / portal build (`--mode pages`): the SDK ships inside the build as ./__darehop/sdk.js (relative), so the
 * test portal can act as a fake DareHop host (iframe + #host=). Opened alone on github.io the SDK is "none" and
 * the game uses its local fallback.
 */
function pagesSdk(): Plugin {
  return {
    name: "darehop-sdk-pages",
    apply: "build",
    transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
    generateBundle() { this.emitFile({ type: "asset", fileName: "__darehop/sdk.js", source: readFileSync(new URL("./tools/darehop/sdk.js", import.meta.url), "utf8") }); },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "artifact" ? [stripSdk(), viteSingleFile()] : mode === "pages" ? [pagesSdk()] : [darehopSdk()],
  build: {
    outDir: mode === "artifact" ? "dist-artifact" : mode === "pages" ? "dist-pages" : "dist",
    target: "es2020",
    assetsInlineLimit: mode === "artifact" ? 100_000_000 : 4096,
    modulePreload: { polyfill: false },
  },
}));
