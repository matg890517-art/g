# Stretchbug — Coin packs

The Coin packages to enter on Stretchbug's **Coins** tab in the DareHop developer console. They follow the project rule "COIN PACKS". The game hardcodes no prices: its Coins popup lists whatever `economy.getPackages` returns, in the console's order, and shows the first 3.

## 1. The packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Stretchbug |
| --- | --- | --- | --- | --- | --- | --- |
| `coins-small` | Handful of Coins | 99 | 250 | $0.99 | — | 10 Hint steps (3 full Hints), or 25 Undos |
| `coins-bag` | Bag of Coins | 499 | 1,400 | $4.99 | about +11% | 56 Hint steps (18 full Hints) |
| `coins-chest` | Chest of Coins | 999 | 3,150 | $9.99 | about +25% | 126 Hint steps (42 full Hints) |

How the packages line up with DareHop's Credit packs:
- Each one fits inside a single Credit pack:
  - Handful ($0.99) = 99 Credits;
  - Pouch ($4.99) = 549;
  - Chest ($9.99) = 1,199.
- So a player never has to buy two Credit packs for one Coin package.
- The base rate is about 2.5 Coins per Credit, and the bigger packages give more Coins per Credit.

There is no fourth "Vault" package: the popup shows 3 packages, and the Chest already covers a full Hint on almost half the game.

## 2. The earn/spend numbers behind them

| In the game | Coins |
| --- | --- |
| Welcome gift | +50 (once) |
| Clear a level | +5 / +10 / +15 for 1 / 2 / 3 stars; a replay pays only the difference |
| Everything playing can earn | 1,500 (100 levels × 15) + 50 |
| Coin ad in the Coins popup (where DareHop shows ads) | +30 each, 10 minutes apart, 5 a day = at most 150 a day |
| Undo, one slide back | −10 |
| Hint, one step (⅓ of the solution) | −25 (where DareHop shows ads, one step per visit to a level for a watched ad; the price stays the same) |
| Full Hint (all 3 steps) | −75 |

**Playing still finishes the game:**
- The smallest package equals about 17 levels cleared at 3 stars. The Bag equals about 93, and the Chest about 210.
- Buying saves time, but every level can be solved without buying, and play keeps earning Coins.

## 3. Copy for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":250},
  {"id":"coins-bag","title":"Bag of Coins","credits":499,"coins":1400},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":3150}
]}
```

## 4. Open questions for the owner

- **Retiring the test packages:** saving this list retires the test packages now on the Coins tab (1,000 Coins / 10 Credits, 6,000 / 50, 7,500 / 50). A package left out of the list is retired.
- **Price levels:** the Undo (10) and Hint (25) prices are still first guesses. The planned Coins update may change them, for example prices that double within a level. If so, these packages should be resized with them.
- **Earlier suggestion replaced:** the Bag 50 → 500 / Jar 99 → 1,200 / Chest 249 → 3,500 set suggested on 6 Dec is replaced by this one. The new project rule asks each package to match a Credit pack price, with the bonus steps shown above.
