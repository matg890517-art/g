# Tipsy Tower — choices made without the requirements doc

Requirements doc: "Bloxorz — play study and requirements (DareHop)". Everything below is Claude's choice; the owner can change any of it.

| # | Area | Choice | Why | Easy to change? |
|---|---|---|---|---|
| 1 | Name and theme | **Tipsy Tower**: a coral toy tower with a small face, warm stone tiles floating in a dawn sky. Ice, wooden planks, round buttons, square plates, twin-ring split pad, glowing hole. | The rules say own name and theme; final names are still an open owner decision. | Name: `darehop.json`, `index.html`, title in `ui.ts`, cover (`tools/make-art.ts`). |
| 2 | Goal tile | The hole holds a lying tower or a cube like floor; only a standing tower drops in and wins. | Kinder and easy to explain; the doc only fixes "win = standing on the hole". | One line in `rules.ts` (`solid`). |
| 3 | Fragile tiles | Shown as **thin ice**: holds a lying tower and cubes, breaks under a standing tower. | Same rule as the doc's orange tiles, in our theme. | — |
| 4 | Split pad | Works only under a standing tower (like a heavy switch). Cubes press round buttons only. Side by side, cubes join into a lying tower. A cube can't step onto the other cube. | Doc case 6; standing-only keeps it from firing by accident. | `rules.ts` step 3. |
| 5 | Switch → bridge colours | Each switch has its own colour; its bridges carry a strip of that colour, and closed bridges show a faint outline in that colour. | The doc mentions flashing marks; a fixed colour is readable on phones and never flashes. | `palette.ts` `switchColors`. |
| 6 | Switch firing | A switch fires every time a move ends on it (rolls always leave the cells they covered, so there is no "standing still on it"). A closing bridge drops a tower that lies on it. | Simple, testable rule. | — |
| 7 | Falls | Fall → "Oops!" → the level restarts at once; **Undo still works** and goes back to just before the fall. Falls and restarts (after at least one move) count as fails for the skip rule. | Doc: "Keep instant restart, plus an undo". | `game.ts` `onFall`. |
| 8 | Help rule | Hint = an arrow for the next move of the shortest route from where the player is. First hint per level free, then 30, 60, 120 … Coins. If there is no route from here, the hint says "Undo or restart" and costs nothing. Skip free after 5 fails. No revive (undo covers it). | Week-wide help rule (owner decision 6 Dec). | `HELP` in `game.ts`. |
| 9 | Coins | First clear +20, replay +5, first 3 stars +10. | Sized so 15 levels pay 450 Coins; see COIN_PACKS.md. | `COINS` in `game.ts`. |
| 10 | Stars | 3 = moves ≤ best, 2 = ≤ best + 30% (rounded up), 1 = finished. Moves count per level; swaps are free. | Doc test case 9. | `starsFor` in `rules.ts`. |
| 11 | Levels 1–12 | Hand-made, one idea per level, checked by the solver. | Doc: teach inside the first stages. | `src/core/levels.ts`. |
| 12 | Levels 13–15 | Found with `scripts/gen.ts` (search on route length with required features), then picked by hand. | Fast way to get hard, fair puzzles; the same tool makes v1.1's 9 extra levels. | Replace the map text. |
| 13 | `?edit` (level editor) | **Not in v1.0.** Levels are a text format (`parse.ts`) with `npx tsx scripts/levels.ts` (solve + check) and `scripts/reach.ts` (where the tower can get). | Week-1 cut; the editor comes with v1.1's extra levels. | — |
| 14 | `?seed` | Accepted but unused: the game has no randomness. | Rules allow dropping a switch that makes no sense. | — |
| 15 | `?bg=flat` | Plain sky, no clouds, no shadows, pixel ratio 1. | Skill rule for 3D games. | `main.ts`, `World`. |
| 16 | Camera | Fixed orthographic view from the front-left, a little tilted, reframed for landscape and portrait between the HUD bars. Swipes are matched to the board's on-screen directions. | Readable on phones; no camera controls to learn. | `VIEW` in `world.ts`. |
| 17 | Controls | Arrows/WASD, Space/Tab swap, Z undo, R restart, H hint, Esc/P pause; swipe; on-screen arrows always shown (also on desktop, for mouse players); tap a cube to pick it. | Doc: swipe, on-screen arrows, tap to swap. | `ui.ts`, `game.ts`. |
| 18 | Tips | One-line tip per level (levels 1–10 always, later ones until cleared); it hides on the first move. | Doc: teach in the first stages, not 9 pages. | `tip` in `levels.ts`. |
| 19 | Score sent to DareHop | stars × 1000 + (999 − moves). | A whole number that ranks better runs higher. | `onWin`. |
| 20 | Sound | Short synthesized sounds (no files): roll, button, split, join, fall, win. No music in v1.0. | No sound brief yet; keeps the build tiny. | `game.ts` `sfx.play` calls. |
| 21 | Art | Everything drawn in code: 3D shapes and canvas textures (`src/render`), SVG icons (`src/ui/icons.ts`), cover from a game render + the title as Fredoka outlines (`tools/make-art.ts`). Font: Fredoka (SIL OFL), bundled. | Plan: "art drawn in code" for this game. | — |
