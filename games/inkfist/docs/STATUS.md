# Inkfist (Stickman Archero Fight lane) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/inkfist-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/inkfist-reference-lessons.md, claude/inkfist-chatgpt-art-prompts.md, claude/stickman-archero-fight-reference-analysis.md. Requirements: https://claude.ai/artifact/Y7hGQ3dEyJjfgq5ohgR51X

Session 4 of the 15-games week. Test site: https://matg890517-art.github.io/g/play.html?g=inkfist

## 1.9.2 — 23 Dec 2026 (no wait between reward ads)

- No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

## 1.9.1 — 21 Dec 2026 (owner's ad rule)
- Coin ad gives 40 Coins (was 50), so 5 a day (200) stays below the smallest pack (250); owner's ad rule of 2026-12-21.
- Checks: tests, build and DareHop's 6 checks passed.

## 1.9.0 — 20 Dec 2026 (owner's login and ad rules)
- Login only from the Coin counter: a guest's Coins popup shows "Log in to use Coins" and Log in in place of the packs (`LOGIN_TEXT` in `src/game/loginRow.ts`).
- Ad get-up only by ad: while it is on offer the "You're down!" popup shows only "Watch ad · Get up" (`buildRevive`), `PlayScene.revive` refuses Coins for it. One 2-minute wait for all reward ads after one watched to the end (`rewardWaitMs`/`noteRewardAd` in `src/core/coinAd.ts`), "Next ad in m:ss" meanwhile. Tests in `test/ads.test.ts`.
- Not seen in a browser yet.

## 1.8.0 — 18 Dec 2026 (play time)
- SDK: no rounds or scores; play time from gameplayStart/Stop (`game.start`/`game.end` and `sim.score()` removed). Tests in `test/playtime.test.ts`.

## 1.7.0 — 16 Dec 2026 (login button, pause and mute check)
- Guests can log in from the Coins popup of the menu and of a stage (`src/game/loginRow.ts`, `platform.login`). Rows: `loginLayout` in `src/core/shopLayout.ts`.
- `save.coins` only ever held Coins earned as a guest, never a copy of the DareHop balance, so old saves are safe to move: `takeSavedCoins` in `platform.ts` adds them with the write that sets them to 0.
- Login from a stage ends that run (the page starts again). Its Coins are saved before; when the window is closed they go back to the run.
- Pause and mute: sound follows DareHop on every screen (before: pause only in a stage). Mute also silences sounds already playing. Tests in `test/login.test.ts`.
- Not seen in a browser yet. Not checked: the real login window on DareHop, a real phone.

## 1.6.2 — 15 Dec 2026 (Coins popup)
- The Coin ad had left too little room, so Back covered the fourth pack. Rows now come from `src/core/shopLayout.ts` (tested); packs show DareHop's Credits price. Not seen in a browser.

## 1.6.1 — 15 Dec 2026 (fix: reload question)
- "Later" dropped the popup under the reload question, so the run waited for a choice that was not on screen. `afterReload` in `HudScene` brings it back; tests in `test/ads.test.ts`.

## 1.6.0 — 15 Dec 2026 (DareHop ads, SDK 1.2)
- **Get-up ad:** "Watch ad · Get up" in the "You're down!" popup, after the free one, once per stage (`reviveAdOffered` in `PlayScene`, `adRevive` in `HudScene`). Counted apart from paid get-ups, so the price stays 100, 200, 400…
- **Coin ad:** "Watch ad · +40 Coins" in the Coins popup of the menu and of a stage: 5 per local day, 10 minutes apart (`src/core/coinAd.ts`, `src/game/watchCoins.ts`). The limit is in the save (still v3); merged saves keep the stricter one. Where ads are on, "Get Coins" also shows for players without DareHop Coins.
- **Break ad:** `goOn` in `HudScene`, from the result to the next run, after 20+ seconds of fighting. Not on Restart, Skip or Stage map. Coins, gear and the save are done before it.
- No ads with `?autoplay`, `?god` or `?speed`. Analytics: `ad_reward`, `ad_break`.
- Pause handling: the platform remembers whether DareHop has paused the game, so a resume that arrives while the next stage loads is not missed; `gameplayStart` / `gameplayStop` are sent once per change.
- Not checked in a browser: owner playtest (test portal: Settings → Test ads).

