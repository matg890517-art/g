# Tipsy Tower — versions

- 1.6.2 — 23 Dec 2026: No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.
- 1.6.1 — 21 Dec 2026: A break ad after a level only after 20 s in it (`BREAK_MIN_MS`, `breakAllowed` in `src/core/ad-wait.ts`); owner's ad rule of 2026-12-21.
- 1.6.0 — 20 Dec 2026: Login only from the Coin counter (no Log in button; a guest sees "Log in to use Coins" in place of the packs); 2-minute wait between reward ads ("Next ad in m:ss"). 152 tests.
- 1.5.0 — 18 Dec 2026: SDK: no rounds or scores; play time from gameplayStart/Stop (first move of a level; stops at pause, menus, Coins popups and level end). 145 tests.
- 1.4.0 — 16 Dec 2026: **Log in** button for guests in the Shop and Need more Coins popups (SDK 1.3). The game is saved first; after a login DareHop starts the game again, signed in. Coins of a guest save move to the DareHop balance once (before, they stayed in the save and were not shown). During a DareHop pause taps and keys do nothing (Undo, Hint, Restart and Esc still worked), a pause while the game loads holds, and the sound comes back at the next tap when a phone refuses it after an ad. `dev/sdk.js` is SDK 1.3 (test mode, was debug mode). 144 tests.

- 1.3.0 — 15 Dec 2026: Coin ad in the Shop and the Need more Coins popup: "Watch an ad: +30 Coins", 5 a day and 10 minutes apart, with a countdown; the limit is in the save and the stricter one wins when two saves merge. The free-hint ad stays above it (red button). The popup scrolls on short screens, shows the ads before the packs, and takes no taps or keys while an ad loads or plays. `dev/sdk.js` refreshed. 126 tests.

- 1.2.1 — 14 Dec 2026: the "Watch an ad: free hint" button and its note were hidden by ad blockers (they hide names starting with `ad-`), so blocker users never saw the offer. Renamed to `watch-hint` / `reward-note`; a test keeps `ad-` names out. 116 tests.

- 1.2.0 — 13 Dec 2026: DareHop ads (SDK 1.2). A break ad may play when the player presses Next after a win (DareHop decides; none in the first minute, then at most one every 2 minutes), and "Watch an ad: free hint" in the Need more Coins popup (only when DareHop shows ads; the hint comes only for an ad watched to the end, and doesn't raise the hint price). No ads in the editor, with `?autoplay`, on older DareHop hosts or without the SDK. `dev/sdk.js` is the SDK 1.2 file (debug mode plays a 1.5 s pretend ad). 115 tests.

- 1.1.0 — 9 Dec 2026: 80 levels in 4 worlds of 20 (levels 25–80 from the owner's 1.1.0 source; a test checks every new switch, bridge, ice field and split pad changes the route). Owner's UI kit and block art (sprites cut by `tools/cut-sprites.mjs`), sky scenery, title / level select / HUD / popups after the mock-ups, Shop and Settings. Fix: a falling tower no longer passes through tiles (drops through its empty cells, or tips over the held tile's edge first). 110 tests. Waiting for owner play.

- 1.0.0 — 8 Dec 2026: v1.0 scope done. Levels 16–24 (every switch, bridge, ice field and split pad must change the route), `?edit` level editor, 0.9 saves open level 16. 52 tests, DareHop checks 6/6. Waiting for owner play.

- 0.9.0 — 7 Dec 2026: v1.0 candidate (session 7). 15 levels, 3D (Three.js), shell 1.0, 38 tests, DareHop checks 6/6. Moved into the games monorepo on 8 Dec (save key now `tipsy-tower:progress`, `--mode pages` test build). Waiting for owner play.
