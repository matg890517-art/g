# Zigzag Pilot — v1.6.0

A one-button wave flyer for DareHop. Hold to fly up at 45°, release to dive at 45°. 72 original Classic levels in four chapters (unlock in order), Practice with your own checkpoint, Endless, and a coin shop with six cosmetic ships. Signed-in DareHop players use their DareHop Coins and can buy Coin packs. Landscape and portrait.

Built from **Zigzag Pilot — Game Requirements v1** (Dec 3, 2026), the 36 WebP screen designs and our asset sheets. Nothing comes from Space Waves, Neon Challenge Legends, Geometry Dash or any other game.

**Stack:** Phaser 4.2.1, TypeScript and Vite 7. Font: Baloo 2 (SIL OFL). Sounds are synthesised in the game with WebAudio; the music is four tracks from the owner's "Jumper 3D" MIDI pack, turned into note lists (`tools/midi2json.py` → `src/music/`) and played by the same WebAudio synth (no audio files).

---

## Run it locally

Needs Node 20+.

```bash
npm install
npm run dev          # http://localhost:5173  (the local DareHop SDK copy runs in test mode)
npm test             # Vitest: the doc's rule test cases, all 72 levels replayed, rings, revive, save, Coins, atlas
npm run release      # build, test, zip and run DareHop's 6 checks
```

`npm run release` does:

| Step | Command | Result |
| --- | --- | --- |
| Build | `npm run build` | `dist/`. Type check, Vite build, then `tools/postbuild.mjs` (see Build notes). |
| Test | `npm test` | Vitest: `tests/doc-cases.test.ts` (cases 1–32), `tests/levels.test.ts` and `tests/atlas-frames.test.ts` (every frame the code uses is in the atlas). |
| Zip | `npm run zip` | `release/zigzag-pilot-1.6.0-darehop.zip`, with `index.html` and `cover.jpg` at the root. |
| Checks | `npm run checks` | DareHop's six upload checks on the zip. It must print **6/6**. |

### Testing levels and rounds

In the games monorepo: `pnpm install` at the root, then `pnpm dev zigzag-pilot`, and open **http://localhost:5173**. The test portal: `pnpm site`, then `play.html?g=zigzag-pilot&unlock&level=12&autoplay&speed=4`. Everything below also works on the playable test link (`npm run build`, then `npx vite preview` → http://localhost:4173, or the claude.ai link). It is all **off on DareHop for real players** (SDK environment `portal`), so a real save never changes. DareHop's own preview, the monorepo test portal (`preview`), the local test SDK and runs without the SDK keep it on.

**URL switches** (combine them with `&`):

| Switch | Does | Example |
| --- | --- | --- |
| `?unlock` | Every level open in Level Select. The save is not changed. | http://localhost:5173/?unlock |
| `?level=N` | Starts straight in Classic level N (1–72). | http://localhost:5173/?level=40 |
| `?autoplay` | The ship flies the level's planned route to the portal. | http://localhost:5173/?level=12&autoplay |
| `?speed=N` | N physics steps per frame (1–8). The physics stays the same. | http://localhost:5173/?level=60&autoplay&speed=4 |
| `?bg=flat` | Plain playfield background (slow computers). | http://localhost:5173/?bg=flat |
| `?test` | TEST MODE from the start (see below). | http://localhost:5173/?test |
| `?darehop_player=guest` | Local test SDK only: a guest, with "Log in to use Coins" in the Coins window. Without it the player is signed in with 1000 Coins and demo Coin packs. | http://localhost:5173/?darehop_player=guest |

All together: http://localhost:5173/?unlock&level=12&autoplay&speed=4. There is no `?seed`: the 72 levels are fixed files, and Endless already starts the same way every run.

