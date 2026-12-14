# Choices made without a requirements doc (5.0.0)

- **What kind of puzzles.** The owner asked for "brain-use" rooms like the ZOOM-BE and Duo Survival series, "same as zoombe". Every room is one screen built on a few fixed rules, with one new idea per room and no text that explains the solution. The reference pack was studied only; no art, code, levels, names, text or numbers from it are used.
- **The two heroes.** Milo is big (40 × 56 px): he jumps about 1 tile, weighs 3, pushes big stones, holds heavy plates and kicks (cracked walls, small stones, watchmen from behind). Toto is small (20 × 26 px): he jumps about 2 tiles, weighs 1, fits through 1-tile tunnels and can stand on Milo's head (from there he reaches 4 tiles). Milo never stands on Toto.
- **Objects.** Light plates (any weight) and heavy plates (weight 3: Milo or a big stone) work only while pressed. Levers stay flipped and flip back when stepped on again. A gate or lift and the plates and levers that work it share a lamp colour; a gate drawn with a ring lamp is open while its colour is off. Lifts, small and big stones, cracked walls and watchmen with lanterns are in the engine; watchmen are kept for later chapters.
- **Room size.** 30 × 17 tiles of 32 px (960 × 544), so a whole room fits on screen with space for the gems.
- **Campaign.** Four chapters of five rooms. Only chapter 1 (Jungle Edge) is built in this version; the others show "Coming next" so the owner can play chapter 1 first and steer the rest.
- **Unlocking.** The first room is open; clearing a room opens the next. Cleared rooms stay open.
- **Hints.** No text in the rooms. Esc shows a first hint; after two failed or restarted tries a second, more direct hint is added.
- **Score.** 100 per cleared room + 25 per gem, reported with `roundEnd`.
- **Saves.** New save key `milo-toto.rooms.v5`; progress from 4.x rooms (different rooms) is not carried over.
- **Removed.** Carry/throw, coconuts, vines, darts and snakes from 4.x; the 24 old rooms. They did not fit the rule-based design.
- **Coins.** None in this version.
