# 2048 changelog

One line per version. Older versions: README sections and the project doc claude/2048-status.md.

- 1.9.0 (2026-12-14): DareHop ads (SDK 1.2, darehop branch `feat/game-ads-sdk`). Break ad between games (Try again / Play again / New game after a game of 10+ moves; DareHop paces it). Rewarded ads in Classic: "Watch an ad: free second chance" at No moves left (once per game, same clearing as the paid one, paid price unchanged) and "Watch an ad: +1 undo" in the Coins popup when the free undos are used up (up to 3 per game). Rewards only for an ad watched to the end; no buttons where DareHop shows no ads. `tools/darehop/sdk.js` is SDK 1.2. Save: `chanceRewards`, `undoRewards` per game. Analytics `ad_break`, `ad_reward`. 54 tests (8 new).
- 1.8.0 (2026-12-08): added to the monorepo — Pages build ships the SDK (`--mode pages`, `dist-pages`); save keys `2048:save` / `2048:theme` (were `save`, `dh2048:save`, `dh2048:theme`); `window.__g2048` helper on everywhere except DareHop's player site; DareHop's checks in `tools/darehop/`; COIN_PACKS.md.
