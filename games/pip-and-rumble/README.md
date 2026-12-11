# Milo & Toto: Lost Treasure

The default game in the existing `pip-and-rumble` project. This reboot starts with one complete co-op puzzle room, **Temple Gate**. It keeps the original fixed-step collision and puzzle engine, with a new jungle setting and new animated cutout characters made from the supplied art.

Milo alone can shove the heavy stone into its socket. Toto can use it to jump into a crawl-height passage and activate the switch. Both explorers must return to the exit. A golden relic beyond the switch is optional.

## Play

- From the repo root: `pnpm dev pip-and-rumble`. Open the Vite URL with no special path or flags.
- Solo: **← / →** to move, **↑** to jump, **Q** to swap. Touch has on-screen controls.
- Same-keyboard co-op: **A/D/W** for Milo, **←/→/↑** for Toto. **Escape** pauses either mode.
- GitHub Pages: open the existing Pip & Rumble catalog slot, now displayed as Milo & Toto. There is no separate animation preview or legacy campaign in the build.

## Build and test

Run `pnpm test`, `pnpm typecheck`, and `pnpm build:pages` from this game directory. The test suite includes a complete Temple Gate solution plus the original engine regressions. For a local upload package run `pnpm release`; the package and repository slug stay `pip-and-rumble`.

The toy-factory source, assets and earlier level tests remain in Git for reference and engine regression coverage. They are not the default game and legacy art is not copied to the new build. This first room has no Coin shop or campaign progression.
