# Spin Rally — suggested Coin packs

Type these into the developer console's Coins tab. The game lists whatever `economy.getPackages()` returns, so prices can change later without a new build. Resized in 0.11.0 for 30 bats (the game is not uploaded yet, so no live package changes; the ids stay the same).

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys here |
|---|---|---|---|---|---|---|
| coins-small | Handful of Coins | 99 | 150 | $0.99 | — | the Sunny bat (120), or 2 second chances (30 + 60) |
| coins-bag | Bag of Coins | 499 | 825 | $4.99 | +9% | the Aurora bat (750), or the 7 cheapest bats (705) |
| coins-chest | Chest of Coins | 999 | 1,900 | $9.99 | +26% | the Dragon bat (1,500), or the 11 cheapest bats (1,745) |
| coins-vault | Vault of Coins | 1,999 | 4,250 | $19.99 | +40% | about half of the bat shop (8,065 for all 19) |

Each package fits inside one Credit pack (Handful 99, Pouch 549, Chest 1,199, Vault 2,599 Credits).

## Earn / spend numbers behind it

| Earn | Coins |
|---|---|
| Arcade level, first clear | 20 (world's last level: 50) |
| Perfect (no point lost) | +50% |
| Arcade replay | 5 |
| Career win | 50 + 10 a season + the round (season 1: 51–56) |
| Career loss | 25 |
| Quick match win | Easy 20 · Normal 35 · Hard 50 (×2 for best of 3) |
| Quick match loss | 5 |
| Target challenge | half the targets hit (a 20-target run: 10) |
| Bug Squash | half the bugs, rounded up (a 27-bug run: 14) |
| Award | 25 each (16 awards: 400) |
| Coin ad in the Coin shop (where DareHop shows ads) | 30 each, 10 minutes apart, 5 a day = at most 150 a day |

| Spend | Coins |
|---|---|
| Second chance (Quick match, Career) | free once per match, then 30, 60, 120 … (where DareHop shows ads, one more per match for a watched ad; it does not raise the price) |
| 19 Coin bats | 50, 60, 75, 90, 120, 140, 170, 200, 240, 280, 320, 380, 440, 500, 600, 750, 950, 1,200, 1,500 (8,065 for all) |

- First clears of all 50 arcade levels pay 1,300 Coins (up to 1,950 with Perfects); all 16 awards 400; a first career season with 6 wins 321, and each later season about 60 more.
- So a player who finishes the arcade, the awards and 3 winning career seasons has earned about 2,850 (before Perfects, quick matches and challenges) — enough for the first 13 Coin bats (2,565) but not the dearest six (5,500). Buying saves time on the dearest bats; everything can still be earned by playing.
- The smallest package (150) equals about 7 arcade levels, 4 Normal quick-match wins, 3 career wins or 11 Bug Squash runs.

## JSON for the Coins tab

```json
{"packages":[
  {"id":"coins-small","title":"Handful of Coins","credits":99,"coins":150},
  {"id":"coins-bag","title":"Bag of Coins","credits":499,"coins":825},
  {"id":"coins-chest","title":"Chest of Coins","credits":999,"coins":1900},
  {"id":"coins-vault","title":"Vault of Coins","credits":1999,"coins":4250}
]}
```

## Open questions for the owner

1. Is 150 Coins for 99 Credits right? The 0.10.0 draft had 100, sized for 8 bats; with 30 bats (8,065 Coins) the packs grew about 1.5×.
2. Should the dearest bats (Diamond 1,200, Dragon 1,500) cost less, so a long-time player reaches them without buying?
3. Should Arcade get a paid help item? It can't be lost, so v1 has none.
