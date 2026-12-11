# Milo & Toto: Lost Treasure

A twelve-room co-op platform puzzle in the existing `pip-and-rumble` project. Milo moves the heavy stones. Toto can jump higher and slip through low passages. They have to leave each room together.

| Room | What it teaches | Local / preview URL |
| --- | --- | --- |
| 01 · Temple Gate | Milo makes a step from a stone so Toto can reach a seal. | `?level=1` |
| 02 · Canopy Passage | Toto takes the upper trail to open Milo’s lower route. | `?level=2` |
| 03 · Sunstone Relay | Toto frees the stone, Milo seats it, and Toto reaches the final seal. | `?level=3` |
| 04 · The Helping Hand | Milo lifts Toto from cupped hands to an upper ledge. | `?level=4` |
| 05 · Moon Plate | Park a small stone on a light pressure plate. | `?level=5` |
| 06 · The Cracked Door | Break a blocked passage with Milo’s kick. | `?level=6` |
| 07 · Stone Across the Gap | Kick a small stone from a high ledge onto a plate below. | `?level=7` |
| 08 · Two Stones, One Gate | Seat different weights on two plates and leave together. | `?level=8` |
| 09 · Through the Glass | Stay below a lantern that can see through glass. | `?level=9` |
| 10 · Behind the Lantern | Read a moving patrol and knock it out from behind. | `?level=10` |
| 11 · Rising Steps | Ride the cycling lift and open the upper balcony. | `?level=11` |
| 12 · Sunstone Vault | Clear a patrol, weigh down a plate, and reach the vault together. | `?level=12` |


Each room hides an optional relic. Use the room picker anytime to jump straight to a room without replaying earlier ones, or choose **Next room** after a clear. The query parameters select the room at launch in the local or Pages build; DareHop starts at the first room. The five-world picker follows the campaign reference. Jungle Temple has all 12 playable rooms. Worlds 2–5 are not shown in the current build. The Crystal Caves prototypes remain in source and are not selectable or reachable by direct link.

## Start menu

The approved menu art is a clean background; Play, Levels, 2 Players and Settings are real buttons. Use Levels to open the illustrated Jungle Temple grid. Choose any tile to start that room directly. The map marks cleared rooms and found relics during the current session. Two-player mode requires a shared keyboard.

## Play

- From the repo root: `pnpm dev pip-and-rumble`. Open the Vite URL. Use `?level=1` through `?level=12` to start on the corresponding room’s title card.
- Solo: **← / →** to move, **↑** to jump, **Q** to swap. Touch has hold-to-move, jump, and character switch controls.
- Same-keyboard co-op: **A/D/W** for Milo and **←/→/↑** for Toto. **Escape** pauses either mode.
- In The Helping Hand, press **E** or tap **Boost** at the carved station. Press again before Toto grabs the ledge to lower him. The action works in solo and co-op.
- In rooms 06–07, 10 and 12, press **F** or tap **Kick** with Milo facing the target. In co-op, F controls Milo’s kick.
- Intro and shared victory are skippable; with reduced motion they are bypassed. No downloaded art, music or tools are needed to play the inlined HTML preview.

## Temple Gate art

Round 01 uses one generated sandstone bitmap repeated across its solid platforms, and a separate painted jungle backdrop. Both are opaque WebP assets. The existing collision grid and the other rooms are unchanged.

## Animation and feedback

The first Milo & Toto title illustration is the art reference for the backdrop and the original full-body poses. No ZOOM-BE art, sounds, rigs, or level data ship. The renderer follows screen pixel density and uses a fine ink edge for each hero. Contact poses, passing steps, jump ascent, apex, descent, and landing are separate; Milo works his feet through a shove, while Toto alternates reaches through low spaces.

Dust and compression distinguish a heavy stone settling from Toto landing. A seal changes color as soon as it activates, sends a short glint to the gate, and the exit distinguishes opening from fully open.

Open the Animation review link or append ?anim in local and Pages builds. See [animation coverage and gaps](docs/ANIMATION.md).

## Build and test

From this game directory run `pnpm test`, `pnpm typecheck`, and `pnpm build:pages`; for a local package run `pnpm release`. The tests cover twelve launch-room clears and four future-room prototype checks, solo-player restrictions and both-at-exit win conditions, animation states, and the original physics regressions. The repository and package slug stay `pip-and-rumble`.

The earlier toy-factory source and tests remain in Git for engine regression coverage only. They are not shipped as a second game.
