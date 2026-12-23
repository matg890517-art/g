# Choices made in the build (not decided by the stage-1 doc)

Confirm or change these; each one is small to change.

1. **Stack:** TypeScript + Vite, DOM and SVG, no Phaser. 2048 has no physics or sprites to move
   beyond 36 tiles, the reference is plain HTML too, and this needs no WebGL. 64 KB of JS.
2. **Art:** drawn from code (`tools/make_assets.py`) instead of the pipeline's ChatGPT design and
   sheet stages, as asked ("our own SVG assets"). Numbers are game text, so any value fits.
3. **Name:** `2048` (the doc calls the name generic). Open if you want a brand name.
4. **Home screen** with four size cards (doc had no screen list): size, Hard/Classic/Relaxed
   (doc Q2), best score, Play or Continue. The last played size is outlined.
5. **Undo details:** keeps up to 3 positions, so held undos can be used in a row. Undo restores
   the random state too, so repeating the same move gives the same new tile (no re-rolling a
   spawn). The win and the +2 bonus are never undone. Undo is offered on the "No moves left"
   message when an undo is left; it is not possible while the win message is up.
6. **Win message:** input stops at the winning merge; the message appears after 1.2 s and fades
   over 0.8 s (doc timings). Reloading while it is up shows it again.
7. **Toasts:** 512, 1024, 4096, 8192 tile (2048 gets the full message instead); "New best
   score!" once per game, only when there was a best to beat.
8. **New game asks first** ("Start a new game?") when the game has moves and has not ended,
   for the button and for R. The doc's R restarts at once.
9. **Extra input:** U, Z or Ctrl/Cmd+Z undo; mouse drag on desktop works like a swipe.
10. **Rounds:** one round per stay on a board, ending at game over, New game or Home. Undo from game
    over opens a new round. (1.12.0: DareHop keeps no rounds or scores any more; its play time runs from
    the first move of a round to the next break: popup, pause, 2048 message, game over, Home.)
11. **Saves:** every move, newest state wins; a finished game is cleared, so a reload after game
    over starts a new game (doc test 9). Stats kept per size: best score, best tile, games.
12. **How to play** opens on the first game only and from Settings; credits sit in Settings and
    name the original game ("Game idea: 2048 by Gabriele Cirulli").
13. Tiles above 131072 reuse the 131072 art. Outside DareHop, a hidden tab pauses the game.
14. **Back to the boards (1.0.1):** a labelled "Boards" button top-left on the game screen, Esc or
    Backspace, "Change board" in Settings, and a Boards button on the no-moves message. The game
    in progress stays saved and shows Continue on its card.
15. **Celebrations (1.0.2):** every merge into 2048 or more gets gold sparkles, a shine sweep and a
    chime. The first 2048, 4096, 8192 … of a game also gets confetti and a board glow; from 4096 up
    a banner ("4,096! New highest tile, 2× the goal") shows for 2.4 s over the board without
    blocking play. It replaces the doc's toasts for 4096 and 8192; 512 and 1024 keep their toasts.
    Off under reduced motion (only the banner and glow).
16. **Coins (1.1.0):** owner chose extra undos and second chance (game help only, rules unchanged)
    and DareHop Coins. All numbers are mine (README "Coins" table): earn from 128+ merges,
    milestones and 1 per 200 points; extra undo 30 doubling; second chance 100 doubling, clears the
    smallest tiles (2 on 3×3, 3 otherwise; ties random). The end bonus is never paid twice (a
    second chance pays only the new points). Guests keep coins in their browser; DareHop drops
    Coins for guests and says so in the Coins popup. Bought undos also work from the no-moves
    message. The 2048 undo bonus and the free undo stay as before.
17. **Coin reasons (1.2.0):** milestone coins say what they're for: 512/1024 in the toast
    ("+10 coins for your first 512"), 2048 in the win message, 4096+ in the banner; end-of-game
    coins on the no-moves message ("+31 coins: 1 for every 200 points"). Boards that don't pay the
    normal rate add "(3×3 pays ×2)". Merge coins only fly to the counter (no text).
18. **Landscape layout (1.2.0):** the board in the middle; left column = logo, board name, moves,
    then Boards and Settings/Sound at the bottom; right column = Score, Best, Coins, then Undo and
    New game at the bottom; both columns as tall as the board. Columns scale up on big screens;
    phones on their side get a compact version. Portrait unchanged.
19. **v1.4 (light style, modes, goals):** everything in project doc `claude/2048-v1.4-spec.md`,
    accepted by the owner ("all is good"). Choices made while building: the Daily start board is
    shown on its Home card; Daily's win message has no New game (it would replay the day); the
    Rush clock also waits for the first move after a reload; several achievements unlocked by one
    move share one toast; the Home tagline is hidden in portrait to fit the mode tabs; Home scrolls
    if a screen is still too short.
