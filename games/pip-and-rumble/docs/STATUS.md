# Pip & Rumble (our Zoom-Be) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/pip-rumble-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/pip-rumble-chatgpt-prompts.md, claude/zoom-be-reference-analysis.md. Requirements: https://claude.ai/artifact/QDkTqH2qWEDkvrr2AMcfPe

Session 5 of the 15-games week. Test site: https://matg890517-art.github.io/g/play.html?g=pip-and-rumble. The player build has no studio, editor, or debug URL switches.

## 3.3.0 — 13 Dec 2026
- Rooms 7–24 now use whole-room co-op routes, including reversible hold plates, latching stone sockets, linked ladders, and bridges.
- The opening six room layouts and save format are unchanged. A single keyboard layout now applies throughout Jungle Temple.
- All 18 rebuilt room solutions replay with two idle timings; each player traverses at least ten tile columns, and the pair uses all three elevations.

## 3.1.0 — 13 Dec 2026
- The player starts in the illustrated Jungle Temple rooms again. All 24 use real hero movement and persistent mechanisms, with no jump timing or hazard clocks. Older campaign saves remain separate.

## 2.14.6 — 12 Dec 2026
- Draw the full-width room directly at the available pixel density. Gameplay buttons have visible labels rather than transparent placeholders.

## 2.14.5 — 12 Dec 2026
- Gameplay fills its viewport without a border or shadow. The entire room stays visible on resize, and the compact HUD preserves all controls.

## 2.14.4 — 12 Dec 2026
- Gameplay shows the room header and playfield only. Room guidance moved to Pause, keyboard help stays in Settings, and Main menu navigation is restored.

## 2.14.3 — 12 Dec 2026
- Removed the return-to-title action from gameplay overlays. Pause still offers Resume and Settings; the HUD keeps restart and level selection.

## 2.11.0 — 11 Dec 2026
- Room 03, Sunstone Relay: the east seal now depends on Milo returning to hold the west plate after seating the stone. Toto can return high via two new shelves and collect the relocated relic.
- Room 05, Moon Plate: Toto holds the west shutter for Milo, Milo parks a heavy stone, and Toto rejoins from above without needing the shutter left open.
- Room 12 uses a generated original WebP chamber interior. The gameplay HUD uses an original painted WebP trim, live relic indicator, numbered objectives, clear control badges, and grouped restart/map/pause controls. The approved title menu is unchanged.
- At a shared exit, a waiting hero beckons toward their partner. When both arrive, the stone leaves part and both heroes step through together. Reduced motion skips the movement.

## 2.10.0 — 11 Dec 2026
- Rebuilt World 1 room 12, Sunstone Vault, into a two-floor finale. Clear the patrol and hold the lower green plate with the stone, ride up, then split again: Milo kicks into the east chamber and holds its gold plate while Toto climbs to the high west seal. Once the seal latches, the lift docks as a bridge for both to reach the west exit.
- Kept rooms 01–11 and both keyboard control sets unchanged. The chamber creates difficulty through handoffs and logical dependencies, not an added timer or enemy type.
- Room 12 input replay proves that the patrol, lift, broken door, and Toto’s seal by themselves do not win, and both players must reach the exit.

## 2.9.4 — 11 Dec 2026
- Toto now braces upright with a forward palm and short weight-bearing steps when moving Milo, instead of using his crawl poses. The push rules, reverse push, and narrow-passage crawl are unchanged.

## 2.9.3 — 11 Dec 2026
- Milo and Toto cannot walk through one another. Either can slowly push the other by holding movement into them. Backing away does not drag the partner. Jumping above a partner, both stacks, and the hand boost still work.
- Added both directions to Animation Review and replayed all 12 launch rooms with the new collision rule.

## 2.9.2 — 11 Dec 2026
- Play and Level Select always start local two-player keyboard play. Milo uses A/D/W, Toto uses the arrows. No solo toggle, character switching, or touch movement.
- Milo can balance on a still Toto. Milo catches his balance with his arms out, settles, wobbles if Toto moves underneath him, then drops without being carried along. Toto uses his regular steps, with no exaggerated squat or lift. The independent Toto-on-Milo stack and explicit hand boost are unchanged.
- Animation Review → Milo balances on Toto plays the actual landing, hold, support loss, and recovery.
- Milo plants, chambers his knee, extends exactly on the existing kick event, then resets. Door, stone and guardian hit rules are unchanged.

## 2.9.1 — 11 Dec 2026
- Toto can balance on Milo and Milo can balance on Toto. Both directions have distinct original support art. Milo raises his hands and doesn’t automatically carry Toto sideways; Toto drops if Milo walks out from under him. The reverse stack and hand boost are unchanged. No third-party sprites or asset packs were added.

## 2.9.0 — 11 Dec 2026
- Temple Gate (round 01 only) uses a generated opaque WebP sandstone block on the existing platform collision grid and a separate painted jungle backdrop. No SVG or code-drawn terrain in round 01. Layout, collision, controls, and rooms 02–12 are unchanged.

## 2.8.0 — 11 Dec 2026
- Paul narrowed launch scope again: omit Worlds 2–5 from the menu entirely for now. The dedicated Level Select screen shows Jungle Temple’s 12 rooms only, with direct launches and session clear/relic markers. Future-world prototype data stays in source.

