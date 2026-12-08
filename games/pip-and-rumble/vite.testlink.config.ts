// Playable test link build: the same game, but Phaser comes from jsDelivr and the font from
// Google Fonts (the artifact host allows those), and there is no DareHop SDK line.
// The DareHop zip itself is the normal `npm run build` (everything bundled, no outside requests).
import { defineConfig } from "vite";
import { resolve } from "node:path";
const empty = resolve(__dirname, "tools/empty.css");
export default defineConfig({
  resolve: { alias: { "@fontsource/fredoka/latin-500.css": empty, "@fontsource/fredoka/latin-600.css": empty, "@fontsource/fredoka/latin-700.css": empty } },
  build: {
    outDir: "dist-link", emptyOutDir: true, minify: false, target: "es2020",
    lib: { entry: resolve(__dirname, "src/main.ts"), formats: ["iife"], name: "PipRumble", fileName: () => "game.js" },
    rollupOptions: { external: ["phaser"], output: { globals: { phaser: "Phaser" } } },
  },
});
