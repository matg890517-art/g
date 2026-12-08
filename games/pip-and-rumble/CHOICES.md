# CHOICES — decisions Claude made without the requirements doc (v0.3.0 → v1.0.0)

Requirements: "ZOOM-BE — reverse requirements (DareHop)" + the 15-games week plan. 1.0.0 has the requirements' whole v1 scope: 12 levels and a bonus level (0.1.0–0.3.0 had the week-1 cut of 8). Everything below is open to change by the owner.

## Theme and names (owner decides the final name)
1. **Own theme:** two runaway toys escape a **toy factory at night** past **night watchmen with flashlights**. Nothing from ZOOM-BE: no zombies, lab, scientists, comics, art, sounds, level layouts or numbers.
2. **Names:** game "Pip & Rumble: Toy Factory Escape". **Pip** = tiny wind-up tin mouse (small, jumps high, fits 1-tile gaps). **Rumble** = big orange tin robot (kicks, pushes big crates, holds heavy buttons). A web search found no game with this name; there is an older platformer called "Adventures of Pip".
3. Watchmen are goofy and harmless. Rumble's kick from behind makes a watchman **sit down and fall asleep** (no injury), which fits an Everyone rating.

## Rules
4. **Physics:** a small deterministic tile physics in plain TypeScript (`src/sim/world.ts`) instead of Phaser Arcade physics. Same model as Arcade (boxes against tiles, no rotation), but it runs identically in Node, so `npm test` and `?autoplay` replay recorded solves exactly, at any speed. Session 5 reuses it for Jumping Shell.
5. Fixed time step 60/s. Pip: 150 px/s, jumps 2.7 tiles. Rumble: 120 px/s, jumps 1.5 tiles (needs a crate, a lift or a step for 2 tiles). Pip standing on Rumble's head reaches 4.4 tiles.
6. Toys pass through each other sideways and can stand on each other's heads (and on crates). Crates can stand on a toy's head too.
7. Pip pushes small crates (slowly); Rumble pushes small and big crates. A kicked crate slides until friction or something stops it.
8. Cracked carton walls: only Rumble's kick breaks them.
9. Buttons: light (anything) and heavy (Rumble or a big crate). A gate is open only while one of its buttons is held. Lifts go up while held and come back when released; a lift with no button moves up and down by itself. **Colour-coded lights** show which button moves which gate or lift (my addition, for readability).
10. Safety: gates wait instead of closing on someone; lifts stop instead of crushing.
11. **Sight:** the flashlight is a visible cone (7 tiles long). Walls, gates, lifts and **crates block it**, so you can hide behind crates. Anyone inside the cone with a clear line is caught at once. Behind a watchman you are safe.
12. Fail = caught, or falling out of the level. Win = both toys standing inside the exit.
13. Stars: 3 per level, either toy collects them; the best count is saved.
14. v1.0 has **12 levels** in teaching order: First steps (move, jump) → Teamwork (head-stand, buttons) → Kick it (carton walls, low gaps) → Box step (push, kick crates) → Night watch (watchmen, knock-outs) → Heavy lifting (vent, heavy button, big crate) → Going up (lifts) → Lights out (all of it) → Bridge (a held lift as a bridge) → Stack up (crate + Rumble + Pip tower, a crate holds a button) → Hide and seek (a pushed crate as a shield, the lift that moves by itself) → Two lifts (kick a crate onto the button while both ride), plus the **bonus level** Night shift. Not in v1.0: trapped toys behind glass, alarms, scientists-style second enemy, intro/ending comics (all v1.1; the requirements' v1 object list doesn't have them).

## Help instead of ads (week-wide default rule)
15. Text hint: free, any time.
16. "Watch the solution" (replays the recorded solve, then restarts the level): 40 Coins, doubling within the same level visit.
17. Rewind 3 seconds after being caught: first one free per level visit, then 30 Coins, doubling.
18. Skip a level: free after 5 fails, never sold. A skipped level opens the next one and gets its first-clear Coins if beaten later.
19. No undo: this is a real-time platformer; rewind takes its place.
20. Coins earned: +20 first clear, +5 per new star.

## Controls
21. Keyboard default: **two players / two hands** (Pip W A D, Rumble ← → ↑ and ↓ to kick). Pressing **Tab** switches to **one-player keys** (arrows or WASD move the marked toy, Space jumps, ↓/S/X kicks, Tab switches) and says so; Pause has the setting.
22. Touch: **◀ ▶ buttons** instead of the joystick in the doc (more exact for platforming), ▲ jump, a kick button that only shows when Rumble is selected, and a ⇄ button to switch toys.
23. R restarts, Esc or P pauses.

## Screens and layout
24. Title → Level Select (12 levels + the bonus card, stars, lock icons, star total "/ 39", Coins) → Level (HUD: back, name, stars, hint, pause, selected toy) → popups: Level complete, Caught, Pause, Hint, Coins.
25. Landscape shows the whole level. Portrait: if the whole level would be too small, the view zooms in and follows the selected toy. Rotating keeps the game state.
26. Key posters are drawn into level 1 (no text tutorial), as the doc asked.

