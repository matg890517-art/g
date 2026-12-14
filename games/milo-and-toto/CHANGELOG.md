# Milo & Toto changelog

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
