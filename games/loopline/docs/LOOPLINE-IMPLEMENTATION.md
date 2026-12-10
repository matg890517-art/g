# LOOPLINE implementation

The DareHop monorepo had no LOOPLINE scene. Its Spin Rally project already used Three.js 0.187 and Vite. LOOPLINE is a new workspace package following the repo's development, Pages, release and SDK conventions. The [original brief](LOOPLINE-REQUIREMENTS.md) is retained as supplied.

| Files | Responsibility |
|---|---|
| `src/main.ts`, `src/platform.ts` | Phaser 4 headless scene and single frame loop, input, UI, SDK loading and round lifecycle, host pause/resume |
| `src/paths.ts`, `src/traffic.ts` | World-distance paths, deterministic simulation, queue, safe release, contact, retry and win |
| `src/vehicles.ts`, `src/stage.ts` | GLB loading, normalized vehicle instances, wheel animation, procedural road, orthographic Three.js stage |
| `index.html`, `src/style.css` | Responsive HUD and result dialogs |
| `vite.config.ts`, `scripts/zip.mjs` | Relative Vite builds, DareHop SDK paths and packaging |
| `tests/traffic.test.ts` | Simulation and geometry regressions |

## Scene and movement

A fixed orthographic camera looks down on the board at a three-quarter angle. Resizing changes its frustum without rotating the camera. Phaser supplies frame deltas and Three.js renders inside the same update. Time steps are capped at 50 ms. The track is a circle with an exact 5.55-unit radius and a tangent entry made from a straight segment and a cubic Bézier curve. A sampled arc-length lookup converts entry distance to position. The matching tangent and carried frame overshoot keep the merge continuous. Heading uses the shortest angular delta around world Y and the vehicle stays level.

`paths.ts` defines the 1.86-unit road width, 1.14-unit normalized vehicle length, 1.32-unit queue spacing and 1.675-unit run from the stop line. `traffic.ts` sets loop and entry speed to 4.05 world units per second. Retry restores the same starting traffic positions and queue order. Safety projects loop cars forward by the entry run and checks circular gaps against 1.65 units. The first tap may wait up to 150 ms. During a merge up to two requests can be held and evaluated separately at the next release opportunities. The next release can start after about 0.41 seconds when a safe gap is available. The contact threshold is 1.24 units on the loop and in the final shared approach. The final car must finish its merge to win.

## GLB inspection

The loader uses the same Three.js release as the renderer. The GLB scene nodes, translations, mesh bounds and textured material were inspected for all four cars. Each names its two forward wheel nodes `wheel-front-left` and `wheel-front-right` and places them along +Z. Police also has a front grille child on +Z. All use +Y up and zero forward correction. The four separate road wheels have an X axle and a native 0.30-unit radius. The SUV has a body-mounted spare wheel whose transform stays fixed. A uniform scale sets the model length to 1.14 units, preserving the original widths and proportions. The bounding box centers the model horizontally and sits its lowest point on the road. Cached scene clones share geometry and materials. Each road wheel rolls by travelled distance divided by its scaled radius. Retry reuses those instances.

The two packs each reference their own external `Textures/colormap.png`. The supplied PNGs are included beside the selected models. The roads themselves are ribbons so the circle and entry can use continuous curvature. The City Kit Roads cone is the only road-kit model used. The release ZIP retains the licenses byte for byte under `License.md` so the DareHop URL scanner treats them as documentation.

## Verification checklist

- Run `pnpm --filter loopline test` for ten laps and cardinal tangents, consistent speed and spacing across 30/60/120 FPS, safe and rejected launches, collision, buffer limits, restart, and full-queue completion.
- Open the board at desktop and phone sizes. Watch cars face their direction of travel on all four sides and traverse the entry without a jump. Resize during play and confirm the full road and queue remain visible.
- Tap once when the status shows an open gap. Tap again when it shows a closed gap. Check for a held car and wait feedback. Pause and resume, then use the local collision helper and retry several times.
- Run with `?autoplay&speed=8` and confirm completion follows the last merge. Check DevTools for missing GLBs, palettes, errors, and repeated canvases.

The collision effect freezes traffic, shows both wrecks with debris and smoke, then reveals Retry. The simulation passed 16 automated tests. Headless Chromium was used to check release input, pause/resume, collision, repeated retries, autoplay, asset loading and console output in desktop and mobile layouts. The Pages build also passed SDK initialization, host pause and resume, round restart, and resize checks in the repository test portal. The release ZIP passed all six checks from the repository’s copy of the DareHop validator. The prototype has one level with a cosmetic police car. Contact is longitudinal, and each loop car runs at the same speed. An unsafe input is blocked, so the local collision helper is the reproducible way to exercise the failure UI. Physical phone performance and the live DareHop console still need verification.
