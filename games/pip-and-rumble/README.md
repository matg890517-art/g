# Milo & Toto: Lost Treasure

A three-room co-op platform puzzle in the existing `pip-and-rumble` project. Milo moves the heavy stones. Toto can jump higher and slip through low passages. They have to leave each room together.

| Room | What it teaches | Local / preview URL |
| --- | --- | --- |
| 01 · Temple Gate | Milo makes a step from a stone so Toto can reach a seal. | `?level=1` |
| 02 · Canopy Passage | Toto takes the upper trail to open Milo’s lower route. | `?level=2` |
| 03 · Sunstone Relay | Toto frees the stone, Milo seats it, and Toto reaches the final seal. | `?level=3` |

Each room hides an optional relic. Use the room picker anytime to jump straight to a room without replaying earlier ones, or choose **Next room** after a clear. The query parameters select the room at launch in the local or Pages build; DareHop starts at the first room. The full set is available from the picker.

## Play

- From the repo root: `pnpm dev pip-and-rumble`. Open the Vite URL. Use `?level=1`, `?level=2`, or `?level=3` to start on the corresponding room’s title card.
- Solo: **← / →** to move, **↑** to jump, **Q** to swap. Touch has hold-to-move, jump, and character switch controls.
- Same-keyboard co-op: **A/D/W** for Milo and **←/→/↑** for Toto. **Escape** pauses either mode.
- Intro and shared victory are skippable; with reduced motion they are bypassed. No downloaded art, music or tools are needed to play the inlined HTML preview.

## Animation and feedback

The first Milo & Toto title illustration is the art reference for the backdrop and the original full-body poses. No ZOOM-BE art, sounds, rigs, or level data ship. The renderer follows screen pixel density and uses a fine ink edge for each hero. Contact poses, passing steps, jump ascent, apex, descent, and landing are separate; Milo works his feet through a shove, while Toto alternates reaches through low spaces.

Dust and compression distinguish a heavy stone settling from Toto landing. A seal changes color as soon as it activates, sends a short glint to the gate, and the exit distinguishes opening from fully open.

Open the Animation review link or append ?anim in local and Pages builds. See [animation coverage and gaps](docs/ANIMATION.md).

## Build and test

From this game directory run `pnpm test`, `pnpm typecheck`, and `pnpm build:pages`; for a local package run `pnpm release`. The tests cover three complete solutions, solo-player restrictions and both-at-exit win conditions, animation states, and the original physics regressions. The repository and package slug stay `pip-and-rumble`.

The earlier toy-factory source and tests remain in Git for engine regression coverage only. They are not shipped as a second game.
