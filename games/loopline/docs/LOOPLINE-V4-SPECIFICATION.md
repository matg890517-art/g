# LOOPLINE — Complete Game Design & Codex Requirements

**Version 4.0 • 120 authored levels • 12 road-map types • 9 approved vehicle-role groups**  
**Status:** Authoritative design for implementation, not a report of completed development.  
**Scope:** Continue the existing DareHop Three.js game. This single file supersedes every previous LOOPLINE design, prototype, polish, level, vehicle and map specification. Codex needs no earlier design documents. Keep the existing repository, supplied Kenney asset ZIPs and approved gameplay video as implementation/reference assets, not competing specifications.

## 1. Core gameplay — non-negotiable

LOOPLINE is a one-touch traffic timing puzzle. Cars circulate around a single continuous one-way road. The player taps/clicks the board, presses Space, or uses Release to launch the next queued vehicle. The car travels down the entry road and attempts to join the occupied loop. **The player, not an automatic safety system, chooses when to launch. A badly timed launch causes a collision at the merge.**

- All circulating cars use exactly the same world-space arc-length speed and direction for the current level. Correctly spaced cars never catch up, overtake, brake or collide merely by circulating. No role has a higher or lower speed.
- Accept normal releases after the physical release cooldown, even if the predicted merge is unsafe. Do not auto-wait, auto-brake or show an automatic protection prompt. The only optional assist is an existing first-tap delay of at most 150 ms; it must expire and never repeat on ordinary taps.
- Keep at most two buffered additional tap requests. Drain in order after cooldown, independent of merge safety. Use entry footprint spacing for cooldown; never create entry-queue overlaps from the buffering system. UI controls consume their input and cannot trigger a second release.
- Test the entering car against loop traffic throughout the actual swept merge zone, using its real normalized footprint. Do not artificially make heavy trucks invulnerable or use a single global collision radius. If a collision occurs, freeze movement, show local sparks/impact flash and sound, then show Retry. Retry restores the same deterministic state. No lives or ads.
- Successful special abilities begin only after successful merge. A special vehicle has the same merge risk as any other vehicle. Exit transitions are tangent-continuous and cannot create surprise collisions between otherwise valid circulating cars.
- Win only after the entire queue has merged, no car is entering, and all required special actions and exits are finished. Normal cars may remain circulating. After the final release, show a short “Clearing traffic…” cue if pending exits remain. No extra input is required. Win and failure are mutually exclusive. Pause freezes simulation and effect timers.

## 2. Every vehicle's rule and model

Use the supplied `kenney_car-kit.zip`, directory `Models/GLB format/`. All 25 complete vehicle filenames below were checked against that archive. A vehicle's gameplay role is independent of its rendering instance, but its appearance must always identify its role. The yellow taxi uses the same traffic rules and footprint as a sedan or SUV. These are the user's approved rules; detailed timing/target defaults below resolve ambiguities for Codex.

### 2.1 Gameplay identities

| Queue code | Vehicle / GLB | Rule | First public level |
|---|---|---|---:|
| N | Sedan (`sedan.glb`) | Enter and stay on loop at shared speed. | 1 |
| N | SUV (`suv.glb`) | Same as sedan; normal visual variant. | 2 |
| T | Taxi (`taxi.glb`) | Stays on the loop as normal traffic. Eligible clearance targets take the next available exit. | 6 |
| P | Police (`police.glb`) | Mark nearest eligible normal car ahead for exit, once; police also takes its first available exit. | 10 |
| A | Ambulance (`ambulance.glb`) | Take first available designated exit encountered after merge, even before one lap. | 15 |
| F | Fire truck (`firetruck.glb`) | Mark up to two nearest distinct eligible cars ahead for exit, once; fire truck also exits after one lap. | 20 |
| D | Delivery truck (`delivery.glb`) | Stays in normal traffic until a clearance vehicle marks it for exit. | 25 |
| G | Garbage truck (`garbage-truck.glb`) | Mark nearest eligible normal car behind for exit, once; garbage truck also exits after one lap. | 30 |
| H | Heavy truck (`truck.glb`) | Stay on loop, same speed; longer body requires larger insertion gap. | 35 |
| N | Sports cars / karts and luxury SUV | Cosmetic normal-car variants; no different speed, ability or collision advantage. | Skin rewards, §3 |

The following definitions are mandatory:

**Normal:** Standard sedan/SUV and any unlocked N skin remain on the loop unless selected for exit. For first-time play, all N slots on Level 1 use sedans; from Level 2, alternate sedan and SUV deterministically in starting cars and queue. Apply a player-selected N skin to N instances only. Keep their normal effective footprint consistent regardless of model.

**Taxi:** Always load the distinctive yellow `taxi.glb` for T, even when a normal-traffic skin is selected. Count T as one resident normal headway slot. A taxi has no autonomous exit and stays yellow until a clearance vehicle selects it. Once marked, it retains its model and takes the next available exit in the sign's color.

**Ambulance:** Takes the first available exit after merge. If the branch is occupied, the ambulance continues to its next opportunity at the shared traffic speed.

**Delivery:** Standard and flatbed delivery trucks stay in circulation as normal traffic. A clearance vehicle can select them. A selected delivery truck keeps its model, takes the sign color, and leaves at the next available exit.

**Police, fire, and garbage — targeting:** On merge, police selects the nearest eligible car ahead, fire selects up to two ahead, and garbage selects the nearest eligible car behind. Eligible targets are ordinary cars, including taxis and delivery trucks, currently on the loop and unmarked. Heavy trucks, autonomous exit cars, other specialists, wrecks, and previously marked cars are ineligible. Use wrapped distance, break ties by vehicle ID, and apply each target's mark once. Police takes the first available exit. Fire and garbage trucks patrol for at least one lap before exiting. All three retain their original paint. Ambulances likewise retain their original livery.

**Exit-sign cars (X):** A sedan or SUV departs through the matching sign's exit at the first available opportunity. These cars are assigned their pass color before launch. They provide authored traffic relief while taxis stay as normal traffic.

**Converted cars:** Retain their original model, heading, position, wheel animation, and footprint. Change the body paint to the exit sign's designated color and take the next available exit. Capacity is freed when the car physically leaves the loop.

**Heavy:** Uses a 1.5× body footprint and stays in circulation. Its insertion needs a larger gap based on the sum of both vehicle half-lengths plus clearance.

**Exit routes:** The three exit paths are a preset match to the roadside sign, a clearance mark that changes the target to the sign color, and a designated emergency exit. Ordinary vehicles stay in circulation until a clearance vehicle marks them.

**Exit road:** Provide a visible branch and an octagonal pass-color sign whenever a queue includes X, P, A, F, D, or G. An occupied exit defers a departure to the next opportunity. Vehicles drive the full length of the branch before removal.

### 2.2 Complete model inventory, including cosmetic and reserved models

Every filename here is from the actual supplied ZIP. A model marked reserved is deliberately not unlocked or spawned in the 120 levels; no extra ability has been approved for it. Do not disguise a special vehicle as normal traffic. See §3 for exact unlock levels.

| # | Model filename | Assignment |
|---:|---|---|
| 1 | `sedan.glb` | N, default from Level 1 |
| 2 | `suv.glb` | N, default variant from Level 2 |
| 3 | `suv-luxury.glb` | N cosmetic |
| 4 | `taxi.glb` | T |
| 5 | `police.glb` | P |
| 6 | `firetruck.glb` | F |
| 7 | `ambulance.glb` | A |
| 8 | `garbage-truck.glb` | G |
| 9 | `delivery.glb` | D |
| 10 | `delivery-flat.glb` | D cosmetic, same normal-traffic behavior |
| 11 | `truck.glb` | H |
| 12 | `truck-flat.glb` | H cosmetic, same large footprint |
| 13 | `sedan-sports.glb` | N cosmetic |
| 14 | `hatchback-sports.glb` | N cosmetic |
| 15 | `race.glb` | N cosmetic |
| 16 | `race-future.glb` | N cosmetic |
| 17 | `kart-oobi.glb` | N cosmetic |
| 18 | `kart-oodi.glb` | N cosmetic |
| 19 | `kart-ooli.glb` | N cosmetic |
| 20 | `kart-oopi.glb` | N cosmetic |
| 21 | `kart-oozi.glb` | N cosmetic |
| 22 | `van.glb` | Reserved; no approved additional rule |
| 23 | `tractor.glb` | Reserved |
| 24 | `tractor-police.glb` | Reserved; do not assign police behavior automatically |
| 25 | `tractor-shovel.glb` | Reserved |

