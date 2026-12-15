# 2048 — Coin packages

Live on dev.test.darehop.com since 2026-12-07 (2048 → Coins tab). Packages live on DareHop, not in the build:
the game reads them with `DareHop.economy.getPackages()`, so changing them needs no new version.

## 1. Packages

| Id | Title | Credits | Coins | What it buys in one game | Bonus |
|---|---|---|---|---|---|
| `chance` | One more chance | 20 ($0.20) | 100 | 1 second chance, or 2 extra undos (30 + 60) | – |
| `rescue` | Rescue pack | 55 ($0.55) | 300 | 2 second chances (100 + 200) | +9% |
| `comeback` | Comeback pack | 120 ($1.20) | 700 | 3 second chances (100 + 200 + 400) | +17% |
| `marathon` | Marathon pack | 249 ($2.49) | 1,500 | 4 second chances (100 + 200 + 400 + 800) | +20% |

## 2. The numbers behind them

- In-game prices double within one game: second chance 100 × 2ⁿ, extra undo 30 × 2ⁿ (`src/coins.ts`). Each pack
  buys exactly one more step of the second-chance ladder, with nothing left over.
- Base value 5 coins per Credit (100 coins = 20 Credits = $0.20 at 100 Credits per dollar); bigger packs give up to
  20% more.
- Earning, for scale: a normal 4×4 game ≈ 50–150 coins (the smallest pack ≈ one game of play); a game that reaches
  2048 ≈ 250–300 (57 from merges, 135 from first 512/1024/2048, ~100 from the score).
- Coin ad in the Coins popup (1.10.0): 30 coins for an ad watched to the end, 5 a day (150 at most), 10 minutes apart.
- Every pack fits the 549-Credit pack or less (DareHop Credit packs: 99 / 549 / 1,199 / 2,599).

## 3. Copy for the Coins tab

```json
{"packages":[
  {"id":"chance","title":"One more chance","credits":20,"coins":100},
  {"id":"rescue","title":"Rescue pack","credits":55,"coins":300},
  {"id":"comeback","title":"Comeback pack","credits":120,"coins":700},
  {"id":"marathon","title":"Marathon pack","credits":249,"coins":1500}
]}
```

## 4. Open questions for the owner

- The studio rule asks for bonus steps of about +10 / +25 / +40% and each package priced to one Credit pack; this
  set (chosen 6 Dec, sized to the in-game prices) has +9 / +17 / +20% and smaller prices. Kept as entered on DareHop.
