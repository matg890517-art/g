# Milo & Toto: Lost Treasure

A twelve-room co-op platform puzzle in the existing `pip-and-rumble` project. Milo moves the heavy stones. Toto can jump higher and slip through low passages. They have to solve each room and claim the treasure together.

| Room | What it teaches |
| --- | --- |
| 01 · Temple Trail | Milo makes a step from a stone so Toto can reach a seal. |
| 02 · Canopy Passage | Toto takes the upper trail to unlock the reward. |
| 03 · Sunstone Relay | Toto frees the stone, Milo seats it, and Toto reaches the final seal. |
| 04 · The Helping Hand | Milo lifts Toto from cupped hands to an upper ledge. |
| 05 · Moon Plate | Toto holds the west plate; Milo anchors the east plate. |
| 06 · The Cracked Barrier | Break a blocked passage with Milo’s kick. |
| 07 · Stone Across the Gap | Kick a small stone from a high ledge onto a plate below. |
| 08 · Two Stones, One Treasure | Seat different weights on two plates and claim the chest. |
| 09 · Through the Glass | Stay below a lantern that can see through glass. |
| 10 · Behind the Lantern | Read a moving patrol and knock it out from behind. |
| 11 · Rising Steps | Ride the cycling lift and open the upper balcony. |
| 12 · Sunstone Vault | Clear a patrol, weigh down a plate, and reach the vault together. |


Each room hides an optional relic. Use the room picker anytime to jump straight to a room without replaying earlier ones, or choose **Next room** after a clear. The player build always opens on the title menu. Pick any room from Level Select. The game saves completed rooms and found relics. Jungle Temple has all 12 playable rooms. Worlds 2–5 are not shown in the current build. The Crystal Caves prototypes remain in source for studio tests, but are not compiled into player builds.

## Start menu

The approved menu art is a clean background; Play, Levels and Settings are real buttons. Use Levels to open the illustrated Jungle Temple grid. Choose any tile to start that room directly. The map marks cleared rooms and found relics across visits when storage is available. Play and Level Select both start local co-op on a shared keyboard.

## Play

- From the repo root: `pnpm dev pip-and-rumble`. Open the Vite URL and use Level Select to start a room.
- Same-keyboard co-op: **A/D/W** for Milo and **←/→/↑** for Toto. **Escape** pauses both players. Walk into the other explorer to slowly push them without swapping sides; jump over them where there’s room.
- In The Helping Hand, press **E** at the carved station. Press again before Toto grabs the ledge to lower him.
- In rooms 06–07, 10 and 12, press **F** with Milo facing the target.
- Intro and shared victory are skippable; with reduced motion they are bypassed. No downloaded art, music or tools are needed to play the inlined HTML preview.

## Generated Jungle Temple art

The playable campaign uses generated raster artwork for environments and gameplay objects, including the foreground tile, ledges, shutters, wooden stoppers, pushable stones, pressure plates, seals, the guardian and beam, the lift, the relic, and the treasure chest. New kick, boost, and paired celebration frames are also generated from Milo and Toto’s approved design. Canvas code places, clips, fades, and transforms authored images; it does not paint these objects or limbs.

The chest is not a door or a collision object. It opens only after the original puzzle condition is met and both heroes have assembled. Shutters and stoppers that are part of the puzzle still block movement.

## Animation and feedback

The first Milo & Toto title illustration is the art reference for the backdrop and the original full-body poses. No ZOOM-BE art, sounds, rigs, or level data ship. The renderer follows screen pixel density and uses a fine ink edge for each hero. Contact poses, passing steps, jump ascent, apex, descent, and landing are separate; Milo works his feet through a shove, while Toto alternates reaches through low spaces.

Dust and compression distinguish a heavy stone settling from Toto landing. A seal lights up when it activates; the treasure changes from closed to open with both heroes present.

The player build does not ship animation review, debug launch switches, the mock SDK, or prototype room content. The standalone browser build saves progress locally. See [animation coverage](docs/ANIMATION.md) for the source-side inventory.

## Vite + Phaser 4

Vite builds the game. The live Jungle Temple uses a Phaser 4 Canvas scene, display list, frame clock, and a texture composed from the painted game layers. The fixed-step simulation remains the source of truth for collision, controls and puzzle rules, and runs without Phaser in regression tests. The accessible menu and HUD are HTML.

## Build and test

From this game directory run `pnpm test`, `pnpm typecheck`, and `pnpm build:pages`; for a local package run `pnpm release`. The tests cover twelve launch-room clears and four future-room prototype checks, character-specific abilities and both-at-treasure win conditions, animation states, and the original physics regressions. The repository and package slug stay `pip-and-rumble`.

The earlier toy-factory source and tests remain in Git for engine regression coverage only. They are not shipped as a second game.
