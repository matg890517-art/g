# Tumble Tanks — Textless Map UI Assets

This pack is based on the approved three-world map references. The original Tumble Tanks logo is preserved unchanged. Every other included asset is free of baked-in words, labels, and level numbers.

## Folders
- `logo/`: original logo, unchanged.
- `header/`: blank world-title bar and blank coin/star counter frames.
- `buttons/`: navigation, coin, plus, sound, pause, and blank colored button assets.
- `worlds/`: Green Ridge, Dust Flats, and Frost Peaks panorama backgrounds, with no nodes or UI.
- `map/nodes/`: cleared, current, locked, boss, and plain level node bases without numbers.
- `map/path/`: dotted path segment.
- `icons/`: separate filled star, empty star, lock, and boss skull.
- `panels/`: blank popup/card panels.
- `source_sheets/`: source atlases for reference.

## Integration notes
1. Draw the background panorama first.
2. Draw the path and node bases above the background.
3. Overlay star, lock, and boss icons as separate elements.
4. Render level numbers, world names, coin counts, and all other dynamic text in the game using the UI font.
5. Use `current_orange.png` for the active level, `cleared_green.png` for completed levels, and `locked_grey.png` for unavailable levels. The node images contain no digits or embedded text.

All cropped PNGs retain alpha transparency.
