# Game build pipeline (v5, Dec 7, 2026)

> Copied from the claude.ai project "Game EcoSystem" (claude/game-pipeline.md) on 2026-12-08. **This repo copy is now the source of truth**: edit it here, not in the project.


How we take a game from "this looks good" to a released DareHop build. It works for any game: a copy of a genre, a classic board game, or our own idea. The rule behind it: **settle the design on paper before anyone writes code.** Every "fix this, fix that" during the build costs prompts and makes the game worse; a complete requirements doc and a complete set of screen designs prevent most of them.

Use it as a guide, not a law: skip or merge stages when a game doesn't need them, and say so.

Changes on Dec 6: v3, every build ships **test tools** so any level or round can be checked quickly (section 6). v4, every game with coins ships **`COIN_PACKS.md`**, a suggested set of Coin packages (section 6). Change on Dec 7: v5, **Claude uploads** each version to DareHop **and sets its Coin packages** itself, with no separate approval step (stage 6, section 6).

---

## 1. The stages

| # | Stage | Who | Input | Output | Done when |
|---|---|---|---|---|---|
| 0 | Pick the reference | Claude | 1–5 links to similar games, or our own idea | Short comparison + choice of track | One reference (or none) chosen, track chosen |
| 1 | Requirements doc | Claude (+ rea on the full track) | Reference game(s), owner's scope | **Requirements doc** (Claude Doc, exported as `.md`); full track also a **reference pack zip** | Every "choice to confirm" answered or accepted |
| 2 | Screen designs | ChatGPT (images) | Requirements doc (+ 1–3 layout screenshots at most) | One image per screen and popup, landscape + portrait, in one style | Every screen and popup in the doc's list has a design |
| 3 | Asset sheets | ChatGPT (images, same chat as stage 2) | Stage 2 designs | Transparent PNG sheets of every element the designs use | Every element cut-able; no drawn checkerboard |
| 4 | Build | Claude | Doc + designs + assets + DareHop repo | Playable web game, tests, test tools, README, DareHop upload zip | All test cases in the doc pass; runs on phone + desktop; every level reachable with the test tools |
| 5 | Check | Grok / owner / Claude | Build zip | Bug list → fixes | DareHop checks pass; owner playtest OK |
| 6 | Upload | Claude | Build zip + `COIN_PACKS.md` | Game on DareHop with its Coin packages, submitted for review; status doc line | All 6 upload checks pass; Coins tab matches `COIN_PACKS.md` |

Everything durable goes into this project: a `claude/<game>-…` doc per game (reference analysis, status), and the Claude Doc links.

---

## 2. Choose the track (stage 0)

| Track | Use when | Stage 1 output | What ChatGPT gets |
|---|---|---|---|
| **Full** | The reference's value is its content or a special mechanic: levels, level generator, physics feel, tuning numbers (Nuts & Bolts, Blocky Blast) | rea analysis → requirements doc of *their* game + quirk questions → our answers; reference pack (sprites, sounds, level data, decompiled logic) | Requirements doc + reference pack (to redraw, never to copy) |
| **Light** | Rules are public and well known: board, card, classic arcade games (Ludo, Carrom, chess, dominoes, solitaire) | A quick study of the reference (optional), then **our own requirements doc** | Requirements doc only (at most 1–3 layout screenshots) — a sprite pack makes it copy the look |
| **Original** | Our own idea, no reference | Our own requirements doc, usually after a short design round with the owner | Requirements doc only |

Signs a game needs the full track: it has many hand-made levels, a generator we can't guess, physics or timing that decides how it feels, or an economy worth copying numbers from.

---

## 3. The requirements doc (the backbone)

Stage 2 and stage 4 must be able to work from this doc alone, without asking questions. Use these sections, drop any that don't apply:

1. **Scope** — one sentence of what v1 is; table *In v1 / Not in v1*.
2. **Players and modes** — player counts, seats, single/local/online, who starts.
3. **World / board** — geometry, coordinates, sizes, units; every special square/object.
4. **Core rules** — the turn or game loop as numbered steps; every rule as a table row (rule → detail). No "etc."
5. **Controls** — tap/drag/keys, what is locked when.
6. **Content** — levels, generator, difficulty curve (full track: from the reference data).
7. **Computer player** — scoring or search, difficulty levels, timing.
8. **Win, lose, end** — conditions, placings, what is shown.
9. **Screens and popups** — flow list; table *screen → contents → buttons*; layout for landscape and portrait; **every state** the designs need (buttons, pieces, panels, empty/locked/disabled).
10. **Feedback** — table *event → animation → time → sound*.
11. **Economy** (if any) — earn/spend table, prices; ads only through `DareHop.ads` (break ad at a natural pause, rewarded ad the player chooses). The build turns it into `COIN_PACKS.md` (section 6).
12. **Settings, saving, DareHop** — what is saved when; SDK rounds, pause/mute, analytics events; build target.
13. **Test cases** — numbered *setup → action → expected*; the build must pass all of them. Also list the **test switches** the game needs (section 6, Test tools) and how `?autoplay` plays this game (planned route, solver or computer player).
14. **Choices to confirm** — every rule that has common variants: our pick vs the alternative. The owner answers these before stage 2.

