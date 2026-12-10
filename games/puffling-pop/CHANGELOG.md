# Puffling Pop changelog

One line per version. Earlier history: the project doc claude/puffling-pop-status.md.

- 1.2.2 (2026-12-09): smaller Mama and level badges on the map, moving bubble swaps, rising shell reloads, and a visible unused-shot bonus countdown on wins.
- 1.2.1 (2026-12-09): fixed Mama’s far eye when she smiles or blinks, and kept both eyes in sync during mood changes.
- 1.2.0 (2026-12-09): animated Mama and pufflings built from parts (`art/rig/`, then `pnpm rig`): blinking, breathing, looking at the aim, shooting bob, cheer/dance/sad moods, trapped pufflings wriggle/knock/get scared, freed pufflings fly to Mama for a hug; owner background on every screen; level select is the owner's island map (scrolls sideways, levels on its gold pads, stone star badges / padlock / gold crown badge for the next level, Mama by the next level, chapter sign follows the view); Mama's beak no longer covered by her eye patches; release script merge fix.
- 1.1.0 (2026-12-08): fire and fish (+3 shots) bubbles; free boosts rainbow (from L8) and long aim (from L4), 1 each per try; levels 21–40 = chapter 2 "Lighthouse Bay", level select pages by chapter; `?edit` level editor (paint, play test, bot check, copy level code); SVG art for the new bubbles (`pnpm art`); `pnpm release` fixed on Windows (root path, zip entry slashes).
- 1.0.0 (2026-12-08): added to the monorepo — glossy art pack v2, colourless pufflings (freed by a pop next to them or by falling), 20 levels, test switches, COIN_PACKS.md. Pages build ships the SDK as ./__darehop/sdk.js; SDK save key is now `puffling-pop:progress`.
