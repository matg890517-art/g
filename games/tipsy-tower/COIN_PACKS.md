# Tipsy Tower — Coin packs (suggested)

For the developer console's **Coins** tab. Each package fits inside one Credit pack (≤ 99 / 549 / 1,199 / 2,599 Credits). The game never hardcodes these: its Coins popup lists whatever `economy.getPackages()` returns.

## 1. Packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Tipsy Tower |
|---|---|---|---|---|---|---|
| tipsy-small | Handful of Coins | 99 | 250 | $0.99 | — | the 3 paid hints of one stuck level (30 + 60 + 120 = 210), or 8 first paid hints on 8 levels |
| tipsy-bag | Bag of Coins | 499 | 1,400 | $4.99 | +11% | about 5 stuck levels' worth of hints |
| tipsy-chest | Chest of Coins | 999 | 3,150 | $9.99 | +25% | hints for a whole run of the hard levels |
| tipsy-vault | Vault of Coins | 1,999 | 7,000 | $19.99 | +39% | hints for the whole game, with room to spare (80 levels) |

Coins per Credit: 2.53 → 2.81 → 3.15 → 3.50.

## 2. Earn and spend

| Earn | Coins |
|---|---|
| Finish a level for the first time | 20 |
| Finish it again | 5 |
| First time with 3 stars (match the shortest route) | +10 |
| Watch an ad in the Coins popup (where DareHop shows ads) | 30, up to 5 a day, 10 minutes apart |

All 80 levels once, with 3 stars each: 80 × 30 = **2,400 Coins**.

| Spend | Coins |
|---|---|
| Hint (shows the next move of the shortest route from where you are) | first one per level free, then 30, 60, 120 … (doubles within the level, max 960) |
| Undo | always free |
| Skip a level | free after 5 falls or restarts on it, never sold |
| Revive | not used: a fall restarts the level and Undo takes back the move |

The smallest package (250) equals about 12 first clears, so buying saves time, but every level can be finished without buying: one free hint per level, free undo and the free skip.

## 3. JSON for the Coins tab

```json
{"packages":[
  {"id":"tipsy-small","title":"Handful of Coins","credits":99,"coins":250},
  {"id":"tipsy-bag","title":"Bag of Coins","credits":499,"coins":1400},
  {"id":"tipsy-chest","title":"Chest of Coins","credits":999,"coins":3150},
  {"id":"tipsy-vault","title":"Vault of Coins","credits":1999,"coins":7000}
]}
```

## 4. Open questions for the owner

- Hint price 30 (doubling): right for a puzzle whose first hint per level is free?
- Is a 4th (Vault) package worth listing for an 80-level game, or start with 3?
- Ops grants `economy.balance.read` + `economy.exchange` requested? Without them Coins stay in the player's save and the Coins popup shows only how to earn them.
