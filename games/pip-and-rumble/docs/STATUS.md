# Pip & Rumble (our Zoom-Be) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/pip-rumble-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/pip-rumble-chatgpt-prompts.md, claude/zoom-be-reference-analysis.md. Requirements: https://claude.ai/artifact/QDkTqH2qWEDkvrr2AMcfPe

Session 5 of the 15-games week. Test site: https://matg890517-art.github.io/g/play.html?g=pip-and-rumble (`?edit` editor and `?anim` animation gallery work by URL; no portal checkbox).

## 0.3.0 — 7 Dec 2026 (animated SVG characters)
- **Why:** owner, 7 Dec: the most important parts are the idea and the animation; ChatGPT can't make detailed animation, so remake the characters as SVG from the images and animate them in detail.
- **Studied (study only):** the reference pack's Lua lists about 20 states per character (idle + fidgets, walk, run, slow-down, 5 jump phases, push, duck, holding on the head, balancing, kick, exit walk-in; enemies: lookout, walk, signal, alarm, fall, knocked out, fight cloud). Nothing from it ships.
- **SVG remake:** `tools/rig/build_rig.py` traces the owner's pictures into layered SVG parts (K-means colours, OpenCV contours, hidden areas filled, parts outlined). Pip 10 parts, Rumble 7, watchman 6, sleeping watchman 1; 212 KB of SVG. Check images in `tools/rig/out/`.
- **Animation (ours):** Pip, Rumble and Watchman each with idle, fidgets, walk/march, push, brake, jump, landing, carrying, ledge, caught, cheer, KO sequence; beam starts at the lamp in the rig's hand.
- **Gaps closed:** toys walk into the exit and cheer; stars pop in one by one, Coins count up; separate sound and music switches; animated title.
- **New test tool:** `?anim` = animation gallery.
- 34/34 tests; checks 6/6 (3.0 MB, 58 files); headless Chrome checks; no errors.
- Not checked: real phones and 60 fps (each toy is ~10 sprites + skeleton maths).
- Still open from the requirements: 12 levels + bonus (week-1 cut is 8), touch joystick (◀ ▶ buttons, CHOICES #22), alarms / second enemy / trapped toys (v1.1).

## 0.2.0 — 7 Dec 2026 (with art)
The owner's ChatGPT art pack (23 pictures + cover) checked for transparency, trimmed and shrunk by `tools/art.py` (8 MB → 0.74 MB).

## 0.1.0 — 7 Dec 2026 (plain shapes)
Two runaway toys in a toy factory at night, night watchmen with flashlights; 8 levels in teaching order, 3 stars each. Gates, light/heavy buttons, lifts, crates, carton walls, watchmen with visible flashlight cones. Help: free hint, solution 40 Coins (doubling), rewind (first free, then 30 doubling), free skip after 5 fails. Own deterministic physics; `?unlock ?level ?autoplay ?speed ?bg=flat ?edit`, `__pr`, `npm test`, level editor.

## Open questions for the owner
1. Name: "Pip & Rumble: Toy Factory Escape" is a working name.
2. Help prices (40 / 30, doubling) and Coin packs (3 packages, no Vault yet), see COIN_PACKS.md.
3. Level 8's timing needs a hand playtest.
4. Upload: now, or after the playtest as 1.0.0? Not uploaded to DareHop yet.

## Next
Owner looks at `?anim` and plays → animation and level fixes → 1.0.0 → upload with Coin packs.
