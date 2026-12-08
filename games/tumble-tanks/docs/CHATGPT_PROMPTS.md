# Tumble Tanks (Hills of Steel lane) — ChatGPT art prompts

For the owner's ChatGPT art queue (Tuesday 8 Dec). One new ChatGPT chat. Paste prompt 1, then the next prompts in order.
Attach to prompt 1: the two screenshots of the plain-shape build (`ref-battle.png`, `ref-map.png`) — **layout only**, not style.
Do not attach anything from the Hills of Steel study pack: nothing from the reference ships.

Rules for every image: no text baked into art except the logo; real transparent PNG background (no painted checkerboard, no white box); one item per image where it says so; side view; tanks face **right**.

---

## Prompt 1 — style and the battle screen

```
I'm making a 2D side-view web game called "Tumble Tanks": cartoon tanks drive over bumpy grassy hills,
the hill slope is the aim, and every level-up you pick 1 of 3 upgrade cards. Bosses on levels 5 and 10.

Style: bright, chunky, friendly cartoon (think toy tanks), thick dark-navy outlines (#1a2240), soft flat
colours with one highlight, no gradients except the sky, no realism, no blood, no logos of real armies,
no real flags. Rounded free font look (Baloo 2). Readable on a phone.
Palette: sky blue #6cc4f0 → #cdeefa, grass #6bc04a / #3f8f2e, dirt #b07a46 / #7d5230, UI cream #fdf8ec,
navy #1a2240, green buttons #58b04a, orange #f29b38, red #e0523a, blue #4a8ad8, gold #ffc93a.

The attached screenshots are my working layout made of plain shapes — keep the layout, redesign the look.
Make the BATTLE screen, landscape 16:9: health bar top-left with an XP bar and a round level badge under it,
small round ability icons under that, level name and "Enemies left" top-centre, sound and pause round
buttons top-right, the player's green tank on a hill on the left, a red-brown enemy tank on the right,
a shell in the air. Bottom-left two big arrow buttons, bottom-right a big red FIRE button with a reload ring
and a smaller green booster button with a cooldown ring.
Do not copy any existing game's art, names or logo.
```

Then: `Now the same battle screen in portrait 9:16 (camera shows less width; controls at the bottom).`

## Prompt 2 — the other screens (one image each, landscape then portrait)

```
Same style and palette. Next screens, one image each, first landscape 16:9 then portrait 9:16:
1. "Choose an upgrade" overlay: dimmed battle behind, 3 tall cards in a row (portrait: 3 wide cards in a
   column). Each card: coloured top band, round white icon badge, name, one line of text, key number under it.
2. Journey map "World 1 · Green Ridge": 10 round level nodes on a winding sandy road over green hills;
   nodes 5 and 10 are bigger boss nodes with a skull; states: locked (grey + padlock), cleared (green +
   3 small stars under it), current (orange, a small tank standing above it). Logo "Tumble Tanks" top-left,
   coin counter + star total top-right, buttons "Garage" and "Play" at the bottom.
3. Garage: dark workshop background, one big tank in the middle with ◀ ▶ arrows, an info card: tank name,
   Armor / Damage / Speed bars (5 segments), booster line, button "Select" / "Selected" / "Buy · 150".
4. Popups on the dimmed battle, cream panels with a coloured title band:
   "Paused" (Resume, Restart, Map, Sound on/off) · "Wrecked!" (Repair · Free / Repair · 50 coins, Give up)
   · "Level clear!" (3 stars, "+25 coins", Map, Next) · "Level failed" (Retry, Map, Skip level)
   · "Leave level?" (Leave, Stay) · "Get Coins" (3–4 coin pack buttons, close ✕).
Show every state: disabled grey button, filled and empty stars, locked node.
```
Then `next` until all are done. If one is missing: `you missed [screen] from the list`.

## Prompt 3 — asset sheets (same chat)