## 1.4.0 — 8 Dec 2026 (features from the reference list)
- Session in OpenCode (local, `main`, not pushed). The owner compared Inkfist with the reverse-requirements doc and picked: axe, high kick in the combo, 2 new abilities, more talents, a gear system; plus a jump like the reference's (watched in the Poki game: a running leap with the front knee up and the back leg trailing, then upright with both arms over the head on the way down).
- **J punches, K kicks** (owner's request, same day): J / click / ✊ = punch chain jab, cross, uppercut (or the held prop / sword / axe / bow); K / Z / 🦶 = kick chain **low kick** (new), **high kick** (new, head height), spin kick; S + K = sweep (S + J is just a punch now). Each button keeps its own combo; switching starts the other from its first move. K kicks even with a weapon in hand.
- **Air:** J = **air punch** (new, replaces the old air kick); K = **dive kick**: the hero shoots down and forward at exactly 45° (11 m/s) foot first until he lands, hitting every enemy the foot meets once (0.9× damage, knockdown, guard break, push down and away), as the reference's jump hit pushes down (its table: 0.5×, push 80, −26). Touch: new 🦶 button beside ✊; ⤒ and ✋ moved above them.
- Bot: S + K to sweep Blot Guards, kicks against Brutes and mixed in; 70/70 at seeds 1–10 (the Warlord needed the free get-up in 4 of 10, was 1 — the punch chain no longer ends in the spin kick).
- **Axe** (`attacks.json` → `axe`, prop `axe`): axe1 a diagonal hack (guard break), axe2 an overhead chop up on the toes (knockdown, guard break; staggers the Warlord like a swung prop). Slower than the sword, hits everyone in its reach. Replaces the sword in Lantern Grove (x 55) and a vase in Frost Pass (x 55). Drawn in code (`src/game/drawn.ts`), rests on the shoulder (`axeIdle`).
- Abilities (now 10): **Twin Arrows** (max 2: +1 arrow a stack, fanned up a little), **Quick Study** (max 2: +25% XP a stack). Icons drawn in code.
- Talents (now 8, same prices 30…450): **Calm Breath** (+0.15% max health a second a level, only with no enemy within 9 m), **Weapon Rack** (+12.5% a level to start holding a sword, axe or bow; seeded; rolled only when bought), **Fine Craft** (+10% gear stats a level), **Long Training** (+3% base health and damage a level). Health = (base × Long Training + gear × Fine Craft) × Sturdy Paper; damage the same with Heavy Ink.
- **Gear** (`src/core/gear.ts`, `data/gear.json`): 2 slots (head, hands), 8 pieces trading health for damage, 5 rarities (Plain ×1 max Lv 5 … Legendary ×2.6 max Lv 20), +6% a level. A first clear and the boss always give a piece, a repeat clear 40%; later stages roll better rarities. Bag of 24 (a find with a full bag becomes Coins). Gear screen in the menu: worn slots, bag, Wear / Up (Coins) / Break (Coins, asks twice). Result screen names the find. Save v3 (`gear`); v2 saves keep their stage numbers and get an empty bag.
- 71/71 tests (18 new in `test/v14.test.ts`); bot 70/70 at seeds 1–10 (one get-up, Warlord seed 6); type check; `pnpm run build` + zip → `inkfist-1.4.0-darehop.zip`, 4.4 MB, 34 files, DareHop checks 6/6. Not committed, not tagged, not uploaded.
- Checked in the built-in browser: `?anim=1` jump (rise and fall), high kick at the hit; `?anim=2` axe idle and chop; Gear screen and the Dojo layout in landscape; a run with gear worn (579 health, 48.2 damage as computed); no console errors.
- Not checked: portrait Gear screen and Dojo on a phone, the axe image in a real stage, gear balance by hand (Legendary pieces at max level add about +65% health or +50% damage), how the new jump feels at full speed.

## 1.3.0 — 8 Dec 2026 (every other move + hit effects, step 3 of 3)
- Session 4 (branch `inkfist/all-moves`, on top of `inkfist/anim-clips`). Every move that kept its two poses in 1.2.0 is now a full clip (`src/core/anim.ts`): sword 1-2-3, bow shot, prop swing, enemy punch, Blot Guard bash, Brush Brute smash, Warlord slash; the Quill's draw and release, the Warlord's leaping slam (crouch, leap, impact) and the grab-and-toss follow their own timers. One-off moves play over standing, walking or jumping: pick-up, throw, block (hero talent block and Blot Guard block). Bow shot, throw and block move only the upper body, so the legs keep walking.
- New hit reactions: body (doubles over), head (snaps back, arms fly), legs (knees buckle), each snapping in, overshooting and easing off; get-up pushes off the front knee. Death stays the ragdoll, now with an ink burst.
- Held props sit on both hands and point the way the forearms do (overhead when carried, forward in a swing).
- Hit effects (`src/game/fx.ts`, look only): a freeze on every hit (0.045 s; 0.08 s knockdowns; 0.09 s kills, 0.16 s the boss; 0.05 s when the hero is hit; small ones skipped for 0.15 s after one ends so a flurry doesn't stutter), ink splash at the contact point thrown the way the blow went (drops land on the floor as dots), sparks on blocks, ink burst + fading stain on a death, dust from running feet, jumps, landings, the sweep, spin kick, leaping chop, Brute smash and the slam, swoosh trails behind the fist, foot or blade from mid wind-up to just after the hit. Screen shake on heavy hits as before.
- `?anim`: row 2 weapons and one-off moves (with a crate drawn in the hands), row 3 hit reactions and enemies (`?anim=3`); the swoosh, splash and dust play there too.
- Fixes found by the bot runs: (1) Rice Terraces' last wave triggered at x 72, just inside the wave-2 fence (to 73): if the hero reached the wall first, the wave spawned outside and its Quill shot in where nobody could reach it. A fence still up now holds back every later wave (what the code comment already said). (2) The hero's arrows started 0.45 m ahead and moved 0.33 m before their first hit check, so an enemy closer than about 0.5 m was never hit; arrows now check the whole stretch they covered each step, starting at the archer's chest (enemy arrows too).
- 53/53 tests (anim: 10, new fx: 3); bot 70/70 at seeds 1–10 (none needed the get-up), Rice Terraces and Rain Paddies 15/15 at seeds 1–15; type check; `pnpm release inkfist` → `inkfist-1.3.0-darehop.zip`, 4.4 MB, 34 files, DareHop checks 6/6; test-site build OK. Not uploaded, not tagged.
- Checked in the browser: `?anim` rows 2 and 3 at several moments; stage 1 with autoplay stepped frame by frame (jab and spin-kick swoosh, splash, dust, hit freeze; cleared, at most 65 effect bits, about 3.5 ms a frame on the PC); stage 2 (sword, pick-up, toss into an enemy); the Warlord's slam in portrait 375 × 812 (leap, impact pose, dust cloud); no console errors.
- Not checked: a real phone, how the freezes and splashes feel by hand at full speed (the browser pane was hidden, so frames were stepped), sound (unchanged).

## 1.2.0 — 8 Dec 2026 (animation clips + fist moves, step 2 of 3)
- Session 4 (branch `inkfist/anim-clips`, on top of `inkfist/paper-look`). The 2-pose smoothing is replaced by clips (`src/core/anim.ts`): key poses over time, each reached with its own easing (snap, slow-in, slow-out, overshoot, hold), and 0.04–0.12 s cross-fades between moves. Poses gained a hip shift, limb stretch and planted feet (the legs bend to keep a foot on its spot).
- New: fight stance (knee bounce), calm idle (breathing), walk and run cycles (blended by speed; the legs turn over with the distance travelled), jump in parts (take-off, tuck, top, fall, by vertical speed) and a landing squash; jab, cross, uppercut, spin kick, sweep, air kick (wind-up, snap to the hit with the hips leading and the limb stretched, hold, recover). Faces come from the clips (shout from the hit on).
- Attack clips are built from each attack's own `dur` and `hit` in the data, so every blow lands on the frame the damage does (test). Sword, bow, prop, enemy and boss attacks keep their two poses in the new system for now (step 3 redoes them), with their feet put on the floor.
- Look only: no hit, damage, timing or AI changed. Ragdolls start from the pose with limbs at normal length.
- `?anim` test page (README "Testing"): every move on a loop with the game's clips, slow motion, frame step, every enemy colour, red ring on the hit frame, `&at=` / `&one=` to open a frame.
- Bot fix (test bot only): at low health it now drops down to a health kit lying under its platform (it used to pace above it until time ran out; Rain Paddies seed 12).
- 48/48 tests (8 new animation tests); bot 69/70 at seeds 1–10 (Rain Paddies seed 4 lost after one get-up; 1.1.0 also loses one Rain Paddies seed in 1–20, seed 14, so it's the stage's spread, not the animation) and 20/20 on Rain Paddies + Warlord seeds 11–20; type check; `pnpm release inkfist` → `inkfist-1.2.0-darehop.zip`, 4.4 MB, 34 files, DareHop checks 6/6; test-site build OK. Not uploaded, not tagged.
- Checked in the browser: `?anim` both rows at hit frames (jab, cross, uppercut, spin kick, sweep, air kick), an enemy colour, portrait 375 × 812; stage 1 with autoplay (spin kick knockdown, toss); no console errors.
- Not checked: a real phone, how the timing feels by hand at full speed (the browser pane was hidden, so the page ran slowed; frames were checked one by one), sound (unchanged).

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
- Plan after the owner asked for better animation and look (8 Dec 2026): step 1 look (1.1.0, done), step 2 animation clips + fist moves (1.2.0, done), step 3 every other move + hit effects (1.3.0, done), **step 4 a story** to go past the original game (the owner's idea, 8 Dec): who writes it — the owner, Claude or ChatGPT — is still open.
- Name "Inkfist"; age rating Everyone or Teen. (Coins now buy talents too, which answers "selling Coins when they only buy get-ups".)
- Talent prices and Brute toughness need a hand playtest; new paintings for the 3 new stages are optional (tints stand in).
- 1.4 open: gear numbers (rarity weights, +6% a level, upgrade prices) need a hand playtest; the axe and gear icons are drawn in code (ChatGPT art could replace them); names of the new talents, abilities and gear pieces are Claude's.
- Not uploaded to DareHop yet (new game on the developer console).