## 3. Skin rewards — exact unlock schedule

A gameplay identity unlock (first appearance in a level) is not a cosmetic reward. Core special models become available in the authored level at their introduction, not through purchases or skin selection. A cosmetic reward is granted **after successfully completing the specified level for the first time**. It is available immediately on replay or the next level. No ads, currencies, random rewards, or forced model switch. The base sedan is available at start; SUV becomes an available normal variant upon reaching Level 2. Keep all prior unlocks and make rewards idempotent.

| Complete level | New skin | GLB | Role retained |
|---:|---|---|---|
| 5 | Sports Sedan | `sedan-sports.glb` | N — normal |
| 12 | Luxury SUV | `suv-luxury.glb` | N — normal |
| 18 | Sports Hatchback | `hatchback-sports.glb` | N — normal |
| 24 | Race Car | `race.glb` | N — normal |
| 30 | Flatbed Delivery | `delivery-flat.glb` | D — delivery |
| 36 | Flatbed Truck | `truck-flat.glb` | H — heavy |
| 42 | Future Race | `race-future.glb` | N — normal |
| 50 | Kart Oobi | `kart-oobi.glb` | N — normal |
| 60 | Kart Oodi | `kart-oodi.glb` | N — normal |
| 75 | Kart Ooli | `kart-ooli.glb` | N — normal |
| 90 | Kart Oopi | `kart-oopi.glb` | N — normal |
| 110 | Kart Oozi | `kart-oozi.glb` | N — normal |

There are 12 earned model skins, plus default sedan and SUV. The 21 active model files comprise 12 normal models (2 defaults plus 10 cosmetic skins), 7 base special models and 2 special-role cosmetic variants. Four unapproved utility/tractor models remain reserved. The reward screen is a tiny model preview with “New skin unlocked” and Continue; no complicated shop. On the chapter map, a single optional car-icon button opens a compact role-aware skin selector (Default / available unlocked variants). Preview using actual GLB; locked entries show the unlock level. A normal skin can never replace a special model; the two utility skins only replace their D/H role. Normalize equivalent footprints to keep all levels beatable with any unlocked skin. Do not change a role's ability when selecting a skin. Save selected skin per role and earned IDs locally. The Level 120 reward is chapter/game completion, not an unapproved extra vehicle.

## 4. The 12 road-map types

A **road map** is the physical gameplay track, not the level-select screen. Twelve distinct reusable geometries below provide 120 authored variations. Preserve the first eight families already specified in the prior chapter, including their first-12 variants; four new families extend variety. All are original LOOPLINE geometry, not copied reference levels. Render a clean miniature green diorama with fixed orthographic/isometric camera, dark asphalt, clear road markings and rich, carefully composed miniature city and nature scenery, with open sightlines.

### 4.1 Geometry convention

Use the existing world scale and track builder. The descriptions are geometry targets, not imported road textures. In top-down local X/Z coordinates, +Z points toward the bottom/front; a normalized bounding box has center (0,0). Generate smooth continuous centerlines (arcs/splines or analytic curves), then scale by actual arc length and measured footprint capacity (§5). Paths must be continuous in position and tangent; no hard corners, seams, abrupt orientation flips, self-intersections except the grade-separated M06 crossing, or road ribbons overlapping on adjacent non-crossing branches. For each shape provide a real entry connector from the lower/front-left area, tangent to the chosen travel direction; reverse levels change connector orientation as needed, not just reverse a car along a fixed entry. Exit connectors are separate visible tangent branches placed on an outer clear section, generally reached about 0.5–0.75 lap after merge; avoid crossings with entry or other lanes. Codex may adjust the branch placement to preserve camera visibility and valid geometry. Never alter the collision mechanic to compensate for a bad map.

| ID | Map type / first appearance | Geometry and construction | Character / scenery |
|---|---|---|---|
| M01 | Circle — L1 | Analytic circle: `x=r cos(t), z=r sin(t)`. Constant radius. Entry joins lower-left arc. Support compact and large circles plus long approach variant. | Town Square — see §4.4. |
| M02 | Wide Oval — L3 | Smooth horizontal ellipse, width:height about 1.7:1. Broad side arcs; continuous tangent. | Garden Boulevard — see §4.4. |
| M03 | Tall Oval — L4 | Vertical ellipse, width:height about 1:1.65. Keep both extremities visible. | Hillside Neighborhood — see §4.4. |
| M04 | Rounded Square — L5 | Four straight sides of approximately equal length, with tangent quarter-circle fillets; corner radius about 20% of full width. | Downtown Block — see §4.4. |
| M05 | Capsule — L7 | Two long parallel straight sections joined by two semicircles; overall width:height about 2.4:1. Distinct from elliptical M02. | Logistics Avenue — see §4.4. |
| M06 | Figure Eight — L9 | Continuous crossing centerline, e.g. `x=a sin(t), z=b sin(2t)`. The branches at `t=0` and `t=π` cross in X/Z but one is elevated. Use smooth ramps, bridge clearance greater than tallest vehicle plus margin, rails/pillars where suitable; actual 3D arc length includes ramps. | Twin District Bridge — see §4.4. |
| M07 | Rounded Diamond — L10 | Four diagonal sides with rounded vertices; use points top/right/bottom/left, ratio about 1:1; blend broad fillets. | Diamond Plaza — see §4.4. |
| M08 | Keyhole — L12 | One non-crossing outline with broad upper bulb and narrower lower stem. Suggested top-down control outline: (0,-1), (0.85,-0.65), (0.9,0), (0.42,0.38), (0.38,0.95), (-0.38,0.95), (-0.42,0.38), (-0.9,0), (-0.85,-0.65); round all transitions. Widen stem if road envelopes approach each other. | Old Town Gateway — see §4.4. |
| M09 | Rounded Triangle — L13 | Three sides and three broad corners; vertices at (0,-1), (0.95,0.65), (-0.95,0.65), rounded with tangent fillets. | Triangle Village — see §4.4. |
| M10 | Rounded Hexagon — L17 | Six straight sections joined by broad rounded corners; regular hexagon, oriented with a broad front/lower segment. | Tech District — see §4.4. |
| M11 | Teardrop — L22 | Broad lower bulb tapering toward a rounded upper tip; smooth closed spline through (0,-1), (0.55,-0.35), (0.92,0.35), (0.65,0.85), (0,1), (-0.65,0.85), (-0.92,0.35), (-0.55,-0.35). No sharp point. | Lakeside Park — see §4.4. |
| M12 | Three-lobed Clover — L28 | Non-crossing polar loop `r=R(1+0.18 cos(3t))`, `x=r cos(t), z=r sin(t)`; rotate outline to provide clear lower-front entry. Use broad lobes and verify minimum curvature/road clearance. No intersecting branch. | Clover Garden City — see §4.4. |

### 4.2 Map variants used by levels

`S` = standard shape and standard approach. `L` = enlarged/longer shape, same identity. `C` = compact version, shorter approach and tighter density; preserve capacity. `A` = long approach, with the travel length from release point to merge about 1.5× standard; retain tangent merge and visibility. Variant is a relative layout intention, not a fixed absolute length: scale and camera must satisfy the level's required capacity. Level 6 is a compact-density circle relative to a standard circle with the same traffic budget; do not force it smaller than Level 1 when capacity requires otherwise. Level 2 should be larger than Level 1. Level 8 keeps the circle but lengthens the approach. Variant A is not a second lane or different control mechanic.

`F` = base clockwise direction on planar tracks, defined forward traversal on the figure eight; `R` = reverse/counterclockwise direction on the same geometry. Initial slot order, special target selection and exit connector must use that travel direction. On figure-eight maps, use forward/reverse rather than claiming the entire path is clockwise.

