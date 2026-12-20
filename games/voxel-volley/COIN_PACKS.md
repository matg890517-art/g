# Voxel Volley — suggested Coin packs

Type these into the developer console → **Coins** tab. The game never hardcodes prices: its Coins popup lists whatever `economy.getPackages()` returns, so prices can change later without a new build.

## 1. Packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in this game |
|---|---|---|---|---|---|---|
| `coins-small` | Handful of Coins | 99 | 150 | $0.99 | — | 3 repairs (50) or 5 Perfect Shots (30) |
| `coins-bag` | Bag of Coins | 499 | 830 | $4.99 | about +10% | Armor 0 → 3 (540) and a Sky skin (250) |
| `coins-chest` | Chest of Coins | 999 | 1,900 | $9.99 | about +25% | Firepower 0 → 5 (1,300) and a Sunset skin (400) |
| `coins-vault` | Vault of Coins | 1,999 | 4,250 | $19.99 | about +40% | Every skin (2,150) and Fuel tank 0 → 5 (1,300) |

Each package fits inside one Credit pack (Handful 99 · Pouch 549 · Chest 1,199 · Vault 2,599), so a player never needs two Credit packs for one Coin package.

## 2. Earn / spend numbers behind it

| Earn | Coins |
|---|---|
| Win a mission | 50 + 20 per star (70 / 90 / 110) |
| First win of a mission | +50 |
| Lose a mission | 10 |
| First pass through the 25 missions (about 2 stars each) | about 3,500 |
| Daily chest, 7 days in a row (a missed day starts over) | 30 · 40 · 50 · 60 · 80 · 100 · 200 = 560 a week |
| Coin ad in the Coins popup (where DareHop shows ads) | 50 each, 10 minutes apart, 5 a day = at most 250 a day |

| Spend | Coins |
|---|---|
| Perfect Shot (whole shot path with wind) | 1st per battle free, then 30 · 60 · 120 … |
| Repair (+40% health after your tank is destroyed) | 1st per battle free, then 50 · 100 · 200 … (where DareHop shows ads, the next one is by ad only, with no Coin price shown next to it, 2 minutes after the last reward ad; it does not raise the price) |
| Skip a mission | free after 5 losses in a row on it, never sold |
| Upgrade (Armor, Firepower, Fuel tank; levels 1–10) | 100 + 80 × current level (100, 180, 260 … 820); one stat to 10 = 4,600 |
| Skins | Olive free · Sky 250 · Sunset 400 · Night 600 · Gold 900 |

Normal play earns the same Coins as: small ≈ 1.5 wins · bag ≈ 8 wins · chest ≈ 19 wins · vault ≈ 40 wins. Buying saves time; every mission can be won without buying (free Perfect Shot, free repair and free skip in every battle).

## 3. JSON for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":150},
  {"id":"coins-bag","title":"Bag of Coins","credits":499,"coins":830},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":1900},
  {"id":"coins-vault","title":"Vault of Coins","credits":1999,"coins":4250}
]}
```

## 4. Open questions for the owner

1. Upgrades are the big Coin sink (13,800 to max all three). Keep the max at 10, or cap at 5 for v1.0 so Coins stay useful longer?
2. Should the first repair per battle stay free, or free only once per day?
3. The game needs the ops grants `economy.balance.read` and `economy.exchange` for DareHop Coins. Without them (and for guests) Coins live in the save and the Coins popup shows no packs (guests get "Log in to use Coins" and a Log in button there). Guest Coins move to the DareHop balance once, at the first start after a login.
