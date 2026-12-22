# Inkfist

A paper-and-ink stickman brawler for DareHop. Punch, kick, lift and throw furniture, pick up swords, axes and bows, level up mid-stage and pick 1 of 3 abilities, wear the gear you find, train in the Dojo with the Coins you collect, and fight through 6 stages to topple the Ink Warlord.

Built with Phaser 4 + TypeScript + Vite; physics with Planck.js. The stickmen, their ragdolls, the HUD and all panels are drawn in code; stage backgrounds, props, pickups and ability icons are ChatGPT art (`public/art/`, WebP, see "Art" below). Sounds are made in code with WebAudio. Font: Baloo 2 (SIL Open Font License), bundled from `@fontsource/baloo-2`.

- Ads (DareHop SDK 1.2, only where DareHop shows them): one get-up per stage and Coins (50, 5 a day, 10 minutes apart) for a watched ad, and a break ad between stages. While the ad get-up is on offer the "You're down!" popup shows only it, no Coin price; Coins pay the get-ups after it. All reward ads share one wait: 2 minutes after an ad watched to the end (`rewardAdAt` in the save; closed early or no ad starts none), and the button reads "Next ad in m:ss" meanwhile. No ad doubles Coins.
- Play time: DareHop keeps no rounds or scores. `gameplayStart()` when a stage starts and when the fight goes on after a break; `gameplayStop()` at the game's pause menu, DareHop's `pause`, level-up cards, hero down (get-up and rewarded ad), stage end (before a break ad) and leaving a stage. Best stage and cleared stages stay in the save.
- Login (DareHop SDK 1.3): no Log in button in the game (the DareHop site's bar has one). A guest who opens the Coins popup gets **"Log in to use Coins"** and **Log in** in place of the packs; signed in, the packs show. The game is saved first and saves nothing more while the window is open or after a login, because DareHop then moves the guest save to the account (only when it has no Inkfist save) and starts the game again. Guest Coins go to the DareHop balance once, with the save that sets them to 0. Analytics: `login` (from, status).
- Version: see `package.json` (semver). Changes: [CHANGELOG.md](CHANGELOG.md).
- Coin packages for the developer console: [COIN_PACKS.md](COIN_PACKS.md)
- Choices Claude made without the requirements doc: [CHOICES.md](CHOICES.md)

## Run it

From the repo root (`pnpm install` once):

```
pnpm dev inkfist        # live reload
pnpm release inkfist    # tests → DareHop build → release/inkfist-<version>-darehop.zip → DareHop's 6 checks
pnpm site               # all games in the test portal at http://localhost:8080
```

Inside `games/inkfist/`: `pnpm test`, `pnpm build` (DareHop build in `dist/`), `pnpm build:pages` (test-site build in `dist-pages/`, ships the SDK as `./__darehop/sdk.js` so the portal can act as DareHop), `pnpm check` (DareHop's own checks on the release zip).

Test site: `https://matg890517-art.github.io/g/play.html?g=inkfist`. On localhost the DareHop SDK runs in its test mode (saves in this browser under `dh:test:`, signed in with 1,000 Coins; `?darehop_player=guest` makes a guest).

Versions: [CHANGELOG.md](CHANGELOG.md).

## DareHop New game form

### Card 1: Basics

| Field | Value |
|---|---|
| Title | Inkfist |
| Short description | Punch, kick and throw furniture through 7 paper-and-ink stickman stages, train in the Dojo, then topple the Ink Warlord. |
| Description | Inkfist is a side-view stickman brawler drawn in ink on paper. Fight through 7 stages: Bamboo Path, Rice Terraces, Lantern Grove by firefly light, Mountain Gate, the Rain Paddies, the snowy Frost Pass and the Warlord's Hall. Chain punches on one button and kicks on another, sweep low to knock enemies down, leap and dive-kick down onto them, lift crates, barrels and benches and throw them, or grab a sword, a heavy axe or a bow. When an enemy is worn down a hand appears over them: grab them, lift them overhead and toss them into their friends. Jump onto wooden platforms to reach the archers, or drop back down. Every knockout gives XP: each new level pauses the fight so you pick 1 of 3 abilities that last the whole stage (life steal, thicker health, harder punches, stronger throws, a chance to block, faster attacks, twin arrows, more XP and more). Four kinds of enemies fight back: Inklings rush you, Quills shoot arrows from afar, Blot Guards block punches from the front, and hulking Brush Brutes shrug off jabs until you knock them off their feet. At the end waits the Ink Warlord with his sword, his leaping slam and his summoned helpers. Clearing a stage for the first time always gives a piece of gear (helmets and hand wraps in five rarities, from Plain to Legendary); wear the best, raise their level or break the spares down. Coins you collect are always kept, even when a run ends: spend them on your gear or in the Dojo on eight lasting talents (more health, harder hits, stronger healing kits, a chance to block, healing between fights, starting with a weapon, stronger gear, better base stats). You get one free get-up each stage. |
| Controls | Desktop: A/D or arrows to move, W/Space/Up to jump, S + jump to drop through a platform, J or click to punch (or swing what you hold: a prop, sword, axe or bow), K to kick (keep pressing either for a combo), S + K for a low sweep, J in the air for an air punch, K in the air to dive-kick down at 45°, E to lift, throw or drop items and to toss a worn-down enemy (when a hand shows over them). Right-click also lifts/throws. Esc or P pauses. Touch: stick on the left to move (push up to jump, down + ⤒ to drop), ✊ punch, 🦶 kick (stick down + 🦶 sweeps, 🦶 in the air dive-kicks), ⤒ jump, ✋ lift / throw / toss. |
| Main category | Action |
| More categories | Fighting, Stickman, Arcade, Skill, Adventure, Difficult |
| Tags | stickman, fighting, martial arts, kung fu, beat em up, combos, brawler, boss battle |

### Card 2: How it plays

| Field | Value |
|---|---|
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet (checked in desktop Chrome and phone/tablet emulation; confirm on a real phone before ticking) |
| Languages in the game | en |

### Card 3: Audience

| Field | Value |
|---|---|
| Age rating | Everyone (cartoon stickman fighting, no blood; see CHOICES.md) |
| SDK version | 1.0 |

### Cover

`cover.png` (1024 × 1024, no title) sits at the root of the build zip, so the store uses it when no image is uploaded in the form. Upload the same file in the form's Cover box.

## Upload steps

1. `pnpm release inkfist` (repo root) must end with `6/6 checks passed`.
2. DareHop developer console → New game → fill the form above → **Save and upload a build**.
3. Upload `release/inkfist-<version>-darehop.zip`; wait for the 6 automatic checks.
4. Open the preview, play a stage with sound, check pause and mute from DareHop's bar.
5. Coins tab: type in the packages from [COIN_PACKS.md](COIN_PACKS.md). Ask ops for the grants `economy.balance.read` and `economy.exchange` (without them the game keeps Coins in its own save).
6. Submit for review.

## Testing levels and rounds

Run `pnpm dev inkfist` at the repo root and open the printed localhost address (the examples below use http://localhost:5173/). The same switches work on the test site (`play.html?g=inkfist&…`, where the portal's DareHop is a preview host). They are ignored only when the game runs on DareHop for real players (SDK environment `portal`), so a real save never changes.

| Switch | What it does | Try it |
|---|---|---|
| `?unlock` | every stage open on the stage map, and every Dojo talent counts as maxed in runs (save not changed) | http://localhost:5173/?unlock |
| `?level=N` | start straight in stage N (1–7; 7 is the boss) | http://localhost:5173/?level=7 |
| `?autoplay` | the bot plays: walks, fights, throws props at guards and the boss, picks cards, uses the free get-up; after a stage it goes on to the next | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | game time × N (1–8) | http://localhost:5173/?level=3&autoplay&speed=4 |
| `?seed=N` | same seed = same spawns' choices, drops, damage rolls and card offers | http://localhost:5173/?level=2&seed=7 |
| `?bg=flat` | plain paper background, no painted parallax layers and no rain, snow or fireflies (slow computers, less memory) | http://localhost:5173/?level=5&bg=flat |
| `?god` | the hero can't drop below 1 HP (for checking a stage to the end) | http://localhost:5173/?level=7&god |
| `?anim` | animation page instead of the game: every move playing on a loop with the game's own clips; a red ring marks the frame each blow lands. Buttons (or keys): speed 1× / ½ / ¼ / 0.1× (S), pause (Space), one frame (→), colour: hero or each enemy (C), restart (R); tap a figure to see it alone. `?anim=1` fists, moving and jumping; `?anim=2` weapons and one-off moves (sword, axe, prop, pick-up and throw, bow, block, toss); `?anim=3` hit reactions and enemies (hurt, get-up, enemy punch, Quill draw, guard bash and block, Brute smash, Warlord slash and slam); the swoosh trail, ink splash and dust play too; `&at=0.62` opens paused at that moment; `&one=7` shows the 7th figure alone | http://localhost:5173/?anim=1&one=7&at=0.62 |
| `?look` | look page instead of the game: every hero pose, every enemy, and a dark-sky row; `?look=1` / `2` / `3` shows one row; tap a figure to see it alone and big, tap again to go back, Esc for the menu | http://localhost:5173/?look |

Combine them: http://localhost:5173/?unlock&level=6&autoplay&speed=4&seed=2

The new stages at a glance: http://localhost:5173/?level=3 (Lantern Grove, Brush Brutes, fireflies) · http://localhost:5173/?level=5 (Rain Paddies, rain) · http://localhost:5173/?level=6 (Frost Pass, snow).

To try the Dojo, open the menu without `?unlock`, give yourself Coins with `__brawl.setCoins(2000)` and press **Dojo** (bottom right). To try gear, add pieces with `__brawl.giveGear('kabuto', 4, 10)` (rarity 0 Plain … 4 Legendary, level) and press **Gear** (beside the Dojo; above it on a phone).

Console helper `__brawl` (browser console, not available to real DareHop players):

```
__brawl.help()
__brawl.stage(3)          // or goto(3): start stage 3
__brawl.win()             // clear the stage (kills everything, walks into the portal)
__brawl.lose()            // or die(): hero goes down → the get-up popup
__brawl.xp(100)           // add XP → level-up cards
__brawl.give('sword')     // 'axe', 'bow', or drop a prop: 'crate', 'vase', 'barrel', 'chair', 'bench'
__brawl.sim.tossable(f)   // can this enemy be tossed right now (weakened, close, in front, not the boss)
__brawl.coins             // current Coins
__brawl.setCoins(500)
__brawl.talents           // Dojo levels in the save, e.g. { health: 2, block: 1 }
__brawl.talent('power', 8) // set a talent level (0–8) without spending Coins; applies from the next run
                          // talents: health, power, healing, block, recovery, stash, stuff, stature
__brawl.gear              // the bag: every piece, its stats, which are worn
__brawl.giveGear('knuckles', 2, 5) // add a piece (id, rarity 0–4, level); ids: strawhat, scholarcap, papermask, kabuto, wraps, knuckles, gauntlets, bracers
__brawl.unlockAll()       // every stage open this session
__brawl.god(true)
__brawl.shop()            // open the Coins popup (menu, or a stage waiting for a get-up)
__brawl.host()            // what DareHop asked for (pause, mute, login) and what the game and its sound do
__brawl.state()           // stage, HP, level, abilities, kills, Coins, enemies left, portal
__brawl.resetSave()       // fresh save
__brawl.save / __brawl.sim / __brawl.app
```

Reset the save: `__brawl.resetSave()`, or on localhost `DareHop.test.clearStorage()` and reload.

What `npm test` checks:
- The bot clears all 7 stages at seeds 1 and 2 with `?god` off and no talents (it may use the one free get-up, like a player).
- The toss finisher lifts a weakened enemy and throws it into another, and an attack pressed during the lift never leaves the enemy frozen in the air; one-way platforms can be jumped through, stood on and dropped from; every locked arena encloses its wave's spawns; every stage uses known enemies and props.
- Brush Brutes shrug off jabs but go down to a sweep or an uppercut.
- Animation: every attack has a clip whose hit key sits exactly on the attack's hit moment (and the face shouts from then); no pose comes out broken (real numbers, head above hips, hands in reach, feet not in the floor); feet stay planted in the stances, punches, cuts, bow, throw, pick-up, block, reactions and landing; moves made while walking keep the walking legs; every blow has a limb that leaves the swoosh trail; loops join up; walking keeps a foot down and running has a moment in the air; switching moves blends instead of popping; in a real stage every pose stays sound and the attacker shouts on the hit frame.
- Hit effects: a finisher splash, a death burst and dust draw sound triangles within a phone budget and clear; ink drops stop on the floor; the swoosh follows the strike only from mid wind-up to just after the hit, then fades.
- The requirements test cases: combo damage × attack and push; a held prop changes the attack and a thrown prop hurts; props break after their hit count (vase at once); enemies drop XP and Coins; a level-up pauses and offers 3 different abilities that apply at once; at 0 HP the run stops and the get-up restores half health; the portal opens only after the stage is cleared; same seed = same game; guards block punches from the front but not sweeps; (9) talents bought in the Dojo apply at the start of the next run, cost their listed price and stop at their max level; (10) the save keeps Coins, talents and the best stage after a reload, and a 0.x save moves to the 7-stage numbering. `test/v14.test.ts` covers 1.4: J only punches and K only kicks (each with its own combo; S + K sweeps; K kicks even with a sword), the air punch, the 45° dive kick (path, landing, each enemy hit once, knockdown), the axe's two chops (the 2nd knocks down, both get past a Blot Guard's shield, one chop hits everyone in reach), Twin Arrows, Quick Study, the four new talents, and gear (stats by rarity and level, upgrade costs and max level, drops on clears, a full bag, the save and merges, wear / upgrade / break down in the menu).

`pnpm exec tsx scripts/botrun.ts 3,5,6 1,2,3` plays chosen stages and seeds headless and prints win/loss, time, Coins and level (add a talent level as a 3rd argument, e.g. `… 1,2 4`).

What it can't check: whether fights feel good, whether the difficulty is right for people (the bot is more precise than a player), touch comfort on a real phone, and sound. Those need a hand playtest.

## Art

- `public/art/*.webp`, from the art handoff `inkfist-art-v2` (numbered PNGs 01–29), trimmed and resized: backgrounds 2048 × 683, props 320 px, icons 160 px, pickups 128 px. `public/cover.png` = a square made from handoff 30.
- Backgrounds: each stage loads only its own 3 layers (far / mid / near, moving at 10 / 30 / 60% of the camera) and frees the other stages' layers, to save phone memory. They draw in their own scene behind the play camera.
- `?bg=flat` skips the painted layers (plain paper). If a background file fails to load, the old code-drawn layers are used; if a prop, pickup or icon file is missing, its code-drawn shape is used.
- Prop physics sizes in `props.json` follow the art's proportions.

## Code map

- `src/core/` – the game rules, no Phaser: `sim.ts` (physics, combat, enemies, drops, XP, cards, talents, revive, portal), `pose.ts` (stickman skeleton, key poses, planted feet, used for ragdolls), `anim.ts` (animation clips: key poses over time with easing, cross-fades; attack clips take their timing from the attack data), `gear.ts` (gear stats, drops, upgrades, the gear part of the save), `bot.ts` (autoplay), `data/*.json` (attacks, props, enemies, abilities, talents, gear, stages, hero – our own numbers).
- `src/game/` – Phaser: `scenes/` (Boot loader, Menu with the Dojo, Bg = painted layers, Play, Hud, Look = the `?look` page, Anim = the `?anim` page), `art.ts` (art keys and loading), `drawn.ts` (the axe, the 1.4 ability and talent icons and the gear icons, drawn in code at boot), `stickman.ts` (the stickman drawn in code: body, outline, face, hats; triangles only, no Phaser), `fx.ts` (hit effects: ink splash, dust, sparks, death burst, swoosh trails; triangles only, no Phaser), `draw.ts` (everything else drawn in code), `platform.ts` (DareHop SDK + local fallback, saves, Coins, talent purchases), `switches.ts`, `debug.ts` (`__brawl`), `audio.ts`, `controls.ts`.
- New stages, enemies, props, abilities and talents are data: add an entry to the JSON files. A stage can reuse a theme's paintings with a `look` (one tint per layer, a sky colour, `weather`: rain, snow or fireflies, `snow` on the ground), as Lantern Grove, Rain Paddies and Frost Pass do.
