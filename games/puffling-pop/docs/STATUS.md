# Puffling Pop — status

> Copied from the claude.ai project "Game EcoSystem" (claude/puffling-pop-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/puffling-pop-chatgpt-prompts.md, claude/panda-bubble-shooter-reference-analysis.md. Requirements: https://claude.ai/artifact/6zUn74ndfTR66a7xQCnzQq

Session 6 of the 15-games week. Our bubble shooter from the Panda: Bubble Shooter study. Working name Puffling Pop (owner to confirm). Test site: https://matg890517-art.github.io/g/play.html?g=puffling-pop

| Date | Version | What changed | Checks | Open |
|---|---|---|---|---|
| Mon 7 Dec 2026 (evening) | 1.0.0-preview 2 (glossy art) | Approved glossy art pack v2 in (`tools/prep_art.py` → `public/art/`, 36 textures): bubbles, stone, ice block, trapped puffling, flying puffling, Mama (idle/cheer/sad), shell launcher, buttons, coin, stars; cover.png. Screens rebuilt to the designs (home, level select with wooden sign and domes, play with wooden frame, panel, plank, pills, score bar, shots-left badge, next bubble ring). Scenery drawn in code, baked once. **Rule change:** pufflings sit in clear bubbles with no colour: a pop next to one frees it, falling frees it; ice is a solid block hiding a colour until it cracks. All 20 levels re-tuned. | 38/38 tests; checks 6/6 (4.2 MB, 41 files); browser check portrait 420×860 + landscape 1000×562; autoplay on ice and tall levels | Popup designs (A4–A8) not in this batch; no standalone backgrounds or logo PNG; owner playtest on a phone |
| Mon 7 Dec 2026 | 1.0.0-preview (code art) | Whole game playable with art drawn in code: hex grid, aim line with wall bounce, swap, 3+ pop, falling, pufflings, stone (from L6), ice (from L11), tall scrolling levels (L16, L20), 20 levels, stars, Coins, help rule (free hint / free +5 shots per try, then Coins doubling; free skip after 5 tries), all screens and popups, both orientations, WebAudio sounds, DareHop SDK 1.0, test switches, `__bubble`, README form, COIN_PACKS.md, CHOICES.md | 38/38 tests (bot wins all 20 levels); checks 6/6; browser check; DareHop debug pause/mute; save survives reload | `?edit` editor not in v1.0; owner playtest of the level curve |

Repo note (8 Dec): save key `puffling-pop:progress` (was `progress` in the zips). Not tagged or uploaded yet.
