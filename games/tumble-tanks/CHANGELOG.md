# Tumble Tanks — versions

- 0.7.0 — 9 Dec 2026: ▲ ▼ buttons above the fire button raise and lower the cannon on touch and mouse (same as W / S); camera zoomed out to ~42 m across in landscape (was 31) and ~27 m in portrait (was 20), at most ~22 m tall (was 16); level 1 touch hint mentions the buttons; the barrel is drawn above the turret (was behind it), in battle and in the garage; 144 tests.
- 0.6.2 — 8 Dec 2026: barrel recoil: every tank's barrel slides back 30% of its length when it fires and eases back in about 0.3 s; 144 tests, checks 6/6.
- 0.6.1 — 8 Dec 2026: W / S (or ↑ / ↓) raise and lower the cannon (−10° to +45° from the hull line); barrels 0.6 × hull length (were 0.42) so the turret no longer hides them; level 1 shows W S key caps; 143 tests, checks 6/6.
- 0.6.0 — 8 Dec 2026: 30 levels in 3 worlds (Green Ridge, Dust Flats, Frost Peaks), 6 boss levels with a third boss, the Iron Warden (20, 30); desert and snow are the kit's world art recoloured at load time; map shows one world per page; "World cleared" and "All worlds cleared!" end popups; saves that beat level 10 open World 2; `pnpm build` fixed on Windows; 141 tests, checks 6/6.
- 0.5.0 — 8 Dec 2026: 4 player tanks: Sapper (Mine Toss, 350 Coins) and Skyhook (Airstrike, 600 Coins) join Rookie and Bastion; their art is kit parts recoloured at load time; 74 tests.
- 0.4.0 — 8 Dec 2026: 16 abilities (new: Needle Shell, Drill Shell, Rebound, Skip Shell, Seeker, Hot Shell, Scrap Repair, Second Wind) with code-drawn badges (`tools/make-svg-art.mjs`); 70 tests.
- 0.3.0 — 8 Dec 2026: moved into the games monorepo (session 3, Hills of Steel lane). 10 levels, 2 bosses, land mines, ChatGPT art kit on every screen; 59 tests, DareHop checks 6/6. Save key now `tumble-tanks:progress`, SDK in `tools/darehop/sdk.js`, `--mode pages` test build. Not uploaded yet.
- 0.2.0 — 7 Dec 2026: art build (production kit), JPEG skies, square store cover.
- 0.1.0 — 7 Dec 2026: plain-shapes build with all rules, levels, screens and test tools.
