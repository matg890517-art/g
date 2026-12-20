# Milo & Toto changelog

## 5.7.0 · No Log in button (2026-12-20)

- No Log in button on the title screen any more (the game has no Coins, so it never asks for a login; DareHop's own bar has Log in). Stars are still saved and go with a guest who signs in on DareHop. Reward ads: none (only the break ad between levels, unchanged).

## 5.6.0 · Play time instead of rounds (2026-12-18)

- SDK: no rounds or scores; play time from gameplayStart/Stop. Play starts on the first key in a level and again after a pause; it stops at the pause card, DareHop's pause, the title, the map and level complete.

## 5.5.0 · Log in on the title screen (2026-12-16)

- **Log in** for guests, under START and LEVELS, on the owner's wooden sign. The stars are saved first and go with the player; an account that has its own Milo & Toto save keeps that one. Needs DareHop SDK 1.3; the button is hidden where DareHop can't do it.
- Stars that could not be saved are saved with the next try, when the page is left, or before a login. Before, they waited for the next finished level.
- Fixed: DareHop's mute and the game's sound button were one switch, so an unmute on DareHop turned a sound on that the player had turned off. Mute now also stops sounds that are already playing.
- Fixed: a pause from DareHop while the game was loading was missed. The treasure chest and the celebration now wait during a pause too.
- Fixed: a round that ended very quickly could stay open on DareHop.

## 5.4.0 · Break ad between levels (2026-12-15)

- DareHop may play a break ad after Next level, Play again or Restart on the level-complete card (SDK 1.2; DareHop paces it). Never during a level, after the pause card, on the way to the map, after less than 20 seconds of play, or with `?autoplay`. The next level starts whatever the answer. No other ads: the game has no Coins and its hint is free.

## 5.3.1 · Ladder tops, no white box (2026-12-15)

- Fixed: at the two ladders of level 8 a hero fell back down at the top. A ladder's top now carries a hero everywhere.
- The button chosen with the keyboard glows softly; the white box round it is gone.

## 5.3.0 · New wall blocks (2026-12-14)

- Every level is built from the owner's twelve new wall blocks: grass tops, corners with hanging moss, mossy sides, four plain blocks and a darker base block. The game picks each one by which of its sides are open.

## 5.2.1 · Toto under Milo (2026-12-14)

- Toto keeps his normal size when Milo stands on his head. The crouching pictures were drawn about 30% too big.
- Toto stays where he is while Milo stands on his head: he can't walk, jump, crawl or climb, only throw a coconut. Milo can still carry Toto.

## 5.2.0 · New title screen, HUD and menus from the owner's art (2026-12-14)

- **Title screen:** the owner's jungle picture, the Milo & Toto logo, and START and LEVELS buttons. START goes to the first unfinished level; LEVELS opens the map. Small buttons open "How to play" and switch the sound.
- **HUD:** carved signs for the stars, the keys and the level's name, and a wooden pause button. It only shows while a level is on.
- **Cards:** a mossy wooden sign with the PAUSED, LEVEL COMPLETE! and TREASURE FOUND! banners (the last one for level 27) and picture buttons.
- New star and key pictures, the same in the level and in the HUD.
- **Smaller files:** the game's pictures went from about 22 MB to about 5 MB. Sprites are 256-colour PNGs; the big paintings are WebP.
- Fixed the test-site build: merging #123 had left old lines in `src/game/view.ts`.

## 5.1.0 · Balance poses when one stands on the other (2026-12-14)

- While one hero stands still on the other's head, the owner's two five-pose loops play: Milo holds Toto up with both hands, or Toto crouches and strains under Milo.
- Only standing still uses them. Walking, jumping and throwing look as before.
- Drawing only: the rules, levels and recorded solves are unchanged.

## 5.0.0 · 27 new levels and the final hero actions (2026-12-14)

- **27 levels**, all newly designed, in four chapters (6, 6, 6 and 9). The map shows all 27 stones, and each level shows its name while you play.
- **Hero actions, as the owner settled them:**
  - The heroes no longer walk through each other. Each can stand on the other's head and ride along.
  - Milo passes a 2-block step from Toto's head; Toto then jumps up by himself. Many levels use this.
  - Toto no longer pulls Milo up.
  - Toto pushes stone cubes too, slower than Milo.
  - One press throws Toto, from beside Milo or from his head. The pick-up and hold step is gone.
  - Pushing against a wall while standing on a cube slides the cube out from under the hero.
- **Trapdoors**, worked by a button or switch.
- Fixed: letting go of a rope or ladder halfway through a ledge could throw the hero far sideways.
- Removed the art and sounds of the pull and the carry.
- Tests: 153 checks. Every level's recorded solve wins with 3/3 stars and every key, and needs every gate, trapdoor, lift and cracked wall in the level.

## 4.1.0 · Gates, ladders and moving stones, after the owner's look (2026-12-14)

- **Gates:**
  - An open gate is now just a gap in the wall. The dark doorway behind the gate is gone, and so are the side posts. Only the stone lintel stays above the gap.
  - There are now two gate pictures, one 2 blocks wide and one 1 block wide. Each is drawn at its own size, so a narrow gate is no longer a squeezed wide one.
- **Ladders** use the owner's wooden ladder with rope lashings, in place of the ladder drawn in code. The top (with the caps) pokes above the ledge and the middle repeats rung by rung down to the floor, so it keeps its shape at any height.
- **Moving stones only move when a button or switch says so.**
  - Level 8 (Moving Stone Walk): a switch hangs over the stone. Both heroes step on and Toto jumps to flip it.
  - Level 23 (Temple Ascent): a switch hangs under the top floor. Toto's coconut flips it from the stone, and up they go.
- Tests: 170 checks. New: every moving stone has a button or switch; the level 8 and 23 stones stay put until their switch is flipped; Toto can't reach the level 8 switch from the bank.

## 4.0.0 · Chapters 2–4: the full 24-level game (2026-12-14)

- 18 new levels from the owner's plan, each on its chapter's background from the owner:
  - Chapter 2, the canopy (7–12): High Switch, Moving Stone Walk, Cube Press, Switchback Ruins, Two Routes, Canopy Relay.
  - Chapter 3, the ruins (13–18): Cracked Shortcut, Split Courtyard, Stone Lift, Button and Switch, Rope Route, Temple Relay.
  - Chapter 4, the golden temple (19–24): Mirrored Halls, Moving Stone Vault, Precision Launch, Switch and Cube Vault, Temple Ascent, The Lost Treasure.
- New objects:
  - **Moving stones**, drawn with the owner's floating stone tile. Some go back and forth on their own. Others move while a button or switch is on and come back when it is off. Heroes and cubes standing on one ride along. A moving stone waits rather than squash anyone.
  - **Ropes**, climbed like ladders.
  - **Hanging switches** under stone, which only Toto's coconut (or Toto from a ledge) can reach.
  - **More than one cube** in a level.
  - A gate or moving stone can be set to work while a switch is *off*.
- Climbing: pressing left or right alone lets go of a ladder or rope.
- The level map shows one stone per level (24); the "coming soon" stones are gone. The last level's win card says the lost treasure is found.
- Tests: 166 checks.
  - Every level's recorded solve wins with 3/3 stars and every key, and gives the same result every time.
  - The chest stays locked while a key is missing, in every level.
  - 42 more wrong ideas fail, at least one for each new level. Examples: Toto jumping onto a high shelf, Milo fitting a crawlspace, a coconut from the ground reaching a high switch, a moving stone moving without its switch.
  - Moving stones carry riders and never come down onto a hero.

## 3.0.0 · Chapter 1, the jungle meadow: six levels, keys and the level map (2026-12-14)

- Six new levels, from the owner's 24-level plan, set on the owner's meadow background:
  1. Jungle Courtyard
  2. Button Gate
  3. Crawlspace Crossing
  4. The Long Launch
  5. Hammer Passage
  6. Twin-Key Courtyard
- Levels are drawn from a block grid (40 × 22 blocks of 40 px). Stone uses the owner's brick tile with moss along the top edges. Ladders are drawn in code.
- Keys: either hero picks a key up by touching it. The treasure chest opens only when every key is found and both heroes stand beside it (on either side).
  - One-key levels use the owner's plain key and single-lock chest.
  - Two-key levels use a green and an orange gem key and the owner's double-lock chest.
  - The HUD shows the keys next to the stars.
- A gate can be held open by any of several buttons (level 2: one button on each side).
- The level map uses the owner's map picture. Level 1 is open; finishing a level opens the next one. Stones past level 6 say "coming soon" for now. The heroes stand on the newest open stone.
- The win card says "Treasure found!" and has a Next level button.
- The old room, The Temple Gate, is out of the game. Its layout is kept as the test room for the switch, slab, coconut and hand-up rules (`test/fixtures/temple-gate.ts`). Its background is in `art/later/`, with the canopy, ruins and temple backgrounds for chapters 2–4.
- Tests: 73 checks.
  - The rules checks from 2.2.0 still run.
  - Each chapter-1 level's recorded solve wins with 3/3 stars and every key, and gives the same result every time.
  - The chest stays locked while a key is missing.
  - 16 wrong ideas fail, for example Toto jumping the long gap, Milo squeezing through the crawlspace, or anyone getting past a gate nobody holds open.

## 2.2.0 · Level 1, The Temple Gate: the full set of moves (2026-12-14)

- The owner's final list of blockers and objects. Level 1 is rebuilt around all of them:
  - plain stone walls and ledges;
  - cracked walls that only Milo can break: a hammer swing (8 frames from the owner's sheet), then the wall crumbles;
  - a gate that slides up while its switch is on and shuts again when it is off, but never onto a hero;
  - stone slabs that slide out of their blocks, one worked by a button, one by a switch;
  - a stone cube that only Milo can push, to hold a button down;
  - a low crawlspace that only Toto fits through, on all fours.
- Teamwork moves:
  - Milo picks Toto up, carries him on his shoulders and throws him further and higher than Toto can jump.
  - Toto pulls Milo up onto a ledge from just below. He can hold Milo but never throw him.
  - Toto throws coconuts. A coconut flips a switch (even one placed too high to reach) but never presses a button: buttons need weight.
- Action keys: Milo **E** (or Space), Toto **Enter** (or /).
- Sizes follow one block of 40 px. Milo is 2 blocks tall and jumps 1.8. Toto is 1.5 blocks tall and jumps 2.5. Toto on all fours is 1 block.
- The level ends at the owner's treasure chest. When both heroes stand beside it, it pops open, glowing with gold. The "Level complete!" card then plays the owner's 8-frame celebration (high five, jump, thumbs up).
- Removed: the laser, the key and the green portal. They are not in the owner's list. There is now no way to lose: R starts the level again.
- Background: the statue, laser turret and portal are painted out. Walls use the owner's brick tile. The coconut is drawn in code (`pnpm art`).
- Tests: 38 checks. The solve wins with 3/3 stars, the rules are checked one by one, and 8 shortcuts must fail.

## 2.1.0 · Climbing animation (2026-12-14)

- Milo and Toto now climb ladders hand over hand, seen from behind, using the owner's climbing sheet: 16 frames each, one frame for every 10 px climbed. They hold still when they stop on a ladder.
- The red button, the lever and the key gate are now drawn in code (SVG, rendered to PNG by `pnpm art`). They are made of parts so they move:
  - The button cap sinks into its brass socket and turns green, with a click ring and a green glow while it's held.
  - The lever arm swings over with a small bounce each time it is flipped.
  - The gate's locked panel slides up into its stone frame in 0.8 s, with dust and a shake. Heroes can pass under it after 0.45 s.
  These replace the owner's button, lever and door pictures.
- Fix: the lever is now a real switch. Each new touch flips the laser off or back on; it no longer works only once. Standing on it does nothing more.
- Tests: 4 more checks on the lever switch and 2 on the gate timing (25 in all).
- The version number jumps from 1.2.0 to 2.1.0 because the owner asked for v2.1.

## 1.2.0 · Animated heroes (2026-12-14)

- Milo and Toto now move with the owner's animation sheets:
  - Standing: a calm pose with a blink now and then.
  - Moving: Milo walks and Toto runs.
  - In the air: a jump pose, then a short landing pose.
  - Milo leans into the stone with both hands while he pushes it.
  - Toto holds the key up when he picks it up.
  - Both cheer when the level is won.
- The "Level complete!" card shows Toto cheering on Milo's head.
- Unused on purpose: Toto crawling, Milo's lever pull, crumbling wall and throwing, and the carry-and-throw and climb-on-shoulders moves. Level 1 has none of those actions, so they wait for a level that does.

## 1.1.0 · New art and moving slabs (2026-12-14)

- The red button now slides two stone slabs out of carved stone blocks. They take about a second, shake a little as they move and land with a dust puff and a thud. They slide back when the button is released. A slab can be stood on only once it is all the way out.
- New art from the owner's sheets:
  - the carved stone block (Milo's stone);
  - the button press animation (glow rings, then green while held);
  - the pulled lever;
  - the door opening into an arch, with a key burst;
  - the shining key;
  - dust when a hero lands and while Milo pushes the stone.
- A stone-grinding sound while the slabs move.
- Tests: 3 more checks on the slab slide (19 in all).

## 1.0.0 · Level 1, The Laser Gate (2026-12-14)

- A new start for Milo & Toto: a two-player co-op puzzle platformer on one keyboard, in the owner's jungle-temple art.
- Level 1 follows the owner's level picture:
  - Milo pushes the stone onto the red button, which brings out the planks.
  - Toto grabs the key and takes the high road to unlock the door, then pulls the lever that switches off the laser.
  - Both heroes walk into the green portal.
  - 3 stars to find.
- Ladders, a pushable stone, a button, sliding planks, a key and a locked door, a lever and a laser.
- Esc pauses with a hint, R restarts. The best star count per level is saved.
- Tests play the solve and check that 8 wrong ideas don't win.
