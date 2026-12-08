# Choices made without the requirements doc

Requirements doc: "Panda: Bubble Shooter — reverse requirements (DareHop)" (https://claude.ai/artifact/6zUn74ndfTR66a7xQCnzQq), plus the week-1 cut and help rule in `claude/15-games-session-starters.md`.

| # | Choice | Why | Owner can change to |
|---|---|---|---|
| 1 | Name **Puffling Pop**; baby puffins ("pufflings") in bubbles, Mama Puffin shoots from a clam shell; chapter "Cliffside" | Own name and theme, nothing from the reference | Any name; the theme is in art and 6 short texts |
| 2 | Landscape **and** portrait (the doc said portrait) | Rules for every game ask for both; the field stays a tall column, HUD moves to the sides in landscape | Portrait only |
| 3 | Level format is our own text grid (`r g b y p`, `@` = puffling, `1–5` = iced colour, `S` = stone, `.` = empty), not the doc's JSON list | Easier to read and edit by hand; `src/logic/level.ts` | JSON export can be added |
| 4 | 20 levels made with a seeded layout tool (`scripts/gen-levels.ts`), then kept as plain data; shots tuned with a "human-like" bot (coarse aim, ±1.5° error) for a win rate that falls from about 100% (level 1) to about 65% (level 20) | Week-1 cut is 20 levels with stone + ice; hand tuning 20 levels by eye is slow | Hand edits in `src/levels/levels.ts`, then `npm test` |
| 5 | New types: stone from level 6, ice from level 11; level 16 and 20 are tall (scrolling) | "New type every 6–8 levels" from the doc | — |
| 6 | Scores: pop 10, fall 20, freed puffling +100, each shot left +50 on a win. Stars: 1 = win, 2 and 3 at per-level score targets set from bot runs | Doc keeps stars from score targets; numbers are ours | Different weights |
| 7 | Ice is a solid block (as in the approved art) that hides a colour bubble; it cracks when a bubble next to it pops, and the colour shows | Doc only says "has to be broken first"; the art's ice is opaque | Ice breaks on any hit; show the colour through the ice |
| 8 | Queue: colours still on the board (iced colours only when nothing else is left) | Standard, keeps the game fair | — |
| 9 | Help rule: 1 free hint per try, then 30/60/120 Coins; 1 free +5 shots per try, then 40/80/160; free skip after 5 failed tries; swap always free; no undo (no such move in this genre) | Week help rule; prices are ours | Prices in `src/logic/game.ts` (`HELP`) |
| 10 | A hint shows the best shot as a gold path with a ghost bubble (and swaps first if the next bubble is better) | Hint must be useful in one look | — |
| 11 | Coins: +10 per new star, +5 for a replay win, 50 welcome gift | Small economy, game finishable without buying | `src/game/save.ts` (`EARN`, `START_COINS`) |
| 12 | A fail counts when the player leaves a lost try (Try again, Restart, Levels), not when the out-of-shots popup opens | Taking the free +5 shots and winning shouldn't count as a fail | — |
| 13 | On a win the remaining bubbles drop for show only (no extra score) | Clear end moment without changing the numbers | Score them |
| 14 | Sounds are made in code with WebAudio | No sound files to license | Generated sound files |
| 15 | Aim limits 10°–170°; collision distance 1.62 radii (a little under touching) so shots slip through tight gaps | Feels fair, no stuck shots | `src/logic/shot.ts` |
| 16 | `?edit` (level editor) is not in v1.0 | Week-1 time; levels are text and easy to edit by hand | Add in v1.1 with the 40-level scope |
| 17 | DareHop "player signed in/out" shows a small banner with Reload / Later | No browser dialogs inside DareHop's frame | An in-game popup in the game's style |
| 18 | **Pufflings have no colour** (clear bubbles, as in the approved designs): a pop of any colour next to a puffling frees it, and so does falling. Pufflings never count toward a match. All 20 levels were re-tuned for this | The reference puts its babies in coloured bubbles; the approved art shows clear bubbles, so the rule follows the art | Coloured puffling bubbles (old rule; one line in `board.ts` plus a level re-tune) |
| 19 | Backgrounds and the logo are drawn in code in the designs' style (sunset sky, sea, layered cliffs, lighthouse, grassy ledge); the designs are references only, with HUD baked in | The art pack has no clean background or logo PNG | Drop in ChatGPT backgrounds (B11/B12) and a logo PNG when they exist |
| 20 | Pause, level complete, out of shots, tips and Coins popups keep our own panel style (cream panel, blue border, orange ribbon) with the art pack's buttons | No popup designs were in this art batch | Restyle when A4–A8 designs arrive |
| 21 | Level select: 4 levels a row on a winding path, level 1 bottom right, current level gold, locked levels grey with a lock (the design's layout, our own counts) | Designs show the look; row counts differ between them | — |
