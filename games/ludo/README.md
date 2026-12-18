# Ludo v1.2.0

Classic Ludo for 2–4 players on one device: against the computer, or friends passing the device.
Built from **Ludo — Game Requirements v1 (classic rules)** (the source of truth), the ChatGPT screen
designs (landscape and portrait) and the ChatGPT sprite sheets.

- Phaser 4.2 + TypeScript + Vite, 60 fps target, landscape 1920×1080 and portrait 1080×1920 design sizes
  scaled to fit (the layout switches when the window turns).
- DareHop SDK: play time (`gameplayStart` / `gameplayStop`; DareHop keeps no rounds or scores), revision-checked saves, pause/mute events, analytics, browser-storage fallback, and a
  break ad on **Play Again** (after a match of at least a minute; DareHop shows and paces it). No other ads.
- All 18 rule test cases from the requirements doc run as automated tests (`npm test`), plus block-rule,
  save-check, Autoplay and random full-match tests.

## Rules notes (v1.2.0)

- **Blocks** (doc choice C5, "blocks that only stop landing"): 2+ tokens of one colour on one loop square
  (safe squares too) form a block. Tokens of other colours can't land on it, but can pass it. A block can't
  be captured; your own tokens may land on, pass and join it; a token leaving base onto its own start square
  is never stopped; home columns are unaffected.
