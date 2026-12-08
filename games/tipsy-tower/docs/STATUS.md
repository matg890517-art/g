# Tipsy Tower (our Bloxorz) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/tipsy-tower-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/bloxorz-play-study.md. Requirements: https://claude.ai/artifact/1iqsvgnXZfZWb2HqhWBEtd

Session 7, week of 7 Dec 2026. Working name "Tipsy Tower" (final name open). Built on the DareHop game shell 1.0 (`src/darehop/`). Test site: https://matg890517-art.github.io/g/play.html?g=tipsy-tower

## 0.9.0 — 7 Dec 2026 (v1.0 candidate, waiting for owner play)
- Real 3D (Three.js + TS + Vite) rolling-block puzzle, 15 own levels (1–12 hand-made, one idea each; 13–15 found with `scripts/gen.ts` and picked by hand): standing / lying tower, thin ice, soft buttons, heavy plates, toggle/open/close bridges, split pad with 2 cubes (swap, join).
- Undo always free (also after a fall), restart, hint = next solver move (1 free per level, then 30/60/120… Coins), skip after 5 fails, stars vs solver best, saves with merge, Coins (+20 first clear, +5 replay, +10 first 3 stars).
- HTML overlay: title, level select, HUD, d-pad, swipe, tap-a-cube, pause, win, Coins popup. Art all in code (3D shapes + canvas textures, SVG icons, cover from a render + Fredoka).
- Test tools: `?unlock ?level=N ?autoplay ?speed=N ?bg=flat` (`?seed` unused, `?edit` planned for v1.1); console `__blox` (goto, win, lose, move, swap, solve, state, memory). `npm test` 38 tests: doc cases 1–10 + every level solved, replayed and best checked.
- Checks 6/6 (0.9 MB, 10 files); Chrome landscape and portrait, no console errors; `?autoplay&speed=8` cleared all 15 levels with 3 stars; pause/resume/mute; rotation keeps state; 26 draw calls; memory flat over 10 restarts.
- Not checked: a real phone or tablet; sound by ear.

## Open questions
Final name; hint price 30; 3 or 4 Coin packages; goal tile holds a lying tower (our choice, CHOICES.md #2).

## Next (v1.1 from 14 Dec)
9 more levels (24); in-browser editor (`?edit`).
