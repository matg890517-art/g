# Zigzag Pilot — Coin packs

Suggested Coin packages for the DareHop developer console → Zigzag Pilot → **Coins** tab. The game lists whatever DareHop returns (up to 4), so these can change in the console at any time without a new build.

Rules followed (project rule COIN PACKS): each package fits inside one Credit pack (Handful 99, Pouch 549, Chest 1,199, Vault 2,599 Credits), bigger packages give more Coins per Credit, and the smallest buys the most common purchase (a run's first revives) about 3 times.

## Packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in this game |
| --- | --- | --- | --- | --- | --- | --- |
| `fuel-cell` | Fuel Cell | 99 | 1,000 | $0.99 | – | A run's first three revives (350) about 3 times, or one of the cheaper ships (Comet 1,200 after a level or two) |
| `cargo-crate` | Cargo Crate | 499 | 5,500 | $4.99 | about +9% | The Eclipse (3,200) and the Prism (1,800), with change |
| `star-vault` | Star Vault | 999 | 12,500 | $9.99 | about +24% | All five ships (9,200) and plenty of revives |

Normal play earns the same Coins: Fuel Cell ≈ clearing levels 1–9 (1,080), Cargo Crate ≈ levels 1–22 (5,500), Star Vault ≈ levels 1–34 (12,580). Buying saves time; the game can always be finished without buying.

## Earn and spend numbers it is based on

- **Classic clear:** 40 + 20 × (level − 1) coins (level 1: 40, level 72: 1,460; all 72 levels: 54,000). A crash pays the new part of the best %.
- **Big coins:** 5 each (Classic once per coin per level; Endless every coin).
- **Endless:** 1 coin per new 10 m of best distance.
- **Coin ad:** 150 coins for an ad watched to the end in the Coins window, 10 minutes apart, 5 a day (750 a day at most: less than Fuel Cell, and about the pay of clearing level 36 once).
- **Revive:** 50, doubling within a run; where DareHop shows ads, the first one in a run is by ad only (no Coin price next to it, 2 minutes after the last reward ad; 1.6.0), and it doesn't raise the price. A run's revives add up to 150 (2), 350 (3), 750 (4), 1,550 (5), 3,150 (6).
- **Ships:** Comet 1,200, Orbiter 1,400, Flux 1,600, Prism 1,800, Eclipse 3,200 (all five: 9,200). Vanguard is free.

## JSON to copy

```json
{"packages":[
  {"id":"fuel-cell","title":"Fuel Cell","credits":99,"coins":1000},
  {"id":"cargo-crate","title":"Cargo Crate","credits":499,"coins":5500},
  {"id":"star-vault","title":"Star Vault","credits":999,"coins":12500}
]}
```

## Open questions for the owner

1. Value per Credit: 1,000 Coins for 99 Credits is generous next to the earn rate (a 3-revive run costs 350). Lower it if packs should matter more.
2. A fourth package (Vault, 1,999 Credits → about 28,000 Coins, +40%) only makes sense if more things to buy are added; all five ships cost 9,200.
3. If revive or ship prices change, resize the packs from the table above.