- **Computer player:** a square holding a block is never threatened (blocks no longer stop an opponent's path).
- **Autoplay** (Settings, default off, vs Computer only): rolls the dice for you after 0.6 s; you still tap the token to move (a single possible move plays by itself as usual). The Auto pill turns it off.
  Nothing is rolled while a popup is open or DareHop has the game paused. In Local the Settings row is greyed
  out ("vs Computer only").
- **DareHop pause** holds everything: "Who starts?" waits, a match started while paused opens the Pause popup
  at once, taps and keys do nothing, the sound stops, and gameplayStart is only sent after DareHop resumes.

## Run it

```bash
pnpm install          # once, at the monorepo root
pnpm dev ludo         # from the root: live reload; the DareHop SDK runs in test mode on localhost
pnpm test             # in games/ludo: the 18 rule test cases + computer-player checks (Vitest)
pnpm release ludo     # from the root: test -> build -> upload zip -> DareHop's own 6 upload checks
pnpm build:pages      # in games/ludo: the test-site build (dist-pages/, SDK shipped as ./__darehop/sdk.js)
```

`pnpm release ludo` writes **`release/ludo-1.2.0-darehop.zip`**, the file you upload to DareHop. Steps
on their own: `npm run build` (typecheck + Vite build to `dist/`), `npm run package` (zip), `npm run checks`
(runs `tools/darehop/checks.ts`, copied unchanged from the darehop repo, on the zip; must say 6/6).

Testing on a phone: `pnpm dev ludo` prints a Network address; open it with `?darehop_debug=1` added so the
SDK's test mode turns on away from localhost. In test mode, `DareHop.test.emit("pause")` /
`emit("settings", { muted: true, language: "en" })` in the browser console simulate DareHop.

## Testing levels and rounds

Ludo has no levels. Test site: `…/play.html?g=ludo` (the portal is a fake DareHop).

- **Switches:** `?speed=N` runs matches N times faster, e.g. `http://localhost:5173/?speed=8` or
  `…/play.html?g=ludo&speed=8`. Settings → **Autoplay** (vs Computer) rolls the dice for you.
  `?unlock`, `?level`, `?autoplay`, `?seed` and `?bg` don't apply (no levels; the dice must stay fair).
- **Console:** `__ludo.game` (Phaser), `__ludo.app` (settings, setup, saved match, `platformPaused`), `__ludo.audio.status` (audio
  clock, volumes, muted, paused), `__ludo.version`.
- **Reset the save:** clear the browser's `ludo:settings`, `ludo:setup` and `ludo:match` keys (or the portal's Reset).
- Switches and `__ludo` are off only on DareHop's player site (SDK environment `portal`); they work without the
  SDK, in test mode and in preview hosts (DareHop's console preview, the test portal).
- **`pnpm test`** checks the rules (all 18 doc cases), the computer player, saves and 200 random full matches.
  It can't judge fun or pacing; that needs a hand playtest.

## How to fill DareHop's first game-submit form

Developer console → **Games → New game**. Every field below is required unless marked optional.

| Field | Enter |
| --- | --- |
| Title | `Ludo` (or the final game name; choice C11 in the doc) |
| Short description (≤140) | `Classic Ludo for 2–4 players: race your four tokens home against the computer or friends.` |
| Description | `The classic board game for 2 to 4 players on one device. Play against the computer or pass the device between friends. Roll a 6 to leave your base, capture opponents, use safe squares and blocks, and be the first to bring all four tokens home. Fair dice, no ads, no extras.` |
| Controls | `Tap the dice to roll (Space on a keyboard), then tap a glowing token to move it. Tap Pause for the menu.` |
| Main category | Strategy |
| More categories | Board & Card, 2 Player, Casual, Kids, Touch Friendly, Relaxing |
| Tags | ludo, dice, board game, multiplayer, family, classic, turn based, local multiplayer |
| Orientation | `Both` |
| Devices | Desktop, Mobile, Tablet |
| Languages | English (`en`) |
| Age rating | `Everyone` |
| SDK version | `1.0` |
| Cover | Optional: the build has `cover.png` at its root, which DareHop picks up. |

Press **Save and upload a build**.

## Upload steps

1. Run `pnpm release ludo` and check the last line says **6/6 passed**.
2. On the upload page: **Version** `1.2.0` (each upload needs a higher number than the last), **Build file**
   `release/ludo-1.2.0-darehop.zip`.
3. **Build summary** (shown to DareHop Support): what changed and how to test. For 1.2.0:
   `DareHop play time: no rounds or scores. Test: play a match, pause and resume, finish it; nothing else changes.`
   For 1.1.1:
   `Pause and mute fixes. Test: mute in DareHop: effects and music stop at once; switch to another tab and back during a match: the Pause popup is open and the music goes on after it.`
   For 1.1.0:
   `A DareHop break ad can play between matches. Test: finish a match, tap Play Again; the next match starts after the ad, or at once when there is none.`
   For 1.0.4 (same game as 1.0.3,
   save keys now `ludo:settings` / `ludo:setup` / `ludo:match`; test tools off for real players). For 1.0.3:
   `New background music: a calm loop on Home and a light, playful loop during the match (rendered from our MIDI pack). Test: Home music plays after the first tap; start a vs Computer match and check the game music loops without a gap and stays under the dice and move sounds; Settings → Music off silences it.`
4. Upload. DareHop runs the six automatic checks (structure, size, SDK, network, forbidden code, manifest).
   They are the same ones `npm run checks` runs.
5. Open the build's **Preview** to play it inside DareHop (nothing is saved on the server in preview).
6. **Submit for review**. A first release always goes to everyone; later updates default to a staged 5% release.

## Background music

| Loop | Plays on | Source (team MIDI pack `jumper3d_bgm_10`) | Changes | Loop |
| --- | --- | --- | --- | --- |
| `music_home.mp3` | Loading, Home, Setup, Who starts, Result | 09 Starlight Menu | 120 → 96 BPM | 60.0 s |
| `music_game.mp3` | During the match (also under popups) | 03 Cloud Hop | 118 → 100 BPM, crash cymbals removed | 57.6 s |

- Rendered by `python3 tools/music/build_music.py <GeneralUser-GS.sf2>` (FluidSynth + the GeneralUser GS soundfont,
  github.com/mrbumpy409/GeneralUser-GS; its licence allows commercial use of recordings made with it). The soundfont
  isn't in this repo (32 MB); download it to re-render.
- Each loop is rendered twice in a row and the second pass kept, so release and reverb tails wrap into the start. The
  file has 0.5 s of the loop's own end before it and its start after it, and Web Audio loops the exact window
  (`music.json`), so there is no gap even with MP3 encoder delay. Mastered at −18 LUFS, MP3 112 kbps (1.6 MB in total).
- Music plays at 0.42 of full level, under the effects. The Music switch, DareHop mute and DareHop pause still apply.
- Cloud Hop is also used in Nuts & Bolts (its play loop A). The pack must be the team's to ship commercially:
  keep the written confirmation with the MIDI files.

## What's in the box

```
src/rules/      rules engine (pure TS, no Phaser): board geometry, moves, turns, places, AI, dice, save format
src/platform/   DareHop SDK wrapper + revision-checked storage (SDK or localStorage)
src/scenes/     Loading, Home, Setup, Decide (who starts), Game, Result, Overlay (Pause/Confirm/How to Play/Settings)
src/game/       board, token, panel/dice views; How to Play pictures
src/audio.ts    our own sound effects (synthesised with Web Audio) and the two background-music loops (MP3)
src/assets/music/  music_home.mp3, music_game.mp3 + music.json (exact loop window of each file)
tools/music/    the two source MIDI files, render_mid.py and build_music.py (renders the MP3 loops)
src/assets/     the sprites from the asset sheets (one PNG per element), backgrounds as JPG
tests/          rule test cases 1–18 (+ extra computer-player checks)
tools/          package.mjs (upload zip), darehop-checks.ts + darehop/ (DareHop's checker, dev SDK copy)
public/         fonts (Baloo 2, SIL OFL — licence in public/fonts/OFL), cover.png
```

### Notes for the build

- The SDK tag in `index.html` is exactly `<script src="/__darehop/sdk.js"></script>`. DareHop serves the file;
  the dev server serves `tools/darehop/sdk.js` so local runs work. Without the SDK the game still runs and saves
  to browser storage.
- DareHop's "forbidden" check refuses `window.top`. Phaser's input listens on `window.top` to catch a mouse
  released outside the canvas, so `vite.config.ts` rewrites it to `window` in the built bundle (same behaviour
  inside DareHop's frame). It also replaces Phaser's `new Function` fallback and removes its website address.
- WebGL only (`type: Phaser.WEBGL`): the nine-sliced buttons and ribbons don't draw in Phaser's Canvas renderer.
  Without WebGL (or if Phaser fails to start) the page shows "This game needs WebGL. Please try another browser
  or turn on hardware acceleration." and tells DareHop loading is done, so its loading bar doesn't hang.
  Phaser's own audio is off (`noAudio`); all sound is our Web Audio.
- Play time: `gameplayStart()` when a match starts or is continued and after **Resume**; `gameplayStop()` at the Pause popup,
  DareHop's pause, the end of a match and when leaving it. DareHop keeps no rounds or scores (the requirements doc defines no score).
- Saves (keys): `settings` (Sound, Music, Autoplay, How to Play seen), `setup` (last setup per mode), `match` (match in
  progress, after every move and when a roll waits for a token pick; cleared when the match ends).
- Analytics: `match_start`, `match_end`, `match_quit` (`reason`: home / restart), `how_to_play_open`.
