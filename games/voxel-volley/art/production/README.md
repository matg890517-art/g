# Voxel Volley — production asset base

Original Voxel Volley artwork and new modular UI/3D assets. The attached Tank Fury reference pack was inspected only to understand its procedural 3D architecture and coverage; no Tank Fury source code, artwork, screenshots, tools or vendor modules are included here.

## Contents
- `branding/`: cleaned original logo.
- `ui/buttons/`: six cleaned original glossy blank pill sprites; scalable rounded/square/wide alternatives and states (PNG + SVG).
- `ui/health/`: player/enemy blank cards, portraits, empty track, independently clipped fill colors.
- `ui/icons/`, `ui/badges/`, `ui/meters/`, `ui/tabs/`, `ui/panels/`: standalone icons, blank number badge, segments, tabs and panels.
- `tanks/`, `environment/`, `vfx/`: cleaned supplied artwork, including high-resolution hero render. The locked blue image has a lock baked in; use the blue GLB for unlocked gameplay.
- `models/`: 14 newly authored modular GLBs. Tank hull, turret and barrel pivots, wheels and treads are named; each wall brick is a separate node. Models are simple block approximations, not mesh reconstructions of the concept renders. No animation or collision simulation is included.
- `reference_composites/`: original labeled button and HUD composites for style comparison only. Values and text are baked; do not use them for interactive HUD. The source enemy-health composite has a green fill; use the red dynamic fill instead. Some source composites do not match all requested values (e.g. upgrade segments).
- `design-reference/`: our own earlier screen designs and covers, not production sprites.
- `demo.html`: offline interactive layered UI demo; open locally in a browser after extracting the ZIP. Demonstration prices only.
- `manifest.json`: individual PNG dimensions, provenance, extraction source rectangles, padding and upscaling information.
- `previews/`: visual inventories on dark backgrounds.

## Health card construction
At a nominal 640 × 200 design size, draw `ui/health/player_card.png` or `enemy_card.png` first. Place portrait in [24,32,195,132], live name at [235,22,380,58], and `track.png` at [235,91,365,65] (x,y,w,h). Put the fill inside the track with 3% horizontal and 10% vertical inset. Clip the full-size green/red fill to the current normalized health, without stretching it. Draw the percentage above the fill, centered in the track, including at zero health. The text must be live HTML/canvas text (Baloo 2 ExtraBold or a rounded bold fallback; use white with navy stroke). No font is bundled. Use scale-independent layout, and keep the card aspect ratio. See `demo.html`.

## Other assembly
- Weapon button: blank blue/purple square, standalone icon, live label, independent yellow badge with live count. Place the badge as an overlay, outside the top-right of the button; allow overflow and reserve its space in parent layout. The reference composites are not used.
- Hangar: blank row + icon + live name/level + 10 segment images + blank price button and coin icon + live price. Fill exactly the current level count.
- Fuel: dark frame + icon + text + segments; configure segment count in game rules. Coin counter, mission/wind/angle pills and victory reward likewise use live text.
- `pill_*` images are the actual extracted sheet shapes; preserve their aspect ratio, or use reconstructed vector alternatives for varying proportions. SVG variants have states normal, hover, pressed; generic disabled provided. Pressed and hover are deliberately simple visual states.
- No copied game logic or fonts. Add your own input, physics, economy, animations, responsive layout, and sound. 3D assets use +Y up and +Z forward, arbitrary game units. Rotate `turret_pivot` around local Y, `barrel_pivot` around local X (negative X pitches upward); individual wheel/track meshes are not animated. `models/models.json` lists nodes.

## Extraction and quality notes
The supplied sheets are low-resolution flattened raster assets with noisy alpha. The isolated cuts retain selected connected foreground regions and their near-edge antialiasing; detached alpha speckles are discarded. Multi-piece effects retain meaningful separated components. A 10-pixel source-space margin was added, and most cuts are resampled 2× for convenient import (not new native detail). Original sprite art retains its own highlights/texture; vector supplemental layers are clean approximations, somewhat flatter than source art. All 184 individual asset PNGs have fully transparent outermost edges; this is an edge check, not a guarantee of perfect matting or exact visual matching. GLBs were reloaded with trimesh; in-engine render/rig testing remains to be done. No audio, complete game code or production animation set is included.
