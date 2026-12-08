# Voxel Volley 0.15.0 — Asset Pack

This is a standalone art package assembled from the uploaded `voxel-volley-0.15.0-source.zip`.
It preserves the project's approved V3 art and adds standalone 3D model exports derived from
the game's procedural Three.js geometry.

## Contents

- **UI / 2D:** 132 original transparent PNG sprites, 127 SVG masters,
  plus 127 4x PNG raster exports from the SVG masters.
- **3D:** 57 GLB models: 8 tank variants/targets, props, projectiles,
  voxel VFX building blocks, and world-specific terrain/walls/scenery for all 7 worlds.
- **Fonts:** Baloo 2 Latin weights 600 and 800 from the project.
- **Design references:** 8 approved cover, home, HUD, Hangar and Victory images.
- **Source references:** original TypeScript model, terrain, palette, effects and UI kit files.

## Important source finding

The game itself builds tanks, terrain, walls, scenery, projectiles and effects procedurally in
Three.js. It does not load standalone model files. The GLBs in `3d/models/` are additional
reusable exports reconstructed from the actual source geometry and palette definitions. They
are optional assets for another engine or a future refactor; they are not required by the current
Vite build.

## Main folders

- `art/assets-v3/` — approved original V3 PNG + SVG assets, plus the chest icon used by the runtime.
- `art/hires-png/` — 4x raster exports of all SVG masters.
- `art/store/` — approved screen and cover design references (not sprite sheets).
- `3d/models/` — GLB files with vertex colors and no external texture dependencies.
- `3d/model-manifest.json` — model paths, geometry counts, node names, skin colors and pivots.
- `3d/world-palettes.json` — exact source palette colors for Meadow, Canyon, Snow, Ember,
  Autumn Woods, Misty Marsh and Crystal Peaks.
- `3d/source/` and `source-reference/` — original code references and rendering helpers.
- `fonts/` — Baloo 2 font files.
- `previews/` — UI, screen and 3D model previews.

## Tank GLB controls

- Up: **+Y**
- Forward: **+Z**
- One tank voxel: **0.26 world units**
- `TankRoot`: move/rotate the complete tank.
- `Hull`: fixed body and tracks.
- `TurretPivot`: rotate for turret yaw.
- `BarrelPivot`: child of turret; rotate for barrel elevation.

Pivot values are documented in `3d/model-manifest.json`.

## Quality checks

- Original V3 PNGs were checked for genuine RGBA alpha and transparent exterior edges.
- SVG masters were rasterized independently; no screenshot crops were used to make the individual sprites.
- All GLB files were re-imported with trimesh after export and checked for non-empty geometry.
- The PNGs remain separate assets. The contact sheets in `previews/` are for browsing only.

## License and usage

- Game artwork is documented in `art/LICENSES.md` as owner-created Voxel Volley artwork.
- Baloo 2 is under SIL Open Font License 1.1; see the project's license note and
  https://openfontlicense.org.
- This package does not include Tank Fury artwork or source.
- The 3D GLB exports are generated from the Voxel Volley project's own code geometry.
- Audio is generated at runtime with Web Audio; no audio files are present in the source project.

## Integration

Start with `UI-LAYER-RECIPES.md`. For the current HTML UI, the original source helper is
`source-reference/src__ui__kit.ts`. For Three.js model integration, load a tank GLB as a scene,
then animate `TurretPivot` and `BarrelPivot` independently.
