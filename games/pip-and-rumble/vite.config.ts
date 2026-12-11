import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

/**
 * Pages / portal build (`--mode pages` → dist-pages/): the SDK ships inside the build as ./__darehop/sdk.js
 * (relative; it is copied from public/__darehop), so the test portal can act as a fake DareHop host.
 * The DareHop build (dist/) loads the absolute /__darehop/sdk.js; tools/postbuild.mjs removes the local copy.
 */
const pagesSdk = (): Plugin => ({
  name: "darehop-sdk-pages",
  apply: "build",
  transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>') },
});

// Relative paths: the build runs from any folder DareHop serves it in.
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "pages" ? [pagesSdk()] : [],
  build: { outDir: mode === "pages" ? "dist-pages" : "dist", target: "es2020", assetsInlineLimit: 0, chunkSizeWarningLimit: 2000,
    ...(mode === "pages" ? { rollupOptions: { input: { game: fileURLToPath(new URL("./index.html", import.meta.url)), motion: fileURLToPath(new URL("./milo-toto.html", import.meta.url)) } } } : {}),
  },
  server: { host: true },
}));