```
Now give me the assets you used, as separate images so I can build the game. Only things you drew.
Rules: real transparent PNG background (no drawn checkerboard, no white box); no text inside buttons;
each item at least 2× its on-screen size; side view; every tank faces RIGHT; same style.

One image per item for the tank parts (they move separately in the physics):
A. Player tank "Rookie" (green): 1) hull only (no turret, no wheels, no barrel), 2) turret dome,
   3) barrel (horizontal, pointing right, pivot at its left end), 4) one road wheel (side view, round).
B. Player tank "Bastion" (blue, heavier, boxier): the same 4 parts.
C. Enemy tanks, same 4 parts each, red-brown family: "Scout" (small), "Dasher" (small, low, fast, 2 wheels),
   "Brute" (big, thick armour), "Lobber" (mortar tank, short wide barrel).
D. Bosses, same 4 parts each: "Old Tusk" (huge brown tank with two ivory tusks at the front),
   "Magma King" (huge dark-red tank with glowing orange cracks).
E. A track/tread strip that can repeat horizontally (one image).

Then sheets (items spaced apart on a grid, names listed under each sheet):
1. World: grass edge strip (tiles left-right), dirt fill (tiles in all directions), pebble set,
   day sky, night sky with moon and stars, far-hills strip and near-hills strip (each tiles left-right,
   day and night versions).
2. Battle bits: player shell, enemy shell, big shell, repair crate, shield bubble, muzzle flash,
   explosion in 5 frames, smoke puff, 6 metal debris pieces, enemy health bar frame.
3. Icons (round badges, 8 abilities + 2 boosters): Twin Shot, Big Shell, Hard Hitter, Quick Load,
   Thick Armor, Patch Up, Turbo, Featherweight; Repair Kit, Force Shield.
4. UI: blank buttons (green, orange, blue, red, gold, grey-disabled; normal + pressed), round icon button,
   pause / sound on / sound off / close / back / arrow icons, panel frame with title band, card frame
   (tall and wide), stars (filled, empty), coin, padlock, skull boss badge, health and XP bar frames +
   fills, level badge, map node in 4 states, fire button with ring, booster button with ring,
   arrow (drive) buttons.
5. Logo "Tumble Tanks" (transparent) and a store cover 16:9 (1280×720) with the logo and two tanks
   tumbling over a hill.
```

Before handing the PNGs to session 3: run each through the transparency check (`tools/prep_asset.py` from the Clockwork Workshop repo); tank parts and icons must be one item per file.

---

## Prompt 4 — v1 content (same chat, after prompt 3)

Until these exist the game uses code-drawn badges and kit parts recoloured at load time (0.4.0–0.6.0). Session 3 swaps the new PNGs in.

```
Same style as before. More assets for the full game, as separate images.
Rules: real transparent PNG background (no drawn checkerboard, no white box); no text; each item at
least 2× its on-screen size; side view; every tank faces RIGHT.

One image per item for the tank parts (hull only, turret dome, barrel pointing right with its pivot
at the left end, one road wheel):
A. Player tank "Sapper" (olive green, heavy, a rack of mines on the back, star on the turret).
B. Player tank "Skyhook" (violet, light and fast, 2 big wheels, a small radar dish on the turret,
   star on the turret).
C. Boss "Iron Warden" (huge steel-blue fortress tank, riveted plates, a long rail cannon).

Then sheets (items spaced apart on a grid, names listed under each sheet):
1. World 2 "Dust Flats" (desert): sandy crust edge strip (tiles left-right), sand-and-rock fill
   (tiles in all directions), far-hills and near-hills strips (each tiles left-right, day and night),
   desert day sky, desert night sky.
2. World 3 "Frost Peaks" (snow): snow edge strip, frozen rock fill, far-hills and near-hills strips
   (day and night), snowy day sky, snowy night sky.
3. Battle bits: our own mine (olive, small green light), a falling bomb, a small flame for burning tanks.
4. Icons (round badges like the others, 8 abilities + 2 boosters): Needle Shell, Drill Shell, Rebound,
   Skip Shell, Seeker, Hot Shell, Scrap Repair, Second Wind; Mine Toss, Airstrike.
```

Same transparency check as prompt 3 before handing them over.
