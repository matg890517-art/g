# Milo & Toto / Pip & Rumble changelog

## 5.2.0 · Stacked rooms (2026-12-13)

- All 20 rooms redrawn as tight, stacked rooms: two or three short floors one above the other, walls splitting each floor into compartments, the heroes starting in different compartments, and gems tucked into side nooks. Each room keeps its name and its idea.
- Toto climbs a floor with a ledge under a hole or from Milo's head; Milo goes up only by lift and comes down through wider holes, so most rooms run top to bottom.
- Rooms are now drawn as text maps (`tools/rooms/ch*.ts`, legend in `tools/kit.ts`).
- The wrong-idea tests were rewritten for the new maps; in watchman and snake rooms they now check that the wrong idea gets you caught.

## 5.1.0 · All four chapters (2026-12-13)

- 20 rooms in four chapters of five: Jungle Edge (basics), Treetop Canopy (weight and machines), Outer Temple Ruins (watchmen), Lost Treasure Sanctum (snakes). 15 new rooms; the five 5.0.0 rooms move to 1-3, 1-5, 2-1, 2-3 and 2-4.
- New: trapdoors (two slabs slide apart and drop whatever stands on them), snakes (chase anyone they see on their own floor; Toto can hop over one, Milo can't; they weigh down plates, scare watchmen stiff, fall through trapdoors and are knocked out by a stone), and stones that knock out a watchman or snake when they hit fast.
- A small stone that is pushed almost over a one-tile hole drops in.
- "SNAKE BITE" try-again screen with its own tip.
- Tests: rules for trapdoors and snakes, and a wrong idea for every room (20).

## 5.0.0 · Rule-based co-op rooms (2026-12-13)

- Rebuild the game as one-screen co-op puzzles with fixed rules: Milo is big and heavy (pushes big stones, holds heavy plates, kicks), Toto is small (jumps higher, fits tunnels, climbs on Milo's head).
- New chapter 1, Jungle Edge: five rooms, one idea each, three gems each, no solution text. Esc shows a hint that grows after a couple of tries. Chapters 2–4 show "Coming next".
- Coloured lamps link each gate or lift to its plates and levers. Levers stay flipped; plates work only while pressed.
- Remove carry/throw, coconuts and the 24 old rooms. New save key, so old room progress starts fresh.
- Tests play every solve, check the rules and check that each room's tempting wrong idea does not win.

## 4.0.0 · Four-chapter campaign

- Add 18 original puzzles in Treetop Canopy, Outer Temple Ruins, and Lost Treasure Sanctum, and retain the six Jungle Edge puzzles.
- Add vine travel, projectile-controlled snake plates, swinging logs, shield relays, water crossings, rolling stones, fragile spans, and a three-gem vault.
- Keep Jungle Edge progress and archive old retired-room records separately from the new rooms.

## 3.5.1

- Rename the project and release packages to Milo & Toto; preserve old play links and existing saves.
- Remove the original playable campaign and obsolete prototype files. Keep Jungle Edge and the planned chapter map.

## 3.5.0 · Chapter prototype

- Make Jungle Edge playable as six puzzles: mutual head-stepping and carry/throw, the coconut-and-boulder relay, dart shielding and a snake lure, linked counterweight platforms, two five-second gates, and the final airborne coconut shot.
- Show the revised four-chapter plan without pretending planned rooms are the finished redesign. Original rooms remain available from a separate panel.

## 3.4.0

- Complete the painted-platform redesign across the other 15 Jungle Temple rooms; keep all 24 room IDs and saves.
- Use S for Milo and Down for Toto. Remove the old E and F bindings.
- Show switch states directly; touch or land a coconut to flip them. Keep pressure plates momentary and progression relays latched after receiving power.
- Replace the stretched shutter with a purpose-built temple gate.

## 3.3.1

- Paint connected cave floors and temple platforms as continuous stone instead of rendering each collision tile as a visible square.
- Replace Rooms 7, 8 and 12 with distinct layouts: a crawler-and-counterweight split, an elevator that needs the other player holding the pump plate, and a ledge that requires a partner boost.
- Keep 24 selectable rooms and the six opening layouts unchanged.

## 3.3.0

- Rebuilt Jungle Temple Rooms 7–24 around physical routes across the whole room. Keep Rooms 1–6 and their progress intact.
- Link high paths, sliding stones, breakable walls, coconut targets, and pressure-plate handoffs. Players can stop and plan; there are no countdowns.
- Use the same two-player controls throughout all 24 rooms, including walking carry for Milo and stationary hold for Toto.
- Replay every rebuilt room with pauses and check that the two heroes use the full room before reaching the shared chest.

## 3.2.1 · 2026-12-13
- Rebuilt Jungle Temple Rooms 1–6 around shared-chest puzzles and untimed teamwork. Rooms 7–24 keep their earlier layouts.
- Made passive head-steps work in both directions. Milo can walk and throw while carrying Toto; Toto braces in place and sets Milo down.
- Added authored pickup, carry, wind-up, release and recovery sprites, plus a readable spinning coconut with a visible switch impact.

## 3.1.0 · 2026-12-13
- Replaced abstract dial trails with 24 walkable Jungle Temple rooms built around untimed co-op handoffs, shutters, counterweights, and player-called lifts.

- 2.14.6 (2026-12-12): Render rooms at display pixel density and make the compact HUD controls readable.

- 2.14.5 (2026-12-12): Removed the inset gameplay card and fit the full room inside the game viewport, with painted room art filling any spare space.

- 2.14.4 (2026-12-12): Removed the objectives strip, field note bar, and keyboard footer from gameplay. Hints are available on Pause, controls in Settings, and the Main menu button is restored.

- 2.14.3 (2026-12-12): Removed the in-game Main menu button. Settings stays available from Pause; restart, level select, and room progression stay in the game.

- 2.14.2: Production-only package with a strict file audit. Excludes prototype rooms, mock SDK, studio entry points, and source maps. Keeps the complete twelve-room adventure.

- 2.14.1: Added separate generated wall-brace poses for both heroes. Removed Milo’s hand gesture from the intro; the Room 4 boost is unchanged.

- 2.14.0: Player-only build with no studio menus or debug URL shortcuts. Added generated menu and HUD icons, separate Gallery and Lower Temple backdrops, and persistent room and relic progress.

- 2.13.0: Replaced physical finish gates with shared treasure chests. Added generated gameplay art and hero action frames. The live game now runs in a Phaser 4 scene built by Vite.

- 2.12.0: Added Milo and Toto’s original fist-bump celebration to room clear, with a direct replay and a Special moves group for all seven requested behaviors.

- 2.11.1: Toto plants his feet on light plates, looks toward Milo, and springs off. Added a direct plant–hold–release replay; plate physics and Milo’s motion are unchanged.

- 2.9.1 (2026-12-11): Original painted partner-stack poses for both directions. Milo raises his hands to steady Toto; Toto keeps his own footing instead of riding along automatically.

- 2.9.0 (2026-12-11): New painted jungle background and one repeated sandstone WebP tile for Temple Gate, without changing the puzzle.

- 2.8.0 (2026-12-11): Added a dedicated illustrated Jungle Temple Level Select with direct room launch and session relic markers. Removed Worlds 2–5 from the menu.

- 2.7.0 (2026-12-11): New illustrated start menu with live Play, Levels, 2 Players and Settings. The launch build plays Jungle Temple only; Worlds 2–5 are level-map previews.

- 2.6.0 (2026-12-11): Opened Crystal Caves with four rooms, blue-violet glimmering cave art, gravity-driven block drops, linked gates, and a moving guardian behind glass.

- 2.5.0 (2026-12-11): Finished Jungle Temple with four more rooms, glass sightlines, stone guardian patrol and knockout, caught/retry, and cycling lifts.

- 2.4.0 (2026-12-11): Four more Jungle Temple rooms with light/heavy plates, two-character small-stone pushes, Milo’s door and stone kicks, and six review clips.

- 2.3.0 (2026-12-11): A playable synchronized hand boost with safe lowering, a fourth Jungle Temple puzzle, and five-world campaign navigation with future levels clearly marked.

- 2.2.0 (2026-12-11): Named movement states, start/brake/turn, soft and hard landings, idle and balance studies, partner support and a frame-by-frame animation review.

- 2.1.0 (2026-12-11): A three-room demo with Canopy Passage and Sunstone Relay, direct room selection, and clearer shove, landing, seal, and gate feedback.

- 2.0.0 (2026-12-11): Milo & Toto: Lost Treasure replaces the default game in this project with one complete Temple Gate room, a new jungle scene, and original animation from the approved title illustration: distance-driven running, contact shoves, a low crawl, and skippable opening and victory beats. High-DPI rendering and a fine ink outline keep both characters clear against the jungle. Distinct passing strides, jump apex and descent, and alternating shove/crawl poses give each explorer a more readable motion.

One line per version. Details: CHOICES.md and docs/STATUS.md.

- 1.2.0 (2026-12-08): 8 new levels (13–20: Flip switch, Shop window, Alarm bell, Shut the gate, Display case, Crate drop, Switchback, Last shift) with three new objects of our own: floor switches that latch (two on one gate work like two-way light switches; gates can be reversed), glass (solid, but watchmen see through it), and alarm watchmen who run for a wall bell when they see a toy (kick them from behind or shut a gate in their way). Two new halls (glass works, loading dock); the bonus level moves to 21 and needs all 60 stars; editor has glass and switches; 75 tests.
- 1.1.0 (2026-12-08): new look, all drawn in code: every level painted as its own toy-factory hall (light outlined toy-block walls in 4 hall colours + a gold bonus vault, panelled wall, lamps with light cones, windows, posters, pipes, shelves, vents), redrawn gates, cracked walls, lifts, buttons and exit door; chunky outlined UI kit, illustrated title (logo, round play button), toy-block level cards, floating HUD with a star panel stars fly into, "Level N" intro, confetti, screen fades, shake when caught, flickering lamps, dust, shadows; no black bars on any screen; loading ~20 s → ~3 s in dev (rig index bundled). 9 retired pictures removed; 50 tests.
- 1.0.0 (2026-12-08): the requirements' full v1: levels 9–12 (Bridge, Stack up, Hide and seek, Two lifts) and the bonus level Night shift, which opens with all 36 stars; Level Select fits 13 cards on any screen; `__pr.allStars()`; 49 tests.
- 0.3.0 (2026-12-08): added to the monorepo. Animated SVG characters (Pip, Rumble, watchman traced from the art into parts, animated in code; `?anim` gallery), exit walk-in and star pop-in on a win, separate sound/music switches. Pages build ships the SDK for the test portal; save keys prefixed `pip-and-rumble:`.
- 0.2.0 (2026-12-07): ChatGPT art in the game (sprites, tiles, background, cover.png).
- 0.1.0 (2026-12-07): whole game with plain shapes, 8 levels, SDK 1.0, test tools, level editor.
