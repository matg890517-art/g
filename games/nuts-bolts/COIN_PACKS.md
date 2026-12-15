# Nuts & Bolts — Coin packs

The Coin packages on Nuts & Bolts' **Coins** tab in the DareHop developer console (set there on 7 Dec 2026). Diamonds are this game's DareHop Coins. The game hardcodes no prices: its Diamond Shop lists whatever `economy.getPackages` returns.

## 1. The packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys |
| --- | --- | --- | --- | --- | --- | --- |
| `pocket` | Pocket of Diamonds | 99 | 150 | $0.99 | — | 3 boosters, or 2 continues |
| `toolbox` | Toolbox of Diamonds | 549 | 900 | $4.99 | about +8% | 18 boosters, or 12 continues, or 9 Hammers |
| `workbench` | Workbench of Diamonds | 1,199 | 2,100 | $9.99 | about +16% | 42 boosters, or 28 continues, or 21 Hammers |
| `warehouse` | Warehouse of Diamonds | 2,599 | 5,100 | $19.99 | about +30% | 102 boosters, or 68 continues, or 51 Hammers |

Each price is exactly the Credits in one DareHop Credit pack: Handful ($0.99) = 99, Pouch ($4.99) = 549, Chest ($9.99) = 1,199, Vault ($19.99) = 2,599 (100 Credits per dollar plus the packs' bonuses). So one Credit pack buys one diamond pack with nothing left over. Recheck if ops changes the rate or the Credit packs.

## 2. The earn/spend numbers behind them

| In the game | Diamonds |
| --- | --- |
| Welcome gift | +50 (once) |
| Win a level | +5 |
| Watch an ad in the Diamond Shop | +25 (10 minutes apart, 5 a day: 125 at most, less than Pocket of Diamonds) |
| Undo, Unscrew, +1 Hole | −50 |
| Hammer | −100 |
| +1 min (Time level) / +5 moves (Move level) | −75, or once per attempt a watched ad |

Every package is a multiple of 50 and 75, so it spends evenly. Every level can be won without buying.

## 3. Copy for the Coins tab

```json
{"packages":[
  {"id":"pocket","title":"Pocket of Diamonds","credits":99,"coins":150},
  {"id":"toolbox","title":"Toolbox of Diamonds","credits":549,"coins":900},
  {"id":"workbench","title":"Workbench of Diamonds","credits":1199,"coins":2100},
  {"id":"warehouse","title":"Warehouse of Diamonds","credits":2599,"coins":5100}
]}
```
