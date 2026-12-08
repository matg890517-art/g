# Pip & Rumble — suggested Coin packs (v0.1.0 → v1.0.0)

Ready to type into the developer console's **Coins** tab. The game never shows prices of its own: its Coins popup lists whatever `economy.getPackages()` returns, so these can change in the console without a new build.

## 1. Suggested packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in this game |
|---|---|---|---|---|---|---|
| `coins-small` | Handful of Coins | 99 | 120 | $0.99 | — | 3 "watch the solution" (40), or 4 rewinds (30) |
| `coins-bag` | Bag of Coins | 499 | 660 | $4.99 | about +10% | 16 solutions, or 22 rewinds |
| `coins-chest` | Chest of Coins | 999 | 1,500 | $9.99 | about +25% | 37 solutions, or 50 rewinds |

Each fits inside one Credit pack (Handful 99, Pouch 549, Chest 1,199), so nobody has to buy two Credit packs for one Coin package.

## 2. The numbers behind it

**Earn (normal play)**
- First clear of a level: **+20 Coins**.
- Each star the first time it is collected: **+5 Coins** (3 per level).
- Whole v1.0 (8 levels, all 24 stars): **280 Coins**.

**Spend (help, all optional)**
- Text hint: free, every level.
- Watch the solution (the level plays itself, then restarts): **40 Coins**, doubling within the same level visit (40 → 80 → 160).
- Rewind 3 seconds after being caught: **first one free** every level visit, then **30 Coins**, doubling (30 → 60 → 120).
- Skip a level: free after 5 fails, never sold.

**Sizing**
- The smallest package buys the most common purchase 3 times (3 × 40 = 120 Coins).
- 120 Coins is about **3–4 levels of normal play** (35 per level with all stars). Buying saves time; the game can always be finished without buying (free hint, free first rewind, free skip after 5 fails).
- Coins per Credit: small 1.21, bag 1.32 (+10%), chest 1.50 (+24%).

## 3. JSON for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":120},
  {"id":"coins-bag","title":"Bag of Coins","credits":499,"coins":660},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":1500}
]}
```

## 4. Open questions for the owner
1. **Three packages, not four.** With 8 levels in v1.0, a Vault-size package (1,999 Credits → about 3,400 Coins) is more than anyone could spend. Add it when v1.1 brings 12 levels and the bonus level, if you want the full set.
2. Prices of help (40 / 30, doubling) are Claude's first guess; change them after the owner playtest. If they change, the package sizes above should follow (smallest = 3 × the most common purchase).
3. The game needs the ops grants `economy.balance.read` and `economy.exchange` to use DareHop Coins. Without them (and for guests) Coins are kept in the game save and the popup says "earn Coins by clearing levels".