Quality bar: numbers instead of adjectives (0.15 s per step, not "fast"); a table wherever items share attributes; every term defined once; nothing copied from the reference's text, art or names.

---

## 4. Prompts

Copy, fill the `[brackets]`, delete lines that don't apply. Attach files where marked.

### Stage 0 — compare references (Claude)

```
We want to make a [genre] game for DareHop. Here are similar games:
[link 1]
[link 2]
[link 3]
Compare them: developer, engine, rating and votes, players and modes, special features,
how readable/runnable the code is, trademark risk. Recommend one reference and the
track (full / light / original) with reasons. Put the comparison in a table.
```

### Stage 1, full track — analyse the reference (Claude)

```
Use rea (https://github.com/morluto/rea; install it if missing) to analyse [link].
Download the build and all assets, run it offline, and write a requirements doc of
the game logic: modes, every rule with exact numbers, controls, levels/content,
AI, every screen and popup, economy, sounds, and a list of quirks as keep-or-fix
questions with your recommendation. Also make a reference pack zip (screenshots
landscape + portrait, named sprites, sounds, data tables, readable code, tools).
Save a short summary to the project as claude/[game]-reference-analysis.md.
```

### Stage 1, light / original track — write our own doc (Claude)

```
Write our own requirements doc for [game] v1 as a Claude Doc, following the
section list in claude/game-pipeline.md. Scope for v1: [what's in] —
leave out: [boosters, coins, online, ads …]. Modes: [vs computer / local / online].
Use [reference or "standard"] rules. Every screen and popup with its states, a
feedback table, saving + DareHop SDK, numbered test cases with the test switches
the game needs, and a "choices to confirm" table for every rule with common variants.
```

### Stage 1, follow-up — apply the owner's answers (Claude)

```
Answers to the choices/questions in [doc link]: [C1 keep, C3 change to …, Q5 …].
Update the rules, screens and test cases to match, and remove the answered rows.
```

### Stage 2 — screen designs (ChatGPT, new chat)

Attach: the requirements doc exported as `.md` (+ on the full track, the reference pack; + optional 1–3 layout screenshots).

```
I'm making a web game called [name]: [one-line pitch]. The attached requirements doc
is the source of truth — every screen, popup and state is listed in the
"Screens and popups" section.

Style: [e.g. clean, cartoony, rounded, Clash Royale-like / flat and minimal]; soft
colours, little text, no heavy shadows or gradients, readable on a phone. Palette:
[colours or "propose one and keep it"]. Font: a rounded free font (say which).

Make one image per screen and per popup, first landscape (16:9), then portrait
(9:16). Keep exactly the same style, palette and components across all images.
Don't make only a splash screen: go through the whole list in the doc, including
every popup and every state (e.g. disabled, highlighted, finished). Do not copy any
existing game's art, logo or name.
Start with [screen 1] in both orientations; I'll say "next" for the rest.
```

Then: `next` · `redo [screen] — [what to change]` · `you missed [screen/state] from the list`.

### Stage 3 — asset sheets (ChatGPT, same chat)

```
Now give me the assets you used in these designs as separate sprite sheets so I can
build the game with them — only elements you drew, nothing from the reference.
Rules: real transparent PNG background (no drawn checkerboard, no white box),
elements spaced apart on a grid, no text baked into buttons (blank buttons plus a
separate icon), each element large (at least 2× its on-screen size), same style.
Sheets: 1) [board / world parts], 2) [characters / pieces in every colour and
state], 3) buttons and icons, 4) panels and popup frames, 5) backgrounds
(landscape + portrait, full images). List the element names under each sheet.
```

Before stage 4, run every PNG through the transparency check (`tools/prep_asset.py` from the Clockwork Workshop repo): it flags fake checkerboard backgrounds.

### Stage 4 — build (Claude)

Attach: requirements `.md`, stage 2 designs, stage 3 sheets, DareHop repo zip (`darehop-dev`). Full track: also the reference pack.

