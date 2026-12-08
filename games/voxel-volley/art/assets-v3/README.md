# Voxel Volley — V3 / rounded arcade UI

Revised to follow the Home, Battle HUD, Victory and Hangar concept screens: rounded, smooth glossy arcade controls, not voxel blocks. The voxel aesthetic is reserved for tanks, terrain and gameplay effects. No screenshot-cropped UI is included. All 131 PNGs are individual RGBA sprites with transparent exterior padding; 126 also have SVG masters. Text is not baked into buttons, pills, panels, badges or meters.

## Inventory
- `buttons/` (59): rounded normal/pressed square, compact and wide shapes; eight palettes, disabled controls, larger CTA variants, tabs and green price buttons.
- `icons/` (28): standalone rounded and shaded symbols, coin, stars, rockets and alternate grouped cluster bomblets; tank portraits.
- `panels/` (9): health cards, coin pill, readout pills, victory panel, curved ribbon, upgrade panel and row.
- `meters/` (7): separate green/red health and fuel fills, empty track, ten-step track, individual filled and empty level segments.
- `badges/` (1): blank independent circular counter badge.
- `tanks/` (8): new standalone green front render, red recolor, revised vector rear/chassis/turret assets.
- `world/` (11): revised shaded voxel prop artwork.
- `effects/` (6): revised illustrative explosion frames, muzzle flash and trajectory marker.
- `branding/` (2): refreshed vector logo and the original independently generated app icon, padded to 1024x1024.

## Integration
Use PNGs at their logical sizes or smaller; most controls have 3x PNG exports and symbols have 4x exports. Use SVG for scalable UI where available. For arbitrary widths, apply 9-slice or reproduce the SVG geometry with fixed corner radii; do not stretch the rounded corners. The PNGs include transparent padding, documented as `alpha_bounds` in the manifest. Match the reference's typography using a rounded heavy font (e.g. Baloo 2 ExtraBold, obtained separately), white fill and dark #1D2236 stroke; keep all labels, prices, health and badge counts dynamic. No fonts are bundled.

Cluster example: place `buttons/button_blue_square_normal.png` behind `icons/cluster.png`, render “Cluster” in the lower portion, and add `badges/counter_yellow.png` as an independent overlay on the upper-right. Render the count in dark text. Keep the parent overflow visible and reserve space beyond the button. The alternative `icons/cluster_bomblets.png` matches the grouped explosive icon shown in one of the earlier HUD designs. Use the same layer approach for Rocket.

Health cards: place the independent tank portrait at the left, dynamic name and percentage, and a separately clipped `meters/health_green_fill.png` or `meters/health_red_fill.png` in the empty track. Fuel and level meters use the corresponding independent fill or ten segments; don't bake values into the art.

## Scope and limits
The UI is a newly rendered rounded vector interpretation of the original designs, not an exact pixel copy. The previous vector icon/prop geometry was retained where appropriate and reshaded. The green front tank is a new generated 2D illustration; the red front tank is a color-mapped variant. The rest of the tank/terrain art is revised 2D vector art rather than new photorealistic or 3D meshes. They do not have engine-tested pivots or matched 3D topology. The logo remains a vector interpretation, while the original independent app icon is preserved. No background-filled screenshot sprites are included. The preview uses example text, not bundled button text. Preview typography is a local stand-in, not the proposed runtime font.
