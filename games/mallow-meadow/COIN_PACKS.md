# Mallow Meadow — Coin packs

Suggested Coin packages for DareHop. Type them into the developer console: the game's page, **Coins** tab. DareHop stores them, not the game, so prices can change later without a new build. The game's Coins window lists whatever `economy.getPackages()` returns (up to 3).

Before these show up in the game, ops must grant `economy.balance.read` and `economy.exchange` (see the README, "Upload steps").

## 1. The packs

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Mallow Meadow |
| --- | --- | --- | --- | --- | --- | --- |
| `seed-pouch` | Seed Pouch | 99 | 600 | $0.99 | – | two +5 moves, or about 3 boosters |
| `flower-basket` | Flower Basket | 499 | 3,300 | $4.99 | about +10% | eleven +5 moves, or about 15 boosters |
| `greenhouse-chest` | Greenhouse Chest | 999 | 7,500 | $9.99 | about +25% | twenty-five +5 moves, or about 35 boosters |

- **One Credit pack each:** every package fits inside one of DareHop's Credit packs, so a player never needs two Credit packs for one package:

  | Package | Credits | Fits in | Credits left |
  | --- | --- | --- | --- |
  | Seed Pouch | 99 | Handful (99) | 0 |
  | Flower Basket | 499 | Pouch (549) | 50 |
  | Greenhouse Chest | 999 | Chest (1,199) | 200 |

- **Three packs only:** the Coins window shows 3. A fourth pack, for example "Garden Vault" at 1,999 Credits for 17,000 coins (about +40%), needs the window to show 4 first.

## 2. The numbers they are based on

| Spend | Coins |
| --- | --- |
| +5 moves on Out of Moves (the main purchase; the first one each day is free; where DareHop shows ads, one more per level for a watched ad, which does not change the price) | 300 |
| Booster: Breeze, Extra Moves | 150 |
| Booster: Trowel, Striped Seed | 200 |
| Booster: Garden Rake, Watering Can, Bomb Bulb | 250 |

| Earn | Coins |
| --- | --- |
| New player | 600 (once) |
| Each star when a level is won | 10 |
| First time a level is cleared | +20 |
| So a 3★ first clear / a 3★ replay | 50 / 30 |
| Coin ad in the Coins window (where DareHop shows ads) | 50 each, 10 minutes apart, 5 a day = at most 250 a day |

- **Smallest pack:** the Seed Pouch (600) buys the most common purchase, +5 moves, twice.
- **Playing instead of buying:** 600 coins is about 15 level wins at 40 coins each.
- **Base value:** about 6 coins per Credit, so +5 moves ≈ $0.50 and a booster ≈ $0.25–0.40.
- **The game can be finished without buying:** every level was won by the test bot without boosters or extra moves (`npm test`, R-L tests).

## 3. To copy

```json
{"packages":[
  {"id":"seed-pouch","title":"Seed Pouch","credits":99,"coins":600},
  {"id":"flower-basket","title":"Flower Basket","credits":499,"coins":3300},
  {"id":"greenhouse-chest","title":"Greenhouse Chest","credits":999,"coins":7500}
]}
```

## 4. Open questions for the owner

1. **Prices:** keep about 6 coins per Credit, or make coins cheaper (Stretchbug uses 10 per Credit) or dearer (2048 uses 5)?
2. **A fourth pack:** add Garden Vault (1,999 Credits)? The Coins window would need a 2 × 2 layout first.
3. **Spend prices:** +5 moves (300) and booster prices are still placeholders. If they change after playtests, resize these packs so the Seed Pouch still buys +5 moves twice.
4. **DareHop test mode:** its packs (10 Credits → 1,000 coins, 50 → 6,000) are test fakes. Don't use them as real prices: at that rate +5 moves costs 3 Credits.