## Tech and test tools
27. Console helper is `window.__pr` (the doc said `__zombies`; there are no zombies in our theme).
28. `?seed` is not used: there is no randomness (watchmen follow fixed routes).
29. `?autoplay` does not save progress; after a win it moves on to the next level, so `?level=1&autoplay&speed=8` watches the whole game.
30. Score sent with `game.end` = stars (0–3); one DareHop round per attempt.
31. Sound effects and the music loop are made in code (Web Audio), no sound files. Font: Fredoka (SIL OFL), bundled.
32. Art (0.2.0): the owner's ChatGPT pictures, trimmed and shrunk by `tools/art.py` (8 MB of PNGs → 0.74 MB). One pose per state, so walking alternates the run and idle pictures with a small bob; a little squash and stretch in the air. Watchmen who only turn use the standing picture. Flashlight beams start at the lamp in the picture; their far end is exactly where the watchman can see. Beams, link lights, "zzz", the selection arrow and sparkles stay drawn in code. The title screen is built from the sprites (the beam sweeps just over the toys). If the art files are missing, the game draws its plain shapes.
33. Level editor `?edit`: paint tiles, place objects, link buttons, test & record a solve, export/import the same JSON as `src/levels/levels.json`. Levels 1–13 were authored in `tools/author.ts` with a solve bot (`npm run levels`).

