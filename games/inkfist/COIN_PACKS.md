# Inkfist — suggested Coin packages

Type these into the developer console's Coins tab. The game never shows a price of its own: its Coins popup lists whatever `economy.getPackages()` returns.

The package list is the same as in 0.1–0.3: nothing changes or retires in the console. What 1.0 adds is a second use for Coins, the Dojo talents.

## 1. Packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Inkfist |
|---|---|---|---|---|---|---|
| coins-handful | Handful of Coins | 99 | 250 | $0.99 | — | the first 3 levels of one talent (190), or 2 extra get-ups at the first price (100) |
| coins-pouch | Pouch of Coins | 499 | 1,400 | $4.99 | +11% | levels 1–5 of two talents (2 × 550) plus 3 first-price get-ups |
| coins-chest | Chest of Coins | 999 | 3,150 | $9.99 | +25% | one talent from 0 to max (1,640), levels 1–5 of two more (1,100) and 4 get-ups |
| coins-vault | Vault of Coins | 1,999 | 7,050 | $19.99 | +40% | every talent maxed (6,560) with about 500 to spare |

Each package fits inside one Credit pack (99 / 549 / 1,199 / 2,599 Credits).

## 2. Numbers behind it (1.0)

Earn (from `src/core/data/*.json` and bot runs at seeds 1–10, no talents):

| Source | Coins |
|---|---|
| Inkling knockout | 3 |
| Quill knockout | 4 |
| Blot Guard knockout | 6 |
| Brush Brute knockout | 8 |
| Ink Warlord | 60 |
| Vase / crate broken | 0–3 / 1–4 |
| Stage clear bonus | 50 first time, 15 after |
| One full stage, first clear (stage 1 → 7) | ≈ 80, 90, 105, 105, 115, 130, 140 |
| One replay of a stage | ≈ 45–105 (about 75 on average) |
| Coin ad in the Coins popup (where DareHop shows ads) | 50 each, 10 minutes apart, 5 a day = at most 250 a day |

A first playthrough of all 7 stages earns about 770 Coins. Coins found in a run are kept even when the run ends.

Spend:

| Item | Price |
|---|---|
| Get-up (revive) at 0 HP | first one each stage free; then 100, 200, 400… Coins, doubling within the stage (where DareHop shows ads, one more per stage for a watched ad; it does not raise the price) |
| Dojo talent, each of 4 (Sturdy Paper +8% health, Heavy Ink +6% damage, Herbal Kits +15% kit healing, Steady Stance +2.5% block) | levels 1–8 cost 30, 60, 100, 150, 210, 280, 360, 450 (1,640 per talent, 6,560 for all four maxed) |

The smallest package (250) buys the most common purchase 2–3 times: a talent level early on (30–100) or a paid get-up (100). It equals about 3 replays of a stage. Maxing every talent from play alone takes about 75 replays after the first playthrough; buying saves time, but every stage can be finished without talents or buying (the bot clears all 7 with none, and after 5 failed tries a stage can be skipped for free).

## 3. JSON for the Coins tab

```json
{"packages":[
  {"id":"coins-handful","title":"Handful of Coins","credits":99,"coins":250},
  {"id":"coins-pouch","title":"Pouch of Coins","credits":499,"coins":1400},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":3150},
  {"id":"coins-vault","title":"Vault of Coins","credits":1999,"coins":7050}
]}
```

## 4. Open questions for the owner

1. Ops grants `economy.balance.read` + `economy.exchange` for Inkfist: request them with the 1.0 upload? Without them the game keeps Coins in its own save and hides "Get Coins".
2. Talent prices (30 → 450 a level) are a first guess; tune after a hand playtest of how long a stage replay takes for a person (the bot needs about 1 minute).
3. Keep the 50-Coin first-clear bonus? It makes the first two Dojo levels affordable right after stage 1.
