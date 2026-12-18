# Nuts & Bolts changelog

One line per version. Older versions: README and the project docs claude/nuts-bolts-*.md.

- 1.3.0 (2026-12-18): SDK: no rounds or scores; play time from gameplayStart/Stop (from the first tap of a level; stopped by any popup, DareHop's pause, a win or a fail).
- 1.2.0 (2026-12-16): **Log in** button for guests in the Diamond Shop (SDK 1.3), in all 7 languages. The game is saved first; after a login DareHop starts the game again, signed in. Diamonds of a guest save move to the DareHop balance once (before, they stayed in the save and were not shown). Opening and closing the game without playing no longer writes a save. DareHop's pause and mute now stop the music instead of only turning it down; a pause while the game loads holds; buttons, keys and taps do nothing during a pause. An open popup fits again after the phone is turned.
- 1.1.0 (2026-12-15): DareHop ads (SDK 1.2), only where DareHop shows ads: a break ad on Next and Retry after at least 20 s of play, one **Watch ad** continue (+1:00 or +5 moves) per attempt next to the 75-diamond one, and **Watch ad · +25** in the Diamond Shop (10 minutes apart, 5 a day).
- 1.0.9 (2026-12-08): added to the monorepo. Vite serves and copies the plain ES-module game (no bundling); pages build ships the SDK; save keys `nuts-bolts:progress` / `nuts-bolts:save`; test switches `?unlock`, `?level=N` and the dev bar on everywhere except DareHop's player site (replaces the 5-tap switch); COIN_PACKS.md.