**TEST MODE (for the claude.ai link, where you can't add switches):** open **Settings** and tap the version number at the bottom (**v1.6.0**) **5 times** quickly. It turns yellow and says `TEST MODE`. Then:
- every level is open in Level Select;
- a **TEST** bar sits at the bottom of every level: **◀ Prev**, **Win**, **Lose**, **Next ▶**.

Tap the version 5 times again to turn it off. It lasts until the page is reloaded.

**Console** (browser dev tools):

```js
__zp.goto(40)       // open Classic level 40
__zp.win()          // clear the level being played (pays, unlocks the next)
__zp.lose()         // crash where the ship is
__zp.unlockAll()    // TEST MODE on: every level open (the save is not changed)
__zp.setCoins(5000) // coins (DareHop Coins are only changed in local test mode)
__zp.resetSave()    // back to a new player (Sound/Music kept; DareHop Coins kept)
__zp.status()       // sound, pause, mute, gameplay, login
__zp.save           // the save; __zp.app, __zp.game, __zp.audio
```

**Reset the save:** `__zp.resetSave()`, or clear the site data for localhost in the browser.

**Portal events** in test mode: `DareHop.test.emit("pause")`, `emit("resume")` and `emit("settings", { muted: true, language: "en" })`.

**What `npm test` checks:** the doc's rule cases; every one of the 72 levels flown along its reference path through the real physics to the portal (it fails if any level can't be finished); rings, timers, warps, checkpoints, revive prices, saving, the DareHop Coins sync, and that every art frame exists. **What it can't check:** whether a level is fun or fairly hard. That still needs a hand playtest.

### Other scripts

