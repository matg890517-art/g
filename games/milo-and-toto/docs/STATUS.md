# Milo & Toto status

- 2026-12-20 · **5.7.0:** No Log in button (no Coins, so no login anywhere in the game; `index.html`, `src/main.ts`, `src/shell/progress.ts`; tests in `test/login.ts`). Break ad unchanged; no reward ads.
- 2026-12-18 · **5.6.0:** SDK: no rounds or scores; play time from gameplayStart/Stop (`setMode` and the first game key in `src/main.ts`, `gameplayStart/Stop` in `src/shell/platform.ts`; tests in `test/login.ts`). 227 tests pass and the type check is clean.
- 2026-12-16 · **5.5.0:** Log in button for guests on the title screen (`src/shell/progress.ts`, `showLogin` in `src/main.ts`; tests in `test/login.ts`), and DareHop's pause and mute checked and fixed. 227 tests pass and the type check is clean.

  Not seen in a browser yet: the title screen with the button, a login in the SDK's test mode, a pause while the chest opens, and the greyed sound button while DareHop mutes the game.
- 2026-12-15 · **5.4.0:** a DareHop break ad between levels (`src/shell/break-ad.ts`, called from `afterBreak` in `src/main.ts`; tests in `test/ads.ts`). 207 tests pass and the type check is clean. The game's own pages build has no SDK, but the test site's builder adds it, so the ad can be tried in the test portal.

  Not checked: a real ad in a browser.
- 2026-12-15 · **5.3.1:** ladder tops and the white box round the main button. 190 tests pass (new: both heroes climb every ladder, stand on top and climb down) and the type check is clean. Checked in the local browser: level 8's left ladder with Toto, and the pause card.
- 2026-12-14 · **5.3.0:** the owner's new wall blocks in all levels. 158 tests pass and the type check is clean. Checked in the local browser: levels 1, 4, 11, 17 and 26.
- 2026-12-14 · **5.2.1:** Toto keeps his size and stays still while Milo stands on his head. 158 tests pass, all 27 levels included (the recorded solve of level 25 changed, the level did not), and the type check is clean. Checked in the local browser: the size in both loops and on landing, and Toto's four movement keys under Milo.
- 2026-12-14 · **5.2.0:** new title screen, HUD, menus and cards from the owner's sheets, and much smaller picture files. 153 tests pass and the type check is clean. Checked in the local browser: title, how to play, map, HUD, pause card, win card, last-level card, and the title in portrait.

  Not checked: the other screens in portrait.
- 2026-12-14 · **5.1.0:** the owner's balance poses for one hero standing on the other. 153 tests pass and the type check is clean. Checked in the local browser: both loops, off-centre and facing opposite ways, and that walking and jumping go back to the old poses. No console errors.
- 2026-12-14 · **5.0.0:** 27 newly designed levels and the final hero actions (see CHANGELOG). 153 tests pass and the type check is clean. A search robot also looked for shortcuts; the ones it found were closed. In level 14 its last runs, after the final layout change, never reached the chest, so they say little about that level. Checked in the local browser: the 27-stone map and the opening view of levels 3, 11 and 13–27, with no console errors.

  Not checked: playing the levels by hand, how hard they feel, and the portrait layout.
- 2026-12-14 · **4.1.0:** the owner's notes on the look:
  - open gates show no dark doorway and have no side posts;
  - a separate 1-block gate, so gates are never stretched;
  - ladders use the owner's ladder picture;
  - moving stones only move by switch or button (levels 8 and 23 got switches).

  170 tests pass, every level wins with 3/3 stars and every key, and the type check is clean. Checked in the local browser: levels 8, 10, 19 and 23 (the open and closed gates at both widths, the ladders, the new switches, and level 23's recorded solve reaching the top floor).

  Not checked: playing by hand and the portrait layout.
- 2026-12-14 · **4.0.0:** chapters 2–4, levels 7–24 from the owner's plan, so all 24 levels are in. New: moving stones (the owner's floating stone tile), ropes, hanging switches, several cubes per level, and the chapter 2–4 backgrounds. 166 tests pass and the type check is clean. Every level's recorded solve wins with 3/3 stars and every key. Checked in the local browser: stills of levels 8, 12, 15, 17, 23 and 24 during the recorded solve (moving stones, the lift, the rope, the canopy, ruins and temple backgrounds), with no console errors.

  Not checked: playing by hand on the keyboard (the owner playtests), the portrait layout, and how hard the levels feel to people. Waiting on the owner: the redrawn 24-stone map (the 27-stone map shows its first 24 stones for now).
