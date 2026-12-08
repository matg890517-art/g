# Spin Rally (Ping Pong Go lane, session 2) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/spin-rally-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/spin-rally-chatgpt-prompts.md, claude/ping-pong-go-reference-analysis.md. Requirements: https://claude.ai/artifact/8mvQNvbLA59JtjDmCeTGoX

Our own one-finger 3D table tennis. Three.js + TypeScript + Vite, own ball math in metres. Week-1 cut: Arcade 3 worlds × 5 levels + Classic, 8 bats. Design package `spin-rally-design-and-assets.zip` is in `art/source/`. Test site: https://matg890517-art.github.io/g/play.html?g=spin-rally

## 0.10.0 — 7 Dec 2026 (v1.0 candidate, art in)
- Art from the design package: cover, coin, 8 bat thumbnails, 3 world badges, stars, round buttons (128–256 px); screens follow the mockups. The package's button PNGs aren't used (HTML/CSS buttons match them and keep live text).
- 3D worlds toward the mockups: netted net, sky gradients, garden clouds and hills, sunset pier with sailboats and a lighthouse, night rooftop with stars, moon and string lights. Lower camera behind your end. 67–83 draw calls per world.
- Swipe made camera-independent: power in screen heights per second (3 = full power); swept hit check between frames; pointer event timestamps; front-to-back distance counts 60%. Difficulty curve unchanged (human-like autoplay wins 91% of points at level 1, 56% at level 15).
- 37/37 tests; checks 6/6 (1.9 MB, 29 files); headless Chrome both orientations, every screen and popup, pause/resume/mute, bat purchase, second chance, rotation; GPU memory flat over 26 restarts.
- Not checked: real phones and tablets (frame rate, swipe feel, difficulty), sounds by ear, a signed-in DareHop purchase.

## 0.9.0 — 7 Dec 2026
- Arcade 15 levels in 3 worlds (Garden Court, Harbour Pier, Night Rooftop), a bat per world; Classic vs CPU (Easy / Normal / Hard, 7 or 11 points, 1 game or best of 3, win by 2).
- Hit model: auto-hit in a reach circle that grows with swing speed; forward swipe → depth; sideways → aim; must bounce once on your side. CPU skill / power / spin by level; rubber band ±0.025 cap ±0.25; rally speeds up 2.5% a hit.
- Coins: 20 a level, 50 a world final, +50% Perfect, Classic 20 / 35 / 50. Classic second chance free once per match, then 30 / 60 / 120. 4 bats for 120–500 Coins. COIN_PACKS.md: 99→100, 499→550, 999→1,250, 1,999→2,800.
- Test tools: `?unlock ?level=N ?mode=classic(&diff &games) ?autoplay ?speed=N ?seed=N ?bg=flat`; console `__pong`.

## Open for the owner
- Name "Spin Rally" OK? Swipe feel and difficulty (tuning numbers in `src/core/constants.ts`).
- Own platform layer (`src/platform/`), save key `spin-rally:save`.

## Next
Owner play of 0.10.0 → tune → 1.0.0 → upload to DareHop and set the Coin packs.