- `npm run levels` regenerates `src/levels/level-01.json` … `level-72.json` with our generator (`ONLY=37,38 npm run levels` redoes just those). The levels are plain JSON tilemaps and can be edited by hand; the tests check them again.
- `npm run assets` builds `public/assets/` from the art v2 pack in `art/`: the atlas (boxes from `art/manifest.md`, scales from `art/scale_v2.py`, MaxRects-packed 2048 px pages), `logo.png`, the Boot pieces in `boot/`, the flat backgrounds and the parallax layers in `bg/`. It also writes `src/render/solid.json` (each frame's visible box, used to size pills and bars). The 1.0.0 sheets are kept in `art-1.0.0/` for rollback; they are not shipped.

---

## DareHop upload (the owner does this)

**Claude does not upload.** The build was only tested locally. Nothing was sent to `test.darehop.com`, `dev.test.darehop.com`, `ops.test.darehop.com` or any other `*.darehop.com` site. The owner uploads.

### First game-submit form (developer console → New game)

Field by field, as the form shows them (checked against the real form, Dec 6, 2026):

| Field | Value |
| --- | --- |
| Title | Zigzag Pilot |
| Short description (max 140) | Hold to fly up, let go to dive: steer your neon ship through 72 zigzag levels or go for distance in Endless. |
| Description | See the text below. |
| Controls | Hold anywhere (touch, left mouse button, Space, W or Up arrow) to fly up; release to dive. Esc or P pauses. |
| Main category | Arcade |
| More categories | Flying, One Button, Skill, Difficult, Touch Friendly, Space |
| Tags | zigzag, flying, spaceship, neon, one touch, obstacles, endless, reflexes |

Description:

```
Zigzag Pilot is a one-button neon flyer. Hold to climb at 45°, let go to dive, and weave your ship through tight space tunnels full of spikes, gears and mines.

Classic: 72 levels in four chapters. Reach the portal at the end of each level to unlock the next.
Rings change your flight: Reverse swaps the controls for 4 seconds, Boost speeds the game up, Steep makes climbs and dives sharper, and a Warp sends you ahead. Grab big coins, and pass a Checkpoint to continue for free after a crash.
Practice: replay any unlocked level with your own checkpoint.
Endless: fly as far as you can; the tunnel never ends.

Spend coins in the Shop on six ships, or on a revive when you crash.
```

Also true for this build (in `darehop-manifest.json`, used by `npm run checks`): devices Desktop and Mobile, language English (`en`), SDK 1.0, both orientations, DareHop ads (through the SDK: a break ad between runs, one ad revive per run, a Coin ad in the Coins window; no ad network code in the game). Coins are earned in the game; signed-in players can also buy DareHop Coin packs (DareHop's own Coins, through the SDK; no outside payment).

**Cover image:** `cover.jpg` (1200 × 1200, 0.2 MB) is in the zip root, so DareHop uses it if no cover is uploaded. To upload it on the store page, use `release/cover.jpg`. It is square for the portal tile; the logo, ship, trail, coins and ring all sit in the middle band, so the 16:9 crop behind the player keeps them. Rebuild it with `python3 tools/make_cover.py` (made only from our own art).

### Upload steps

1. Run `npm run release` and confirm it prints `6/6 checks passed`.
2. In the DareHop developer console, open Zigzag Pilot, then **Versions → Upload build**, and choose `release/zigzag-pilot-1.6.0-darehop.zip`.
3. Wait for the automatic checks: all six must be green.
4. Store page: upload `release/cover.jpg` as the cover (PNG, JPG or WebP, 2 MB at most).
5. Open the preview and play a level in landscape and in portrait, then send the version to review.

### DareHop Coins and Coin packs

The game uses DareHop's Coins when the player is signed in and the game has the grant; guests keep coins in their save, as before. 1.6.0 (like Poki and CrazyGames): there is no Log in button in the game, the DareHop site bar has one; a guest who taps the coin counter sees "Log in to use Coins" and **Log in** in place of the packs (a cancelled login closes the window). Reward ads (ad revive, Coin ad) are 2 minutes apart after an ad watched to the end, with "Next ad in m:ss" meanwhile, and the ad revive shows no Coin price next to it. After a login DareHop moves the guest save to the account only if the account has none.

1. **Grants:** the game needs `economy.balance.read` (show and change the player's DareHop Coins with each save) and `economy.exchange` (buy Coin packs). Ask DareHop ops to turn both on for Zigzag Pilot. Without the first, coins stay in the save; without the second, the Coins window says packs can't be bought yet.
2. **Coin packs:** in the developer console, open **Coins** for Zigzag Pilot and add the packs from [COIN_PACKS.md](COIN_PACKS.md) (id, title, Credits, Coins). The game shows up to four, in the console's order. Nothing about packs is in the zip, so prices change without a new build.
3. **Test:** in the DareHop preview, signed in, tap the coin counter (the small **+**) on Home: the Coins window lists the packs. Buy the cheapest one and check that the counter goes up. In a level, the crash window shows **Get Coins** instead of Revive when coins are short.

On the first signed-in start, coins already in an older save are added to the player's DareHop Coins once.

---

## How it is built

| Path | What |
| --- | --- |
| `src/engine/` | The rules engine, with no Phaser: physics (`ship.ts`), world and tiles (`world.ts`), runs, Practice and checkpoints (`run.ts`), unlock, rewards and shop (`rules.ts`), save (`save.ts`, `store.ts`), input (`input.ts`), pause control (`controller.ts`), audio switches (`audiomix.ts`), level and Endless generator (`gen.ts`). |
| `src/levels/` | The 72 Classic levels as our own JSON tilemaps (C10). |
| `src/scenes/` | `Boot` (Loading), `Menu` (Home, Select Level, Shop), `Play` (Classic, Practice, Endless HUDs and every in-level popup). |
| `src/ui/` | UI kit over the sheets: 3- and 9-slice buttons, pills, ribbons, frames. Shared popups (Settings, How to Play). |
| `src/render/` | World renderer (tiles, neon edges, hazards, finish gate) and textures drawn in code. |
| `src/platform.ts` | DareHop SDK 1.3: `init`, revision-checked storage (with `coinsDelta` for DareHop Coins), Coins balance, Coin packs and buying, pause, resume, settings/mute, play-time markers (`gameplayStart/Stop` only while the ship flies; DareHop keeps no rounds or scores), analytics. Falls back to browser storage outside DareHop. |
| `src/host.ts` | DareHop's pause, resume and mute → the sound, the flight and the scenes. |
| `src/ui/coins.ts` | The Coins window: balance, where coins are kept, Coin packs, every error in words. |
| `src/testtools.ts`, `src/testhelpers.ts` | Test switches, TEST MODE and `window.__zp` (off on DareHop for real players). |
| `src/audio.ts` | Our own sound effects and two music loops (menu, play), all synthesised. |
| `tools/` | Asset cutter, level generator, postbuild patch, zip, DareHop checks. |
| `art/` | Art v2 pack as delivered (source for `npm run assets`). `art-1.0.0/` keeps the 1.0.0 sheets, not shipped. |

**Physics:** speed 6 units/s, 1 tile = 1 unit, fixed 240 Hz steps, ±45° only, no gravity. The hitbox is a small diamond inside the ship body. Flat floors and ceilings are slid on. A ramp is ridden when the ship is already on the surface, and a head-on hit on a ramp or wall crashes.

**Levels:** each level is planned path-first: a zigzag path, then the corridor carved around it, then hazards kept a set distance from that path. Every level ships with a reference path, and the tests replay it through the real physics to prove the level can be cleared. Endless uses the same generator live, and it gets harder with distance.

**Build notes:** `tools/postbuild.mjs`
- keeps the SDK tag as `/__darehop/sdk.js`;
- deletes the local SDK copy from `dist/`;
- points Phaser's `window.top` pointer-up listeners at `window` instead;
- drops Phaser's unused `new Function` fallback;
- strips absolute URLs from the bundle.

That way DareHop's forbidden-code and network checks pass, as they did for Ludo.

**Audio:** the Sound and Music switches are saved. DareHop portal mute and platform pause silence everything.

**No WebGL:** the page shows "Zigzag Pilot needs WebGL…" instead of a blank screen.

---

## 1.2.0: DareHop Coins and Coin packs, cover image, test tools

- **DareHop Coins** (owner: "the connection with darehop (coin pack enable)"): signed in with the grant, the coin counter shows the player's DareHop Coins. Coins earned and spent travel with each save as one change (`coinsDelta`), so the save and the Coins never disagree; a save conflict retries without counting twice. Coins in an older save move over once. Guests keep coins in the save.
- **Coin packs:** the coin counter on Home and in levels has a small **+** and opens the **Coins** window: the balance, where coins are kept, and DareHop's Coin packs (up to four, one per row: coins, title, price in Credits). Buying adds the Coins at once ("+1,000 Coins!"). Each problem is said in words: not signed in, packs not on sale yet, no grant, DareHop slow (after 10 s), connection lost (one retry after 1.5 s, then a Retry button), not enough Credits, wallet locked, cancelled. Packs are asked for fresh each time the window opens.
- **Get Coins:** when a revive costs more than the player has, the crash and Endless windows show **Get Coins** (price shown) instead of Revive; it opens the Coins window, and Revive comes back once the coins are there.
- **Cover image:** `cover.jpg`, 1200 × 1200, made from our own art (logo, ship, neon trail, coins, Boost ring, spikes, the game's space backdrop), with everything important in the middle band so the 16:9 crop keeps it.
- **Test tools** (project rule): `?unlock`, `?level=N`, `?test`, and `?autoplay`, `?speed`, `?bg=flat` now also work on the test link; TEST MODE by tapping the version 5 times in Settings, with a TEST bar (Prev, Win, Lose, Next); `__zp.goto/win/lose/unlockAll/setCoins/resetSave`. All off on DareHop for real players. The version number now shows at the bottom of Settings.

## 1.1.0: 72 levels, timed rings, big coins, live How to Play, music

- **72 levels in four chapters** (owner: "36 is not enough"): Neon Basics 1–18, Star Lanes 19–36, **Deep Space 37–54**, **Edge of Space 55–72**. Each new chapter opens with two easier levels; difficulty then rises through combinations and length. Level Select pages show the chapter name. Coin rewards keep the formula (no cap: level 72 pays 1,460). Old saves keep their progress and open level 37 next.
- **Timed rings** (owner chose "one ring + timer"): Reverse lasts **4 s**, Boost **3 s**, Steep **3 s**, each from a single ring. The Calm and closing rings are gone. The badge under the HUD shows a draining bar; the last second blinks; a short banner and chime say when it ends.
- **Big coins** replace the gold Bonus ring: a big spinning coin worth 5. Collecting it flashes, throws sparks, shows a big "+5", and the coin flies into the coin counter, which bumps and counts up. In Classic each coin pays once per level; coins already paid show faded.
- **How to Play shows real gameplay**: ten pages, each a short live clip of the real game (hold/release, slides, hazards, the portal, each ring, coins, checkpoint, warp) with a HOLD / RELEASE light for the finger. The Checkpoint page also mentions the coin Revive.
- **Music:** menus play "Starlight Menu", Classic 1–36 "Neon Bounce", Classic 37–72 "Turbo Fever", Endless "Retro Arcade" — from the owner's MIDI pack, played by our own synth.
- The two longest-level sets get more: 3 warps in chapter 4 levels of 210+ units, 2 checkpoint rings in chapter 4 levels of 200+.

## 1.0.10: each pair's second ring looks different

- **Reverse:** starts at a pink ⇅ ring, ends at a new **sky-blue ↺ ring** (normal controls).
- **Steep:** starts at a red zigzag ring, ends at a new **silver ring with a gentle zigzag** (normal angle).
- **Warp:** entry stays a violet spiral; the exit is now a **cyan burst**.
- The second ring always means "back to normal" (it no longer toggles), so missing a ring can't leave you in the opposite state from what the ring shows. Level characters: `N` ends a reverse, `L` ends a steep.
- How to Play shows each pair's two rings side by side.

## 1.0.9: steep, bonus, checkpoint and warp rings

- **Steep ring (red, zigzag sign):** climbs and dives at about 63° instead of 45° until the next red ring (they come in pairs). Badge "Steep", red engine glow. From level 16 (two pairs from 26), Endless from 450 m.
- **Bonus ring (gold, coin sign):** +5 coins. In Classic each ring pays once per level for good (replays don't farm it); in Endless every ring pays; Practice pays nothing. From level 2, Endless from 50 m.
- **Checkpoint ring (green, flag):** Classic: after passing it, the next crash's main button is **Checkpoint · FREE** — you continue from the ring with no coins. Once per run; after that it's the paid Revive again. Practice: the ring becomes your respawn point. One per level from level 10, half way. Not in Endless.
- **Warp pair (violet spiral → violet burst):** fly into the entry ring, the ship vanishes, the view glides ahead for 0.5–1 s (longer for longer jumps), and the ship comes out of the exit ring exactly on the planned path. The skipped stretch is closed by a wall of mines. A revive never puts you back inside it. From level 12 (two from 24), Endless from 250 m.
- **How to Play:** page 7 "More rings" (Steep, Bonus, Checkpoint, Warp).
- All 36 levels regenerated; every level's reference path flies through all of its rings (replay tests).

## 1.0.8: gentler boost, rings in How to Play

- **Boost ring:** 1.15× speed (was 1.35×; too fast).
- **How to Play:** new page 6 "Fly through rings" shows the Reverse, Boost and Calm rings with what each does; page 4 now shows and names the neon mine.

## 1.0.7: 3-2-1 launch, rings and mines, smooth walls

- **Launch:** every run (and every Retry, revive, Practice respawn and Resume) counts 3, 2, 1, GO! and then flies by itself; no press is needed to start. Each number lasts 0.62 s.
- **First 3 seconds:** every level (and Endless) is built so the ship lives through its first 3 seconds with no input at all *or* with the button held the whole time; no hazards before that point. Tests check all 36 levels and 8 Endless seeds.
- **Rings** (fly through the middle; each works once): **Reverse** (magenta, ⇅ sign) swaps the controls (hold = down, release = up) until the next reverse ring; **Boost** (gold, »») runs time faster (1.35× in 1.0.7, 1.15× from 1.0.8); **Calm** (green, =) brings normal speed back. A banner says what changed, a badge under the HUD stays while it lasts, and the engine glow turns magenta or gold. Reverse rings start at level 9 and always come in pairs (normal controls at the finish); boost rings start at level 7. "Mixed Signals" (14) has four reverse rings. Endless: boost from 120 m, reverse from 350 m.
- **Neon mines:** a new spiked orb hazard with a blinking core, from level 12 and from 200 m in Endless.
- **Floors and ceilings:** smoothed (no one-cell notches or spikes in the wall line); walls fill everything that is not the flyable corridor, and every wall face is lit.
- Revive and Practice checkpoints keep the ring state they had.

## 1.0.6: coin revive, 36 levels, start inside the portal

- **Revive:** after a crash in Classic or Endless the popup's main button is **Revive** with a coin price badge. Paying brings the ship back at a safe point a little behind the crash (checked in the real physics: one unit of flight up and down stays clear, no hazard nearby), waiting for a press; the explosion and wreck clear. The first revive in a run costs 50 coins, each further one doubles (100, 200, …); Retry starts a new run and the price over. Not enough coins: the button is greyed out. Practice has its own attempts and no revive. Each life is its own DareHop round; analytics event `revive`.
- **36 levels:** levels 19–36 added (Neon Drift … Zigzag Legend), each with its own theme; room like levels 14–18, difficulty from density, mixes and length. Level Select shows 18 per page with arrows, page dots and "Levels 1–18 / 19–36"; it opens on the page of your current level. Saves from earlier versions keep their progress (the new levels start locked).
- **Start inside the portal:** the ship appears in the middle of the start portal (the start pocket is taller and the spawn point is lifted to its middle); the reference path first glides down into the old start point, so every level's replay test still proves it beatable. Endless too.

## 1.0.5: portals at both ends, one button layout, own neon world

- **Portals:** every run starts at a portal: the ship is hidden, the portal pulses and the ship pops out with a small flash. At the finish the ship shrinks into the portal in a burst of light, then the popup. The Home preview does the same.
- **Result popups** (Crashed, Level Cleared, Practice Complete, Endless): one wide main button with two equal buttons under it, icon and label side by side, in both orientations. Crashed: Retry; Practice and Home. Level Cleared: Next; Retry and Home. Practice Complete: Back to level; Practice again and Home. Endless: Retry; Shop and Home.
- **Own neon world** (`tools/draw_own_art.py`): walls are dark indigo with a glowing grid, every corridor side is a cyan neon tube, ramps match, spikes are neon crystals. Every cell outside the corridor is drawn as wall, including pockets behind the floor and ceiling and the area past the level's ends, so walls read solid. The playfield background is our own space: a far layer, star field, nebula and neon dust tiles at different scroll speeds. The pack's tiles, edges, spikes and parallax layers are no longer used (menus keep the pack's background pictures; How to Play pictures still show the pack's tiles).

## 1.0.4: UI sizes match the designs, burning wreck, live Home preview

- **UI sizes:** every panel, button, pill and ribbon was drawn 5–12 % small: they were sized by a box that included their soft outer glow. They're now sized by their solid body (`solid.json`, alpha > 200), so popups, buttons and pills match the designs' sizes and positions (checked by overlaying 1920 × 1080 and 1080 × 1920 screenshots on the designs).
- **Level cards:** the tick sits in the green corner tab; the title, pill and its contents are placed from the card art's own geometry; cleared and locked cards stretch the strip above the pill (the current card the strip below it) so the pill sits where the design has it.
- **Best pill:** "Best" in a light weight, the value bold, as designed.
- **Crash:** after the explosion the destroyed ship stays: the crashed frame, charred and tipped over, with fire, smoke, embers and a heat glow that keep burning behind the result popup. Practice respawn clears it.
- **Home preview is real gameplay:** levels 5–12 (looping) drawn by the game's world view and flown by the real physics along each level's path, with the equipped ship, the same smooth turns as in play (shared `render/shipturn.ts`), engine glow and trail, inside our own neon border (`preview_border`). The Equipped Ship card has the same border and engine streaks.

## 1.0.3: smooth turns, big explosion, neon blockers, neon portal

- **Turning:** the ship is drawn from its level frame and swings to the new angle on a spring (about 0.1 s, a small overshoot, a slight stretch while turning) instead of snapping between the hold and dive frames. The engine glow follows. Physics and hitbox unchanged.
- **Crash:** a 1.4 s explosion: flash, two shockwave rings, a fireball that cools from white to gold, orange, pink and violet, three follow-up blasts, flying ship debris and embers with gravity, rising smoke and a small fire left burning. The result popup now waits 1.4 s (Practice respawn 1.05 s). Slow devices get half the particles.
- **Our own art** (`tools/draw_own_art.py` → `art/own/`, packed into the atlas): neon blockers, the portal, and the explosion pieces (fire, smoke, ring, flare, embers, sparks, debris). Run `python3 -I tools/draw_own_art.py` then `npm run assets` to redraw.
- **Blockers:** floating blocks use the new neon blocker (glass body, cyan-to-magenta rim, pulsing core). Walls keep the pack tiles.
- **Finish:** the pack's gate image is gone (also from How to Play page 5, patched at build time). The finish is a pure neon portal sized to the corridor: glowing oval ring, energy core, two spinning swirls, sparks drawn into it, and a flare when the ship goes through.
- **Fix:** sprites and particle emitters placed inside containers stopped updating (a Phaser behaviour), so the 1.0.1 crash burst, checkpoint and coin effects, level-clear burst and the waving checkpoint flag showed only their first frame. They animate now.
- The ChatGPT effects request from 1.0.2 is no longer needed; ChatGPT art can still replace any of the own-art files later under the same names.

## 1.0.2: smaller ship, roomier levels, more blocks, UI text fixed

- **Ship** drawn 1.1 tiles wide (was 1.5); trail and glow scaled to match. The hitbox is unchanged.
- **Levels:** all 18 regenerated with more room (path-to-wall margins +0.55 to +0.65 tiles, hazard clearance +0.3, two more rows of height). Floating static blocks now start at level 8 (2 blocks) and rise to 6 in level 18; Endless adds them from 250 m. Each level is still replayed by the tests.
- **UI text:** every panel, pill, button and ribbon is now sized and centred by its visible part, so labels sit in the middle with even padding. Text is a little larger (×1.08 landscape, ×1.3 portrait, to match the designs), and labels shrink to fit when a button, pill or ribbon is too narrow.
- **Explosion, flame and smoke:** waiting for art. The request with ChatGPT prompts is `Zigzag Pilot effects art request.md` (also in the project as `claude/zigzag-pilot-effects-art-request.md`). The current crash burst stays until then.
- Details: `CHOICES.md`, section "1.0.2".

## 1.0.1: art v2

A visual-only patch. Gameplay, rules, physics, hitboxes (`constants.ts`), level JSONs, generator, scoring, save format, DareHop SDK integration, audio and the 57 1.0.0 tests are unchanged; `git diff 1.0.0` touches none of `src/engine/`, `src/levels/`, `src/audio.ts`, `src/platform.ts` or the two 1.0.0 test files. Details and gaps: `CHOICES.md`, section "1.0.1: art v2".
