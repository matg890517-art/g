# Spin Rally — suggested Coin packs

Type these into the developer console's Coins tab. The game lists whatever `economy.getPackages()` returns, so prices can change later without a new build.

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys here |
|---|---|---|---|---|---|---|
| coins-small | Handful of Coins | 99 | 100 | $0.99 | — | 3 second chances at 30, or most of the first bat (120) |
| coins-bag | Bag of Coins | 499 | 550 | $4.99 | +10% | the Sunny and Mint Chip bats (320) and spare second chances |
| coins-chest | Chest of Coins | 999 | 1,250 | $9.99 | +25% | all 4 Coin bats (1,140) |
| coins-vault | Vault of Coins | 1,999 | 2,800 | $19.99 | +40% | every bat and a long supply of second chances |

Each package fits inside one Credit pack (Handful 99, Pouch 549, Chest 1,199, Vault 2,599 Credits).

## Earn / spend numbers behind it

| Earn | Coins |
|---|---|
| Arcade level, first clear | 20 (world's last level: 50) |
| Perfect (no point lost) | +50% |
| Arcade replay | 5 |
| Classic win | Easy 20 · Normal 35 · Hard 50 (×2 for best of 3) |
| Classic loss | 5 |

| Spend | Coins |
|---|---|
| Second chance (Classic) | free once per match, then 30, 60, 120 … |
| Bats | Sunny 120 · Mint Chip 200 · Lava 320 · Galaxy 500 (1,140 for all) |

- First clear of all 15 arcade levels pays 390 Coins (up to 585 with Perfects).
- The smallest package (100) equals about 5 arcade levels or 3 Normal classic wins. All 4 Coin bats (1,140) take the full arcade run plus about 22 Normal wins, so buying saves time but everything can be earned by playing.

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

1. Is 100 Coins for 99 Credits right, given the most common purchase (second chance) starts at 30? A 300-Coin small pack would make second chances nearly free.
2. Bats are looks only. If v1.1 grows to 30 bats, the vault pack should be re-sized against the full bat list.
3. Should Arcade get a paid help item? It can't be lost, so v1.0 has none.
