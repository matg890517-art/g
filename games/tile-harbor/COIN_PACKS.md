# Tile Harbor — Coin packs

The Coin packages for Tile Harbor's **Coins** tab in the DareHop developer console, as uploaded with 1.5.0 (`release/production-upload/Tile Harbor 1.5.0/coin-packages.json`). The game hardcodes no prices: tapping the Coin counter lists whatever `economy.getPackages` returns.

## 1. The packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys |
| --- | --- | --- | --- | --- | --- | --- |
| `coins-small` | Handful of Coins | 99 | 400 | $0.99 | — | Coral Sunset |
| `coins-bag` | Bag of Coins | 249 | 1,100 | $2.49 | about +9% | Coral Sunset + Misty Isles, or Moonlit Port |
| `coins-chest` | Chest of Coins | 499 | 2,400 | $4.99 | about +19% | all three themes (400 + 800 + 1,200) |

Open question: the other games price each pack at exactly one DareHop Credit pack (99, 549, 1,199, 2,599 Credits), so a Credit pack buys a Coin pack with nothing left over. Bag (249) and Chest (499) match no Credit pack, so a player always has Credits left over. These are the prices that were uploaded; changing them is the owner's call.

## 2. The earn/spend numbers behind them

| In the game | Coins |
| --- | --- |
| Adventure level, first clear | +40, plus 10 per star (50–70) |
| Adventure level, cleared again | +10 |
| Daily: Captain's Challenge | +100, plus 50 per streak day, up to +400 |
| Daily login Rewards (7 days) | +50, 100, 150, 200, 250, 300, 500 |
| Watch the Coin ad in the Coins popup | +50 (5 a day, 10 minutes apart: 250 at most, less than Handful of Coins) |
| Theme: Coral Sunset / Misty Isles / Moonlit Port | −400 / −800 / −1,200 (or unlocked in Adventure) |

Coins buy only themes, and every theme can also be unlocked by playing Adventure. Every mode can be played without buying. The numbers are in `src/screens.ts` (themes, daily login), `src/engine.ts` (`dailyReward`) and `src/offers.ts` (Coin ad).

## 3. Copy for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":400},
  {"id":"coins-bag","title":"Bag of Coins","credits":249,"coins":1100},
  {"id":"coins-chest","title":"Chest of Coins","credits":499,"coins":2400}
]}
```
