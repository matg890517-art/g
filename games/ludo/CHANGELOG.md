# Ludo changelog

One line per version. Older versions: the project doc claude/ludo-status.md.

- 1.2.0 (2026-12-18): SDK: no rounds or scores; play time from gameplayStart/Stop (start of a match or Continue, Resume; stop at Pause, DareHop's pause, match end, leaving).
- 1.1.1 (2026-12-16): pause and mute fixes. DareHop's mute and pause silence effects and music at once; a quick pause and resume no longer leaves the game silent; taps and keys do nothing while DareHop has the game paused (Resume in the Pause popup could start the match again). Local SDK copy 1.3 (test mode, was debug mode). Rules and music unchanged.
- 1.1.0 (2026-12-15): DareHop break ad (SDK 1.2) on Play Again after a match played for at least a minute, only where DareHop shows ads. No rewarded ad (unfair to the other players) and no Coins. Rules and music unchanged.
- 1.0.4 (2026-12-08): added to the monorepo. Save keys prefixed `ludo:`; `?speed` and the `__ludo` console helper (was `window.ludo`) are off only on DareHop's player site (SDK environment "portal"). Pages build ships the SDK so the test portal can act as DareHop. Gameplay and music unchanged from 1.0.3.
