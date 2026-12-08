# Pip & Rumble: Toy Factory Escape — v1.2.0 (20 levels + bonus level)

Two-character co-op puzzle platformer for DareHop (our own take on the ZOOM-BE genre). A tiny wind-up mouse (**Pip**) and a big tin robot (**Rumble**) escape a toy factory at night. Both must reach the exit without being seen by the night watchmen's flashlights. 20 levels plus a bonus level that opens with every star, 3 stars each.

Phaser 4 + TypeScript + Vite. The game rules are a deterministic simulation in `src/sim/` (no Phaser), so recorded solves replay exactly in the browser and in Node.

- Decisions Claude made without the requirements doc: [CHOICES.md](CHOICES.md)
- Suggested Coin packs for the developer console: [COIN_PACKS.md](COIN_PACKS.md)
- Art: ChatGPT pictures in `art/src/` (originals), prepared for the game by `python3 tools/art.py` into `public/art/` (trimmed, about 3× game size). Prompts: project doc `claude/pip-rumble-chatgpt-prompts.md`. Without the art files the game falls back to plain shapes.
- **Animated characters (SVG rigs):** Pip, Rumble and the watchman are traced from the art into layered SVG parts (`npm run rig` → `public/rig/`), then animated part by part in code (`src/render/rig.ts`, `src/render/anim.ts`). See every animation at `?anim`.
- Playable test link (no DareHop SDK, saves stay in your browser): https://claude.ai/artifact/U753vEQDfTHaoHLjJscfUF

## Run it

```bash
npm install
npm run dev          # http://localhost:5173  (DareHop SDK runs in its local debug mode)
npm test             # plays every level's recorded solve + rule checks
npm run build        # dist/ = the DareHop build, dist-test/ = same build without the SDK line
npm run levels       # re-solves levels 1–13 from tools/author.ts and rewrites src/levels/levels.json
npm run testlink     # dist-link/ = test-link page (Phaser from jsDelivr, font from Google Fonts)
```

Make the upload zip from `dist/` with `index.html` at the zip root:

```bash
cd dist && zip -qr ../pip-and-rumble-1.2.0-darehop.zip . && cd ..
```

## DareHop: New game form

**Card 1: Basics**

| Field | Value |
|---|---|
| Title | `Pip & Rumble: Toy Factory Escape` |
| Short description | `Two runaway toys, one way out: team up to sneak past the night watch and escape the toy factory.` |
| Description | see below |
| Controls | see below |
| Main category | **Puzzle** |
| Tags | `co-op, two player, platformer, puzzle, stealth, escape, robot, mouse` |
| More categories | Two-player, Casual, Arcade |

Description:
```
Pip is a tiny wind-up mouse. Rumble is a big tin robot. Tonight they escape the toy factory, and they can only do it together.

Pip jumps high and squeezes through low gaps. Rumble kicks down carton walls, shoves heavy crates and holds down heavy buttons. Stand on each other, hold gates open, flip switches, ride lifts, and sneak past the night watchmen: if a flashlight beam finds you, you're caught. Creep up behind a watchman and Rumble can knock him out so he naps on the floor. Careful with glass: you can see through it, and so can he. Some watchmen carry an alarm bell: if one spots you, catch him before he rings it.

Both toys must reach the exit. 20 levels with 3 stars to collect in each, and a bonus level that opens when you have every star. Play alone (switch toys any time) or with a friend on one keyboard.

Stuck? Every level has a free hint, a free rewind when you're caught, and a free skip after 5 tries.
```

Controls:
```
Two players on one keyboard: Pip moves with A and D and jumps with W. Rumble moves with the arrow keys, jumps with Up and kicks with Down.
One player: press Tab to switch toys; arrows or WASD move, Space jumps, Down or S kicks.
Touch: left and right buttons move, the up button jumps, the boot button kicks (Rumble), the round button switches toys.
R restarts the level, Esc pauses.
```

