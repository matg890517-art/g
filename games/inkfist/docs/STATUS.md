# Inkfist (Stickman Archero Fight lane) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/inkfist-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/inkfist-reference-lessons.md, claude/inkfist-chatgpt-art-prompts.md, claude/stickman-archero-fight-reference-analysis.md. Requirements: https://claude.ai/artifact/Y7hGQ3dEyJjfgq5ohgR51X

Session 4 of the 15-games week. Test site: https://matg890517-art.github.io/g/play.html?g=inkfist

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
- Name "Inkfist"; age rating Everyone or Teen; selling Coins in v1.0 when they only buy get-ups.
- Not uploaded to DareHop yet (new game on the developer console).
