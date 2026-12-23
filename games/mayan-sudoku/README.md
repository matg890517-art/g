# Mayan Sudoku

A browser puzzle game with account saves in DareHop and browser-local progress for guests and standalone play. Coins are earned in the game and spent on reserve hints.

- Run `pnpm test` here to check JavaScript syntax and asset references.
- Run `pnpm build:pages` to write the static site to `dist-pages/`.
- Serve this folder or `dist-pages/` with a static HTTP server to play.

Run `pnpm release` in this folder to make `release/mayan-sudoku-<version>-darehop.zip`.
The release loads the DareHop SDK from the host (ads need SDK 1.2; on older hosts the ad buttons are hidden). The Pages build uses the repository SDK for test-portal sessions.

## DareHop listing

Mayan Sudoku · Puzzle · both orientations · desktop, mobile and tablet · English · Everyone · SDK 1.0. The square cover (no title) is in `assets/cover.webp`.

| Field | Value |
| --- | --- |
| Main category | Puzzle |
| More categories | Sudoku, Brain, Difficult, Easy, Relaxing, Touch Friendly |
| Tags | sudoku, numbers, logic, daily puzzle, brain training, classic sudoku, grid, mayan |

## Versions

- 2026-12-10 · 0.1.0 · Add the browser game and test portal build.
- 2026-12-10 · 0.1.1 · Enlarge menu icons and add difficulty indicators.
- 2026-12-10 · 0.1.2 · Enlarge the New Puzzle icon and give difficulty emblems more space.
- 2026-12-10 · 0.2.0 · Add DareHop sessions, pause/resume, revision-checked account saves, and a release ZIP.
- 2026-12-15 · 0.3.0 · Add DareHop ads: one hint per puzzle for an ad, a Coin ad in the Coin Shop (+50, 5 a day, 10 minutes apart), and a break ad between a solved puzzle and the next one.
- 2026-12-18 · 0.4.0 · SDK: no rounds or scores; play time from gameplayStart/Stop (from the first tap on a new puzzle, or at once when coming back to a started one; stopped at the menu, pause, popups, ads, DareHop's pause and a solved puzzle).
- 2026-12-20 · 0.5.0 · 2-minute wait between reward ads (the hint ad and the Coin ad share it; it starts only after an ad watched to the end, and the button shows "Next ad in m:ss"). Out of Hints gives the ad hint only by ad: while it is offered there is no coin price beside it. No login in the game (its coins are its own, not DareHop Coins).
- 2026-12-23 · 0.5.1 · No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.