**Card 2: How it plays**

| Field | Value |
|---|---|
| Orientation | **Both** (landscape shows the whole level; portrait zooms in and follows the selected toy) |
| Devices | Desktop, Mobile, Tablet. **Tick Mobile and Tablet only after the owner has played on a real phone and tablet**; Claude checked them in a browser with phone sizes and touch only. |
| Languages in the game | en |

**Card 3: Audience**

| Field | Value |
|---|---|
| Age rating | Everyone |
| SDK version | 1.0 |

**Cover:** `cover.png` (1536 × 1024, 607 KB) is at the zip root; DareHop uses it. Upload the same file in the form's cover box if you want it on the draft at once.

### Upload steps
1. DareHop developer console → **New game** → fill the three cards with the values above → **Save and upload a build**.
2. Upload `pip-and-rumble-1.2.0-darehop.zip` (`pnpm release pip-and-rumble` at the repo root makes it in `release/`). All 6 automatic checks should pass (Claude ran DareHop's `checks.ts` on this zip: 6/6).
3. **Coins tab:** type in the packages from [COIN_PACKS.md](COIN_PACKS.md). Ask ops for `economy.balance.read` and `economy.exchange`; without them Coins stay in the game save and the shop popup only explains how to earn them.
4. Open the **preview**, play a level, check that pause and mute work, then send it to review.

## Testing levels and rounds

### URL switches
They work with `npm run dev` and on the test build. On DareHop they are ignored for real players, so a real save never changes. Combine them freely.

| Switch | What it does | Example (local) |
|---|---|---|
| `?unlock` | every level open in Level Select, the bonus level too (the save is not changed) | http://localhost:5173/?unlock |
| `?level=N` | start straight in level N (1–20; 21 = the bonus level) | http://localhost:5173/?level=15 |
| `?autoplay` | the level plays its recorded solve, then goes on to the next level, the bonus level too (progress is not saved) | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | run time N times faster (1–8) | http://localhost:5173/?level=1&autoplay&speed=8 |
| `?bg=flat` | plain background for slow computers | http://localhost:5173/?level=8&bg=flat |
| `?edit` | level editor (see below) | http://localhost:5173/?edit |
| `?anim` | animation gallery: every animation of every character, large and live | http://localhost:5173/?anim |

`?seed` is not used: the game has no randomness (watchmen follow fixed routes).

**On the test link** the host passes only a `#name`, so write the switches as a hash, joined with `-`:
- https://claude.ai/artifact/U753vEQDfTHaoHLjJscfUF#unlock
- https://claude.ai/artifact/U753vEQDfTHaoHLjJscfUF#level-6
- https://claude.ai/artifact/U753vEQDfTHaoHLjJscfUF#level-1-autoplay-speed-8 (watches every level in a row)
- https://claude.ai/artifact/U753vEQDfTHaoHLjJscfUF#anim (animation gallery)

The hash form also works locally, e.g. http://localhost:5173/#level-3-autoplay-speed-4.

### Console helper
Open the browser console (F12):

```js
__pr.levels()        // list of levels
__pr.goto(5)         // start level 5
__pr.win()           // win the current level (with the stars collected so far)
__pr.lose()          // fail the current level (as if caught)
__pr.select("rumble")// select a toy (one-player keys / touch)
__pr.unlockAll()     // open every level for this session (save unchanged)
__pr.allStars()      // 3 stars on levels 1–20 so the bonus level opens (changes the save, no Coins)
__pr.setCoins(500)   // set Coins
__pr.save            // the save data
__pr.resetSave()     // clear the save and go back to the title
```

To reset the save without the console: on the test link or `npm run dev`, clear the site data in the browser, or run `__pr.resetSave()`. In DareHop's local debug mode `DareHop.debug.clearStorage()` also clears it.

### Level editor (`?edit`, use it with `npm run dev`)
Paint walls, shelves and glass, place toys, exit, stars, gates, carton walls, crates, buttons, switches, lifts and watchmen. **Link** connects a button or switch to a gate or lift. (Reversed gates and alarm bells are set in the JSON: a door's `"inv": true`, a watchman's `"bell": column`.) **Test & record** plays the level: winning stores your exact key presses as the level's solve, which `?autoplay` and `npm test` replay. **Export JSON** downloads the level in the format of `src/levels/levels.json`. (On the test link, the editor's name/hint/import dialogs are blocked by the host; use it locally.)

