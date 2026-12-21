# LOOPLINE

LOOPLINE is a one-touch 3D traffic puzzle with 120 authored levels across ten chapters. Release the next vehicle into moving traffic, use each special vehicle’s exit rule, and avoid contact. The [V4 specification](docs/LOOPLINE-V4-SPECIFICATION.md) contains the authored source tables.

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

Open the URL printed by Vite. The production build goes to `dist/`, the GitHub Pages build to `dist-pages/`, and the release command writes the DareHop and committed source ZIPs under `release/`.

## How to play

Select **Tap to start** to continue. Open **Map** and drag across the single row of 120 levels to pick an unlocked level. During play, tap the board, click **Release car**, or press **Space** or **Enter**. A deliberate tap or click launches one visible queued car from its current position. Fast taps can release multiple visible cars in succession. A tap before the next car is visible is discarded; tap again once it is ready. Later chapters stage spare vehicles off-board and feed them into the visible queue. Its counter always shows the full remaining count. Tap the result card to restart after a collision or advance after a win.

Taxis take the next available exit after one full lap, and delivery trucks after two. Ambulances and police take the first available exit. Police marks one eligible car ahead, fire trucks mark up to two ahead, and garbage trucks mark one behind. Only unmarked normal cars, including cosmetic skins, can be selected. Marked cars keep their model and change to the roadside sign’s pass color. Open **? / How to play** in the gameplay toolbar for merge timing, exits, vehicle rules, and skins.

**Continue** opens the next unlocked level. **Map** shows all 120 levels in one draggable row and supports replays. **Back to game** returns to the same round without resetting it. The **Skins** panel shows each role’s choices with a thumbnail. Tap an unlocked skin to equip it; locked skins show the level to clear. Before the first release, use the arrows beside the gameplay vehicle preview to switch among unlocked normal-car skins. Progress, tutorials, and selected skins are saved locally, and existing level completions retain their IDs. Drag the board to orbit through any direction, including underneath. With a mouse, scroll to zoom around the cursor, middle-drag or Alt-drag to pan, and right-drag or Shift-drag to zoom. On touch screens drag with one finger to orbit, then use two fingers to pan, pinch to change scale, or twist to roll. The zoom range is 0.33× to 4×. On a keyboard, arrows orbit, WASD pans, Q/E rolls, +/− zooms and 0 resets. **View** also offers a Reset button. Tap or press Space to release a car.

## Assets and verification

See the [asset manifest](docs/LOOPLINE-ASSET-MANIFEST.md) for the 21 active vehicle GLBs and the road, Nature, Suburban, Commercial, and Industrial assets. The [implementation notes](docs/LOOPLINE-IMPLEMENTATION.md) document role timing, camera and scene composition, and verification coverage.

`node games/loopline/scripts/verify-levels.mjs` replays a winning sequence for all 120 levels at 60 FPS using actual game inputs. Use `?unlock` to inspect all levels in local development, `?level=120` to load the finale, or combine a level with `&autoplay&speed=8` to observe a solution. These switches are practice tools and do not write progression.

## DareHop New game form

| Field | Value |
|---|---|
| Title | LOOPLINE |
| Short description | Time each release and merge the whole queue into a moving traffic loop. |
| Description | A 3D traffic timing puzzle with 120 handcrafted levels. Merge cars into moving traffic and watch for green exit cars and police. |
| Controls | Tap or click the board or Release car. Space and Enter also release. |
| Main category | Puzzle |
| More categories | Car, Skill, Casual, One Button, Touch Friendly, 3D |
| Tags | traffic, timing, cars, one tap, intersection, traffic control, avoid crashes, precision |
| Orientation | Both |
| Devices | Desktop, Mobile |
| Language | en |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | `cover.webp` (1024 × 1024, no title), made from the start screen art |

Use the DareHop developer console to upload `release/loopline-0.8.0-darehop.zip` and run the build checks before submitting for review.

## Versions

- 0.8.0 (2026-12-18): SDK: no rounds or scores; play time from gameplayStart/Stop, from the first car released in a level to the next pause, menu or result card.
- 0.7.1 (2026-12-16): Removed Phaser, which only ran the frame timer; the game now has its own small timer and downloads less. Play is unchanged.
- 0.7.0 (2026-12-15): Added DareHop break ads between a result card and the next round, never during play and not after rounds under 10 seconds.
- 0.6.17 (2026-12-13): Added desktop and portrait downtown start artwork and a matching game thumbnail.
- 0.6.16 (2026-12-12): Built a dense original city on both sides of each track and in the usable space inside each loop, restyled roads with concrete curbs, painted crossings and clearer lane markings, and fixed elevated-road vehicle shadows.
- 0.6.15 (2026-12-12): Moved View beside Skins on the gameplay toolbar while keeping its camera panel in the center of the play controls.
- 0.6.14 (2026-12-12): Put Skins, Restart, Help and Sound on the game toolbar, fixed View between the play controls, and simplified Pause.
- 0.6.13 (2026-12-12): Installed eleven illustrated help cards, a one-tap Skins list with model thumbnails, and clearer level-map states.
- 0.6.12 (2026-12-12): Restored fast launches without saving missed inputs for later.
- 0.6.11 (2026-12-12): Discard taps during an active merge; another car requires a fresh press.
