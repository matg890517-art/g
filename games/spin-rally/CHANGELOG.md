# Spin Rally — versions

- 0.18.2 — 23 Dec 2026: No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

- 0.18.1 — 21 Dec 2026: Coin ad gives 25 Coins (was 30), so 5 a day (125) stays below the smallest pack (150); owner's ad rule of 2026-12-21.

- 0.18.0 — 20 Dec 2026: Login only from the Coin counter (guests see "Log in to use Coins"); 2-minute wait between reward ads, started only by an ad watched to the end, "Next ad in m:ss" meanwhile; the ad second chance stands in place of the Coin one (never both).

- 0.17.0 — 18 Dec 2026: SDK: no rounds or scores; play time from gameplayStart/Stop. Play time runs while a match is played and stops at pause (the game's and DareHop's), match end, menus and before a break ad. Best scores, stars and ranks stay in the game's save.

- 0.16.0 — 16 Dec 2026: "Log in" in the Coin shop for guests (SDK 1.3). The game saves first, then DareHop opens its login; after it nothing more is written, and DareHop starts the game again with the guest's progress. Coins earned as a guest go to the DareHop balance once. A game that was only looked at writes no save. Pause and mute: no sound is kept for after a pause, quick mute changes end right, a pause during loading holds, the match stops under the "Reload" question, and a hidden tab goes on again in SDK test mode. Not uploaded yet.

- 0.15.0 — 15 Dec 2026: Coin ad in the Coin shop: "Watch ad · +30" for an ad watched to the end, 5 a day, 10 minutes apart, with a countdown to the next one. The limit is kept in the save and survives Reset game data. Hidden where DareHop shows no ads. Not uploaded yet.

- 0.14.0 — 15 Dec 2026: DareHop ads (SDK 1.2). Quick match and Career: after the free second chance, one more per match for an ad watched to the end, next to the Coin one (Coin prices unchanged). A break ad may play between matches, never after less than 20 seconds of play or on Restart; DareHop paces it. No ad buttons where DareHop shows no ads. Not uploaded yet.

- 0.13.2 — 10 Dec 2026: corrected false paddle hits and mouse grip aiming, attached the net posts, integrated all 30 custom bats, and refined the menus.

- 0.13.1 — 10 Dec 2026: rebuilt Career, Awards, Arcade selection, Bats, Settings, Coin Shop and Pause around the reference layouts, with beveled quadrilateral controls across the UI.

- 0.13.0 — 10 Dec 2026: applied the v2 design assets across the game and rebuilt Quick Match setup and results with live match statistics.

- 0.12.3 — 10 Dec 2026: redesigned Level Complete and World Reward using the supplied artwork, live Coin breakdown, and Equip Now or Later actions.

- 0.12.2 — 10 Dec 2026: rebuilt the live Garden Court, match camera, blue table and net, paddles, and arcade HUD from the gameplay reference.

- 0.12.1 — 10 Dec 2026: rebuilt the opening menu and first-match tutorial to match the supplied designs.

- 0.12.0 — 10 Dec 2026: blue-and-orange UI redesign with original home illustration, color-coded Arcade worlds, refreshed menus, collection, HUD, and match results.
- 0.11.1 — 8 Dec 2026: bats no longer go through the table (over the table a bat tilts open, then lifts); both bats lean outward with their side position; new 3D bat: egg-shaped blade, dark outline, edge ring, glossy face showing the bat's menu picture, flared wooden handle. 102 tests (new: every vertex of both bats stays above the table at every spot, height and lean).
- 0.11.0 — 8 Dec 2026: full v1 scope — Arcade 10 worlds × 5 levels (7 new 3D worlds and badges), Career (rank from #500, 6-round seasons), Quick match, Target challenge, Bug Squash, 30 bats, 16 awards, swing sensitivity; Coin packs resized (150 / 825 / 1,900 / 4,250). 98 tests, DareHop checks 6/6 (2.3 MB, 58 files). Not uploaded yet.
- 0.10.0 — 8 Dec 2026: moved into the games monorepo (session 2, Ping Pong Go lane). Arcade 3 worlds × 5 levels + Classic, 8 bats, 3D (Three.js), art from the design package; 37 tests, DareHop checks 6/6. Local save key now `spin-rally:save`, `--mode pages` test build. Not uploaded yet.
