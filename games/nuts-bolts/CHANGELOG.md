# Nuts & Bolts changelog

One line per version. Older versions: README and the project docs claude/nuts-bolts-*.md.

- 1.1.0 (2026-12-15): DareHop ads (SDK 1.2), only where DareHop shows ads: a break ad on Next and Retry after at least 20 s of play, one **Watch ad** continue (+1:00 or +5 moves) per attempt next to the 75-diamond one, and **Watch ad · +25** in the Diamond Shop (10 minutes apart, 5 a day).
- 1.0.9 (2026-12-08): added to the monorepo. Vite serves and copies the plain ES-module game (no bundling); pages build ships the SDK; save keys `nuts-bolts:progress` / `nuts-bolts:save`; test switches `?unlock`, `?level=N` and the dev bar on everywhere except DareHop's player site (replaces the 5-tap switch); COIN_PACKS.md.