## 2.7.0 — 11 Dec 2026
- Paul approved the illustrated start menu and specified the launch scope: World 1 Jungle Temple, all 12 rooms, is the only playable world. Worlds 2–5 appear only on the level map with “Will develop in the future”; Crystal Caves prototypes stay in source only. Gameplay physics and Jungle Temple layouts are unchanged.

## 2.6.0 — 11 Dec 2026
- Opened Crystal Caves with four playable rooms, original faceted cave art, independent gate/plate pairs, two new review replays, and a direct World 2 picker. Rounds 17–24 remain unavailable.

## 2.5.0 — 11 Dec 2026
- Jungle Temple now has 12 playable rounds. Added glass, animated stone guardians, rear knockout, a caught-and-retry state, two cycling lifts, and four simulation review clips. Worlds 2–5 remain previews.

## 2.4.0 — 11 Dec 2026
- Eight playable Milo & Toto rooms; light/heavy plates, small-stone pushes, cracked doors and stone kicks. Live simulation replays in Animation review. Rounds 09–12 and worlds 2–5 are not playable yet.

## 1.2.0 — 8 Dec 2026 (levels 13–20)
- **Why:** owner, 8 Dec: "research about default game and make more rounds, maps." The reference has 20 levels + bonus; its second half brings switches, glass, two lifts and an alarm enemy.
- **New objects (ours):** latching floor switches (two-way on one gate; reversed gates), glass (blocks toys, not the flashlight), alarm watchmen who run for a wall bell (kick from behind or block his way). CHOICES 50–56.
- **New levels:** 13 Flip switch, 14 Shop window, 15 Alarm bell, 16 Shut the gate, 17 Display case, 18 Crate drop, 19 Switchback, 20 Last shift; each has 3 stars, a hint and a bot-recorded solve. Levels 1–12 and the bonus play exactly as before (their solves replay unchanged). Two new hall colours.
- **Bonus** is now the 21st level (id B01) and opens with all 60 stars.
- Editor: glass and switch tools; link works from switches.
- 75/75 tests (new: switch latch and reversed gate, glass sight, alarm run/ring, kick and gate stop him; 20 + bonus, 60 stars); typecheck; `pnpm release`: zip 1.81 MB, 49 files, checks 6/6.
- Not checked: the new levels by hand (only the bot has played them), the new drawings (switch, bell, glass, the running watchman) in a browser (owner playtests), real phones.

## 1.1.0 — 8 Dec 2026 (new look)
- **Why:** owner, 8 Dec, after playing ZOOM-BE on Poki: "background, UI, animation — all is missing".
- **Level art (ours, painted in code):** toy-block walls with ink outlines in 5 hall colours; each level painted with its own wall props, lamps and light; redrawn gate, cracked wall, lift, buttons, exit door; blocks continue past the level edges (no black bars). See CHOICES 43–46.
- **UI:** chunky outlined buttons/popups, illustrated title (logo, round play button), toy-block level cards, floating HUD with star panel, level intro. CHOICES 47.
- **Animation:** stars fly to the HUD, lamp flicker, dust, glows, shadows, confetti, shake when caught, screen fades. CHOICES 48.
- **Loading** in dev ~20 s → ~3 s (rig index bundled).
- 50/50 tests (new: only loaded pictures ship); typecheck; `pnpm release` (see below). Checked in the browser: title, select, levels 1, 9, 12, pause and win popups at 800×600, and title, select, level 3 at 375×812.
- Not checked: real phones and 60 fps with the painted level (one canvas texture per level, up to 1920×1088), every level by eye (props are placed by a seeded fit), Safari.

## 1.0.0 — 8 Dec 2026 (12 levels + bonus level)
- **Why:** the requirements' v1 scope is 12 levels plus a bonus level that opens with every star; 0.3.0 had the week-1 cut of 8.
- **New levels (ours, v1 objects only):** 9 Bridge (a held lift as a bridge), 10 Stack up (crate + Rumble + Pip tower; a crate holds the button), 11 Hide and seek (a pushed crate as a flashlight shield; the lift that moves by itself), 12 Two lifts (kick a crate onto the button while both ride), bonus 13 Night shift (everything). Each has 3 stars, a hint and a bot-recorded solve; levels 1–8 are byte-identical.
- **Bonus unlock:** all 36 stars of levels 1–12 (skips don't count); gold Bonus card with "★ 36"; win popup after level 12 says what is missing or offers "Bonus ▶"; star total "/ 39".
- Level Select picks 2–7 columns for the biggest cards (13 cards); `__pr.allStars()` test helper.
- 49/49 tests (new: bonus unlock, crate shield, self-moving lift); typecheck; `pnpm release`: zip 1.87 MB, 58 files, checks 6/6; pages build ships the SDK.
- Not checked: the new levels by hand (only the bot has played them), the Level Select layout on a real screen, real phones and 60 fps. Not uploaded to DareHop.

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
3. Level 8's timing and the new levels 9–13 need a hand playtest.
4. Upload 1.1.0 now, or after the playtest? Not uploaded to DareHop yet.
5. The new look: keep the toy-block walls and hall colours, or change direction?

## Next
Owner plays 1.1.0 (new look; levels 9–13, `?anim`) → one batch of level/animation fixes → upload with Coin packs after approval.
