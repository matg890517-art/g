import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
// @ts-ignore plain JS plugin
import { darehop } from "./scripts/darehop-vite.mjs";

/**
 * Pages / portal build (`--mode pages`): the SDK ships inside the build as ./__darehop/sdk.js, so the monorepo's
 * test portal can act as a fake DareHop host. Opened alone on github.io the SDK answers "none" and the game uses
 * the shell's local fallback.
 */
const pagesSdk = (): Plugin => ({
  name: "darehop-sdk-pages",
  apply: "build",
  transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
  generateBundle() { this.emitFile({ type: "asset", fileName: "__darehop/sdk.js", source: readFileSync("dev/sdk.js", "utf8") }); },
});

// base "./" so the build works from any folder (DareHop version folder, test site).
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "pages" ? [darehop(), pagesSdk()] : [darehop()],
  build: { outDir: mode === "pages" ? "dist-pages" : "dist", target: "es2020", assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
}) as any);
