# LOOPLINE asset manifest

Assets are stored in `public/kenney/` with their CC0 licenses. Vehicles use local +Z as forward, a grounded center pivot, and their four named GLB road-wheel nodes. `vehicles.ts` measures body bounds and wheel radius at load time. Standard models are scaled to 1.14 world units long. Heavy base and flatbed models are scaled to 1.71 units. Collision dimensions are canonical per role, so cosmetic models cannot change the necessary gap.

| Pack | Bundled GLBs | Size or placement |
|---|---|---|
| Car Kit | `sedan`, `suv`, `taxi`, `police`, `ambulance`, `firetruck`, `delivery`, `garbage-truck`, `truck` | Base roles, as defined in the V4 roster |
| Car Kit | `sedan-sports`, `suv-luxury`, `hatchback-sports`, `race`, `delivery-flat`, `truck-flat`, `race-future`, `kart-oobi`, `kart-oodi`, `kart-ooli`, `kart-oopi`, `kart-oozi` | Role-preserving rewards |
| City Kit Roads | `construction-cone` | Stop-line marker |
| Nature Kit | `tree_pineSmallA`, `rock_smallA` | 1.30 and .43 world units high |
| City Kit Suburban | `tree-small`, `building-type-a`, `building-type-b`, `building-type-c`, `building-type-h` | Tree 1.15 high. Buildings 1.16–1.64 high |
| City Kit Commercial 2.1 | `building-a`, `building-d`, `building-g` | 1.16, 1.32, and 1.48 high |
| City Kit Industrial 2.0 | `building-a`, `building-d`, `building-g` | 1.16, 1.32, and 1.48 high |

Commercial and Industrial files came from Kenney's archive releases mirrored by OpenGameArt. [Commercial archive](https://opengameart.org/sites/default/files/kenney_city-kit-commercial_2.1.zip) · [Industrial archive](https://opengameart.org/sites/default/files/kenney_city-kit-industrial_2.0.zip)

The Nature/Suburban/Commercial/Industrial GLBs listed above remain bundled but are no longer requested at startup. The dense city uses original procedural, instanced buildings and squares.

Each external palette remains under its pack's own `Textures/` directory. Exit colors use original procedural roof markers shared with the current level’s road markings. Bridge decks, supports, curbs, road markings, concrete pads, and the miniature base use original procedural geometry.
