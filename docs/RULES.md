# Game ecosystem — rules for every game (DareHop)

> Copied from the claude.ai project "Game EcoSystem" (text "GAME ECOSYSTEM — RULES FOR EVERY GAME (DareHop)") on 2026-12-08. **This repo copy is now the source of truth**: edit it here, not in the project.

We build web games for DareHop, our own game site like Poki/CrazyGames. Our games and outside developers' games go through the same path:
apply → ops approves studio → New game form → upload build zip → 6 automatic checks → review → release (first release to all; updates to 5% first).

BUILD CHECKS (must pass 6/6 with DareHop's checks.ts)
1. index.html at the zip root (or one top folder). 2. Max 50 MB unpacked, 1,500 files. 3. index.html loads /__darehop/sdk.js. 4. No requests to other websites. 5. No document.cookie, no window.top/parent/opener; avoid eval and new Function. 6. Store page filled in, SDK version 1.0 matches.
Phaser fixes: window.top → window, remove the phaser.io URL, drop new Function.

REVIEW CHECKLIST
Plays without errors · pauses AND mutes when DareHop asks · works on the devices claimed · store page matches the game · content fits the age rating · no gambling, no outbound links, no ads of its own (ads only through DareHop's SDK).

COIN ECOSYSTEM
- Credits: one balance per player for all of DareHop. Bought with money only, never earned by playing. Games never see Credits.
- Coins: one balance per player per game. Bought with Credits as Coin packages (e.g. 10 Credits = 1,000 Coins), or earned by playing.
- Money flows one way: Coins never become Credits, Credits never become money.
- The developer sets Coin package prices in the developer console (Coins tab), not in the game. The game only sends a package id; DareHop shows the purchase dialog.
- Coins earned or spent in the game are sent with the save: storage.set(key, value, { expectedRevision, coinsDelta }). coinsDelta = earned − spent since the last save; the balance never goes below 0. Always save with expectedRevision so a change is never counted twice.
- Guests have no DareHop Coins: keep their coins in the game save.
- A game needs two ops grants to use Coins: economy.balance.read and economy.exchange. Without them, use in-game coins kept in the save.
- Revenue share 50:50 with outside developers; our own games get 0% (all to the platform). Real payments and refunds are not built yet.
- Ads only through DareHop: `DareHop.ads.break(placement)` at a natural pause (level end) and `DareHop.ads.rewarded(placement)` when the player chose to watch one (SDK 1.2, darehop branch `feat/game-ads-sdk`, not on the live sites yet). DareHop plays the ad over the game, paces it (none in the first minute, then at most one every 2 minutes) and pauses and mutes the game. Show "Watch an ad" buttons only when `DareHop.ads.enabled`; give the reward only when `rewarded` is true; the reward stays in the game (a hint, a revive, game Coins), never Credits. No ad code of the game's own. On hosts without ads the calls answer "no ad", so the buttons stay hidden. Example: Tipsy Tower 1.2.0.
- Typical coin uses in our games: extra undo, hint, revive, second chance, with prices that double within a game or run.

COIN PACKS (every game with coins, from v1.0)
Each build delivers COIN_PACKS.md in the source root, linked from the README: a suggested set of Coin packages, ready to type into the developer console's Coins tab.
- What the Coins tab takes, per package: id (1–32 lowercase letters, digits, - or _), title (up to 40 characters), credits (whole number), coins (whole number). Ops allows 6 packages per game by default. A package left out of the list is retired.
- What players hold: Credit packs Handful $0.99 = 99 Credits, Pouch $4.99 = 549, Chest $9.99 = 1,199, Vault $19.99 = 2,599 (100 Credits per $1 plus the pack bonus).
- Suggest 3 or 4 packages, each priced to fit inside one Credit pack (at most 99 / 549 / 1,199 / 2,599 Credits), so a player never has to buy two Credit packs for one Coin package.
- Bigger packages give more Coins per Credit: about +10%, +25%, +40% over the smallest.
- Size them from the game's own earn/spend table: the smallest package buys the most common purchase (hint, undo, revive) 2–3 times. Say how many levels or runs of normal play earn the same Coins, so buying saves time but the game can always be finished without buying.
- COIN_PACKS.md contents: (1) a table: id · title · credits · coins · ≈ US$ · bonus vs smallest · what it buys in this game; (2) the earn/spend numbers it is based on; (3) the same list as JSON {"packages":[{"id","title","credits","coins"}]} to copy; (4) open questions for the owner.
- The game never hardcodes prices: its Coins popup lists whatever economy.getPackages returns. Prices can change in the console later without a new build.
- Example (a game whose hint costs 30 Coins):
  coins-small  "Handful of Coins"  99 Credits →   300 Coins  ($0.99, 10 hints)
  coins-bag    "Bag of Coins"     499 Credits → 1,650 Coins  ($4.99, +10%)
  coins-chest  "Chest of Coins"   999 Credits → 3,750 Coins  ($9.99, about +25%)
  coins-vault  "Vault of Coins" 1,999 Credits → 8,400 Coins  ($19.99, about +40%)

SDK 1.0 (every game)
init · game.loading(0..1) · gameplayStart/Stop · game.start/end (one round at a time) · storage.get/set (cloud save, local for guests) · economy.getCoins/getPackages/buyPackage · analytics.event · on pause/resume (stop play AND sound), settings (mute), player (sign-in: offer reload). Local fallback so the game runs outside DareHop.

AD LIMITS (owner, 2026-12-21)
DareHop sells Coin packs, so ads must never be a free way around them. Ads help a player who is stuck; packs are for players who want to go faster.
Games with Coins:
1. Reward ads (the player chooses to watch): at least 2 minutes between two reward ads; all reward ads in a game share this one wait. Only an ad watched to the end counts and starts the wait. During the wait the button shows when the next ad is ready ("Next ad in 1:45"); help can still be bought with Coins.
2. Coin ads (an ad that gives Coins): at most 5 a day, at least 10 minutes apart. Always a fixed number of Coins, never a multiplier. 5 Coin ads together must give less than the smallest Coin pack (example: Mallow Meadow gives 5 × 50 = 250 Coins a day; its smallest pack gives 600).
3. Break ads (between levels or rounds): only at a natural pause, never during play; only after some real play first (at least 20 seconds, or a few moves). The game never sets the time between two break ads: DareHop does that.
Games without Coins: reward ads at least 2 minutes apart; break ads as in 3.

HOW WE BUILD
- Stages: 0 pick reference + track (full / light / original) → 1 requirements doc → 2 ChatGPT screen designs (landscape + portrait) → 3 ChatGPT asset sheets → 4 Claude build → 5 Grok/owner check → 6 Claude uploads and sets Coin packs (see UPLOAD AND COIN PACKS).
- Complete requirements before building: every screen, popup and state, numbered test cases, "choices to confirm" answered.
- Stack: Phaser 4 + TypeScript + Vite (Matter.js for physics). 60 fps on phones. Landscape and portrait; rotating keeps the game state.
- Each version delivers: source zip, <game>-x.y.z-darehop.zip, automated tests, the test tools below, COIN_PACKS.md (games with coins), a line in claude/<game>-status.md, and CHOICES.md for choices Claude made itself.
- No test-link zip or build without the SDK line: the repo's test site is the playable link for playtesting (`…/g/games/<game>/` alone with browser saves, `…/g/play.html?g=<game>` with the fake DareHop).
- Versions use semver.

UPLOAD AND COIN PACKS (Claude does both; decided 7 Dec 2026)
- Claude uploads every build itself and sets its Coin packages itself. No separate "approve upload" step: asking for a build, a new version or an upload is the go-ahead.
- Where: the developer console https://dev.test.darehop.com/console (studio "Puss Studio"), in the owner's Chrome on the Windows computer (Claude in Chrome, "Browser 2 (Windows)"). The owner keeps a signed-in tab open in the Chrome tab group "ClaudeControl". Claude opens its own tab in the same Chrome, which shares that sign-in, and leaves the owner's tab alone.
- In the browser where the owner is already signed in to the developer console:
  1. New game: fill the New game form from the README values (cover from cover.png) and press "Save and upload a build". Existing game: open it and upload a new version.
  2. Upload <game>-x.y.z-darehop.zip and wait for the automatic checks. All 6 must pass.
  3. Games with coins: set the Coin packages on the Coins tab from COIN_PACKS.md (add, change, or leave out to retire, so the tab matches the file).
  4. Submit for review.
  5. Report: the game's console link, check results, store-page values and Coin packages entered (and any package changed or retired); add a dated line to claude/<game>-status.md.
- Claude stops and reports, changing nothing more, when a check fails, a field is refused, the page differs from what the README describes, or the sign-in has expired.
- Claude never: types passwords or sign-in codes (the owner signs in); does ops actions (approve a studio, review, release, promote or roll back, grant capabilities, freeze packages) unless the owner asks for that one action; deletes a game or a build; touches a game the request doesn't name.

TEST TOOLS (every game, from v1.0; example: Zigzag Pilot's __zp, ?autoplay, ?speed)
The owner must be able to open and check any level, round or mode quickly, without playing through the game.
- URL switches. They work locally (npm run dev) and on the test site. They are ignored when the game runs on DareHop for real players, so a real save never changes.
  ?unlock    every level, round and mode open in Level Select; the save is not changed
  ?level=N   start straight in level / round / stage N
  ?autoplay  the game plays itself (planned route, solver or computer player), so a whole level can be watched to the end
  ?speed=N   run time N times faster (1–8)
  ?seed=N    repeat the same random game (for games with randomness)
  ?bg=flat   lighter graphics for slow computers (where it helps)
  Switches can be combined, e.g. ?unlock&level=12&autoplay&speed=4. Drop any switch that makes no sense for the game, and say so in the README.
- Console helper window.__<short name> (e.g. __zp): reach the app and the save, plus unlockAll(), goto(n), win(), lose(), setCoins(n), resetSave().
- npm test plays every level or round automatically and fails if any can't be finished. For random games it plays a fixed set of seeds.
- README section "Testing levels and rounds": how to run locally (npm install, npm run dev, the localhost address), every switch with a ready-to-click example URL, the console lines, how to reset the save, and what npm test checks and what it can't (fun and difficulty still need a hand playtest).
- Requirements doc, test cases section: list the test switches the game needs.

STANDING RULES
- Nothing from a reference game ships: no art, sounds, fonts, levels, code, names or copied numbers. Rules and numbers are our own design, tuned by playtest.
- No look-alikes of famous brands. Free fonts only (SIL OFL: Baloo 2, Fredoka, Quicksand).
- No fake players (bots labelled as computer), fair randomness.
- ChatGPT art: check every PNG for a painted checkerboard instead of real transparency; no holes or game marks painted into boards or plates; one image per prompt for tiles and exact art.
- Every game README includes the DareHop New game form values (see "Readme rule"), the upload steps, the "Testing levels and rounds" section, and (games with coins) a link to COIN_PACKS.md.
