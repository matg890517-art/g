# Choices Claude made (not fixed by the requirements doc)

Requirements: "Hills of Steel — play study and requirements (DareHop)" https://claude.ai/artifact/L8pYjU2gDRiQyw9sfyV2NA, cut to the week-1 scope in `claude/15-games-session-starters.md` (10 levels, bosses 5 and 10, 2 tanks, 8 abilities, Planck.js). Owner: change any of these and tell session 3.

| # | Choice | Why / alternative |
|---|---|---|
| 1 | Working name **Tumble Tanks** (doc said "Hill Tanks, owner renames") | Hooks on the flip-and-bounce feel. Rename = `darehop.json`, README, title strings. |
| 2 | World 1 = **Green Ridge**, 10 levels, level 4 and 8 at night, level 10 boss at night | v1.1 adds worlds 2–3 (desert, snow) as rows in `src/data/levels.ts`. |
| 3 | 8 abilities: Twin Shot, Big Shell, Hard Hitter, Quick Load, Thick Armor, Patch Up, Turbo, Featherweight (our names for multishot, big bullet, more damage, fast reload, more health, heal, more speed, low gravity) | The 4 the doc's test case checks are in. Patch Up is only offered when below 80% health. |
| 4 | 2 player tanks: **Rookie** (Repair Kit +35 HP, every 14 s) and **Bastion** (Force Shield 4 s, every 16 s; 150 Coins) | Doc listed 4 tanks; shield tank picked as the second because it plays most differently. |
| 5 | 4 enemy types: Scout, Dasher (close-range, fast), Brute (heavy), Lobber (high-arc mortar); bosses **Old Tusk** (3-shell spread, every 3rd volley a big shell) and **Magma King** (alternates direct and lobbed volleys, calls 2 Dashers at half health) | Doc: light / fast / heavy / mortar + bosses. |
| 6 | Player barrel is fixed to the hull (+2.5°): the slope is the aim. Enemy barrels may turn ±18° (Lobber ±80°) to aim | Keeps the core idea for the player; enemies would be harmless otherwise. |
| 7 | Run = one level: abilities, XP and run level reset every level; pick at level start and at each XP level-up (3, 5, 7 … XP) | As in the study ("Choose your ability" at every level start). |
| 8 | Stars: 1 for the clear, +1 no repair used, +1 finish at ≥ 50% health | Doc's rule. |
| 9 | Coins: 10 + 5 per star, boss ×2. Repair: first free each level, then 50, 100, 200 … Skip free after 5 fails in a row | Week rule ("help instead of ads"). No hints in this game (nothing to hint). |
| 10 | Auto-right after 1.5 s when tipped past ~60° and nearly still; plus a soft stabiliser and an arcade brake | Without them motor torque flipped tanks endlessly and reversing felt slow (found by the autoplay tests). |
| 11 | ~~No traps in v1.0~~ → land mines from v0.3.0 (see 29) | The study pack shows traps in every normal level of the original. |
| 12 | Opens straight into level 1 for a new player (no title screen); later launches open the map | Keep from the study. Sound + pause buttons always on screen. |
| 13 | DareHop pause (tab hidden / dialog) opens the pause popup and stops sound; DareHop resume closes that popup again | Matches "pause stops play and sound, resume restores". |
| 14 | Any test switch (`?unlock ?level ?autoplay ?god ?pick ?seed`) makes the session read-only (no save writes); a "TEST" tag shows | "The save is not changed." `?speed`, `?bg=flat`, `?debug` alone keep saving. |
| 15 | `?autoplay` also continues: after a win it starts the next level; after a loss it retries | So the owner can watch the whole world. |
| 16 | Extra switches: `?god` (no damage), `?pick=<id>` (that card first), `?debug` (physics outlines) | From the doc (`?god`, `?pick`); `?debug` added. |
| 17 | No score sent to DareHop (0.10.0; was kills × 10 + stars × 100 per round) | DareHop dropped rounds and scores; it counts play time from gameplayStart/Stop. Stars and levels stay in the save. |
| 18 | Sounds made with WebAudio at run time (no files); no music in v1.0 | Own sounds, small build. Music brief can follow like Ludo's. |
| 19 | Orientation **Both**; portrait shows ~17 m of the level, landscape ~26 m | Rotating keeps the game state. |
| 20 | Bot (`?autoplay`, `npm test`) closes to point-blank when it can't find a shot | A human aims better; the bot only has to prove every level can be finished. |
| 21 | Art (v0.2.0): the kit's tank parts are resized per tank from the physics sizes (turret ≈ half the hull width, barrel = the physics barrel length); enemies use the right-facing art mirrored | The kit normalises turrets and barrels to 480 px, so they are not to one scale. Tune in `TANK_ART`. |
| 22 | Thick Armor badge = the kit's blue shield recoloured gold | The kit's Thick Armor and Force Shield badges were the same picture. A new badge from ChatGPT can replace it. |
| 23 | Popup title band colours: blue (pause, info), red (wrecked, failed), green (clear, garage owned), gold (coins), orange (leave) | The kit has one blue panel; the others are recoloured copies. |
| 24 | Track band drawn in code (rounded, with link marks) instead of the kit's straight tread strip | A straight strip showed square corners behind the end wheels. |
| 25 | Garage background = the kit's night sky dimmed + dirt floor | No garage background in the kit. |
| 26 | Hit flash = a short warm brighten (was solid white) | Solid white on a boss read as a glitch. |
| 27 | Lessons from the original (study pack, 7 Dec): our own design and numbers, nothing copied | Owner asked to learn from the original project. |
| 28 | Camera shows ~31 m across in landscape (was 26), ~20 m in portrait (was 17); ground sits in the lower third | The original shows about 10 tank lengths across, so the next enemy is on screen before it fires. |
| 29 | Traps = **land mines**: 1 in level 1, then 2–4 per normal level, none on boss levels. A tank (player or enemy) rolling onto one sets it off: up to 18 damage within 2.6 m and a big upward push; shields stop the damage, not the push | The original has traps in every normal level (29 in its world 1). Mines give the tumble moments the game is named for. Drawn in code (the kit has no mine). |
| 30 | On-screen drive / fire / booster buttons show on desktop too (mouse works); level 1 shows key caps (← A, → D, SPACE, B) next to them for 14 s, plus one line: "the hill is your aim" | The original shows both on desktop; it teaches keys by place, not by a text line. |
| 31 | Big Shell is a trade-off: +50% damage, 20% slower reload per stack (was +35% damage, no cost) | The original pairs bigger shells with a slower fire rate; choices feel like choices. |
| 32 | Kills: 3 fireballs (boss 5) and 8 debris pieces (boss 12); "Boss defeated!" banner | The original's kills are big, busy explosions. |
| 34 | The doc's 8 extra abilities under our names: Needle Shell (Small Bullet), Drill Shell (Pierce), Rebound (Ricochet), Skip Shell (Bouncy Bullets), Seeker (Homing), Hot Shell (Flaming), Scrap Repair (More Heals), Second Wind (Extra Life) | Numbers in STATUS.md 0.4.0. Small Bullet became a trade-off (flat and fast, a bit weaker) like Big Shell. |
| 35 | "More Heals" = Scrap Repair: each kill repairs 12 health | The game already has Patch Up (heal now) and repair crates; healing per kill rewards aggressive play. |
| 36 | Second Wind does not cost a star and does not count as a repair | It is a card the player chose; the paid/free Repair stays the thing that costs the second star. |
| 37 | Tanks 3–4: **Sapper** (Mine Toss, 350 Coins) and **Skyhook** (Airstrike, 600 Coins) | The doc's "mine tank" and "drone tank". Numbers in STATUS.md 0.5.0. |
| 38 | Mine Toss mines are ours only: enemies set them off and only enemies are hurt (level mines still hurt everyone) | A booster that could wreck the player would feel unfair; olive mines with a green light look different from the grey traps. |
| 39 | New tanks reuse kit parts recoloured at load time, until ChatGPT draws them | No new art needed to play; the star turret keeps them reading as "ours". |
| 33 | Lighter late levels: 2: 5 enemies, 3: 5, 4: 6, 7: 7, 8: 8, 9: 8 (were 6, 6, 7, 8, 9, 10); Magma King 480 HP base, 11 damage (was 560, 12) | The original's world 1 has 4–8 enemies per level. With mines added, the no-dodge bot (2 repairs) now clears levels 1–8 always, 9 about half the time, 10 every time. |
| 40 | 3 worlds of 10 levels: Green Ridge, Dust Flats (desert), Frost Peaks (snow); night on 14, 18, 24, 28, 30 as well | The doc's 30 levels in 3 worlds; the names are ours. |
| 41 | Desert and snow are the kit's world art recoloured when the game loads, plus a colour haze over the sky | No new art needed to ship. Recolouring the large sky images would slow phones at load. ChatGPT can draw real ones (prompt 4). |
| 42 | Third boss **Iron Warden** (levels 20 and 30): 2 lobbed shells, every third volley a fast flat rail shot; once, at half health, a 3 s shield; on level 30 it also calls 2 Dashers | The doc asks for 3 boss tanks. A fast flat shot is a different threat from Old Tusk's charge and the Magma King's lob. |
| 43 | Boss levels 15 and 25 bring back Old Tusk and the Magma King; level 25 ("Magma Thaw") at 85% health | 6 boss levels from 3 boss tanks, as the doc asks. At full health with world-3 scaling, the Magma King beat the bot too often. |
| 44 | Enemy health ×1.00→1.45 over world 1, ×1.48→1.75 over world 2, ×1.67→1.85 over world 3 (damage ×1.00→1.36, ×1.375→1.51, ×1.495→1.63). Each world starts easier than the last world ended | A breather at a new world. The player starts every level with no upgrades, so late levels already ask a lot. |
| 45 | The map shows one world per page (◀ ▶ beside the title). Winning a world's last level says "<World> cleared!"; level 30 says "All worlds cleared!" | 30 nodes on one phone screen would be too small to tap. |
| 46 | W / S (and ↑ / ↓) raise and lower the cannon, −10° to +45° from the hull line, about 57° a second; it stays where it is left. No touch aim buttons yet | Owner asked for W / S cannon control (8 Dec). The slope still aims too, so "the hill is your aim" stays true. |
| 47 | Barrels are 0.6 × the hull length for every tank (were 0.42); shells leave from the longer muzzle | Owner: the turret hid the cannon. |
| 48 | Barrel recoil: the barrel slides back 30% of its length when it fires (about 2 frames), then eases home (0.32 s in all), on every tank | Owner asked for the cannon to go back and return on each shot (8 Dec). Drawing only, so balance and tests are unchanged. |
| 49 | Ads (0.8.0; 0.11.0: the ad repair shows no Coin price next to it, and 2 minutes between reward ads after an ad watched to the end, shared by the repair and the Coin ad, "Next ad in m:ss" meanwhile): a watched ad gives one repair per level, only after the free one; 25 Coins in Get Coins, 5 a day, 10 minutes apart; a break ad only on Next / Retry after 20+ seconds of fighting | Owner asked for ads in every game. The repair is help Coins already buy, and it never raises the price. 25 Coins = one normal level at 3 stars, half a paid repair, so playing stays the better way to earn (at most 125 a day). No file, class or id starts with `ad-`: ad blockers hide them. |
| 50 | Log in (0.9.0; 0.11.0: "Log in to use Coins", no other text, cancelled closes the popup) sits only in Get Coins, as a blue button where the packages would be; there is no other Log in in the game (the DareHop site bar has one). `coins` in the save was never a copy of the DareHop balance (checked back to 0.3.0), so coins in an account's save are guest coins, in old saves too, and are moved once | That is where a guest learns that packages need an account. It is never pushed during play. |
| 51 | Level 1 counts as played from its first result (win or fail), not from its opening (0.9.0) | Saving at the opening wrote an empty save, and DareHop moves a guest save only to an account that has none. |

