# Milo & Toto: Jungle Preview

This dry-route redesign of the standalone browser prototype has six playable rooms: **Jungle Courtyard**, **Sunlit Ruins**, **Sunken Terrace**, **Spike Corridor**, **Twin Gatehouse**, and **Mossy Archway**. It does not replace the Phaser campaign or change the FairPlay release package.

- Serve this directory over HTTP and open `index.html`, or open `chapter-one.html` for direct access to all six levels.
- Solo: arrow keys, Down to act, Space to switch heroes. Local two-player mode is in Pause: Toto uses WASD and Milo uses the arrow keys. R restarts.
- Run all room replays from this directory: `node tests/courtyard-replay.cjs && node tests/sunlit-replay.cjs && node tests/chapter-replay.cjs`.
- The main project's Pages build copies this prototype to `games/milo-and-toto/jungle-preview/` after auditing the existing campaign. The normal release build does not copy it.

The adapted Emerald Ruins assets are credited in `emerald/CREDITS.txt`.
