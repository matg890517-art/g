# Inkfist — suggested Coin packages

Type these into the developer console's Coins tab. The game never shows a price of its own: its Coins popup lists whatever `economy.getPackages()` returns.

## 1. Packages

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys in Inkfist |
|---|---|---|---|---|---|---|
| coins-handful | Handful of Coins | 99 | 250 | $0.99 | — | 2 extra get-ups at the first price (100), or the 1st + 2nd in one run is 300 |
| coins-pouch | Pouch of Coins | 499 | 1,400 | $4.99 | +11% | a 100 → 200 → 400 → 600… run of get-ups, about 4 runs with one paid get-up each |
| coins-chest | Chest of Coins | 999 | 3,150 | $9.99 | +25% | about 30 first-price get-ups |
| coins-vault | Vault of Coins | 1,999 | 7,050 | $19.99 | +40% | about 70 first-price get-ups (room for v1.1 talents) |

Each package fits inside one Credit pack (99 / 549 / 1,199 / 2,599 Credits).

## 2. Numbers behind it (v0.1, week-1 cut)

Earn (from `src/core/data/*.json` and bot runs at seeds 1–2):

| Source | Coins |
|---|---|
| Inkling knockout | 3 |
| Quill knockout | 4 |
| Blot Guard knockout | 6 |
| Ink Warlord | 60 |
| Vase / crate broken | 0–3 / 1–4 |
| Stage clear bonus | 50 first time, 15 after |
| One full stage, first clear (stage 1 → 4) | ≈ 80, 90, 105, 140 |
| One replay of a stage | ≈ 40–105 |

A first playthrough of all 4 stages earns about 410 Coins. Coins found in a run are kept even when the run ends.

Spend:

| Item | Price |
|---|---|
| Get-up (revive) at 0 HP | first one each stage free; then 100, 200, 400… Coins, doubling within the stage |

The smallest package (250) buys the most common purchase (one paid get-up, 100) 2.5 times, the same as about 3 first clears or 3–4 replays of the boss hall. Buying saves time; every stage can be finished without buying (the free get-up, kits from enemies, and after 5 failed tries a stage can be skipped for free).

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

1. In the week-1 cut Coins only buy extra get-ups (talents come in v1.1). Sell Coin packages from v1.0, or wait until v1.1 gives Coins a second use?
2. Should the first-clear bonus (50) stay, or move into talents' price table in v1.1?
3. Ops grants `economy.balance.read` + `economy.exchange` for Inkfist: request now or with v1.1?
