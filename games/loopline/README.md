# LOOPLINE

LOOPLINE is a one-tap 3D traffic puzzle for DareHop. Starter Circuit contains 12 handcrafted levels, from a simple circle to elevated figure eights and a keyhole finale. Release queued cars into moving traffic and time each merge to avoid a collision.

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

Tap the board, click **Release car**, or press **Space** or **Enter**. Watch the cars approaching the merge before releasing. After the optional 150 ms assist on the first tap, the next car attempts its merge as soon as the release slot opens. Up to two additional inputs can wait for the cooldown. Cars on the loop keep their spacing. Cars that collide slide, bounce, or spin before settling. Other cars keep driving and can hit the moving wrecks while **Retry** is available. The height of each car keeps upper and lower bridge traffic separate.

Green exit cars start appearing in Level 6. They drive one full lap, then leave at the exit arrow. Police arrive in Level 10. A police car turns the nearest eligible ordinary car ahead green, then takes the exit itself after a full lap. The level waits for both cars to clear the ramp.

**Continue** unlocks and opens the next level. The **Map** shows completed, available, and locked levels. Completed levels can be replayed. **Pause** offers Resume, Restart, and Return to Map. Progress is saved in this browser under `darehop.loopline.progress`.

Use **View** to rotate the board in 30-degree steps, cycle through three tilt angles, or zoom in and out. **Reset view** restores the original framing. The camera selection carries between levels during the current session.

## Assets

- `public/kenney/cars/` contains `sedan.glb`, `taxi.glb`, `suv.glb`, `hatchback-sports.glb`, and `police.glb`. Their original `Textures/colormap.png` remains beside the GLBs. `Textures/exit-colormap.png` is a green paint variant.
- `public/kenney/roads/` contains `construction-cone.glb` and its palette. Road surfaces follow the procedural track geometry.
- `public/kenney/nature/` contains `tree_pineSmallA.glb` and `rock_smallA.glb`. `public/kenney/suburban/` contains `tree-small.glb` and its palette.

All four supplied Kenney CC0 license files are preserved. Keep the texture paths relative to their GLBs. No asset preparation is needed.

## Testing levels and rounds

In local development or DareHop's test portal, append `?unlock` to make every node playable, `?level=9` to open Figure Eight, or `?level=12&autoplay&speed=8` to watch the finale. Direct-level and unlocked practice sessions leave the saved progression alone. Live DareHop disables these switches and the `window.__loopline` test helper.

The [implementation notes](docs/LOOPLINE-IMPLEMENTATION.md) list the twelve levels, vehicle roles, route mechanics, and verification checklist.

## DareHop New game form

| Field | Value |
|---|---|
| Title | LOOPLINE |
| Short description | Time each release and merge the whole queue into a moving traffic loop. |
| Description | A 3D traffic timing puzzle with 12 handcrafted levels. Merge cars into moving traffic and watch for green exit cars and police. |
| Controls | Tap or click the board or Release car. Space and Enter also release. |
| Category | Puzzle |
| Tags | traffic, timing, cars, one tap |
| Orientation | Both |
| Devices | Desktop, Mobile |
| Language | en |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | `cover.webp`, captured from the prototype |

Use the DareHop developer console to upload `release/loopline-0.4.3-darehop.zip` and run the build checks before submitting for review.
