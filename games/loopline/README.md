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

Tap the board, click **Release car**, or press **Space** or **Enter**. A deliberate tap or click launches one visible queued car from its current position. An input made before a car is visible expires immediately. Later chapters stage spare vehicles off-board and feed them into the visible queue. Its counter always shows the full remaining count. A collision ends the round and opens **Retry**.

Normal cars and heavy trucks stay in circulation. Taxis and delivery trucks leave after at least one and two laps respectively. Ambulances and police leave at their first available exit. Police, fire trucks, and garbage trucks convert nearby eligible traffic. Fire and garbage trucks keep their patrol lap. Vehicles assigned to exit carry a roof marker matching the level’s exit color. The roadside signal shows whether the ramp is clear.

**Continue** opens the next unlocked level. **Map** pages through unlocked chapters and supports replays. The **Skins** panel lists role-specific choices earned by clearing milestone levels. Progress, tutorials, and selected skins are saved locally, and existing level completions retain their IDs. Drag on the board to orbit and tilt, pinch on touch screens to zoom, or use right-drag or Shift-drag vertically to zoom with a mouse. **View** offers buttons and Reset.

## Assets and verification

See the [asset manifest](docs/LOOPLINE-ASSET-MANIFEST.md) for the 21 active vehicle GLBs and the road, Nature, Suburban, Commercial, and Industrial assets. The [implementation notes](docs/LOOPLINE-IMPLEMENTATION.md) document role timing, camera and scene composition, and verification coverage.

`node games/loopline/scripts/verify-levels.mjs` replays a winning sequence for all 120 levels at 60 FPS using actual game inputs. Use `?unlock` to inspect chapters in local development, `?level=120` to load the finale, or combine a level with `&autoplay&speed=8` to observe a solution. These switches are practice tools and do not write progression.

## DareHop New game form

| Field | Value |
|---|---|
| Title | LOOPLINE |
| Short description | Time each release and merge the whole queue into a moving traffic loop. |
| Description | A 3D traffic timing puzzle with 120 handcrafted levels. Merge cars into moving traffic and watch for green exit cars and police. |
| Controls | Tap or click the board or Release car. Space and Enter also release. |
| Category | Puzzle |
| Tags | traffic, timing, cars, one tap |
| Orientation | Both |
| Devices | Desktop, Mobile |
| Language | en |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | `cover.webp`, captured from the prototype |

Use the DareHop developer console to upload `release/loopline-0.6.1-darehop.zip` and run the build checks before submitting for review.