## Animation (0.3.0)
34. **Characters are SVG rigs, not single pictures.** Owner's request (7 Dec): the original's strength is its many animations, and ChatGPT can't draw consistent animation frames. Pip, Rumble and the watchman are traced from the owner's art into SVG parts (Pip 10, Rumble 7, watchman 6, plus the sleeping watchman as one piece) and animated in code like a Spine skeleton. The tracing follows the "image to SVG reproduction" idea (colours and shapes come from the picture's pixels, nothing drawn by hand); the MCP Market tool connected here is a general SVG skill, so the tracer is our own script (`tools/rig/build_rig.py`).
35. **Animation states** (studied from ZOOM-BE's list of states in the reference pack; every pose and timing is ours):
    - Pip: idle (breathing, blinking, tail sway, slowly turning key), fidgets after 6 s still (winds its own key / looks around), trot (diagonal feet pairs, bob, ears and tail on springs, key spinning), push (lean, scrabbling feet), brake (lean back + dust), jump (stretch and tuck on the way up, flail with ears up on the way down), landing (squash + dust), box on its head (squashed, trembling), riding Rumble (balancing), ledge edge (teetering), caught (shock hop, ears up, shaking), in the exit and level won (happy hops, tail wag).
    - Rumble: idle (breathing, blinking visor, antenna on a spring), fidgets (flexes / spins its antenna), heavy march with dust at each step, push (both arms forward), brake, jump (arms up, then flailing), landing (squash + dust, antenna boing), kick (wind-up, strike, recover), holding Pip or a crate (arms up), ledge edge (arms windmill), caught (hands up, shaking), cheering.
    - Watchman: patrol walk, standing (breathing, glancing, blinking, the odd yawn), turning around (squash through the middle), spots a toy (jump, arm up, red beam, "!"), knocked out (staggers, sits down, sleeps breathing with "zzz"). The beam starts at the lamp in his hand.
    - Level won: both toys walk into the middle of the exit, cheer and go through it; then the stars pop in one by one with a chime and the Coins count up.
36. Animation is only drawn: it never changes the game rules, so every recorded solve still replays exactly.
37. Title screen: the animated rigs (Rumble holding Pip up, the watchman sweeping his beam just over them); separate sound and music switches (the requirements list asks for both).

## Levels 9–12 and the bonus level (1.0.0)
38. **New levels use only v1 objects** (gates, carton walls, crates, big crates, light/heavy buttons, lifts, watchmen, stars) in new combinations, one new idea each: 9 Bridge: a lift in a wide pit is a bridge while someone holds a button (Pip can drop in for a star and jump out, Rumble can't). 10 Stack up: crate + Rumble + Pip as a tower to a high shelf; a crate left on the button keeps the gate open, and the floor crate becomes Rumble's step. 11 Hide and seek: crates block the flashlight, so Pip pushes one ahead to reach a button in the watchman's view while Rumble takes the self-moving lift and the top corridor and drops in behind him. 12 Two lifts: the cross-hold from level 7, then a lift with one button and no one left to hold it: both stand on it and Rumble kicks the crate so it slides onto the button. All layouts are ours.
39. **Bonus level "Night shift"** opens when every star of levels 1–12 is collected (36), as in the requirements; skipped levels have no stars, so skipping never opens it. It mixes everything: knock out the walking watchman, Pip holds a gate from a tunnel under the start, the big crate drops onto the heavy button, and a cracked wall hides the last watchman.
40. Star total on Level Select is "/ 39" (every star there is). The locked bonus card shows "★ 36". After level 12 the win popup says how many stars are still missing; with all 36 it offers "Bonus ▶". `?unlock`, `?level=13` and `?autoplay` reach the bonus level without the stars (test tools).
41. Level Select picks the column count that gives the biggest cards for the screen (2–7 columns), so 13 cards stay readable on a landscape phone; a short last row is centred.
42. Console: `__pr.allStars()` gives 3 stars on levels 1–12 (to test the bonus unlock without playing everything).

## New look (1.1.0)
43. **Our own look, not the reference's:** the owner compared 1.0.0 with ZOOM-BE on Poki and found the background, UI and animation all missing. We matched its *polish* (readable light block masses with dark outlines, a textured wall full of props, chunky UI, a level intro), not its art: our walls are stacked giant toy blocks (some with embossed circles, triangles, stars), on a night factory wall; nothing from the reference pack is used.
44. **Painted in code, per level** (`src/render/paint.ts`, Canvas 2D): every level gets its own picture at load (wall panels, stains, cracks, cables, pipes with valves, lamps with light cones, windows, toy posters, toy shelves, vents, clock, fuse box, crates, bins, warning signs, placed by a seeded random fit into empty space), so 13 levels look different with no download. Gates, cracked walls, lifts, buttons, the exit door and the margin blocks are painted too; 9 ChatGPT pictures retired (background, wall and shelf tiles, gate, lift, carton wall, buttons, exit). Characters, crates and stars keep their art.
45. **Halls:** levels 1–3 cream blocks on an indigo wall, 4–6 mint on teal, 7–9 pink on plum, 10–12 blue on navy, bonus gold on brown. Same ink outline (#2a1b38), light from the top-left, everywhere.
46. **Screen fill:** the HUD floats over the level's ceiling and the toy blocks continue past the level edges (pits keep falling into the dark), so no black bars on wide or tall screens.
47. **UI kit** (`src/ui/ui.ts`): buttons, icon buttons, popups (ribbon title in a colour per popup: green win, red caught, purple hint, orange pause), toasts and stars all share the chunky outlined style. Title: outlined logo with a ribbon, round glossy play button, the toys and watchman on the menu hall's floor. Level Select: cards are toy blocks in their hall's colour.
48. **Animation and effects:** stars fly from the level into the HUD star panel; "Level N · name" drops in at the start; lamps flicker, dust drifts, stars and the exit glow; soft shadows under toys and watchmen; confetti on a win (more with more stars); screen shake when caught; fades between screens.
49. **Loading:** the rig index (`public/rig/rig.json`, 4 KB) is bundled, because queueing the character parts from a loader callback left the loader idle ~17 s.
## Levels 13–20 (1.2.0)
50. **Why 20:** the owner asked to research the original and make more levels. The reference game has 20 levels plus a bonus level, and its second half adds switches, things behind glass, two-lift rooms and an alarm-raising enemy. We kept that size and pacing, with our own objects and layouts (nothing from the reference pack ships).
51. **Switch** (our own): a floor plate with a lever that latches. Every step onto it flips its gates and lifts; two switches on one gate work like two-way light switches (on = an odd number of switches on), so a gate can have a switch on each side. A **reversed gate** (`inv`) is open until its link is on, so one switch can open one gate and shut another. The knob is green while its gate is switched on. Walking over a switch flips it too, so the levels put switches off the walking path (on shelves, in corners) where flipping them is a choice.
52. **Glass** (`%` in the map): solid for toys and crates, see-through for the flashlight. Painted as pale blue panes with glints and an ink edge.
53. **Alarm watchman** (`bell`: a column on his floor): he wears a small red bell. When he sees a toy he does not catch it at once: he shows a "!", turns and runs for the wall bell at 84 px/s (Rumble runs 120). The toys lose only if he rings it ("Alarm!" popup). A kick from behind stops him, and so does anything solid in his way (a shut gate, a crate). While he runs he does not look.
54. **Teaching order:** 13 Flip switch (switches, reversed gate), 14 Shop window (glass; a crate as a shield again), 15 Alarm bell (let him see you, then chase), 16 Shut the gate (too far to chase: shut a gate before the bell first), 17 Display case (a watchman in a glass case; walk over the roof, open his gate only while he walks away), 18 Crate drop (Pip-only tunnel over his head, push a crate down between him and his bell), 19 Switchback (one lift, a switch at each end; a switch on a shelf opens the gate in a glass wall), 20 Last shift (everything: the first switch opens the way and shuts the gate before the bell, a big crate fills the pit to hold the heavy button).
55. **Halls:** 13–16 "glass works" (peach blocks on brown), 17–20 "loading dock" (lime on green); 1–12 and the bonus keep their colours.
56. **Bonus** moves to the end (21st card, id B01): it needs all 60 stars of levels 1–20. 1.1.0 was never on DareHop, so only testers' saves had its old id (L13); their bonus stars now count as level 13's.
