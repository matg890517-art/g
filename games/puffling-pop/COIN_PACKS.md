# Puffling Pop — suggested Coin packs

Type these into the developer console, **Coins** tab. The game never shows prices of its own: its Coins popup lists whatever `economy.getPackages()` returns, so prices can change later without a new build.

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Puffling Pop |
|---|---|---|---|---|---|---|
| `coins-small` | Handful of Coins | 99 | 100 | 0.99 | — | 3 hints, or 2 extra-shot revives (first paid price) |
| `coins-bag` | Bag of Coins | 499 | 550 | 4.99 | about +9% | 18 hints, or 13 revives |
| `coins-chest` | Chest of Coins | 999 | 1,250 | 9.99 | about +24% | 41 hints, or 31 revives |
| `coins-vault` | Vault of Coins | 1,999 | 2,800 | 19.99 | about +39% | 93 hints, or 70 revives |

Each package fits inside one Credit pack (Handful 99, Pouch 549, Chest 1,199, Vault 2,599 Credits).

## Earn and spend numbers behind it

| | Coins |
|---|---|
| Welcome gift (once) | +50 |
| Winning a level: each new star (first clear or a better result) | +10 per star (up to +30) |
| Winning a level again without a new star | +5 |
| Coin ad in the Coins popup (where DareHop shows ads) | +15, up to 5 a day, 10 minutes apart |
| Each chapter (20 levels) at 3 stars | about +600 (both chapters, 40 levels: about +1,200) |
| Hint: first one in each try of a level | free |
| Hint: paid ones in the same try | 30, then 60, 120, … (doubles) |
| +5 shots when out of shots: first one in each try | free |
| +5 shots for a watched ad, after the free one | free, once per try; the price below stays |
| +5 shots: paid ones in the same try | 40, then 80, 160, … (doubles) |
| Skip a level after 5 failed tries | free, never sold |
| Swap current and next bubble | always free |
| Rainbow bubble and long aim (1 each per try) | free, never sold |

- A normal win earns about 25 Coins, so the smallest package (100 Coins) equals about 4 levels of play.
- Every level can be finished without buying: one free hint and one free +5 shots per try, and a free skip after 5 tries.
- There is no undo in a bubble shooter, so the usual "undo always free" rule does not apply.

## JSON for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":100},
  {"id":"coins-bag","title":"Bag of Coins","credits":499,"coins":550},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":1250},
  {"id":"coins-vault","title":"Vault of Coins","credits":1999,"coins":2800}
]}
```

## Open questions for the owner

1. Are 30 (hint) and 40 (+5 shots) the right first paid prices? They are close to one level's earnings.
2. Should the welcome gift of 50 Coins also go to signed-in players' DareHop balance (it does now, once, via `coinsDelta`)?
3. Keep four packages, or drop the Vault for a game this size?