```
Build [game] v[1.0.0] as a complete web game from the attached files.
- Rules and screens: the requirements doc (source of truth). Designs: the attached
  images — match them for every screen and popup, landscape and portrait.
- Art: only the attached asset sheets (cut them into sprites); draw anything missing
  in the same style and list it. Sounds: generate our own.
- Stack: Phaser 4 + TypeScript + Vite [+ Matter.js if physics], 60 fps on phones.
- DareHop SDK 1.0 from the repo (rounds, saves, pause/mute, analytics, local fallback).
- Tests: every test case in the doc as an automated test; npm test plays every
  level/round automatically.
- Test tools (claude/game-pipeline.md section 6): ?unlock, ?level=N, ?autoplay,
  ?speed=N, ?seed=N, and a window.__[short name] console helper.
- Coins (if the game has them): COIN_PACKS.md with a suggested set of Coin
  packages (claude/game-pipeline.md section 6); the Coins popup lists
  economy.getPackages, never hardcoded prices.
- README: how to run, how to fill DareHop's first game-submit form, upload steps,
  a "Testing levels and rounds" section, and a link to COIN_PACKS.md.
- Deliver the source, a DareHop upload zip, and a short status doc in the project
  (claude/[game]-status.md). List any choice you had to make yourself.
```

### Stage 4 — change request (Claude)

```
[game] v[x]: change [what] — expected [behaviour], now [behaviour].
Update the requirements doc and the test cases too, bump the version, and add a
line to claude/[game]-status.md.
```

### Stage 5 — check (Grok or a fresh Claude)

```
Here is the build zip of [game] and its requirements doc. Run it, check it against
every rule and test case in the doc, try to break it (fast taps, rotation, resize,
reload mid-game, mute, pause), and check DareHop's upload checks. Use the test
switches in the README (?unlock, ?level=N, ?autoplay) to reach every level. Give a
numbered bug list: steps, expected, actual, severity.
```

### Stage 6 — upload (Claude)

```
Build [game] v[x] and upload it to DareHop.      (or: Upload [game] v[x].)
```

Claude uploads in the signed-in browser, sets the Coin packages from `COIN_PACKS.md`, submits for review and reports back (section 6, Upload).

---

## 5. What stage 4 needs (so nothing is asked mid-build)

- Requirements doc `.md`, with every "choice to confirm" answered (otherwise Claude picks and lists its picks)
- Stage 2 design for **every** screen and popup, landscape and portrait
- Stage 3 sheets with real transparency
- DareHop repo zip for the SDK and an existing game's `platform.js`
- Full track: the reference pack
- Missing designs are drawn by Claude in the same style (Nuts & Bolts had no fail, out-of-time or shop screens)

---

## 6. Standing rules