### 4.3 Scene and map QA

- Road ribbon follows the actual path; continuous surface and lane markings. Use procedural geometry for curves and supplied `kenney_city-kit-roads.zip` GLBs for compatible props, barriers, bridge pillars, etc. Do not force modular tiles into bad seams. Use the required Kenney City and Nature packs in §4.4; simple original procedural ground/paths are permitted but do not substitute empty scenery for the required asset families.
- Flat road cars rotate around vertical axis using path tangent; bridge ramps also align pitch to slope, no unintended banking. Use arc-length travel, consistent road width, and clearance for H. Camera never follows an individual car. Frame complete loop, entry and exits on portrait and desktop; scenery cannot occlude merge/exit/bridge.
- Use measured road envelope and turn radius to prevent vehicles on adjacent portions from intersecting even if path-distance spacing is valid. Bridge crossing must account for vertical clearance in collision/rendering. No false crossing collisions. Never expose a broken map type as a substitute for actual geometry.

### 4.4 Required miniature city and nature art direction

Every playable board must feel like a deliberately designed miniature destination, not an empty green platform with a road. Keep the existing car style and readable fixed camera. Build distinct inner islands, outer districts, landscaped verges, sidewalks, small parking bays and scenic focal points. Use actual Kenney 3D assets, not painted scenery or screenshots.

**Required asset sources (CC0; retain archive licenses):**

