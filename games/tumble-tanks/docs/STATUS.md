# Tumble Tanks (Hills of Steel lane, session 3) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/hills-of-steel-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/hills-of-steel-play-study.md, claude/tumble-tanks-chatgpt-prompts.md (also in `CHATGPT_PROMPTS.md` here). Requirements: https://claude.ai/artifact/L8pYjU2gDRiQyw9sfyV2NA

Working name Tumble Tanks (owner may rename). Choices Claude made: `CHOICES.md`. Test site: https://matg890517-art.github.io/g/play.html?g=tumble-tanks (`?god`, `?pick=<id>`, `?debug` work by URL; no portal checkbox).

## 0.5.0 — 8 Dec 2026 (4 player tanks)
The doc's mine tank and drone tank, under our names (CHOICES.md 37–39):
- **Sapper** — 350 Coins, 120 HP, 23 damage, heavier high shells. **Mine Toss** (every 12 s): 3 mines 5, 9 and 13 m ahead; only enemies set them off (wheel on it, or hull within 2.4 m) and only enemies are hurt: 2 × shell damage within 3 m, plus the upward throw. At most 6 live.
- **Skyhook** — 600 Coins, 95 HP, 18 damage, reload 0.6 s, fastest. **Airstrike** (every 18 s): 5 bombs 0.12 s apart around the nearest enemy ahead within 32 m (else 15 m ahead); 1.2 × shell damage direct, 0.8 × in 2.4 m.
- Art: kit parts recoloured when the game loads (`art.ts` TANK_RECOLOURS): Sapper = Brute hull, Bastion turret, Lobber barrel in olive; Skyhook = Dasher hull, Rookie turret, Scout barrel in violet. Both keep a star turret (enemies have the X). ChatGPT art can replace them (CHATGPT_PROMPTS.md prompt 4).
- 74 tests (all 4 tanks beat the level-10 boss).

## 0.4.0 — 8 Dec 2026 (16 abilities)
Requirements doc's 16 abilities, with our names and numbers (CHOICES.md 34–36):
- **Needle Shell** (Small Bullet): shells 35% faster with 45% less drop, 15% less damage.
- **Drill Shell** (Pierce): a shell goes through 1 tank per stack (max 2).
- **Rebound** (Ricochet): a hit sends a 60% shell straight at the nearest other enemy within 16 m.
- **Skip Shell** (Bouncy Bullets): 1 ground bounce per stack (max 2).
- **Seeker** (Homing): shells turn up to 1.8 rad/s toward an enemy ahead.
- **Hot Shell** (Flaming): a hit burns 3 s, 6 pulses of 10% of the shell per stack.
- **Scrap Repair** (More Heals): each kill repairs 12 health per stack.
- **Second Wind** (Extra Life): the first wreck in a level comes back at 50% with a 2.5 s shield; costs no repair and no star.
- Badges drawn in code (`tools/make-svg-art.mjs`, contact sheet `art/contact-sheet.png`), the kit's look; ChatGPT versions can replace them.
- 70 tests.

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