- 2026-12-14 · **3.0.0:** chapter 1, levels 1–6 from the owner's plan. Each level is a block grid drawn over the owner's meadow background, with the owner's brick tile and moss. There are keys (1 or 2 per level), the double-lock chest, the level map with levels opening in order, and a Next level button. 73 tests pass and the type check is clean. Checked in the local browser:
  - the map (only stone 1 open on a fresh save);
  - a still of each of the six levels;
  - level 6 played to "Treasure found!" with both keys;
  - level 3 played to the Next level card;
  - no console errors on a fresh load.

  Not checked: playing by hand on the keyboard (the owner playtests) and the portrait layout. Waiting on the owner: the redrawn 24-stone map.
- 2026-12-14 · **2.2.0:** the owner's final list of blockers and objects. Cracked walls Milo smashes, Toto's crawlspace, carry and launch, Toto's hand-up, coconuts that flip switches, and a button and a switch that each drive a slab or the gate. Sizes follow a 40 px block. The level ends at the owner's treasure chest, which pops open, and the win card plays the owner's 8-frame celebration. The laser, key and portal are removed. 38 tests pass and the type check is clean. In the local browser these were checked as still frames: the hammer swing, the wall crumbling, the pickup, carry, throw, Toto flying, the coconut, the hand-up, Toto crawling, the hero sizes, the closed chest, the open chest with both heroes cheering, and the animated win card. The recorded solve won with 3/3 stars and the page had no console errors. Not checked: playing by hand on the keyboard (the owner playtests), and portrait layout.

- 2026-12-14 · **2.1.0:** a climbing animation from the owner's sheet (back view, 16 frames per hero), the lever flips the laser on every new touch (owner's bug report), and the button, lever and gate are code-drawn SVG parts that move (button sinks, lever swings, gate slides up). 25 tests pass. Still frames of the button, lever and gate (shut and halfway up) were checked in the browser. In a local browser, still frames of Milo and Toto on ladders were checked, and the recorded solve won with no console errors from that page.
- 2026-12-14 · **1.2.0:** hero animations from the owner's three character sheets: idle with a blink, walk and run, jump, landing, push, key lift, a win cheer, and the shoulder-ride picture on the win card. Moves level 1 doesn't have are left out (see CHOICES). 19 tests pass. In a local browser, still frames of the push, a jump, a ladder climb, the key lift and the win card were checked, and the recorded solve won with no console errors.
- 2026-12-14 · **1.1.0:** the owner's three new sheets (tiles, objects, animations) are cut into sprites. The slabs slide out of carved blocks instead of appearing at once. There is new art for the stone, button press, lever, open door, key shine and dust. 19 tests pass. In a local browser the recorded solve won with 3/3 stars and no console errors, and still frames of the half-out and full-out slabs, the green button, the open door and the pulled lever were checked.
- 2026-12-14 · **1.0.0:** new game from the owner's level picture and sprite sheet, with level 1 "The Laser Gate". 16 tests pass (solve with 3/3 stars in 17.4 s, rules, 8 wrong ideas), the type check is clean and DareHop's checks pass 6/6. It has not been checked in a browser: the owner playtests. Rules and the choices made: [CHOICES.md](../CHOICES.md).
- Next, when the owner says: more levels with the unused sheet pieces (spikes, torch, treasure chest, crates to push).
