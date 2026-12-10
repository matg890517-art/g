# LOOPLINE

A one-tap 3D traffic puzzle for DareHop. One deterministic prototype level starts with three moving cars and a queue of seven. Release cars into gaps until the last car joins the loop.

## Run from the repository root

Use Node.js 22 or later and pnpm 10.18.0.

```sh
pnpm install
pnpm dev loopline
pnpm --filter loopline build
pnpm --filter loopline build:pages
pnpm --filter loopline test
pnpm release loopline
```

Open the URL printed by Vite. The production build goes to `dist/`, the GitHub Pages build goes to `dist-pages/`, and the repository release command writes the DareHop and source ZIPs under `release/`. The source ZIP uses the committed version.

## Controls

Tap or click the board, use the **Release car** button, or press **Space** or **Enter** to release the first car. When a gap is too small, the car waits at the stop line. Up to two extra taps are held while a car is merging. Use the pause button to stop traffic temporarily. A collision freezes traffic and shows both wrecks before offering Retry. In an open gap, the next release can start after about 0.41 seconds. All seven cars must merge before the completion screen appears.

## Assets

`public/kenney/cars/` contains `sedan.glb`, `taxi.glb`, `suv.glb` and `police.glb` from the supplied Car Kit. `public/kenney/roads/` contains `construction-cone.glb` from the supplied City Kit Roads. Both CC0 license files and their original `Textures/colormap.png` dependencies are included. Keep those paths relative to the GLBs. No asset preparation is required.

## Testing levels and rounds

Append `?autoplay` to the Vite URL to release each car at the next safe opportunity, or use `?autoplay&speed=8` to accelerate the round. The repository portal supports the same switches. In local development or the fake portal, `window.__loopline.collide()` forces an overlap and `window.__loopline.retry()` resets a round after an outcome. The live DareHop portal disables these tools.

The test suite covers arc-length motion and heading through ten laps, tangent alignment, entry continuity, unsafe taps, the first-tap grace window, buffer limits, contact and retry, and completion at 30, 60 and 120 FPS. See the [implementation notes](docs/LOOPLINE-IMPLEMENTATION.md) for visual checks and known limits.

## DareHop New game form

| Field | Value |
|---|---|
| Title | LOOPLINE |
| Short description | Time each release and merge the whole queue into a moving traffic loop. |
| Description | A single-level traffic timing puzzle with 3D cars. Wait for a safe gap, release the next car, and merge the whole queue. |
| Controls | Tap or click the board or Release car. Space and Enter also release. |
| Category | Puzzle |
| Tags | traffic, timing, cars, one tap |
| Orientation | Both |
| Devices | Desktop, Mobile |
| Language | en |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | `cover.webp`, captured from the game |

Use the DareHop developer console to create the draft, upload `release/loopline-0.2.0-darehop.zip`, and run the build checks before submitting for review.
