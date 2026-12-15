# Game EcoSystem (DareHop) — project context

> Copied from the claude.ai project "Game EcoSystem" (claude/game-ecosystem-context.md) on 2026-12-08. **This repo copy is now the source of truth**: edit it here, not in the project.


Updated: 7 Dec 2026 (Claude uploads games and sets their Coin packages itself; COIN_PACKS.md rule). Attach this file to any chat (Claude, ChatGPT, Grok) so it knows the project. Sources: the DareHop repo (`darehop-dev.zip`: README, docs/ECONOMY.md, docs/sdk.md, docs/ROADMAP.md) and the project docs (`claude/game-pipeline.md`, each game's `claude/<game>-status.md`).

---

## 1. What the project is

We are a small studio with two goals:

1. **Make web games** that people enjoy: research, design, build, test, release, improve.
2. **Run DareHop**, our own web game site in the style of Poki and CrazyGames. Players open a game and play it in the browser, with no install and no account needed. DareHop hosts our own games and games from outside developers; both go through the same publishing path.

Who does what:
- **Owner:** decides scope, answers design questions, playtests, signs in to DareHop (Claude never types passwords).
- **Claude:** research, requirements docs, building the games (code, tests, README, upload zip), status docs, uploading every build to DareHop and setting its Coin packages (section 6).
- **ChatGPT:** screen designs and art (images, sprite sheets).
- **Grok (or a fresh Claude):** independent review of plans and builds (bug lists, upload checks).

---

## 2. DareHop — the platform

**State:** a working MVP (README status 14 Nov 2026). Built: publishing, discovery, player accounts, cloud saves, the game SDK, the Credit and Coin economy. Buying Credits is still simulated. Not built yet: real payments, refunds, CDN delivery. Game ads (SDK 1.2) are built on the darehop branch `feat/game-ads-sdk` and not live yet.

**Three web apps:**
- **Player portal:** the public site where players find and play games.
- **Developer console:** a studio registers games, uploads builds and submits them for review.
- **Ops console:** DareHop staff approve studios, review builds, release games and manage money.

**Publishing path (the same for every game, ours included; ops cannot insert a game directly):**

```
apply as a developer → ops approves the studio → New game (store page form)
→ upload a build (.zip) → automatic checks → submit for review → human review
→ release (first release to everyone; updates to 5% of players first) → promote or roll back
```

**Automatic build checks (6):**
1. `index.html` at the root of the zip, or inside one top folder; no unsafe paths.
2. At most 50 MB unpacked and 1,500 files.
3. `index.html` loads `/__darehop/sdk.js`.
4. No requests to other websites (no `http(s)` URLs to other hosts).
5. No `document.cookie` and no access to the portal window (`top`, `parent`, `opener`); `eval` and `new Function` give warnings.
6. The store page is filled in, and its SDK version matches the build.

**Review checklist (every item must be ticked):**
- starts and plays without errors;
- pauses and mutes when the portal asks;
- works on the devices it claims;
- the store page matches the game;
- the content fits the age rating;
- no gambling, no outbound links, no ads of its own.

**Cover image:** the image uploaded on the store page, or else `cover.png` / `.jpg` / `.webp` at the root of the build zip, or else a colour gradient.

---

## 3. The money model: Credits and Coins

| | Credit | Coin |
|---|---|---|
| Scope | One balance per player, across all of DareHop | One balance per player **per game** |
| How you get it | **Bought with money** only (never earned by playing) | Bought with Credits as a **Coin package**, or **earned by playing** that game |
| Price set by | **Ops**: Credits per US dollar (100 Credits per $1 to start) | **The game's developer**: a fixed Credit price per Coin package |
| Turns back? | Never into money | Never into Credits |
| Seen by games | **No**, only the portal shows it | Yes, that game's Coins only |
| Cash value | None | None |

```
money → (Credit pack) → Credits → (developer's Coin package) → Coins in one game → items in that game
                                                       ↑
                         Coins earned in the game, reported by the game with its save
```

**Key rules:**
- **Money flows one way.** Nothing converts back.
- **Credit packs:** Handful $0.99 = 99 Credits, Pouch $4.99 = 549, Chest $9.99 = 1,199, Vault $19.99 = 2,599 (100 Credits per $1 plus a 0 / 10 / 20 / 30% bonus). The Credits are computed from the current rate; a rate change only affects later purchases.
- **Coins are sold only in packages,** for example 10 Credits for 1,000 Coins. Players can't buy single Coins.
  - The developer sets the packages in the developer console (game page → **Coins** tab): per package an `id`, a `title` (up to 40 characters), `credits` and `coins`.
  - Prices have no minimum or maximum; ops limits only how many packages a game may have (6 by default), and can freeze them.
  - The packages live in DareHop's database, not in the game, so a price change needs no new build.
- **Coins earned or spent inside a game** are not recorded one by one.
  - The game keeps what the player owns in its own save.
  - With each save it reports one signed change, `coinsDelta`: plus for Coins earned, minus for Coins spent (25 earned and 100 spent = −75).
  - The server adds it to the balance, which never goes below 0.
  - This is "limited trust": the server cannot prove a reward was earned.
  - Save with `expectedRevision` so a change is never added twice.
- **Guests have no Coins.** Coins need an account; a guest's save stays in the browser.
- **The Credit balance is never given to a game.** Credits can't buy game items directly (`spend` answers `not_supported`).
- **Capabilities:** a game needs two grants from ops before it can use Coins:
  - `economy.balance.read`: read Coins and send `coinsDelta`;
  - `economy.exchange`: buy packages.
  - Without them, the economy calls answer `capability_denied`.
- **Purchase dialog:** the portal draws its own purchase dialog. The game sends only the package id and can never name a price.
- **Revenue share:** 50:50 between the developer and the platform (like Poki).
  - It applies to the money behind the Credits spent on a game's Coin packages, before payment fees.
  - **Our own (internal) developers get 0% share;** the whole amount stays with the platform.
- **Not built / open:**
  - real payments and refunds (refund rules are proposed);
  - taxes and the payout schedule;
  - a legal review before any real-money feature (virtual currency terms, consumer protection, VAT, children's rules);
  - no paid random loot boxes.
- **Ops Finance pages** (built): Revenue (income, expenses, net), Payouts, Reconciliation, Credits & Coins settings.
- **Rate limits** (per player):
  - launch / renew / start a round: 30 per minute;
  - saves: 60 per minute per game;
  - package purchases: 10 per minute;
  - reading Coins and packages: 60 per minute.

**What our games do with this so far:** each game has its own in-game coins (rewards, undo, hints, revives, second chances). Where the game has the two grants and the player is signed in, the coins are DareHop Coins via `coinsDelta`, and Coin packages appear in the game's Coins popup. Otherwise the coins stay in the save. 2048, Stretchbug and Mallow Meadow (from 1.4.0) are wired this way.

**Coin packs per game:** every game with coins ships `COIN_PACKS.md`, a suggested set of 3–4 Coin packages ready to type into the Coins tab (section 6).

**Ads:** Ads only through DareHop: `DareHop.ads.break(placement)` at a natural pause (level end) and `DareHop.ads.rewarded(placement)` when the player chose to watch one (SDK 1.2, darehop branch `feat/game-ads-sdk`, not on the live sites yet). DareHop plays the ad over the game, paces it (none in the first minute, then at most one every 2 minutes) and pauses and mutes the game. Show "Watch an ad" buttons only when `DareHop.ads.enabled`; give the reward only when `rewarded` is true; the reward stays in the game (a hint, a revive, game Coins), never Credits. No ad code of the game's own. On hosts without ads the calls answer "no ad", so the buttons stay hidden. Example: Tipsy Tower 1.2.0.

---

## 4. Game SDK 1.0 (what every game calls)

| Call | Purpose |
|---|---|
| `DareHop.init()` | Start; returns player, settings (muted, language), capabilities, environment (`portal`, `preview`, `debug`) |
| `game.loading(0..1)` | Loading progress; 1 hides DareHop's loading screen |
| `game.gameplayStart()` / `gameplayStop()` | Mark active play vs. breaks (menus, pause, level end) |
| `game.start()` → `{ sessionId }` / `game.end(sessionId, { score })` | One round on the server; only one round open at a time |
| `storage.get(key)` / `storage.set(key, value, { expectedRevision, coinsDelta })` | Cloud saves (local for guests), revision-checked; optional Coin change |
| `economy.getCoins()` / `getPackages()` / `buyPackage(id)` | This game's Coins and Coin packages |
| `analytics.event(name, data)` | Analytics events |
| Events `pause`, `resume`, `settings`, `player` | The game must pause gameplay **and sound** on `pause`, apply mute from `settings`, and offer a reload on sign-in |

Debug mode (localhost, or `?darehop_debug=1`) fakes everything locally, including two demo Coin packages.

---

## 5. How we make a game (the pipeline)

**Rule:** settle the design on paper before code. A complete requirements doc and complete screen designs prevent most "fix this, fix that" rounds.

| # | Stage | Who | Output |
|---|---|---|---|
| 0 | Pick the reference and the track | Claude | Comparison + choice |
| 1 | Requirements doc | Claude (+ rea for the full track) | Requirements doc (source of truth); full track also a reference pack |
| 2 | Screen designs | ChatGPT | One image per screen and popup, landscape + portrait, one style |
| 3 | Asset sheets | ChatGPT (same chat) | Transparent PNG sheets of every element |
| 4 | Build | Claude | Playable game, tests, test tools, README, COIN_PACKS.md, DareHop upload zip, status doc |
| 5 | Check | Grok / owner | Bug list → fixes |
| 6 | Upload | Claude | Game on DareHop with its Coin packages, submitted for review |

**Tracks:**
- **Full:** the reference's value is its content or feel (levels, generator, physics). Study it in depth with rea (github.com/morluto/rea).
- **Light:** the rules are public (Ludo, Carrom, chess). Write our own requirements doc.
- **Original:** our own idea.

**Requirements doc sections:**
1. Scope (in v1 / not in v1)
2. Players and modes
3. World / board
4. Core rules
5. Controls
6. Content
7. Computer player
8. Win / lose
9. Screens and popups (every state, both orientations)
10. Feedback (event → animation → time → sound)
11. Economy (the build turns it into `COIN_PACKS.md`)
12. Saving + DareHop
13. Numbered test cases
14. Choices to confirm

Use numbers, not adjectives.

**Change request after a build:**
- name the version, and what is expected versus what happens now;
- update the doc and the test cases;
- bump the version and add a line to the status doc.

---

## 6. Standing rules

- **Reference material never ships.** Art, sounds, fonts, levels, code, names and physics numbers from a reference are for study only. Rules and numbers are our own design, tuned by playtest.
- **No look-alikes of famous brands** (no names, logos or trademark-style art).
- **Fonts:** free licences only (SIL OFL: Baloo 2, Fredoka, Quicksand…).
- **No ads of the game's own** (only `DareHop.ads`), **no outbound links, no gambling** in games on DareHop.
- **No fake players.** Bots are labelled as computer players; no fake stats.
- **Fair randomness** unless the owner agreed otherwise.
- **ChatGPT art:**
  - check every PNG for a painted checkerboard instead of real transparency (`tools/prep_asset.py`);
  - plates, boards and tiles must not have holes or game marks painted in (the game draws those);
  - one image per prompt for anything that tiles or must be exact; small icon sets can come as a 2×2 grid on flat #FF00FF.
- **Test tools in every game** (from v1.0; model: Zigzag Pilot). The owner must be able to open and check any level, round or mode quickly:
  - URL switches, working locally and on the test site, ignored on DareHop for real players (a real save never changes): `?unlock` (every level open, save unchanged), `?level=N` (start in level N), `?autoplay` (the game plays itself), `?speed=N` (1–8× time), `?seed=N` (repeat a random game), `?bg=flat` (light graphics). They combine, e.g. `?unlock&level=12&autoplay&speed=4`.
  - Console helper `window.__<short name>` (e.g. `__zp`): app and save, plus `unlockAll()`, `goto(n)`, `win()`, `lose()`, `setCoins(n)`, `resetSave()`.
  - `npm test` plays every level or round automatically and fails if any can't be finished.
- **Coin packs in every game with coins** (from v1.0): the build ships `COIN_PACKS.md` in the source root, linked from the README, with a suggested set of Coin packages ready to type into the Coins tab.
  - 3 or 4 packages, each priced to fit inside one Credit pack (at most 99 / 549 / 1,199 / 2,599 Credits).
  - Bigger packages give more Coins per Credit: about +10%, +25%, +40% over the smallest.
  - Sized from the game's earn/spend table: the smallest package buys the most common purchase 2–3 times; say how many levels or runs of play earn the same, and the game can always be finished without buying.
  - Contents: a table (id · title · credits · coins · ≈ US$ · bonus · what it buys), the earn/spend numbers behind it, the same list as JSON `{"packages":[{"id","title","credits","coins"}]}`, and open questions for the owner.
  - The game never hardcodes prices: its Coins popup lists whatever `economy.getPackages` returns.
  - Example (hint = 30 Coins): `coins-small` 99 Credits → 300 Coins · `coins-bag` 499 → 1,650 (+10%) · `coins-chest` 999 → 3,750 (about +25%) · `coins-vault` 1,999 → 8,400 (about +40%).
- **Every game README** contains the DareHop first-submit-form values (section 8), the upload steps, a **"Testing levels and rounds"** section (how to run locally with `npm install` and `npm run dev`, every switch with an example URL, the console lines, how to reset the save, and what `npm test` checks and can't: fun and difficulty need a hand playtest), and, for games with coins, a link to `COIN_PACKS.md`.
- **Upload and Coin packs by Claude** (from 7 Dec 2026), with no separate approval step: asking for a build, a new version or an upload is the go-ahead.
  - Where: the developer console `https://dev.test.darehop.com/console` (studio "Puss Studio"), in the owner's Chrome on the Windows computer (Claude in Chrome, "Browser 2 (Windows)"). The owner keeps a signed-in tab open in the Chrome tab group "ClaudeControl". Claude opens its own tab in the same Chrome, which shares that sign-in, and leaves the owner's tab alone.
  - In the browser where the owner is signed in: New game form or new version → upload the zip → all 6 checks pass → set the Coins tab from `COIN_PACKS.md` → submit for review → report (console link, checks, values and packages entered, any package changed or retired) and add a line to the status doc;
  - stop and report if anything fails or differs; never type passwords, never do ops actions (review, release, capabilities) unless asked for that one action, never delete a game or build.
- **Versions:** semver; every release gets a line in `claude/<game>-status.md`. Choices Claude made on its own are listed in `CHOICES.md` or the status doc.
- **Requirements first:** the owner wants complete, thorough requirements before a build starts.

---

## 7. Technical pattern of our games

- **Stack:** Phaser 4 + TypeScript + Vite 7 (Matter.js when there's physics; DOM + SVG for simple boards like 2048). Target 60 fps on phones.
- **Screen:** landscape and portrait layouts (e.g. 1920×1080 / 1080×1920, or 960×540). Every screen and popup works in both, and rotating keeps the game state.
- **DareHop SDK 1.0** with a local fallback, so the same code runs outside DareHop.
- **Build fixes needed for DareHop's checks:**
  - rewrite Phaser's `window.top` to `window`;
  - remove Phaser's `phaser.io` URL;
  - drop `new Function`;
  - keep `/__darehop/sdk.js` as an absolute path.
- **Sounds:** our own, synthesised with Web Audio.
- **Deliverables per version:**
  - the source zip;
  - `<game>-x.y.z-darehop.zip`, which must pass DareHop's own `checks.ts` 6/6;
  - automated tests (unit + browser), including `npm test` playing every level;
  - the test tools (switches + console helper) and the README "Testing levels and rounds" section;
  - `COIN_PACKS.md` for games with coins.
  - No separate test-link build: the repo's test site is the playable link for playtesting.

---

## 8. DareHop first submit form ("New game")

**Basics:**

| Field | Rule |
|---|---|
| Title | 2–60 characters, required |
| Short description | 10–140 characters, required; the one-line hook on the game card |
| Description | Up to 4,000 characters, optional: what it is, modes, goals, number of levels |
| Controls | Up to 1,000 characters, optional: mouse/keys and touch |
| Main category | One of 8: Action, Puzzle, Racing, Sports, Casual, Strategy, Arcade, Two-player |
| Tags | Up to 8, comma separated, each 1–24 characters |
| More categories | Up to 6 extra |

**How it plays:**
- Orientation: Landscape, Portrait or Both. It must match the build.
- Devices: Desktop, Mobile, Tablet. Pick only those you've tested; the reviewer checks them.
- Languages in the game: en, ko, ja, es, pt, de, fr.

**Audience:**
- Age rating: Everyone or Teen.
- SDK version: 1.0.

**Cover:** PNG, JPG or WebP, at most 2 MB, or one of 12 gradient backgrounds.

**Buttons:**
- **Save and upload a build:** creates a draft and opens the upload page.
- **Save draft:** only saves.

**After the form:** set the Coin packages on the **Coins** tab, using the game's `COIN_PACKS.md`, and ask ops for `economy.balance.read` + `economy.exchange` if the game uses Coins. Claude sets the Coin packages itself as part of every upload; the ops grants stay an ops action (section 6).

---

## 9. Our games (6 Dec 2026)

| Game | Genre | Track | Version | State / next |
|---|---|---|---|---|
| Clockwork Workshop | Screw puzzle (Nuts & Bolts genre) | Full | 1.0.0 | 30 levels, 2.5D screw animation, 3 undos per level. Next 1.1: remaining art, timer, Hammer, levels 31–60, score and Coins decisions |
| Ludo | Board game, vs computer + local | Light | 1.0.x | Classic rules only in v1 |
| Zigzag Pilot | One-button wave flyer | Original | 1.0.7 | 36 levels + Endless, rings and mines, coin revive; owner playtest, then upload |
| 2048 | Number merge | Light | 1.4.0 | Classic / Daily / Rush, stats + achievements, DareHop Coins. Next: release, then Orbit 2048 (circle board) |
| Stretchbug | Longcat-style slide-to-fill | Full study | 1.3.3 | 100 levels, Coins for undo/hint. Next: 1.3.4 coin tuning, 1.3.5 packs 11–20 |
| Mallow Meadow | Match-3 (candy greenhouse) | Original | 1.4.0 | 120 levels, boosters, own music, tester mode, DareHop Coins (needs the two ops grants + Coin packages). Combos, blocker rules and coin numbers are still placeholders |
| Hoppy's Escape | Swing game (frog lab escape) | Original (boss's prototype) | design v0.4 | Design, level plan and picture requirements written |
| Tower Survivor | Zombie tower defense | Original | v1.0 target | Phaser 4 + TS + Vite |

Studied only: Blocky Blast, Carrom (reference analyses in the project).

---

## 10. Open questions (not decided yet)

- **Real payments:**
  - which payment provider;
  - refunds (proposed: refunded Credits taken back, unspent Coins frozen, developer share reversed);
  - taxes and VAT;
  - payout schedule;
  - legal review.
- **Ads:** SDK 1.2 (`DareHop.ads`) waits on the darehop branch `feat/game-ads-sdk`; still open there: impression counts per game for the revenue share, an ops switch per game, Google's approval of H5 games ads.
- **Game domain and CDN:** a separate game domain over HTTPS and CDN delivery of builds are planned (roadmap stage 1).
- **Per-game decisions still open:** Clockwork Workshop's score formula and Coins (decided after its levels exist), Mallow Meadow's placeholders and Coin package prices, and Zigzag Pilot's build choices C1–C12.
