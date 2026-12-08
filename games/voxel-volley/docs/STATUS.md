# Voxel Volley (Tank Fury lane, session 1) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/voxel-volley-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/voxel-volley-chatgpt-prompts.md, claude/tank-fury-reference-analysis.md. Requirements: https://claude.ai/artifact/SCsuqnmwo5GjRSzdUyBW7i

Our own 3D voxel tank duel. Three.js + TypeScript + Vite. Week-1 cut: 10 missions, bosses at 5 and 10, 2 special shells (Rocket, Cluster), wind from mission 6. Test site: https://matg890517-art.github.io/g/play.html?g=voxel-volley

**Owner rule (7 Dec): Roblox-style — everything except the UI is 3D.** No 2D sprites in the world (effects, aim line, markers). UI follows the design images in `art/store` (4-home, 5-hud-option-b-use-this, 6-hangar, 6-victory). The tank follows the owner's voxel tank reference image.

## 0.14.0 — 7 Dec 2026 (tank rebuilt after the owner's reference image)
- Bevelled voxel cubes: purple tracks with rounded ends, 3 big square grey wheels per side, wide hull with a stepped deck, pink front lamps, stepped turret with a white star each side, thick square barrel. Boss gets skirts and a ram; practice target is voxels too. Colours follow the skins.
- One InstancedMesh per colour per moving part; barrel ends at the core's muzzle point.
- Fixed: a geometry leak per tank (memory now flat over 30 restarts).
- 43/43 tests; checks 6/6 (2.60 MB, 114 files).
- Open: should the default tank be orange like the reference (the enemy is red)?

## 0.13.0 — 7 Dec 2026 (3D effects, UI to the design images)
- 3D effects (`src/render/effects.ts`): voxel fireball, sparks, ground fire ring, debris, smoke cubes, point-light flash; muzzle flash cubes; 3D dashed aim line; 2D effect PNGs dropped.
- UI to the design: white Baloo 2 ExtraBold with thick outline; health cards with portraits; segmented fuel bar; readout pills; Hint/Rocket/Cluster buttons with count badges; bigger Home; Hangar as one panel; Victory card. Aim camera closer, lower, to the tank's right.

## 0.12.0 / 0.11.0 / 0.10.0 — 7 Dec 2026
UI from the owner's v3 asset set (blank art + live text, 9-slice SVGs in `src/ui/kit.ts`); earlier asset set replaced; art pass (covers, icon, dusk canyon, floating island home, lit Hangar platform).

## 0.9.0 — 7 Dec 2026 (v1.0 candidate)
- 10 missions in 4 worlds (Meadow, Canyon, Snowfield, Ember), guard → boss at 5 and 10, destructible voxel ground and walls, crates and fuel barrels with chain blasts, turn-based recharge, wind arrow, stars by health left.
- Help: 1 free hint per battle (whole shot path with wind), 1 free repair (+40%), then Coins doubling; free skip after 5 losses. Hangar: Armor / Firepower / Fuel tank (max 10), 5 skins.
- Test tools `?unlock ?level=N (&boss) ?autoplay ?speed=N ?seed=N ?bg=flat`; console `__tank`.

## Open for the owner
Name "Voxel Volley" OK? Upgrade cap 10 or 5? Default tank colour. Not uploaded to DareHop yet.

## Shared part
`darehop-3d-starter.zip` (engine, camera rig, DareHop wrapper + save store, Web Audio sfx, test switches, HTML UI kit, sample game, postbuild scan, DareHop's checks.ts) was shared with sessions 2 and 7.