- Existing supplied Car Kit and City Kit Roads archives: use current approved vehicles, road-compatible props and lighting.
- [City Kit Suburban](https://kenney.nl/assets/city-kit-suburban) — houses and neighborhood buildings.
- [City Kit Commercial](https://kenney.nl/assets/city-kit-commercial) — shops/offices and civic-looking low structures.
- [City Kit Industrial](https://kenney.nl/assets/city-kit-industrial) — depots, warehouses and service areas.
- [Nature Kit](https://kenney.nl/assets/nature-kit) — trees, shrubs, rocks, foliage and terrain details.

The additional four archives were not present in the supplied workspace when this design was updated. Codex must locate them in the repository or acquire the official free packs, inspect actual files and licenses, and record exact GLB names and scale corrections in the repository asset manifest. Do not invent filenames. Do not silently omit missing packs; report missing inputs and leave the affected map unapproved. Existing road archive includes `light-curved.glb`, `light-square.glb`, `construction-fence.glb`, `construction-cone.glb`, `bridge-pillar.glb` and sidewalk variants; choose by measured fit. See [Kenney licensing FAQ](https://kenney.nl/support).

| Map | Environment identity | Interior composition | Exterior composition | A / B / C scene variants |
|---|---|---|---|---|
| M01 | Town Square | Low civic/commercial centerpiece, paved plaza and planting beds | Suburban houses, sidewalks, lamp posts and small parking bay | Civic garden / neighborhood plaza / weekend market (static stalls or small shop facades) |
| M02 | Garden Boulevard | Long landscaped promenade with trees, low hedges and benches | Low commercial frontage at far edge, parking pockets and sidewalk lamps | Flower promenade / shopping avenue / garden offices |
| M03 | Hillside Neighborhood | Two small houses with yards, stone paths and terraced planting | Far-side tree grove, fences, quiet sidewalk and rocks | Terrace homes / woodland homes / pocket playground |
| M04 | Downtown Block | Low office/shop block with courtyard and street-facing entrances | Commercial buildings along far side, crosswalk-style decorative paving and lights | Office courtyard / shopping square / residential block |
| M05 | Logistics Avenue | Low warehouse or loading yard, marked parking and planted buffers | Industrial sheds, service fences and signs away from playable lane | Depot / delivery hub / green logistics park |
| M06 | Twin District Bridge | One low landscaped garden in each lobe; bridge approaches kept empty | Far-side buildings in separate districts, rails, pillars and small trees | Two neighborhoods / garden and business / transport district |
| M07 | Diamond Plaza | Low angular civic plaza, geometric beds and paved paths | Corner shops/houses, trees, lights and pedestrian paving | Formal gardens / arts plaza / neighborhood square |
| M08 | Old Town Gateway | Low town center in broad bulb; only low planting along stem | Compact houses and commercial facades beyond broad bulb, fences and rocks | Village center / town gate / garden village |
| M09 | Triangle Village | Small triangular park framed by low houses or civic buildings | Far-side village shops, fence segments, lamps and tree clusters | Village park / school-like courtyard / cottage square |
| M10 | Tech District | Low office/industrial campus around planted courtyard | Commercial or industrial structures, solar/utility props if available, parking | Office campus / utility campus / green research park |
| M11 | Lakeside Park | Low blue decorative pond or garden in broad bulb, rocks and reeds if available | Small suburban pavilion-like buildings, paths and mixed trees | Pond garden / botanical park / woodland retreat |
| M12 | Clover Garden City | Each lobe has distinct low composition: plaza, garden, small courtyard | Small buildings at far outer lobes, trees and planted recesses | Three gardens / three neighborhoods / civic-garden finale |

**Scene layout rules for all 120 levels:** Each table row has an explicit Scene ID, e.g. `B-014`: the letter selects the map's A/B/C composition above; the number is a stable scenery seed, not a gameplay seed. Use seed to choose compatible model variants, secondary prop positions and rotations from authored safe placement zones. Never randomize vehicle positions/queue or road geometry. Place large buildings only in far-side perimeter or genuinely open interior zones; keep foreground low. Use a coherent scale (cars are reference), consistent ground materials and lighting, soft shadows and color accents. Plan separate road, sidewalk, architecture, vegetation and parking zones; align buildings to paths and give them entrances, not scattered random props. Each board needs a recognizable focal point, at least two different building silhouettes where space permits, layered vegetation, at least one paved pedestrian/parking detail and a few roadside props. For tight maps use external expansion of the scenic base, not shrinkage of playable road or camera visibility. Suggested budgets for medium/large boards: 3–8 buildings, 8–18 trees, 12–30 low plants/rocks and 6–15 street props; scale down for compact boards or performance, without making them barren. Do not force these counts when they obstruct play. The figure-eight bridge and keyhole stem are protected clear zones.

- Reserve the full swept road and entry/exit envelopes, queue head visibility, bridge clearance and HUD safe areas before placing scenery. Add a clearance buffer of at least half normal car width beyond road shoulders; respect actual model bounds, including tree canopy. Static scenery is never a collision obstacle or a second driving route. Decorative parking bays must not resemble a playable entry or exit.
- Check camera-space occlusion against sampled cars around the loop, entering and exiting, for landscape and portrait; move tall buildings and trees away from foreground sightlines. Avoid shadows that make cars or markings unreadable. Preserve the full approved track and playable queue head framing.
- Use shared geometry/materials, instancing for repeated props, merged static geometry where suitable, per-map lazy asset loading, restrained shadow casters, disposal on level change. Profile actual representative low-end mobile and desktop; aim for smooth 60 FPS where supported and stable playable 30 FPS on target mobile. Use measured performance, not claims based on polygon count alone.
- QA: capture every level in landscape and portrait (automated if available). Review all 12 families and A/B/C compositions for richness, unique identity, alignment and no clipping. Check all 120 scene IDs deterministically. A plain green base with only a few bushes fails visual acceptance.

## 5. All 120 individual level designs

These are authored design targets, not random generation and not claims that the game has already been tested. There are ten chapters of 12 levels. Each row is a unique authored level with a fixed map/variant, direction, initial traffic, expanded release queue, queue count (Q), scenery ID, speed, teaching purpose and exact reward/first-appearance milestones. Store in data using stable IDs 1–120; no procedural substitution or shuffled queue order. Preserve existing completion data by ID.

### 5.1 How to implement the table

**Difficulty and queue length revision:** Every queue is longer than V3. Early tutorials are short but no longer trivial; subsequent chapters progressively extend queues, with small relief dips on first-ability teaching levels. Do not scale loop length linearly with total queue: temporary vehicles and clearance actions allow repeated traffic waves on a finite loop. The explicit capacity C and initial positions below were rechecked with a conservative slot-placement witness. Keep late levels dense, with meaningful intervals between clearance actions and heavy insertions. The abstract peak occupancy ceilings are 86% in Chapter 1, 88% in Chapters 2–4, 90% in Chapters 5–8 and 92% in Chapters 9–10. Preserve a capacity reserve rather than requiring exact bumper-to-bumper packing. These are offline headway-budget ceilings, not runtime occupancy guarantees; verify legal continuous merge windows. Preserve the existing speed targets; difficulty comes mainly from queue length, traffic patterns, timing, heavy footprint and exit scheduling. If final queues are long, render a visible lead queue (suggest 5–8 vehicles) with the exact remaining count and feed the rest from an off-board staging buffer; never require the entire 40+ car queue to be visible, shrink cars, or add controls. Queue refill cannot change order or cause overlapping entry traffic. No artificial time limit; do not force waits solely to pad duration. Playtest target duration and retry burden, not just completion count.

| Chapter | Queue range (vehicles) | Mean queue length, previous → revised |
|---|---:|---:|
| 1 | 8–14 | 6.8 → 10.7 |
| 2 | 13–20 | 8.5 → 16.7 |
| 3 | 15–23 | 8.7 → 19.5 |
| 4 | 20–26 | 10.2 → 23.0 |
| 5 | 23–29 | 11.0 → 26.0 |
| 6 | 26–32 | 11.0 → 29.0 |
| 7 | 29–35 | 11.0 → 32.0 |
| 8 | 32–38 | 11.0 → 35.0 |
| 9 | 35–41 | 12.0 → 38.0 |
| 10 | 38–46 | 12.2 → 42.0 |

**Q** = exact number of queued vehicles (one character per vehicle); **Scene** = environment composition and deterministic scene seed (§4.4).


- **Map:** `M01-S` means map type M01, standard layout; see §4.2. **Dir:** F/R. **Start slots:** exact initial normal-car positions in a normalized arc-length authoring grid, not actual snap-to-grid gameplay. Number of comma-separated positions = initial car count. **C:** target number of normal headway units around loop. Define normal headway `h` as the effective normal car body length plus clearance. Build usable circumference at least `C × h` and use measured actual path length `L`. Starting car at slot `k` is `s = (k/C) × L` measured forward from the merge in travel direction; all start cars N. Slots are offline placement references only. Cars and inputs move continuously; do not quantize the player to slots. `C` is a sizing target. Also compute peak headway over the queue in release order. Count the entering car before crediting relief, count N and T as one resident slot each and D as one resident slot and H as two resident slots, and credit departures only for exit-sign cars, scheduled special exits, and eligible clearance targets. Use the larger of C and that peak as the minimum sizing budget. H occupies approximately 1.5 normal body lengths, conservatively budgeted as 2 slots for design estimates.
- **Queue:** each character is one vehicle, leftmost launches first. N normal, T normal yellow taxi, X exit-sign car, P police, A ambulance, F fire truck, D normal delivery, G garbage truck, H heavy truck. Codes are case-sensitive. The count in the HUD equals remaining characters. No special vehicles are pre-placed in this first 120-level set. Use a visible exit branch whenever queue includes X/P/A/F/D/G. No branch required otherwise.
- **Speed:** multiplier of the current approved prototype's measured standard world-space speed; same for all vehicles during that level. Avoid sudden difficulty jumps. Early special tutorials intentionally reduce speed. Verify actual playable timing and tune if necessary; do not silently change intended role introductions, map families, reward milestones or queue order.
- **New vehicle:** first public appearance of base identity; “—” means no new gameplay identity/variant in that level. **Skin reward:** earned only after winning that level, not at its start. Unlocked skins may be selected later; the table's new-vehicle column is separate from cosmetic availability. First appearance of each map is in §4.1.
- **Focus:** level's intended timing or strategic challenge; not a new gameplay rule. Completion always follows §1. Initial spacing uses either a near-even pattern or two clusters; explicit slots remove ambiguity.
- For real solvability, run a deterministic timing search against the actual continuous merge/collision/exit simulation. The design's abstract capacity check assumes the player can wait until pending exits clear before making another release. This is a planning aid, not proof of sufficient merge windows or real-game solvability. For heavy insertion, verify contiguous gaps and real swept footprints; do not merely compare total free capacity. Save one legal winning input replay per level and deliberately failing merge tests. Tune geometry/initial placement/speed or minimally adjust queue only if necessary and record why. Never solve difficulty by automatically blocking bad taps.

### Chapter 1 — First Circuit (Levels 001–012)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 001 | M01-S | F | 12 | 1,7 | `NNNNNNNN` | 8 | A-001 | 0.85× | Sedan / normal | — | First Lap: First release and generous timing |
| 002 | M01-L | F | 14 | 1,5,10 | `NNNNNNNNN` | 9 | B-002 | 0.90× | SUV (normal variant) | — | Keep the Rhythm: Learn consecutive releases |
| 003 | M02-S | F | 14 | 1,5,10 | `NNNNNNNNN` | 9 | C-003 | 0.95× | — | — | The Long Oval: Read a wide oval |
| 004 | M03-S | R | 17 | 1,4,9,13 | `NNNNNNNNNN` | 10 | A-004 | 0.95× | — | — | Tall Loop: Learn reverse direction |
| 005 | M04-S | F | 17 | 1,4,8,12 | `NNNNNNNNNN` | 10 | B-005 | 1.00× | — | Sports Sedan | Rounded Square: Read straight-to-corner movement |
| 006 | M01-C | F | 14 | 1,3,8,10 | `TNNNNNNNN` | 9 | C-006 | 1.00× | Taxi | — | Tight Circle: Yellow taxis stay in traffic |
| 007 | M05-S | R | 14 | 1,2,3,8,9 | `NTNNTNNTTNN` | 11 | A-007 | 1.00× | — | — | Long Corners: Time releases between two traffic groups |
| 008 | M01-A | F | 17 | 1,3,7,9,13 | `TNNTNNNNNTNN` | 12 | B-008 | 1.05× | — | — | The Long Approach: Anticipate longer approach travel |
| 009 | M06-S | F | 14 | 1,4,7,10 | `TNNTNNNTNTNN` | 12 | C-009 | 1.00× | — | — | Figure Eight: Learn bridge separation |
| 010 | M07-S | F | 14 | 1,3,7,9,11 | `PNNNTNNTNNN` | 11 | A-010 | 1.05× | Police | — | Diamond Circuit: Police clears one ahead |
| 011 | M06-L | R | 14 | 1,2,3,8,9 | `NPNTNNPNTNNNN` | 13 | B-011 | 1.05× | — | — | Double Loop: Plan two police activations |
| 012 | M08-S | F | 13 | 1,2,3,7,8,9 | `PNTNPNTNTNNPNN` | 14 | C-012 | 1.10× | — | Luxury SUV | Grand Circuit: First chapter mixed finale |

### Chapter 2 — Emergency Routes (Levels 013–024)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 013 | M09-S | F | 14 | 1,4,7,10 | `PNNNTNNTNNPNNN` | 14 | B-013 | 1.00× | — | — | Learn triangular circuit |
| 014 | M04-L | R | 15 | 1,2,3,9,10 | `NPNNTNNPNNPNNNN` | 15 | C-014 | 1.05× | — | — | Use police twice on straights |
| 015 | M01-S | F | 14 | 1,3,8,10 | `ANNNNTNNTNPNN` | 13 | A-015 | 0.95× | Ambulance | — | Ambulance takes first exit |
| 016 | M02-A | R | 15 | 1,2,3,8,10 | `NANTNPNNPNNANTNN` | 16 | B-016 | 1.00× | — | — | Compare ambulance exits with circulating taxis |
| 017 | M10-S | F | 15 | 1,3,6,10,12 | `PNNANTNNPNNANTNN` | 16 | C-017 | 1.05× | — | — | Learn six-sided loop |
| 018 | M03-L | R | 15 | 1,2,3,9,10 | `TANNNPNNNNTNPPNNN` | 17 | A-018 | 1.05× | — | Sports Hatchback | Reverse loop clearance |
| 019 | M09-L | F | 15 | 1,2,3,8,10,11 | `PNTANPNNNNTNPNANN` | 17 | B-019 | 1.05× | — | — | Combine three exit behaviors |
| 020 | M01-L | F | 14 | 1,3,7,9,11 | `FNNNNTNNPNANPNNN` | 16 | C-020 | 1.00× | Fire truck | — | Fire truck clears two ahead |
| 021 | M05-S | R | 18 | 1,2,4,9,10,12 | `NFNNTANNNNXFNNNTNN` | 18 | A-021 | 1.05× | Exit-sign car | — | Fire truck and exit-sign relief on long straights |
| 022 | M11-S | F | 14 | 1,2,5,9,11 | `FNNTNNPNNNFNNNFNNNN` | 19 | B-022 | 1.00× | — | — | Read the rounded teardrop |
| 023 | M10-L | R | 14 | 1,2,3,8,9,10 | `PNFNNANTNNNNFNPNANN` | 19 | C-023 | 1.10× | — | — | Two distinct clearance roles |
| 024 | M07-L | F | 14 | 1,2,3,8,9,10 | `FNPNNTANNNNTFNNNTFNN` | 20 | A-024 | 1.10× | — | Race Car | Chapter finale with fire and police |

### Chapter 3 — Delivery & Clearance (Levels 025–036)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 025 | M01-S | F | 16 | 1,3,8,12 | `DNNNTNNNNXFNNNN` | 15 | C-025 | 0.95× | Delivery truck | — | Delivery trucks stay in traffic until cleared |
| 026 | M02-L | R | 18 | 1,2,3,9,12 | `NDTNNANNNNTANDNPNN` | 18 | A-026 | 1.00× | — | — | Merge delivery trucks around ambulance exits |
| 027 | M08-L | F | 13 | 1,2,4,7,8,10 | `PNDNNTFNNDNPNNDFNN` | 18 | B-027 | 1.05× | — | — | Release delivery before clearance |
| 028 | M12-S | F | 16 | 1,3,6,9,12 | `DNNANPNNNNNFNDNPNNN` | 19 | C-028 | 1.00× | — | — | Learn three-lobed clover |
| 029 | M11-L | R | 16 | 1,2,3,8,9,11 | `NDFNNTANNNNDFXNNDNN` | 19 | A-029 | 1.10× | — | — | Manage delayed exits on reverse loop |
| 030 | M01-S | F | 16 | 1,4,8,10,13 | `GNNNTNNNTAXNPGNNNN` | 18 | B-030 | 1.00× | Garbage truck | Flatbed Delivery | Garbage truck clears one behind |
| 031 | M09-S | R | 16 | 1,2,4,9,10 | `NGNNPNNNNGNNNNFNNGNN` | 20 | C-031 | 1.05× | — | — | Compare ahead and behind targets |
| 032 | M06-L | F | 13 | 1,2,4,7,9,10 | `GNTDFNNANNNPGNNPGNNNN` | 21 | A-032 | 1.05× | — | — | Backward target selection on bridge |
| 033 | M12-L | R | 18 | 1,3,4,10,12,14 | `PGNNDNTANNNNFNNTANNNN` | 21 | B-033 | 1.10× | — | — | Combine front and rear clearance |
| 034 | M10-S | F | 12 | 1,2,3,6,7,8 | `FNGNNDNPNNNPGNNPGNNPNN` | 22 | C-034 | 1.10× | — | — | Clearance order and temporary traffic |
| 035 | M01-L | F | 19 | 1,7,14 | `HNNNTNNGNNNGNNNDPNNN` | 20 | A-035 | 0.95× | Heavy truck | — | Heavy truck requires a larger gap |
| 036 | M05-L | R | 23 | 1,2,3,13,14 | `NHNNPNNTNNFNNTAXNTANHNN` | 23 | B-036 | 1.00× | — | Flatbed Truck | Practice wide insertion on a capsule |

### Chapter 4 — Heavy Traffic (Levels 037–048)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 037 | M04-L | F | 23 | 1,5,10,14,19 | `THNNGNNNNNGNXNHPNNNN` | 20 | A-037 | 1.05× | — | — | Free room before later normal merges |
| 038 | M07-L | R | 20 | 1,2,3,10,11 | `NHFNNDNTNNHNFNNNFNNNN` | 21 | B-038 | 1.05× | — | — | Clear traffic around heavy truck |
| 039 | M08-L | F | 20 | 1,3,7,10,14,16 | `PHNANGNNDNNNFNNGNNNNN` | 21 | C-039 | 1.10× | — | — | Heavy and directional clearance |
| 040 | M12-L | R | 17 | 1,2,3,9,11,12 | `GNHFNDTAPNNNNFNNHPNNNN` | 22 | A-040 | 1.10× | — | — | First challenge combining every role |
| 041 | M02-L | F | 23 | 1,2,3,13,14 | `HNTNNPNHNNXDPXHXFNNDNN` | 22 | B-041 | 1.05× | — | — | Find two wide insertion windows |
| 042 | M10-S | R | 15 | 1,2,4,8,9,11 | `DNGNTFNANNNTANNNFNNDPNN` | 23 | C-042 | 1.10× | — | Future Race | Watch overlapping exit schedules |
| 043 | M11-L | F | 23 | 1,4,9,11,16,19 | `ANPHNNDNGNNNGXXNHPNNTNN` | 23 | A-043 | 1.10× | — | — | Quick exit followed by heavy insertion |
| 044 | M06-L | R | 20 | 1,2,3,10,11,14 | `HNGNNFNTDNNNGNNNDPNNNFNN` | 24 | B-044 | 1.10× | — | — | Bridge traffic with mixed footprints |
| 045 | M04-L | F | 19 | 1,2,3,9,10,11 | `NHNNGNTFNNNDPXNDPNNNFNNN` | 24 | C-045 | 1.10× | — | — | Clear space before the heavy queue |
| 046 | M08-L | R | 23 | 1,4,8,12,16,19 | `DNHNPNTGNNNDPNNGNNNTANHNN` | 25 | A-046 | 1.10× | — | — | Delayed exit on a narrow return |
| 047 | M12-L | F | 21 | 1,2,3,11,12,14 | `ANHNFNNPNNNDPNHNFNNGNNNNN` | 25 | B-047 | 1.10× | — | — | Practice three-lobed traffic |
| 048 | M09-L | F | 20 | 1,2,3,4,11,13,14 | `FNHNPNDTANNNNFNNDPXHNFNNNN` | 26 | C-048 | 1.15× | — | — | Chapter finale with heavy traffic |

### Chapter 5 — Mixed Traffic (Levels 049–060)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 049 | M03-L | R | 23 | 1,3,8,11,16,19 | `TNDNHNGNNPNNTAXXTANNNNN` | 23 | B-049 | 1.05× | — | — | Time exit-sign departures around delivery trucks and taxis |
| 050 | M05-A | F | 22 | 1,2,3,11,12,13 | `ANHNTFNNPNNNGNNNTANNHPNN` | 24 | C-050 | 1.10× | — | Kart Oobi | Long approach with heavy |
| 051 | M08-S | R | 18 | 1,2,5,9,12,15 | `GNDNNTANFNNNTAXNDPNNHPNN` | 24 | A-051 | 1.10× | — | — | Narrow return and exit order |
| 052 | M04-L | F | 24 | 1,2,3,4,13,14,16 | `PNHTNNGNDNNNTAXXXFNNHPNNN` | 25 | B-052 | 1.15× | — | — | Alternating heavy and clearance |
| 053 | M01-L | R | 24 | 1,4,8,13,16,20 | `HNANFNNDNHNNNFNNHPNNGNNNN` | 25 | C-053 | 1.10× | — | — | Two heavy trucks with fire support |
| 054 | M07-S | F | 22 | 1,2,3,5,12,13,15 | `GNFNHTNNPNNNNFNNGNNNTANNNN` | 26 | A-054 | 1.15× | — | — | Backward clearance before a dense finish |
| 055 | M12-L | R | 23 | 1,2,3,5,12,13,14 | `DNTNPHNFANNNHPNNGNNHNFNNNN` | 26 | B-055 | 1.10× | — | — | Three lobes and varied dwell times |
| 056 | M10-L | F | 23 | 1,4,9,11,16,19 | `HNFNNGNDNTNNNFNXGXXNGNNNNNN` | 27 | C-056 | 1.15× | — | — | Fire and garbage against heavy traffic |
| 057 | M06-S | R | 23 | 1,2,3,12,13,14 | `PNANHNNDFNNNHPNNGXNNGNNNDNN` | 27 | A-057 | 1.10× | — | — | Compact crossing timing |
| 058 | M02-L | F | 20 | 1,2,3,4,11,13,14 | `FNHNNTGNPNNNNFNHNFNNNFNNNFNN` | 28 | B-058 | 1.15× | — | — | Wide oval with layered removals |
| 059 | M11-A | R | 26 | 1,4,6,11,14,19,22 | `DNHNAGNNPTNNTANNHPXNHPNNGNNN` | 28 | C-059 | 1.10× | — | — | Long approach into asymmetric curve |
| 060 | M09-L | F | 23 | 1,2,4,5,12,13,16 | `GNHFNNPDNTNNNFNHXFNNTANNHPNNN` | 29 | A-060 | 1.15× | — | Kart Oodi | Chapter finale with both clearance directions |

### Chapter 6 — Timing Mastery (Levels 061–072)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 061 | M04-S | R | 22 | 1,3,5,9,12,16,18 | `TNNHNPNFDNNXDPXXGXXNDPNNNN` | 26 | C-061 | 1.10× | — | — | Compact square pressure |
| 062 | M08-L | F | 22 | 1,2,3,4,11,12,15 | `ANHNGNDTFNNNTANNNFNNDPNNNNN` | 27 | A-062 | 1.15× | — | — | Keyhole exit visibility |
| 063 | M12-S | R | 20 | 1,3,6,10,12,15,17 | `PNFNDHNAGNNHNFNNGNNHNFNNTNN` | 27 | B-063 | 1.15× | — | — | Learn clover reverse rhythm |
| 064 | M05-L | F | 24 | 1,2,3,4,13,14,16 | `HNTNHNFNGNNNTANNNFNNNFNNGNNN` | 28 | C-064 | 1.10× | — | — | Two heavy insertion windows |
| 065 | M03-A | R | 24 | 1,3,6,10,14,17,20 | `GNANPHNDNTNNGNNXTAXNTANNNFNN` | 28 | A-065 | 1.15× | — | — | Anticipate a long entry |
| 066 | M10-L | F | 22 | 1,2,4,5,13,14,15 | `DNFNHNPGNNNNHPNNDPNHNFNNNFNNN` | 29 | B-066 | 1.20× | — | — | Delivery then two clearance actions |
| 067 | M01-L | R | 22 | 1,3,5,9,12,16,18 | `PNHNNATDFNNNDPXXDPXNHPNNNFNNN` | 29 | C-067 | 1.15× | — | — | Preserve space around the merge |
| 068 | M06-L | F | 20 | 1,2,3,4,11,13,14 | `FNHGNDNPNNNNDPNNNFNNDPNNNFNNNN` | 30 | A-068 | 1.15× | — | — | Figure-eight target order |
| 069 | M07-L | R | 26 | 1,4,7,11,13,16,20,23 | `GNDHNTFNNPNNTANNHPXXHPXNNFNNNN` | 30 | B-069 | 1.20× | — | — | Diagonal merge under pressure |
| 070 | M11-L | F | 29 | 1,2,4,5,16,18,19 | `HNPNTNDNAGNNHPNNHPXHXFXNTANNNNN` | 31 | C-070 | 1.15× | — | — | Heavy car and staggered exits |
| 071 | M02-A | R | 26 | 1,4,6,10,13,15,19,22 | `FNANHNGNTNNNGNNHNFNHNFNNTANNGNN` | 31 | A-071 | 1.20× | — | — | Long approach and quick exits |
| 072 | M09-L | F | 28 | 1,2,4,5,14,16,17,18 | `DNHNPNFNGNNHNFNNGNNNHPNNHPNNNFNN` | 32 | B-072 | 1.20× | — | — | Chapter finale: delayed clearance |

### Chapter 7 — Traffic Waves (Levels 073–084)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 073 | M08-L | R | 22 | 1,3,5,9,12,16,18 | `GNHNTNDNFPNHNFNNGNNHNFNNTANNN` | 29 | A-073 | 1.15× | — | — | Reverse keyhole mixed traffic |
| 074 | M12-L | F | 23 | 1,2,3,4,11,12,13,16 | `PNDHNNFNGTNNGNNNNFNNDPNHNFNNNN` | 30 | B-074 | 1.20× | — | — | Dense clover with clearance chain |
| 075 | M10-S | R | 26 | 1,4,6,10,13,15,19,22 | `ANHNFNNPDNNNDPNNGNXXTANNTANNNN` | 30 | C-075 | 1.20× | — | Kart Ooli | Compact six-sided timing |
| 076 | M04-L | F | 24 | 1,2,3,5,12,14,16,17 | `HNFNGNNTDPNNDPNNGXXXHPNNTANNGNN` | 31 | A-076 | 1.15× | — | — | Heavy first, then front and rear removal |
| 077 | M05-A | R | 29 | 1,4,7,11,15,18,22,25 | `DNTNHNFGNNNNHPNNHPNNTANHNFNNDNN` | 31 | B-077 | 1.20× | — | — | Long approach and delayed exits |
| 078 | M06-L | F | 24 | 1,2,4,5,13,14,16,17 | `GNFNHNADNPNNHPNNNFNNGNNHNFNNTANN` | 32 | C-078 | 1.20× | — | — | Mixed clearance on bridge |
| 079 | M03-L | R | 29 | 1,3,7,11,15,17,22,25 | `HNPNDNTNHGNNHPNXTAXXDPXHNFNNHPNN` | 32 | A-079 | 1.20× | — | — | Two heavy trucks, one backward clearance |
| 080 | M11-L | F | 25 | 1,2,4,5,13,14,17,18 | `FNHNNAGNDTNHNFNNDPNNGNNNHPNNNFNNN` | 33 | B-080 | 1.20× | — | — | Manage the teardrop exit |
| 081 | M07-A | R | 29 | 1,4,7,11,14,17,21,24 | `DNHNFNGNPNTNHPNNHPNNHPNNGNNNGNNNN` | 33 | C-081 | 1.25× | — | — | Long angled approach |
| 082 | M01-L | F | 29 | 1,2,3,5,15,16,17,20 | `ANHNGNPNHNNNDPNNHPNNDPNNTANNNFNNNN` | 34 | A-082 | 1.20× | — | — | Preserve room for second heavy |
| 083 | M09-L | R | 25 | 1,4,7,10,13,16,19,22 | `FNDNHNGNTPNNHPNNGNNNNFNHNFNNGNNNNN` | 34 | B-083 | 1.25× | — | — | Reverse triangle clearance chain |
| 084 | M12-L | F | 25 | 1,2,4,5,13,14,17,18 | `HNGNDFNATPNNGNNNGNNNGNXXXFNNTANNTNN` | 35 | C-084 | 1.25× | — | — | Chapter finale: all roles in clover |

### Chapter 8 — Advanced Circuits (Levels 085–096)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 085 | M02-L | R | 24 | 1,3,6,10,12,16,19,21 | `PNHNFNTNGDNNNFNNGNNXXFNHNFNNHPNN` | 32 | B-085 | 1.20× | — | — | Wide loop with heavy targets |
| 086 | M06-A | F | 29 | 1,2,4,5,15,16,18,20 | `DNANHNFNPGNNHPNNHPNNHPNNHPNNTANNN` | 33 | C-086 | 1.20× | — | — | Long bridge approach |
| 087 | M10-L | R | 26 | 1,4,6,10,13,15,19,22 | `HNGNNFNDNPNNHPNNGNXHXFNNDPNNNFNNN` | 33 | A-087 | 1.25× | — | — | Rear clearance on a hexagon |
| 088 | M08-L | F | 23 | 1,2,4,5,11,13,14,16 | `FNTHNDPNGNNNNFNNNFNNDPNNDPNHNFNNNN` | 34 | B-088 | 1.25× | — | — | Wait for actual exit before filling gap |
| 089 | M04-L | R | 28 | 1,4,7,11,14,17,21,24 | `GNHNANPNFDNHNFNNNFNNHPNNHPNNNFNHNN` | 34 | C-089 | 1.20× | — | — | Reverse square with quick relief |
| 090 | M11-L | F | 28 | 1,2,4,5,14,16,17,18 | `PNTHNDHNFNNNHPNNNFNNXFXHXFNNTANNDNN` | 35 | A-090 | 1.25× | — | Kart Oopi | Two heavy vehicles and delayed exit |
| 091 | M05-L | R | 29 | 1,4,6,10,15,18,22,25 | `FNHNGNDTNHNNHPNNHPXXDPXXXFNNDPNNDNN` | 35 | B-091 | 1.25× | — | — | Two heavy windows with rear clearance |
| 092 | M03-A | F | 28 | 1,2,4,5,6,14,16,17,20 | `ANHNFNGNDNNNDPNNTANNGNNXNFNHNFNNNFNN` | 36 | C-092 | 1.25× | — | — | Long approach into tall loop |
| 093 | M07-L | R | 26 | 1,4,6,10,13,15,19,22 | `DNHNPNTFNGNNTANNDPXXHPXXTAXXTANNDPNN` | 36 | A-093 | 1.25× | — | — | Angled merge and directional selection |
| 094 | M12-L | F | 27 | 1,3,4,6,7,14,16,18,20 | `GNFNHNPNATNNTANNTANNDPXXGXXNDPNHNFNNN` | 37 | B-094 | 1.25× | — | — | Three-lobe traffic clearance |
| 095 | M01-L | R | 28 | 1,2,4,5,7,15,17,19,21 | `HNPNGNDFNNNNDPNHNFNNDPXHXFXNTANHNFNNN` | 37 | C-095 | 1.30× | — | — | Dense circular timing |
| 096 | M09-L | F | 28 | 1,3,4,6,7,15,16,19,20 | `FNHNDTGNPANNTANNTANNHPXXDPXXXFXNGNNNNN` | 38 | A-096 | 1.30× | — | — | Chapter finale with all special roles |

### Chapter 9 — Precision Routes (Levels 097–108)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 097 | M06-L | R | 28 | 1,4,6,10,14,17,21,24 | `HNFNPNDTNHGNNNFNNGNNNTAXXDPNNGNNHNN` | 35 | C-097 | 1.20× | — | — | Two heavy trucks on bridge |
| 098 | M08-A | F | 29 | 1,2,4,5,7,15,16,18,20 | `GNDNHNPNFANTNDPNNGNNNHPNXTANNDPNNHNN` | 36 | A-098 | 1.25× | — | — | Long keyhole approach |
| 099 | M10-L | R | 25 | 1,2,5,8,10,14,17,19,22 | `PNHNGNDFNNTNNNFNNTAXXDPXXDPXXDPXXNNN` | 36 | B-099 | 1.25× | — | — | Alternate clearance directions |
| 100 | M12-L | F | 25 | 1,2,3,5,6,13,15,16,17 | `DNHFNNAGNPHNHNFNNNFNNDPNNGNNNNFNNHPNN` | 37 | C-100 | 1.25× | — | — | Two heavy trucks on clover |
| 101 | M04-L | R | 28 | 1,2,4,5,6,14,16,17,20 | `ANHNTFNGNDPNNGNNNTANNDPXXNFNNHPNHNFNN` | 37 | A-101 | 1.30× | — | — | Quick exit then dense queue |
| 102 | M02-A | F | 30 | 1,2,4,5,7,16,18,20,21 | `FNHNPNDNGNHNNHPNHNFNNGNNNTANNGNNNNFNNN` | 38 | B-102 | 1.30× | — | — | Long oval two-heavy sequence |
| 103 | M11-L | R | 24 | 1,3,6,8,12,14,16,19,21 | `GNHNANFDNPTNNDPNNDPNHXFXXDPXXTAXNDPNNN` | 38 | C-103 | 1.30× | — | — | Reverse teardrop with mixed exits |
| 104 | M05-L | F | 34 | 1,3,4,6,7,18,19,21,23 | `HNGNPNHNFDTNNNFNNNFNNTANNHPXNHPNNHPNHNN` | 39 | A-104 | 1.30× | — | — | Heavy-first and second heavy later |
| 105 | M07-L | R | 25 | 1,2,3,5,6,13,15,16,17 | `DXHNFNGNTAPNNNFNHNFNNDPNNHPXNDPNNDPNNNN` | 39 | B-105 | 1.30× | — | — | Diamond with delayed traffic |
| 106 | M03-L | F | 31 | 1,3,5,6,8,18,19,21,23 | `FNDNHPNGNANNNHPNNDPNNGNNNGNNNHPNNGNNNDNN` | 40 | C-106 | 1.30× | — | — | Tall loop and clearance order |
| 107 | M01-L | R | 33 | 1,3,4,6,9,18,19,21,22 | `HNANPGNFNDHNNNFNHNFNNTANXHPXXTANNHPNNTNN` | 40 | A-107 | 1.30× | — | — | Two heavy windows and all relief types |
| 108 | M12-L | F | 30 | 1,3,4,6,7,16,18,21,22 | `PNHNFNGNDTANNHPNNTANNGNNNTANNNFNNHPNNGNNN` | 41 | B-108 | 1.30× | — | — | Chapter finale: dense mixed traffic |

### Chapter 10 — Grand Circuit (Levels 109–120)

| Level | Map | Dir | C | Start slots | Queue | Q | Scene | Speed | New vehicle | Skin reward after win | Focus |
|---:|---|:---:|---:|---|---|---:|---|---:|---|---|---|
| 109 | M09-L | R | 24 | 1,2,3,5,6,13,15,16,17 | `HNPNDTFNAGNHNFNNDPNNHPNXXFXNNFNNDPNHNN` | 38 | A-109 | 1.25× | — | — | Finale chapter warm-up |
| 110 | M06-A | F | 30 | 1,3,4,6,8,17,18,20,21 | `GNHNFDNPNATNHNFNHNFNNHPNNTANNHPNNGNNNNN` | 39 | B-110 | 1.30× | — | Kart Oozi | Long bridge approach and rear targeting |
| 111 | M10-L | R | 29 | 1,4,6,10,13,16,18,22,25 | `DNHNANPNFGHNNNFNNHPNNGNNXDPXNDPNNNFNNNN` | 39 | C-111 | 1.30× | — | — | Two heavy trucks in reverse hexagon |
| 112 | M11-L | F | 30 | 1,3,4,6,7,16,17,20,21 | `FNHNDTNGNPHNNTANNTANXXFXHNFNHNFNHNFNNGNN` | 40 | A-112 | 1.30× | — | — | Late heavy after multiple exits |
| 113 | M04-A | R | 32 | 1,3,4,6,8,17,18,20,22 | `ANHNFNGNPDHNNHPNNNFNHNFNNTANNTANNDPNHNFNN` | 41 | B-113 | 1.30× | — | — | Long approach on rounded square |
| 114 | M08-L | F | 31 | 1,3,4,6,8,17,18,20,21 | `HNPNGNFDNHATHNFNNNFNNDPNXHPXNDPNNTANNHPNNN` | 42 | C-114 | 1.35× | — | — | Two large gaps on keyhole |
| 115 | M02-L | R | 30 | 1,4,7,10,15,18,21,24,27 | `GNFNHPNDNHTNNHPNHNFNHNFNNDPNHNFNNNFNNDPNNN` | 42 | A-115 | 1.30× | — | — | Wide oval, front and rear clearance |
| 116 | M07-L | F | 30 | 1,2,4,5,8,16,17,19,20 | `DNHNPNFNGANHNTANNTANNNFNNNFXXDPXNNFNNGNNNNN` | 43 | B-116 | 1.35× | — | — | Last heavy after a clearance chain |
| 117 | M05-A | R | 29 | 1,3,4,6,7,16,17,20,21 | `HNFNDTNGNPANNDPNNDPNNDPNNGNNXHPXXDPNNTANNTNN` | 44 | C-117 | 1.35× | — | — | Long approach endurance |
| 118 | M01-L | F | 24 | 1,2,3,5,6,12,14,15,16 | `PNHNGNDFNHTANNDPNNNFNNNFNNNFNNDPNNNFNNDPNNGNN` | 45 | A-118 | 1.35× | — | — | Dense circle mastery |
| 119 | M06-L | R | 32 | 1,3,4,6,8,17,18,20,22 | `FNHNPGNDTNAHNNGNNNGNXHNFXXTAXHXFNNNFNNNFNNDNN` | 45 | B-119 | 1.35× | — | — | Reverse figure-eight mastery |
| 120 | M12-L | F | 32 | 1,3,4,6,7,17,19,20,23 | `HNPNFNDNGNATNHNDPNNDPNNGXNNDPXHXFXXHPXNNFNNTNN` | 46 | C-120 | 1.35× | — | — | Grand finale uses every approved ability |

## 6. Progression, tutorials and minimal UI

### 6.1 Introduction schedule

Levels 1–5 normal traffic; 6–9 taxi; 10–14 police; 15–19 ambulance; 20–24 fire truck and exit-sign car (first at Level 21); 25–29 delivery; 30–34 garbage truck; 35–39 heavy truck; 40–120 combinations. Continue using previously taught roles as specified in each queue. On first appearance, show one short dismissible card with actual vehicle preview and one sentence: Sedan “Tap to merge. Avoid crashes”; Taxi “Yellow taxis stay in the loop until a clearance vehicle sends them to the exit”; Police “Sends the nearest unmarked normal car ahead to the exit”; Ambulance “Takes the first available exit”; Fire truck “Sends up to two unmarked normal cars ahead to the exit”; Exit-sign car “Cars painted to match the exit sign leave at the first available exit”; Delivery “Delivery trucks stay in traffic unless a clearance vehicle sends them to the exit”; Garbage truck “Sends the nearest unmarked normal car behind to the exit”; Heavy truck “Needs a bigger gap.” Show a small direction/target animation where useful. The tutorial never adds a second gameplay action. SUV's Level 2 appearance does not require a new ability tutorial. Replay should allow tutorial skip; store viewed state separately from completion.

### 6.2 Level-select map

Show Levels 1–120 in one draggable horizontal row with progress, Play Next, replay of completed and unlocked levels, and the skin selector. Locked nodes show a lock, completed nodes show a check, and the next node is highlighted. Level 1 is available by default. Completing a level unlocks the next. Level 120 is final completion with replay and map access. Persist completion IDs, unlocked levels, selected role skins and tutorial state under existing DareHop save conventions. Migrate old saves without resetting completion. No shop, ads, lives, currencies, fake future levels, leaderboard or required secondary controls.

### 6.3 Gameplay and UI

Preserve the approved vehicle/camera style while upgrading the scenery to the richer city/nature compositions in §4.4. Hybrid soft 3D arcade buttons and simple flat icons/text; orange primary, dark navy/green secondary, green success, coral red failure, light cream panels. Small logo, queue count, pause/map icon, optional release button; tap anywhere in board also releases. Main road remains unobstructed. Show level numbers on the map. Reserve in-level announcements for first-time vehicle introductions and skin unlocks. Pause includes Resume/Restart/Map and existing sound control. Success includes Continue/Map; failure includes Retry/Map. No complicated UI. Button assets must be blank with text/icons separate if generated. Make controls accessible and large enough for touch. Effects: subtle police/fire/ambulance beacon, target pulse and exit-color conversion, garbage rear indicator, delivery lap cue, compact collision flash/sparks and brief freeze, restrained victory feedback. Use original or properly licensed sounds. Do not copy proprietary Car Circle assets/code or exact levels.

## 7. Codex implementation and verification

1. Inspect current repository, game instructions, asset paths, loader, Three.js version, current levels and save format. Preserve working architecture, camera, input, renderer and scene; do not rewrite from scratch. Use actual supplied `kenney_car-kit.zip` and `kenney_city-kit-roads.zip` with their license files, plus the required official City Suburban, Commercial, Industrial and Nature packs in §4.4. Inspect and document actual asset files and licenses before integrating.
2. Implement player-controlled merge and normal and special vehicle roles, exit branch state machine, deterministic target selection and heavy footprints. Cache GLBs; normalize forward axis, pivot, dimensions and wheels. Share immutable geometry/materials; clone per-instance color where needed. Single animation loop, fixed/bounded substeps, arc-length positions and swept collision. Clean up resources on retry/level switching.
3. Implement all 12 map geometries and all 120 explicit level records above. Do not publish filler levels or a random generator. Build chapter-by-chapter, verifying before proceeding. All 120 retain their map family, variant, direction, queue lengths, taxi positions, speed, role introduction and skin milestones; expanded queues, revised capacity/starting positions and authored scenery IDs replace V3. Implement every environment recipe and validate all 120 scenes. All actual implementation adjustments must be recorded.
4. Test each role independently and in combinations: forward and reverse target selection, wrapped arc order, no/one eligible target, duplicate target lock, heavy and special vehicle exclusion, color-marked car exits without extra lap, normal taxi circulation and conversion, delivery circulation and clearance, ambulance first available branch, blocked exit fallback, last queued special, counters, pause/reset. Verify bad taps launch and crash, correct taps succeed; no blanket auto-protection. Test heavy fits wide gap/fails small gap. Verify no false collisions on grade-separated bridge. Run repeated loops at 30/60/120 FPS and check same speed/spacing/orientation.
5. Validate all 120 levels with actual physics and legal inputs, not a bypass: store reproducible successful replays, check initial separation, queue order and level-specific exits, prove every selected skin preserves gameplay footprints, and test deliberately bad merge timings. Record actual test results; do not claim completion before verification. Test maps, all environment compositions and per-level scene IDs, mobile/desktop framing, unlocks, persistence, single-row map navigation, all reward milestones and repeated retry/scene navigation. No public level nodes before verified implementation.
6. Update the repository README and relevant existing technical documentation to match the actual code (run/build/test commands, role/skin mappings, 12 maps and their environment recipes, 120 levels and revised queue sizes, asset manifest, progression storage/migration, effects, test results, known limitations). This is the only design input file; normal repository documentation updates remain required. Final Codex report: changed files, implementation status, tests run, actual failures or deferred items, screenshots and launch instructions. No false claim of completion.

## 8. Design provenance and validation status

V4 updates V3 in place and supersedes all earlier requirements. Approved vehicle roles, first appearances, skin milestones, road types, map assignments, travel directions and speed targets remain unchanged. The taxi correction retains every taxi position and queue length. Selected normal slots use exit-sign cars in the authored rows to keep dense waves solvable. Scene compositions, seed assignments, prop budgets and new asset dependencies are V4 design decisions. Four reserved vehicle models remain reserved. No original reference game's exact level data, code or assets are reused.

**Design-time checks:** Exactly 120 consecutive levels; all 12 map families; all queue counts increased and match their explicit strings; role introductions and rewards unchanged; initial slots unique and in range; conservative discrete placement witness for each queue with an explicit 8–14% minimum headway reserve by chapter (normal occupies one slot, heavy occupies two contiguous slots; clearance target chosen by wrapped order, temporary/special exits finish before next release). This witness tests abstract slot feasibility only. It is not a proof of continuous physical merge timing, actual difficulty, exit congestion, or visual quality. The extra city/nature archives were not supplied; their official catalog pages were checked, but actual models and fit remain for Codex to inspect. Codex must validate every level with legal input replays in the actual game, including bad taps that cause collisions, and inspect every scene. No runtime testing or asset integration was performed in this document revision.
