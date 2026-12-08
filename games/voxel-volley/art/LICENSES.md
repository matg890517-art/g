# Art and font licences

- All 3D models (tanks, ground, walls, crates, barrels, trees) are boxes built in code (`src/render`). No model files.
- All sounds are generated with Web Audio at run time (`src/platform/sfx.ts`). No sound files.
- Font: **Baloo 2** by The Baloo 2 Project Authors, SIL Open Font License 1.1 — `src/fonts/` (latin subset, weights 600 and 800, from the @fontsource/baloo-2 npm package). Licence: https://openfontlicense.org
- `art/store/*.png`, `public/cover.png`, `public/icon-*.png`: made for this game by the owner with ChatGPT (7 Dec 2026), our own art. Checked: the icon has real transparency (no painted checkerboard).
- UI and effects: `art/assets-v3/` (the owner's v3 set, 7 Dec 2026: SVG masters + PNG; re-delivered in the owner's `voxel-volley-0.15.0-asset-pack`, 8 Dec 2026, with the chest icon added), rendered to the PNGs in `src/assets/ui` by `tools/import-ui-png.mjs` (since 0.18.0; no SVG ships). Its 2D effect art is not used (all world effects are 3D cubes in code).
- `art/icons-png/` (since 0.20.0): armor, coin, firepower, fuel, star_gold and wrench PNGs from the owner's default package (`voxel-volley-assets.zip`, cut-outs from the owner's approved design images), used by `tools/import-ui-png.mjs` in place of the v3 SVG renders; the empty star is made from star_gold.
- From the same pack, not used by the game: `art/hires-png/` (4× PNG exports of the v3 SVGs), `art/3d/` (GLB models exported from this game's own procedural geometry and palettes; no outside art), `art/previews/`, `art/asset-pack/` (its README, UI recipes, manifest). The pack's fonts, store images and source copies are the same files as in this repo and are not duplicated.
- 0.16.0 used the owner's production asset set (`art/production/`); removed in 0.17.0 (the owner chose the 0.15.0 pack). It is in git history at the 0.16.0 commit.
