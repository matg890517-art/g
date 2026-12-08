# Art and font licences

- All 3D models (tanks, ground, walls, crates, barrels, trees) are boxes built in code (`src/render`). No model files.
- All sounds are generated with Web Audio at run time (`src/platform/sfx.ts`). No sound files.
- Font: **Baloo 2** by The Baloo 2 Project Authors, SIL Open Font License 1.1 — `src/fonts/` (latin subset, weights 600 and 800, from the @fontsource/baloo-2 npm package). Licence: https://openfontlicense.org
- `art/store/*.png`, `public/cover.png`, `public/icon-*.png`: made for this game by the owner with ChatGPT (7 Dec 2026), our own art. Checked: the icon has real transparency (no painted checkerboard).
- UI: `art/production/` (the owner's production set, 8 Dec 2026: SVG + PNG, our own art; its README says no reference-game art, code or tools are in it), imported into `src/assets/ui` by `tools/import-ui-production.mjs`, plus the popup panel and the firepower and wind icons from `art/assets-v3/` (the owner's v3 set, 7 Dec 2026). Not used in the game: the set's 3D models (GLB), 2D effect and world art, reference composites and design images. Six of its design images are the same files as `art/store/` and are kept only there.
