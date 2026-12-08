# README rule: DareHop's New game form

> Copied from the claude.ai project "Game EcoSystem" (text "Readme rule") on 2026-12-08. This repo copy is now the source of truth.

Every game's README contains the values for DareHop's first submit form ("New game"), ready to type in.

**Card 1: Basics**

| Field | Rule | What to write |
|---|---|---|
| Title | 2–60 characters, required | The game's name |
| Short description | 10–140 characters, required | One line shown on the game card; make it a hook |
| Description | Optional, up to 4,000 characters | What the game is, its modes, goals, number of levels |
| Controls | Optional, up to 1,000 characters | Mouse/keys and touch, e.g. "Tap a screw, then tap an empty hole" |
| Main category | One of the console's list (8 in the repo copy: Action, Puzzle, Racing, Sports, Casual, Strategy, Arcade, Two-player; the live test console showed 14 on 7 Dec) | The single best fit |
| Tags | Comma separated, up to 8, each 1–24 characters | Search words, e.g. screw, physics, logic |
| More categories | Up to 6 extra chips | Other categories the game also appears in |

**Card 2: How it plays**

| Field | Options |
|---|---|
| Orientation | Landscape (default), Portrait or Both. It must match the build. |
| Devices | Desktop, Mobile, Tablet. At least one, and only those you've tested, because the reviewer checks them. |
| Languages in the game | en, ko, ja, es, pt, de, fr. At least one, and only languages the game's own text is in. |

**Card 3: Audience**

| Field | Options |
|---|---|
| Age rating | Everyone or Teen |
| SDK version | 1.0, the only version so far |

**Cover (right side)**
- Image: PNG, JPG or WebP, at most 2 MB. Optional; it can be added later on the game's Store page tab. The live test console asked for a **square cover (512×512 or larger)** on 7 Dec.
- Without an image: the site uses a `cover.png` (or `.jpg`/`.webp`) at the root of the build zip if there is one.
- Fallback: one of 12 gradient backgrounds, picked in the form.
- Manifest preview: the box under the cover shows exactly what will be saved.

**Buttons**
- **Save and upload a build:** creates the game as a draft and goes straight to the upload page.
- **Save draft:** only saves it.

If a field is wrong, the form marks it in red before sending anything.
