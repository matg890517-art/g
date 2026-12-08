# Spin Rally — design and asset package

Based on `spin-rally-chatgpt-prompts.md` and `spin-rally-0.9.0-source.zip`. Original artwork for Spin Rally. The 3D table, bats, worlds and physics remain code-rendered; screen PNGs are visual mockups, not full-screen runtime textures. No reference-game artwork was copied.

## Contents
- `designs/landscape/`: 8 separate 1920×1080 PNG screens.
- `designs/portrait/`: 8 separate 1080×1920 PNG screens.
- `assets/icons/`: 5 individual 512×512 transparent PNG icons: rally button, coin, and 3 world badges.
- `assets/bats/`: 8 optional transparent 512×512 collection thumbnails matching `src/core/content.ts` IDs, colors and patterns.
- `assets/ui/`: 9 optional transparent PNGs: 4 blank button backgrounds, 2 star states, pause, sound, back. Keep text live in HTML; do not bake labels into buttons.
- `source-svg/`: editable vector artwork for the screen mockups and individual UI pieces. PNG export does not require any fonts at runtime. Mockup typography is Comfortaa Bold, a rounded approximation of Fredoka; the game continues to use its own bundled Fredoka. No font files are distributed in this package.
- `drop-in/public/cover.png`: generated cover illustration, 1200×675, no subtitle, less than 2 MB. Copy this over the existing `public/cover.png`.
- `drop-in/public/art/`: optional icons, bat thumbnails and UI graphics. These are not wired into the game automatically.
- `asset-manifest.json`: exact paths, sizes, modes, alpha checks and file sizes.

## Prompt mapping (both orientations)
| Prompt | File stem |
|---|---|
| 1 Home | `home` |
| 2 Arcade HUD | `arcade-hud` |
| 3 Level 3 result | `level3-complete` |
| 3 Clover concept | `level3-clover-concept` |
| Source-aligned unlock timing | `level5-clover-source-accurate` |
| 4 Classic result | `classic-result` |
| 4 Classic HUD | `classic-hud` |
| 5 Bats collection | `bats` |
| 6 Rally button | `assets/icons/rally-button.png` |
| 7 Coin | `assets/icons/coin.png` |
| 8 Badges | `assets/icons/world-garden.png`, `world-harbour-pier.png`, `world-night-rooftop.png` |
| 9 Cover | `drop-in/public/cover.png` |

## Integration notes
1. Copy `drop-in/public/cover.png` to the project. The existing Vite/postbuild pipeline already expects this file.
2. Optionally copy `drop-in/public/art/` into `public/art/`; use relative `./art/icons/...` paths in DOM/CSS when appropriate for a nested hosting base. Keep the existing semantic buttons, accessibility labels, game rendering and dynamic scores.
3. `src/ui/style.css` already defines the source palette. `src/ui/views.ts` currently draws bat thumbnails, stars and buttons using SVG/HTML; only replace the particular pieces you want. The PNG icons are optional, not mandatory replacements for existing vector code. The generated cover is the only required replacement from the prompt file.
4. Use the mockups as layout references; their background is vector concept artwork, not a screenshot of the Three.js stage. The cover was generated separately as an illustration.
5. The prompt's Level 3 Clover card is retained as a concept, but the game's real Clover reward unlocks on the Garden Court final (level 5), with a base 50-coin reward. Use the level-5 mockup for real unlock timing. Do not change economy or progression to fit the level-3 concept.
6. The Bats collection uses the exact in-game prices (120, 200, 320, 500) and a sample state with Starter selected and Clover owned. The Classic scoreboard and Arcade HUD use the requested sample values, not saved-game data.
7. All PNGs have been checked for dimensions; every individual asset has real transparency. No checkerboards or solid background rectangles behind the assets. The cover has been checked for size. No live build/test was run for the art-only changes.
