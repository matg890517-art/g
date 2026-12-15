# Mallow Meadow changelog

One line per version. Older versions: README and the project doc claude/mallow-meadow-status.md.

- 1.5.0 (2026-12-15): DareHop ads (SDK 1.2), only where DareHop shows them. Out of Moves: after the free daily chance, "Watch ad · +5" once per level attempt beside the 300-coin price (price unchanged). Coins window: "Watch ad · +50", 5 a day and 10 minutes apart, with a countdown. A break ad may play on Next or Retry after a level, never after fewer than 5 moves, on Restart from Pause or in tester mode; DareHop paces it. Rewards only for an ad watched to the end. Not uploaded yet. Fixed: an undo right after +5 moves no longer takes them back.
- 1.4.2 (2026-12-08): added to the monorepo. Pages build (`pnpm build:pages`, SDK shipped as ./__darehop/sdk.js); DareHop save key `mallow-meadow:progress` (an old `progress` save is read once); test switches `?unlock`, `?level=N`, `?tester` work everywhere except the SDK environment `portal` (was localhost only); `pnpm release` now runs the unit tests.