- **Reference material never ships.** Art, sounds, fonts, levels, code, names and copied numbers from a reference are for study only. The build uses our art, our or generated sounds, our levels. Rules and numbers are our own design, tuned by playtest.
- **No look-alikes of famous brands** (e.g. Ludo King): no names, logos or trademark-style art.
- **Fonts:** free licences only (SIL OFL, e.g. Quicksand, Baloo). Many reference fonts (Avenir…) are commercial.
- **Ads only through DareHop** (`DareHop.ads.break` / `ads.rewarded`, SDK 1.2): no ad code of the game's own; "watch an ad" buttons only when `DareHop.ads.enabled`, rewards only when `rewarded` is true. Without ads on the host they stay hidden.
- **No fake players.** Bots are labelled as computer players; no fake rematch refusals or fake stats.
- **Fair randomness** unless the doc says otherwise and the owner agreed.
- **Test tools in every game** (from v1.0; model: Zigzag Pilot's `__zp`, `?autoplay`, `?speed`). The owner must be able to open and check any level, round or mode quickly, without playing through the game.
  - URL switches. They work locally (`npm run dev`) and on the test site. They are ignored when the game runs on DareHop for real players, so a real save never changes.

    | Switch | Does |
    |---|---|
    | `?unlock` | Every level, round and mode open in Level Select; the save is not changed |
    | `?level=N` | Start straight in level / round / stage N |
    | `?autoplay` | The game plays itself (planned route, solver or computer player), so a whole level can be watched to the end |
    | `?speed=N` | Time runs N times faster (1–8) |
    | `?seed=N` | Repeat the same random game (games with randomness) |
    | `?bg=flat` | Lighter graphics for slow computers (where it helps) |

    Switches combine, e.g. `?unlock&level=12&autoplay&speed=4`. Leave out a switch that makes no sense for the game and say so in the README.
  - Console helper `window.__<short name>` (e.g. `__zp`): reach the app and the save, plus `unlockAll()`, `goto(n)`, `win()`, `lose()`, `setCoins(n)`, `resetSave()`.
  - `npm test` plays every level or round automatically and fails if any can't be finished; random games play a fixed set of seeds.
- **Coin packs in every game with coins** (from v1.0). The build ships `COIN_PACKS.md` in the source root, linked from the README: a suggested set of Coin packages, ready to type into the developer console's **Coins** tab.
  - The Coins tab takes, per package: `id` (1–32 lowercase letters, digits, `-` or `_`), `title` (up to 40 characters), `credits` and `coins` (whole numbers). Ops allows 6 packages per game by default; a package left out of the list is retired.
  - Players buy Credits in packs: Handful $0.99 = 99 Credits, Pouch $4.99 = 549, Chest $9.99 = 1,199, Vault $19.99 = 2,599.
  - Suggest 3 or 4 packages, each priced to fit inside one Credit pack (at most 99 / 549 / 1,199 / 2,599 Credits).
  - Bigger packages give more Coins per Credit: about +10%, +25%, +40% over the smallest.
  - Size them from the game's earn/spend table: the smallest package buys the most common purchase (hint, undo, revive) 2–3 times. Say how many levels or runs of normal play earn the same Coins; the game can always be finished without buying.
  - `COIN_PACKS.md` holds: a table (id · title · credits · coins · ≈ US$ · bonus vs smallest · what it buys in this game), the earn/spend numbers behind it, the same list as JSON `{"packages":[{"id","title","credits","coins"}]}` to copy, and open questions for the owner.
  - The game never hardcodes prices: its Coins popup lists whatever `economy.getPackages` returns, so prices can change later without a new build.

    Example, for a game whose hint costs 30 Coins:

    | id | title | credits | coins | ≈ US$ | bonus |
    |---|---|---|---|---|---|
    | `coins-small` | Handful of Coins | 99 | 300 | 0.99 | — (10 hints) |
    | `coins-bag` | Bag of Coins | 499 | 1,650 | 4.99 | +10% |
    | `coins-chest` | Chest of Coins | 999 | 3,750 | 9.99 | about +25% |
    | `coins-vault` | Vault of Coins | 1,999 | 8,400 | 19.99 | about +40% |
- **README** of every game shows:
  - how to fill DareHop's first game-submit form, plus the upload step;
  - a **"Testing levels and rounds"** section: how to run locally (`npm install`, `npm run dev`, the localhost address), every switch with a ready-to-click example URL, the console lines, how to reset the save, and what `npm test` checks and can't check (fun and difficulty need a hand playtest);
  - games with coins: a link to `COIN_PACKS.md`.
- **Upload and Coin packs by Claude** (decided 7 Dec 2026). No separate approval step: asking for a build, a new version or an upload is the go-ahead.
  - Where: the developer console `https://dev.test.darehop.com/console` (studio "Puss Studio"), in the owner's Chrome on the Windows computer (Claude in Chrome, "Browser 2 (Windows)"). The owner keeps a signed-in tab open in the Chrome tab group "ClaudeControl". Claude opens its own tab in the same Chrome, which shares that sign-in, and leaves the owner's tab alone.
  - In the browser where the owner is already signed in: New game form (or a new version of the existing game) → upload the `-darehop.zip` → wait for all 6 checks → set the Coins tab from `COIN_PACKS.md` (add, change, or leave out to retire, so the tab matches the file) → submit for review → report the console link, checks, values and packages entered (naming any package changed or retired), and add a dated line to `claude/<game>-status.md`.
  - Stop and report, changing nothing more, if a check fails, a field is refused, the page differs from the README, or the sign-in expired.
  - Never: type passwords or sign-in codes (the owner signs in); ops actions (approve studio, review, release, promote or roll back, capabilities, freezing packages) unless the owner asks for that one action; delete a game or build; touch a game the request doesn't name.
- **Versions:** semver; every release has a line in the game's status doc.

---

## 7. Worked examples

| Game | Track | Stage 1 output |
|---|---|---|
| Nuts & Bolts → Clockwork Workshop | Full | `claude/nuts-bolts-reference-analysis.md`, status `claude/clockwork-workshop-status.md` |
| Blocky Blast | Full | `claude/blocky-blast-reference-analysis.md` |
| Carrom | Full study (physics numbers matter) | `claude/carrom-reference-analysis.md` |
| Ludo | Light | Study `claude/ludo-reference-analysis.md` → our spec [Ludo — Game Requirements v1](https://claude.ai/artifact/9AL61tvtPtxQSHv1nQjybK) |
| Hoppy's Escape | Original (from the boss's prototype) | `claude/hoppys-escape-design-v0.4.md` and related docs |
| Zigzag Pilot | Original | Test tools model: `__zp`, `?autoplay`, `?speed`, `?bg=flat`; `npm test` flies every level's planned route (`claude/zigzag-pilot-status.md`) |