### Characters: art → SVG rig → animation
1. `art/src/pip-idle.png`, `rumble-idle.png`, `watchman-look.png`, `watchman-asleep.png` are the source pictures.
2. `tools/rig/rig.json` names each character's parts (rough outline, joint, parent, back-to-front order).
3. `npm run rig` traces each part to SVG from the picture's own pixels: dark outlines split the colour areas, each area goes to a part, colours are clustered (K-means) and traced into paths (OpenCV), hidden areas under front parts are filled with the part's own colours, and every part gets its own outline. It also writes `tools/rig/out/<char>-check.png` (source next to the reassembled SVG) and `<char>-parts.png` (which pixel went to which part).
4. In the game, `Rig` places the parts with forward kinematics every frame and `PipAnim` / `RumbleAnim` / `GuardAnim` turn the game state into poses. Open `?anim` to check them all.

### What `npm test` checks, and what it can't
- Plays every level's recorded solve from start to finish at ×1 and ×8 and fails if any level isn't won, or if the two speeds differ by even one frame.
- Rule checks from the requirements doc: each toy answers only to its own keys; Pip can't break walls or push big crates, Rumble can; stacked crates stay put; a button holds its gate only while pressed; heavy buttons need Rumble or a big crate; a watchman sees you only inside his flashlight with no wall between; a win needs both toys in the exit; stars count once and the best is kept; the save survives a reload; skip is offered after 5 fails; the bonus level opens only with all 60 stars (not by skipping); a crate pushed ahead hides Pip from a flashlight and without it he is seen; a lift with no button travels by itself; a switch latches and flips its gate (and a reversed gate) each time it is stepped on; glass stops toys but not the flashlight; an alarm watchman who sees a toy runs for his bell and ringing it loses, while a kick from behind or a shut gate stops him.
- It can't tell whether a level is fun, fair or too hard: that needs a hand playtest (especially level 8's timing with the upper watchman, and the new levels 13–20: how fast the alarm chases feel by hand).

## Files
- `src/sim/` — rules: `world.ts` (physics, objects, sight), `tape.ts` (record / replay), `types.ts` (level format)
- `src/levels/levels.json` — the 21 levels (20 + bonus) with their solves (made by `npm run levels` from `tools/author.ts`: map + solve-bot script per level)
- `src/game/` — save and help rules (`progress.ts`), state and Coins (`app.ts`), sound made in code (`audio.ts`)
- `src/render/rig.ts` — SVG rigs (parts, joints, forward kinematics); `src/render/anim.ts` — every character animation; `src/render/art.ts` — sprites for objects and the rigs in the level; `src/render/view.ts` — beams, link lights, effects, plain-shape fallback
- `src/scenes/AnimScene.ts` — the `?anim` gallery
- `src/scenes/` — Title, Level Select, Play (HUD, popups, touch), Editor, Coins popup
- `src/shell/` — DareHop SDK wrapper with local fallback (`platform.ts`, the slot for session 7's shared shell), URL switches, console helper
- `art/` — original art (`src/`) and `cover.png`; `tools/art.py` prepares it; `tools/rig/` traces the characters into SVG rigs
- `tools/` — level sources + solve bot (`author.ts`, `bot.ts`, `make-levels.ts`), post-build fixes and checks (`postbuild.mjs`)
- `test/run.ts` — `npm test`
