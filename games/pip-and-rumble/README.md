# Milo & Toto: Lost Treasure

The default game in the existing `pip-and-rumble` project. This reboot starts with one complete co-op puzzle room, **Temple Gate**. It keeps the original fixed-step collision and puzzle engine, with a new jungle setting and new character poses drawn from the approved title illustration.

Milo alone can shove the heavy stone into its socket. Toto can use it to jump into a crawl-height passage and activate the switch. Both explorers must return to the exit. A golden relic beyond the switch is optional.

## Play

- From the repo root: `pnpm dev pip-and-rumble`. Open the Vite URL with no special path or flags.
- Solo: **← / →** to move, **↑** to jump, **Q** to swap. Touch has on-screen controls.
- Same-keyboard co-op: **A/D/W** for Milo, **←/→/↑** for Toto. **Escape** pauses either mode.
- GitHub Pages: open the existing Pip & Rumble catalog slot, now displayed as Milo & Toto. There is no separate animation preview or legacy campaign in the build.

## Build and test

Run `pnpm test`, `pnpm typecheck`, and `pnpm build:pages` from this game directory. The test suite includes a complete Temple Gate solution plus the original engine regressions. For a local upload package run `pnpm release`; the package and repository slug stay `pip-and-rumble`.

The toy-factory source, assets and earlier level tests remain in Git for reference and engine regression coverage. They are not the default game and legacy art is not copied to the new build. This first room has no Coin shop or campaign progression.

### Original animation pass

The first Milo & Toto title illustration is the visual source of truth. The title mark is from that image; the full-body poses and the painted jungle backdrop were made for this version from that reference. No ZOOM-BE art, sounds, rigs or level data are included. The visual reference from the trilogy is a readable contrast between two characters and a strong pose on actions that change the room.

Temple Gate has a skippable entrance and a shared victory animation. In between, the run cycle advances by distance; contacts, passing steps, jump ascent, apex, descent and landing use distinct poses. Milo works his feet through a shove while Toto alternates reaches in the low passage. The renderer follows screen pixel density and uses a fine ink edge for both explorers. Gameplay and collision are unchanged. Escape or the on-screen button skips either scene; reduced-motion users go straight to play and results.
