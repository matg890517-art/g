# Voxel Volley UI layer recipes

Use the rounded arcade UI for menus/HUD; voxel geometry belongs to the 3D gameplay world.
Keep all labels, values and counts as runtime text. Do not bake dynamic values into sprites.

## Special shell button (Rocket / Cluster)
1. Blank base: `art/assets-v3/buttons/button_blue_square_normal.png`
2. Icon: `art/assets-v3/icons/rocket.png` or `cluster.png` / `cluster_bomblets.png`
3. Label: runtime text, Baloo 2 ExtraBold, white with `#1D2236` outline
4. Counter: `art/assets-v3/badges/counter_yellow.png` plus live number
5. Place badge at upper-right with overflow visible; do not crop it into the button bounds.

## Health card
1. Background: `panels/health_card_player.png` or `health_card_enemy.png`
2. Portrait: `icons/player_tank_portrait.png` or `enemy_tank_portrait.png`
3. Name and percent: live text
4. Track: `meters/meter_track.png`
5. Fill: `meters/health_green_fill.png` or `health_red_fill.png`, clipped to the current percentage.

## Fuel / upgrade meter
- Fuel: `meter_track.png` + `fuel_green_fill.png`, set fill width from 0–100%.
- Upgrade: use `level_segment_filled.png` and `level_segment_empty.png` or `level_track_10.png`.
- Keep all ten segments equal width and gaps consistent.

## Coin counter
- Background: `panels/coin_counter.png`
- Icon: `icons/coin.png`
- Balance: live text
- Plus action: `icons/plus.png` over a square button.

## Hangar upgrade row
- Panel: `panels/upgrade_panel.png` + `panels/upgrade_row.png`
- Icon: armor / firepower / fuel
- Label, level and price: live text
- Progress: ten independent segments
- Purchase: `buttons/button_green_price_normal.png` + coin icon + price.

## Victory popup
- `panels/popup_cream.png` + `panels/victory_banner.png`
- Three `icons/star_gold.png`
- `panels/pill_short.png` + coin icon + dynamic reward
- Green / blue / white buttons for Next mission / Play again / Missions.

## 9-slice
Use the project's `source-reference/src__ui__kit.ts` for the exact border-image slice settings.
SVG masters are preferred for responsive 9-slice UI. Use the original PNGs for simple fixed-size
placements. Do not stretch rounded corners.
