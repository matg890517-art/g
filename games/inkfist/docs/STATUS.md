# Inkfist (Stickman Archero Fight lane) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/inkfist-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/inkfist-reference-lessons.md, claude/inkfist-chatgpt-art-prompts.md, claude/stickman-archero-fight-reference-analysis.md. Requirements: https://claude.ai/artifact/Y7hGQ3dEyJjfgq5ohgR51X

Session 4 of the 15-games week. Test site: https://matg890517-art.github.io/g/play.html?g=inkfist

## 1.1.0 — 8 Dec 2026 (new stickman look, step 1 of 3)
- Session 4 (branch `inkfist/paper-look`). The owner asked for better animation and a better-looking stickman; plan in 3 steps: 1.1.0 look, 1.2.0 animation clips + fist moves, 1.3.0 the other moves + hit effects. This is step 1.
- Hero: paper white with a brush-ink outline whose width wobbles, red headband with a knot and two tails that blow back when he runs. Thick tapered limbs, round fists and foot nubs, head 0.215 m (was a 0.18 m outline circle). The torso bends and the head tilts (new `bend`/`tilt` in every pose); arms hang from a shoulder point below the neck. Faces drawn in code: calm (no enemy near), fight, shout (hitting, throwing), hurt, KO, blinking.
- Enemies: fill in their own colour + a darker outline of the same hue (`line` in `enemies.json`; colours slightly richer). Hats redrawn: straw hat (Quill), band (brawler), topknot (Brush Brute), iron helmet + wooden shield (Blot Guard), crown with ribbons (Warlord). Ragdolls (knockdowns, KO) are drawn the same way.
- Everything is triangles (`src/game/stickman.ts`), no circles from Phaser, so the cost per fighter stays low (about 300–600 triangles).
- `?look` page to check the look without playing (README "Testing").
- Physics head stays 0.15 m (the drawn head is bigger): a 0.2 m physics head made knockdowns land differently and Rain Paddies needed a get-up in half the bot runs.
- Bot fixes (test bot only): with a bow it now walks toward enemies on a platform (arrows fly flat); it gives up on a weapon it can't reach after 6 tries.
- 40/40 tests; bot 70/70 won at seeds 1–10 (one get-up, Warlord seed 4); type check; `pnpm release inkfist` → `inkfist-1.1.0-darehop.zip`, 4.4 MB, 34 files, DareHop checks 6/6; test-site build OK. Not uploaded, not tagged.
- Checked in the browser: `?look` (all rows), stages 1, 3 and 7 in play (fights, toss, KO), sword in hand + slash, menu in landscape and portrait (375 × 812); no console errors.
- Not checked: a real phone (speed with 8+ fighters), sound (unchanged), how it feels by hand.

## 1.0.0 — 8 Dec 2026 (requirements v1 scope)
- Session 4 (Claude Code, branch `inkfist/full-v1`). Took the game from the week-1 cut to the requirements doc's v1 scope: 6 stages + the boss, talents bought with Coins.
- New stages 3 Lantern Grove, 5 Rain Paddies, 6 Frost Pass (old stages are now 1, 2, 4, 7); they reuse the painted layers with tints + weather drawn in code. New enemy: Brush Brute (armored, slow smash). Dojo in the menu: 4 talents × 8 levels (30 → 450 Coins a level). Save v2 moves 0.x stage numbers. Coin packages unchanged.
- Fixed an old bug: an attack press during a toss start left the lifted enemy frozen in the air, so the stage could never be cleared.
- 35/35 tests (bot clears all 7 stages at seeds 1 and 2 with no talents; 70/70 at seeds 1–10 with `scripts/botrun.ts`); type check; `pnpm release inkfist` → `inkfist-1.0.0-darehop.zip`, 4.4 MB, 34 files, DareHop checks 6/6; test-site build OK. Not uploaded, not tagged.
- Not checked: the game in a browser (no screenshots taken, per CLAUDE.md), the new menu and Dojo layout on screen, how the tints and weather look, a real phone, sound by ear, how hard the Brutes feel by hand.

## 0.3.0 — 7 Dec 2026 (lessons from the original)
- Studied the reference pack (Spine animation list, data-table columns, 23 level layouts, event-sheet structure); nothing copied.
- New: toss finisher (E next to a worn-down enemy lifts and throws them; slow motion, camera push-in); one-way wooden platforms in all 4 stages with archers (S + jump drops through; enemies jump up / drop down); hurt reactions by hit height; relaxed walk vs fists-up stance; per-attack lunge; bow fires on the move; pick-up bend; guide arrow; XP numbers.
- Bug fixed: stage 1's ambush could spawn outside the locked arena (seed 2); locked arenas now always enclose their wave.
- 22/22 tests (bot clears all 4 stages at seeds 1 and 2 with god off); checks 6/6 (3.3 MB, 34 files); pause/resume, mute, rotation, save/reload checked in Chrome.
- Not checked: a real phone, sound by ear, how the toss and platforms feel by hand.

## 0.2.0 — 7 Dec 2026 (art in)
- `inkfist-art-v2` wired in: 12 painted background layers (3 per stage, parallax 10/30/60%), 7 props, coin and kit, 8 ability icons, menu sky, `cover.png`. Stickmen, ragdolls, HUD and panels drawn in code. WebP, 1.9 MB of art.
- All 30 PNGs checked for real transparency; fixes for a paper halo around stickmen, outlined stage titles, portrait layer caps, prop physics sizes; double level-up pause bug fixed.

## 0.1.0 — 7 Dec 2026 (plain shapes)
- 3 stages + boss stage (Bamboo Path, Rice Terraces, Mountain Gate, Warlord's Hall), no talents.
- 4-hit punch combo, sweep, flying kick, props, sword and bow; Planck.js ragdolls; Inkling, Quill, Blot Guard + the Ink Warlord; XP → pick 1 of 3 from 8 abilities; one free get-up per stage then 100/200/400 Coins; free skip after 5 fails.
- Own SDK 1.0 hookup with local fallback; test tools `?unlock ?level ?autoplay ?speed ?seed ?bg=flat ?god`, `__brawl`, Test panel; `COIN_PACKS.md` (250 / 1,400 / 3,150 / 7,050 Coins for 99 / 499 / 999 / 1,999 Credits); `CHOICES.md`.

## Open for the owner
- Name "Inkfist"; age rating Everyone or Teen. (Coins now buy talents too, which answers "selling Coins when they only buy get-ups".)
- Talent prices and Brute toughness need a hand playtest; new paintings for the 3 new stages are optional (tints stand in).
- Not uploaded to DareHop yet (new game on the developer console).
