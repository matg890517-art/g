# Tumble Tanks — suggested Coin packages

Type these into the developer console → **Coins** tab. The game never hardcodes prices: its "Get Coins" popup lists whatever `economy.getPackages()` returns (and only shows when the game has the `economy.exchange` grant and the player is signed in; guests see "Log in to use Coins" there).

## Packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Tumble Tanks |
|---|---|---|---|---|---|---|
| `coins-small` | Handful of Coins | 99 | 150 | 0.99 | — | 3 repairs at 50, or the Bastion tank |
| `coins-bag` | Bag of Coins | 499 | 830 | 4.99 | +10% | the Skyhook (600) and 4 repairs, or ~16 repairs at 50 |
| `coins-chest` | Chest of Coins | 999 | 1,900 | 9.99 | +25% | all 3 tanks (1,100) and 16 repairs |
| `coins-vault` | Vault of Coins | 1,999 | 4,250 | 19.99 | +40% | ~85 repairs at 50 |

Each package fits inside one Credit pack (Handful 99 · Pouch 549 · Chest 1,199 · Vault 2,599 Credits), so a player never needs two Credit packs for one package.
Bonus check (coins per credit): 1.515 · 1.663 (+9.8%) · 1.902 (+25.5%) · 2.126 (+40.3%).

## Earn / spend numbers behind it (src/core/economy.ts)

| | Coins |
|---|---|
| Clear a level | 10 + 5 per star (15 / 20 / 25) |
| Clear a boss level (5, 10, 15, 20, 25, 30) | double: 30 / 40 / 50 |
| All 30 levels at 3 stars, first time through | 900 (24 × 25 + 6 × 50) |
| Coin ad in the Get Coins popup (where DareHop shows ads) | 25 each, 10 minutes apart, 5 a day = at most 125 a day |
| Repair after being wrecked | first one in each level free, then 50, 100, 200 … (doubles within the level). Where DareHop shows ads, the next one is by ad only (no Coin price shown with it, 2 minutes after the last reward ad); it does not raise the price |
| Tanks | Bastion 150 · Sapper 350 · Skyhook 600 (1,100 for all three) |
| Skip a level after 5 fails in a row | free, never sold |

- The most common purchase is a paid repair (50). The smallest package buys it 3 times.
- 150 Coins (the smallest package) = about **6 normal levels** of play at 3 stars (25 each), or 3 boss clears.
- The game can always be finished without buying: the first repair in every level is free, the Bastion is affordable from play after about level 5 (4 levels at 25 + the boss at 50), the Sapper after about level 17, and a level can be skipped free after 5 fails. The Skyhook needs some replays or a package: one first run at 3 stars pays 900, and all three tanks cost 1,100.

## JSON for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":150},
  {"id":"coins-bag","title":"Bag of Coins","credits":499,"coins":830},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":1900},
  {"id":"coins-vault","title":"Vault of Coins","credits":1999,"coins":4250}
]}
```

## Open questions for the owner

1. Since 0.6.0 Coins buy repairs and three tanks (150 / 350 / 600). Sell packages from day one? If not, leave the Coins tab empty: the game hides "Get Coins" when there are no packages.
2. Repair price 50 doubling — fine, or start at 30 like the hint price elsewhere?
3. Should a 3-star replay pay coins again (now: yes, every clear pays)? Farming level 1 gives 25 per ~30 s.
4. All three tanks cost 1,100 Coins and one first run at 3 stars pays 900. Keep it (the Skyhook is the thing a package buys early), or lower the Skyhook to 450 so one run pays for everything?
