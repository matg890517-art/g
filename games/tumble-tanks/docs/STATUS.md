# Tumble Tanks (Hills of Steel lane, session 3) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/hills-of-steel-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/hills-of-steel-play-study.md, claude/tumble-tanks-chatgpt-prompts.md (also in `CHATGPT_PROMPTS.md` here). Requirements: https://claude.ai/artifact/L8pYjU2gDRiQyw9sfyV2NA

Working name Tumble Tanks (owner may rename). Choices Claude made: `CHOICES.md`. Test site: https://matg890517-art.github.io/g/play.html?g=tumble-tanks (`?god`, `?pick=<id>`, `?debug` work by URL; no portal checkbox).

## 0.3.0 — 7 Dec 2026 (lessons from the original's study pack)
Applied with our own design and numbers (CHOICES.md 27–33):
- **Land mines:** 1 in level 1, 2–4 per normal level, none on boss levels; up to 18 damage within 2.6 m + a big upward push (shields stop damage, not the push).
- **Camera:** ~31 m landscape (was 26), ~20 m portrait; ground in the lower third.
- **Controls:** on-screen buttons on desktop too; level 1 key caps ← A, → D, SPACE, B for 14 s.
- **Upgrades with trade-offs:** Big Shell +50% damage but 20% slower reload.
- **Kills:** chain of 3 fireballs (boss 5), more debris, "Boss defeated!" banner.
- **Lighter late levels:** levels 2/3/4/7/8/9 one or two enemies fewer; Magma King 480 HP.
- No-dodge bot with 2 repairs: levels 1–8 always, 9 about half the time, 10 every time. God-mode bot: all levels × 3 seeds.
- 59 tests; checks 6/6; 3.6 MB zip.
- Not taken from the original: crew characters, ad buttons, rarities and 21 tanks.

## 0.2.0 — 7 Dec 2026 (art build)
- All screens on the ChatGPT production kit: sprite tanks from 4 parts each (8 tanks), sky + parallax hills (day/night), baked textured ground, shells, explosions, muzzle flash, smoke, debris, crate, shield dome, bars; HUD, touch controls, cards, popups, map nodes, logo, garage.
- Kit fixes (`tools/prep_assets.py`): stray line on the Lobber barrel; Thick Armor badge recoloured gold (ask ChatGPT for a distinct one); turret/barrel scales from physics; rounded track band; skies and cover as JPEG.
- **Upload stopped (7 Dec):** the live New game form wants a **square cover (512×512+)** and has **14 main categories**, unlike the docs. Made `store/cover-square.jpg` (1024×1024). Waiting for the owner: devices to claim, coin packs now or in v1.1 (COIN_PACKS.md Q1), submit now or at v1.0.

## 0.1.0 — 7 Dec 2026 (plain shapes, all rules)
Phaser 4.2.1 + TS + Vite, Planck 1.5.1. Pure simulation (`src/core/battle.ts`) so `npm test` plays every level headless. 10 levels (World 1 Green Ridge; night on 4, 8, 10), bosses Old Tusk (5) and Magma King (10); 4 enemy types; 2 tanks (Rookie + Repair Kit, Bastion + Force Shield for 150 Coins); 8 abilities as "pick 1 of 3"; stars; coins 10 + 5/star, boss ×2; repair first free then 50/100/200; free skip after 5 fails. Test tools `?unlock ?level ?autoplay ?speed ?seed ?bg=flat ?god ?pick ?debug`; console `__tanks`.

## Not checked yet
Real phone (touch feel, 60 fps), sound by ear, difficulty for a person.
