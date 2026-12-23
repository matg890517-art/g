# Choices Claude made without the requirements doc

The requirements doc is a reverse-requirements study ("Stickman Archero Fight — reverse requirements (DareHop)") plus the week-1 cut (3 stages + boss, no talents) from `claude/15-games-session-starters.md`. Everything below was decided while building; change any of them by telling Claude.

## Name, theme, look
1. **Name: Inkfist.** Theme: ink stickmen on paper, an East-Asian-inspired journey (Bamboo Path, Rice Terraces, Mountain Gate, Warlord's Hall). Nothing from the reference's names, worlds or art.
2. **Stickmen drawn in code** (bones + poses), not ChatGPT images. The hero is black ink with a red headband; enemies differ by colour and one mark: Inkling (indigo, headband), Quill (green, straw hat, bow), Blot Guard (rust, shield), Ink Warlord (big, crown, sword). ChatGPT art covers backgrounds, props, pickups, icons and the cover (handoff `inkfist-art-v2`).
3. **No blood.** Hits splash ink dots; knocked-out stickmen ragdoll with X eyes and fade out.

## Rules
4. **Combo:** jab → cross → uppercut (knocks down) → spinning kick (knocks down, breaks guard). Down + attack = sweep (knocks down, breaks guard). Attack in the air = flying kick. Our own multipliers, see `attacks.json`.
5. **Knockdowns** turn the stickman into a real ragdoll for about a second, then he gets up. Hitting a downed enemy still hurts (juggling allowed).
6. **E lifts / throws.** Holding a prop: attack swings it (wears it out), E throws it. Holding a sword or bow: E throws the weapon too. Weapons don't break. Hitting a lying prop kicks it into enemies.
7. **Enemies don't pick up props** in v1.0.
8. **Blot Guards** block punches and arrows from the front (85% less damage). Sweeps, spin kicks, the 3rd sword slash, swings, throws and hits from behind get through.
9. **The Warlord** is never knocked down; only props (swung or thrown) stagger him. He slashes, leaps and slams (jump to avoid; a red shadow shows where), and calls 2 Inklings at 66% and 33% health.
10. **A stage is a run.** XP, level and abilities start fresh each stage (as in the reference's stages). 8 abilities, 2–3 stacks each, pick 1 of 3.
11. **Locked arenas:** some waves close bamboo fences left and right until the wave is down. The portal opens when every enemy of the stage is down.
12. **No pits, no fall deaths** in v1.0.

## Help (week rule; ads joined it in 1.6, see 86)
13. **One free get-up per stage**, then 100 Coins doubling within the stage (100, 200, 400…). Get-up: half health, 2 s safe, nearby enemies knocked away, enemy arrows cleared.
14. **Skip a stage free after 5 failed runs** on it (button on the "Run over" screen). Never sold. The boss stage can't be skipped (it is the last).
15. **Coins found in a run are kept** whether the run is won, ended, restarted or left from the pause menu.
16. Hints and undo don't apply to a brawler.

## Coins and saves
17. One currency, **Coins**. Guests keep Coins in the save; signed-in players with the ops grants use DareHop Coins (`coinsDelta` with each save, guarded by `expectedRevision` and a save id, so a change is never counted twice).
18. Save key `progress`: Coins (guest), best stage, cleared stages, skipped stages, failed tries per stage, Dojo talent levels (from 1.0), mute.
19. (Until 1.7) the score sent with `game.end` = knockouts × 100, plus 1,000 + remaining HP on a clear. From 1.8.0 DareHop keeps no rounds or scores: play time runs from the start of a stage to its next break (pause, DareHop's pause, level-up cards, hero down, stage end, leaving).

## Shell
20. Session 7's shared `darehop-game-shell.zip` had not arrived when this build started, so `src/game/platform.ts` is our own SDK hookup with a local fallback (same rules). It can be swapped for the shared shell later; the game only uses `platform.*`.
21. Session 3's `planck-and-cards.zip` had not arrived either; Inkfist has its own Planck setup and its own pick-1-of-3 cards. Nothing depends on the shared zip.

## Store page
22. **Age rating: Everyone** (cartoon stickman fighting, no blood). Switch to Teen if the owner prefers.
23. Orientation Both; landscape shows more of the stage, portrait puts the touch controls on the ground area below the fight.

## Art (0.2.0)
24. **Backgrounds in screen space.** The 3 painted layers are strips sized to the sky above the ground line; the far layer always fills the sky. In portrait the mid and near layers are capped at 75% of the screen width in height, so a single pine or bamboo doesn't fill the phone.
25. **Paper halo around stickmen.** A faint cream outline keeps black ink fighters readable on the dark Warlord's Hall; on light stages it can't be seen.
26. **Prop physics follow the art.** Vase 0.47 × 0.55 m, barrel 0.70 × 0.85, chair 0.64 × 0.80, bench 1.50 × 0.63, crate 0.71 × 0.70, sword 1.10 × 0.23, bow 0.35 × 1.00. Tests and bot runs unchanged.
27. **Swords in hand use the sword art** (the hero's and the Warlord's). The bow in hand stays drawn in code, because its string pulls back while aiming.
28. **Worn props darken** instead of showing drawn cracks.
29. **The stray white dot** beside the hut in 06-rice-terraces-near was removed.
30. **Two suns on the cover** (a faded one top-left and the big one) were kept as handed over.

## Lessons from the reference (0.3.0)
Studied in the reference pack: the Spine animation list, the attack/prop/ability tables' columns, the 23 level layouts and the event-sheet structure. Nothing was copied: no art, names, numbers or levels. Details: claude/inkfist-reference-lessons.md.
31. **Toss finisher** (our version of their scripted finisher): E next to a worn-down enemy (35% health or less, not the boss) lifts them overhead and throws them; the body knocks down other enemies it flies into. A hand marker shows who can be tossed. Brief slow motion and a camera push-in. The hero can't be hurt while tossing.
32. **One-way wooden platforms** in every stage; archers stand on them and stay on them; Inklings and Guards jump up to a hero above and drop down to one below. S + jump drops through. In the Warlord's Hall a platform is a way out of his slam.
33. **Hurt reaction by hit height**: high hits snap the head back, low hits buckle the knees.
34. **Stance**: the hero walks relaxed with no enemy within 9 m and raises his fists when one is near.
35. **Per-attack forward lunge** (`lunge` in attacks.json): small on jabs, big on the spinning kick and the 3rd sword slash.
36. **The bow fires on the move** (at 55% speed, facing kept).
37. **Short bend** when picking something up (look only, no delay).
38. **Guide arrow** over the hero when no enemy is near and no fence is up.
39. **XP numbers** on the XP bar.
40. **Bug fixed**: a locked arena now always encloses its wave's own spawns (stage 1's ambush from behind could spawn outside the fence and the stage could never be cleared).
41. **Not taken (yet)**: their stage length (about 40 m, 4–8 enemies) — ours stay longer (72–100 m, 8–15 enemies) for the week-1 cut; elemental abilities (burn, stun, freeze), a returning thrown weapon and a short invulnerability ability are ideas for v1.1 with our own numbers.

## 1.0 (requirements v1 scope: 6 stages + the boss, talents bought with Coins)
42. **7 stages in one journey**, each new one bringing something: 1 Bamboo Path (basics), 2 Rice Terraces (sword, Quills), 3 **Lantern Grove** (new: Brush Brutes, dusk), 4 Mountain Gate (bow, Blot Guards), 5 **Rain Paddies** (new: every enemy kind mixed, rain), 6 **Frost Pass** (new: the hardest mix, snow), 7 Warlord's Hall (boss). The new stages sit between the old ones so the journey runs bamboo → terraces → mountain → hall.
43. **New stages reuse the painted layers** of their theme with a tint per layer (dusk blue for Lantern Grove, grey-blue for Rain Paddies, cold white-blue for Frost Pass) plus weather drawn in code (fireflies, rain, snow) and snow on the ground. No new ChatGPT art was needed; new paintings can replace the tints later (stage `look` in `stages.json`).
44. **Brush Brute** (4th enemy): big (×1.28), slow, 340 health, a slow two-fist overhead smash that knocks the hero down (raised fists warn about 0.5 s ahead). **Armored**: jabs, crosses, sword slashes and arrows hurt it but don't flinch it; only knockdown hits (uppercut, spin kick, sweep, throws, toss) stop it. Plum ink with a topknot. 8 Coins, 50 XP.
45. **Talents live in the Dojo** (menu, bottom right), 4 of them as in the requirements (health, power, healing, block): Sturdy Paper +8% max health, Heavy Ink +6% damage (every attack and throw), Herbal Kits +15% kit healing, Steady Stance +2.5% chance to block a hit; 8 levels each. The player picks which talent to raise (the reference raises a random one; a chosen one is clearer and fairer).
46. **Talent prices** 30, 60, 100, 150, 210, 280, 360, 450 Coins a level (1,640 per talent, 6,560 for all). A first playthrough earns about 770 Coins, so the first levels come quickly and maxing all takes about 75 stage replays. The Dojo button turns gold with a dot when a level is affordable.
47. **Block total stays capped at 45%** (Paper Shield ability + Steady Stance talent together).
48. **Talents apply from the next run**, never mid-stage (requirements test case 9). `?unlock` makes every talent count as maxed in runs without changing the save, so the owner can check the late stages at full strength; the Dojo says so while it is on.
49. **Old saves move to the new numbering**: a 0.x save's stage 3 (Mountain Gate) becomes stage 4 and stage 4 (Warlord's Hall) becomes stage 7, for cleared, skipped, best and failed tries. The save format is now `v: 2`.
50. **Coin packages unchanged** (same ids, titles and amounts as 0.x): talents give Coins the second use the 0.x open question asked for, so nothing needs to change or retire in the console.
51. **Bug fixed (from 0.3.0):** pressing attack while a toss started could cancel the toss and leave the lifted enemy frozen in the air (it then drifted away and the stage could never be cleared). A toss now always finishes, and a lifted enemy is always let go.

## 1.1 (new stickman look)
52. **Hero is paper white with ink outline**, not a black stick: on dark ink lines and painted backgrounds a white body reads at a glance and is clearly "you". He keeps his red headband (now with a knot and two tails that blow back when he moves) as his one colour.
53. **Enemies are filled in their own colour with a darker outline of the same hue** (blue brawler, green Quill, rust Blot Guard, plum Brush Brute, near-black Warlord with red eyes), so each kind is known by colour first and hat second. Dark enemies get pale eyes.
54. **Thick tapered limbs, round fists and feet, a big head** (head about 0.43 m across, a third bigger than 1.0), so punches and kicks read on a phone. The torso bends and the head tilts with each pose; arms hang from a shoulder below the neck so a jab doesn't cover the face.
55. **Faces drawn in code**: calm (no enemy near), fight, shout (while hitting or throwing), hurt, knocked out (X eyes); everyone blinks now and then. No face pictures, nothing copied.
56. **Hats are our own, drawn in code**: straw hat, cloth band, topknot, iron helmet + wooden shield, gold crown with ribbons.
57. **All drawn in code as triangles** (no new art files): looks the same at any size, costs about 300–600 triangles per fighter.
58. **Physics head unchanged (0.15 m)** while the drawn head is 0.215 m: the bigger physics head changed how knockdowns land and made Rain Paddies noticeably harder for the bot.

## 1.2 (animation clips + fist moves)
59. **Moves are clips of key poses**, each key reached with its own easing: wind-ups slow out, strikes snap in (slow start, fast finish), the strike pose holds 3–5 frames, then eases back. Short cross-fades (0.04–0.12 s) join moves so nothing pops.
60. **The hit key is placed from the attack data** (`hit × dur` in attacks.json / enemies.json), so the fist or foot arrives on the frame the damage happens; if an ability speeds attacks up, the clip is stretched around that same moment.
61. **Hips lead and limbs stretch at the hit** (jab and cross arm 1.2×, uppercut 1.12×, kicks 1.25–1.32×), back to normal length within the hold, so blows read on a small screen. Ragdolls are always built at normal length.
62. **Planted feet are relative to the fighter**: in the stance, punches and landing the feet stay on their spots while the hips and body move; when the whole fighter lunges forward (the game's push at the hit), the feet travel with it.
63. **Jump without a crouch before take-off**: the jump still leaves the ground on the press (a crouch first would add a delay players feel). The four parts are take-off stretch, knee tuck, the top, legs reaching down, then a 0.22 s landing squash.
64. **Walk and run blend by speed** (walk below about 2.8 m/s, run above 4.6): enemies walk-jog toward you, the hero runs. The legs turn over with distance (1.6 m per walk cycle, 2.3 m per run cycle) so the feet don't skate.
65. **Sword, bow, prop, enemy and boss attacks, hits and get-up keep their two poses in step 2** (now played by the clip system, with feet on the floor); step 3 redoes them as full clips.
66. **`?anim` test page** instead of a recorded video: the owner can watch every move on a phone at ¼ or 0.1× speed, step frame by frame, switch colours, and open one frame by URL.

## 1.3 (every other move + hit effects)
67. **Three sword cuts that read differently**: 1 a diagonal cut down, 2 a rising backhand, 3 a leaping two-hand chop that lands with dust (the finisher). Timing still comes from the attack data.
68. **Upper-body moves keep the legs walking**: the bow shot, throw and block change only the arms, body lean and head, so the hero can shoot or throw on the move without the legs freezing.
69. **One-off moves (pick-up, throw, block) play on top of standing, walking or jumping** and stop the moment the fighter is hit, attacks or gets tossed, so they never delay control. Look only.
70. **Enemy attacks show their warning in the pose**: the Inkling cocks its fist back, the Blot Guard coils behind its shield, the Brush Brute holds both fists high with a tremble before the smash, the Warlord raises the sword far back. Same timing as before, nothing harder or easier.
71. **Hit freeze on every hit, never stacking**: 0.045 s normal, 0.08 s knockdowns, 0.09 s kills, 0.16 s the boss's death, 0.05 s when the hero is hit, 0.025–0.03 s blocks; the longest one asked for wins, and small ones are skipped for 0.15 s after one ends, so a flurry of hits does not stutter (a busy boss fight had about 15% of frames frozen before this). The rules run in fixed steps, so the freeze never changes the game.
72. **Ink, not blood**: hits throw drops of the target's own ink colour (the hero's red when he is hit) the way the blow went; a death bursts both ways and leaves a fading stain. Swoosh trails are the attacker's ink at 40% over the fighters (under the sword picture), dust is a paper-brown puff.
73. **Effects use the browser's random numbers, never the game's seeded ones**, so the same seed still plays the same game (test 8).
74. **Two bugs found by the longer bot runs fixed in this version** (they change play, not only looks): a fence still up holds back later waves (Rice Terraces' last wave could spawn outside the fence and shoot in), and arrows check the whole stretch they covered each step from the archer's chest (point-blank arrows used to fly through).

## 1.4 (axe, high kick, 2 abilities, 4 talents, gear, new jump)
75. **J punches, K kicks** (the owner's call). Punch chain: jab, cross, uppercut (knockdown). Kick chain: low kick (new, at the shins), high kick (new, head height), spin kick (knockdown, guard break). Each finisher stays on its own button. The sweep moved to S + K (it is a kick); S + J is an ordinary punch. J also uses the held prop or weapon; K always kicks, even with a sword or axe in hand. Keys: J or X punch, K or Z kick (X and Z for left-handed keyboard play); the mouse click punches.
75b. **Dive kick (K in the air)**: down and forward at exactly 45°, 11 m/s, until the hero lands, then he is free at once. It hits each enemy once on the way, knocks down and breaks guards (0.9× damage); a dive from a platform can take out a whole group. The old air kick is gone; J in the air is an air punch (no knockdown).
75c. **Touch**: a 🦶 button next to ✊ (both under the right thumb); ⤒ jump and ✋ lift moved up above them. The stick still jumps when pushed up.
76. **The axe is a pickup, like the sword and bow** (the reference's axes are gear stat items). Two chops, slower and harder than the sword; both get past a Blot Guard's shield, the 2nd knocks down and staggers the Warlord as a swung prop does. It is in Lantern Grove (instead of the sword: the Brutes' stage needs a knockdown weapon) and Frost Pass (instead of a vase).
77. **The axe and the new icons are drawn in code** (no ChatGPT art yet); they can be replaced with art later by adding `art/axe.webp` etc.
78. **Twin Arrows and Quick Study** are the reference's "double arrows" and "more XP", with our own numbers (+1 arrow, +25% XP; max 2 each).
79. **The 4 new talents follow the reference's list** (recovery, stash, stuff, stature) with our own names and numbers. Calm Breath heals only with no enemy within 9 m, so it never helps in the middle of a fight. Weapon Rack picks the weapon with the stage's seed (same seed, same weapon) and only rolls when bought, so runs without it keep their seeds.
80. **Gear: 2 slots, not the reference's helmet + weapon**, because weapons are pickups here: a helmet (head) and hand wraps (hands). 8 pieces, each trading health for damage. 5 rarities (the reference's 5) with lower max levels (5–20 instead of 20–50) so a piece fills up in a sensible number of upgrades.
81. **Gear drops on clears, not from chests** (the requirements doc drops chests, gems and timers): a first clear and the boss always give one piece, a repeat clear 40%. Later stages make better rarities likelier. The piece comes from the stage's seeded random numbers.
82. **Upgrades cost Coins** (15 × rarity × level) and **breaking down gives Coins** (8 × rarity, more for levelled pieces). No merging (the reference's blacksmith) in 1.4. Breaking down asks for a second tap.
83. **Bag of 24.** A find with a full bag is broken down at once and its Coins are added, so a clear never loses its reward. An empty slot wears a new piece straight away.
84. **Save v3** adds `gear`. A v2 save keeps its stage numbers (only v1 moves them) and starts with an empty bag. After a save conflict both bags are merged and a piece keeps its higher level.
85. **New jump modelled on the reference** (watched in the Poki game): rising is a running leap (front knee driven up to the chest, back leg trailing, arms pumping), falling is upright with both arms over the head and the legs hanging down. Same jump height and timing as before; look only.
86. **Ads (1.6.0, owner: ads in every game):** a watched ad gives one get-up per stage, only after the free one, because it is help Coins already buy; it never raises the price. The Coin ad pays 50, less than one stage replay (about 75) and half a paid get-up, 5 a day and 10 minutes apart, so playing stays the better way to earn. Break ads only from a result to the next run, after 20+ seconds of fighting. No ad for gear or Dojo talents. No file, class or id starts with `ad-`: ad blockers hide them.
87. **Log in (1.7.0) sits in the Coins popup only, as a plain button** under the gold Coin ad. It is never pushed during a fight. The line under it says before the login that an account's own Inkfist save wins, because DareHop then keeps that one and the guest progress stays in this browser. From a stage the Coins found so far are saved first, as when leaving a run from the pause menu.
88. **The owner's login and ad rules (1.9.0, 2026-12-19/20).** No Log in button: a guest's Coins popup says "Log in to use Coins" with Log in where the packs go (replaces 87's line under the button). The ad get-up is had only by ad: while it is on offer it takes the Coin get-up's place in the "You're down!" popup (no Coin price, no Get Coins there), and Enter can't buy it either; after it the Coin get-ups come back at their usual price. One wait for all reward ads, 2 minutes after one watched to the end; during it the button is greyed with "Next ad in m:ss". The Coin ad keeps its 10 minutes and 5 a day.

**1.9.2 (owner, 2026-12-23):** no wait between reward ads any more. This replaces the 2-minute wait described above; Coin ads keep 5 a day and 10 minutes apart.