**0.11.1 (owner, 2026-12-23):** no wait between reward ads any more. This replaces the 2-minute wait described above; Coin ads keep 5 a day and 10 minutes apart.

**0.12.0 — Versus (boss, 2026-12-28: "update tank game to multiplayer", "support all"):**

| # | Choice | Why / alternative |
|---|---|---|
| 52 | Two modes: **Duel** (team against team, 1v1 or 2v2) and **Co-op** (2–4 against a campaign level's enemy tanks), both online and as practice against computer tanks | "Support all." Practice works without rooms, so the mode can be tried and tuned anywhere. |
| 53 | Online uses DareHop rooms as a relay; the room host's game is the referee; the others run the same battle as a puppet and send only their controls | Matches the rooms design (DareHop runs no game code). A puppet moving its own tank at once keeps driving smooth; health, hits and wrecks always come from the referee. |
| 54 | Duel: first to 5 wrecks or most after 2:30; back after 3 s at your own end with a 3 s shield; tanks 1.8 × health; no cards; your own Garage tank | Short matches; without the extra health a fight is two or three shells. Cards would make it unfair. Numbers in `battle.ts` (`DUEL_*`). |
| 55 | Duel teams by seat: 1st and 3rd player left, 2nd and 4th right; team-mates pass through each other; the other team is tinted red | Simple and the same on every screen. No team picking in the lobby yet. |
| 56 | Co-op never pauses: a card offer waits on your screen (shielded, first card taken after 12 s); wrecked tanks come back after 6 s at 60% health while a team-mate drives; all wrecked at once = lost; no repairs for Coins or ads | You can't pause other people's game. Alternative: pause everyone during picks. |
| 57 | Co-op enemy health +70% per extra player; any level the host has opened | Three players finished a level in 13 s without it. |
| 58 | Online and practice give **no Coins and no campaign progress** | A player-hosted match can be cheated, and DareHop Coins are sold. Later, with a referee on DareHop's side, rewards can be added. |
| 59 | In a room nothing pauses: Pause opens a menu over the running battle; a hidden tab keeps the battle going on a timer (the tank stands still) | The others are playing; if the hidden tab is the referee, everyone depends on it. |
| 60 | A player who leaves is driven by the computer; when the host leaves, the next player's game is the referee | The battle always ends. |
| 61 | Computer tanks: the campaign's autoplay driver plus cannon aiming and a short "line up" delay before each shot | Reuses tested code; the delay keeps them beatable. |
| 62 | Room: up to 4 players; quick match (public), make a room (private, code + invite link), join by code; the host presses Start; the room closes to joiners during a battle | DareHop rooms rules. |
| 63 | 0.13.0: drawn at the screen's real pixels, at most 2 per CSS pixel | Sharp on phones and good monitors; 3 × costs speed and can't be seen. `?bg=flat` keeps 1. |
| 64 | 0.13.0: buttons, round badges and battle controls redrawn in code as PNGs at double size, in the kit's look | Owner: "you can generate more beautiful UI, some buttons are poor". The kit's pictures were 96–320 px and soft when enlarged. Still only PNGs ship. |
| 65 | 0.13.0: the selected tank shows a green "Selected" tag with a tick | A grey disabled button looked broken. |