20. **v1.5 (looks, big tiles):** Look switch in Settings with Light (default) and Dark; dark uses the
    original sea-teal palette with the v1.4 components. The choice is saved and mirrored in the
    browser to avoid a flash. Tile art stays at 131,072 (the 4×4 maximum); above that the 131,072
    art is reused and 7+ digit values read 1M / 16M / 137B. Milestone coins capped at 1,000.
    "Perfect board!" toast when a board's largest possible tile is made. Open: 3×3 can never reach
    2048 (its maximum is 1,024); owner to choose its goal (proposed: 512).
21. **v1.6.0:** Daily removed at the owner's request (tab, game, card, its 3 achievements, stats, How to
    Play row, README text); 17 achievements remain. Old saves still load: Daily data is dropped, coins and
    other achievements stay, a saved "daily" tab opens Classic. Coin packages now also need the
    `economy.exchange` grant (DareHop rules doc); without it "Get coins" shows none.
22. **Background music (v1.6.0):** owner asked for background music only and left the choice to me.
    Own music composed in code (no files, nothing licensed): calm 78 BPM for Home and Classic, a 120 BPM
    drive for Rush with more energy in the last 30 s. Music switch in Settings (on by default); the
    speaker button and DareHop mute/pause silence everything. Levels: about −29 dB average, peaks −17 dB,
    so effects stay on top.
23. **Rules guide (v1.7.0):** owner asked for detailed rules in the game. How to play is now six tabbed
    sections with Back / Next (Skip on the first game); numbers come from the rules code; merge rules shown
    as before → after tile rows; a "?" button on Home. 3×3 is described honestly as a best-score board
    (it can't reach 2048) until the owner picks its goal.

24. **(1.7.1) Home note under the tabs keeps one height.** Both mode notes (Classic and Rush) are laid in the same spot and the one not shown is invisible but keeps its space, so the note is always as tall as the longer text at the current screen width and the logo, tabs and board cards never move when switching tabs.

25. **(1.7.2) The Coins window says where the coins are kept.** Right under the balance: DareHop Coins (signed in and the game has the `economy.balance.read` grant), or kept in this browser because the player is a guest, because DareHop has not turned Coins on for 2048 yet, because DareHop Coins could not be loaded at start, or because this copy is not running on DareHop (the playtest link). Before, a signed-in player without the grant was wrongly told to sign in. The game also sends a `coins_source` analytics event at start and logs a console warning when the grant is missing.

26. **(1.8.0) Coins window shows coin packs; coin rules live in How to play.** The "Earn coins" and "Spend coins" lists left the Coins window (owner request); the window now shows the balance, where coins are kept, the coin packs ("Get coins"), and a "How to earn and spend coins" link that opens How to play on the Undo & coins page, which has "Spending coins" and "Earning coins" sections. When packs cannot be bought the packs spot says why: signed out, packs not on sale for 2048 yet (no `economy.exchange` grant or no packages set up), Coins could not load, or not running on DareHop.

27. **(1.9.0) Where ads go.** Break ad only between games, and only after a game of 10+ moves: never mid-game, never on the first game, never after a quick restart. Rewarded ads give help the player already wanted and could buy with Coins: one free second chance per game (it doesn't raise the paid price, so watching never makes the paid one dearer) and up to 3 free undos per game, offered in the Coins popup the Undo button opens when the player can't pay. Rush gets only the break ad (no undo or second chance there). No ad for Coins themselves: Coins stay earned by play or bought. (Changed in 1.10.0, see 28.)

28. **(1.10.0) An ad for Coins after all.** The owner decided it on 15 Dec 2026; this replaces the last line of 27. "Watch an ad: +30 coins" sits in the Coins popup only, under "Get coins", 5 a day and 10 minutes apart. 30 coins is one extra undo at its first price, and a day's 150 is about one to three normal 4×4 games (50–150 each), so playing and the packs keep their worth. When the Undo button opened the popup, the gold "Watch an ad: +1 undo" stays on top, next to the reason the popup opened, and the coin ad is the plain button lower down; its wait reads "Next coin ad in 9:59" so it can't be taken for the undo ad.

29. **(1.11.0) Log in sits in the Coins popup only, as a plain button.** That is where a guest learns that coins stay in this browser and that packs need an account. It is never pushed during play. The line under it says before the login that an account's own 2048 game wins, because DareHop then keeps that one and the guest progress stays in this browser. Guest coins become DareHop Coins at the first start after the login.

30. **(1.13.0) The owner's login and ad rules (2026-12-19/20).** No Log in button: a guest's Coins popup shows "Log in to use Coins" and Log in where the packs go (replaces 29). Reward ads give their help only by ad: where the ad is on offer the window shows no Coin price for the same help, so the "+1 undo" ad moved from the Coins popup to its own "Out of undos" window, and the end card shows either "Watch an ad: free second chance" or the paid Second chance, never both. The ad comes first (once per game for the second chance, 3 per game for undos); Coins pay after those, as before. One wait for all reward ads, 2 minutes after one watched to the end; during it the button reads "Next ad in m:ss" and Coins are not offered in its place. The coin ad wait label is now "Next ad in" too (was "Next coin ad in").

**1.13.2 (owner, 2026-12-23):** no wait between reward ads any more. This replaces the 2-minute wait described above; Coin ads keep 5 a day and 10 minutes apart.
