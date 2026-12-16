# LOOPLINE implementation

[LOOPLINE V4](LOOPLINE-V4-SPECIFICATION.md) is the source for the 120 authored rows. `src/level-data.ts` preserves their IDs, map family and variant, direction, initial slots, ordered queue, scenery IDs, speed, reward and focus. `src/levels.ts` builds the paths from those records. The frame loop (`src/frame-loop.ts`), Three.js stage, model cache, camera controls, crash system and DareHop SDK adapter remain in use.

## Geometry and authored tuning

Twelve reusable paths cover circles, wide and tall ovals, rounded squares, capsules, grade-separated figure eights, diamonds, keyholes, triangles, hexagons, teardrops and clovers. Each role follows arc-length distance at the authored level's multiplier of 4.86 world units per second. The trails, real collision boxes and road ribbons share the same curves. Elevated branches preserve 1.95 units of separation. Reverse courses reorient their approach tangent. The long-approach variant uses a 4.1-unit authored run before horizontal widening.

Courses use at least 1.85 length units per slot before widening, taking the larger of the authored sizing target and the peak settled-wave headway estimate. The estimate counts taxis and delivery trucks as temporary traffic, heavy trucks as two slots, and clearance against eligible normal cars only. Layout floors retain the previously approved circumference when restoring special exits reduces the estimated headway. Levels 6–9 regain their taxi exit branches. Levels 54, 80, 82, 83, 106, 108 and 118 use an extra 35% capacity margin after replay tests exposed gaps that the continuous merge driver could not reliably use. Levels 105 and 109 retain sizing floors of 28 and 26 headway slots to preserve usable merge windows after adding exit-sign relief. The keyhole exit uses a clear outer branch near .25 of its arc rather than the central return at .50. Figure-eight ramps use early outer exit points to avoid crossing other branches. Exit-sign cars replace selected normal slots in dense queues. Taxi positions, queue lengths, and speed multipliers are preserved.

The visible lead queue is bounded by the entry road. Negative approach distances stage remaining cars off-board, and the queue counter includes them. Pairwise queue spacing includes both footprints. Valid presses launch immediately without checking loop safety. Multiple cars may approach at once. Presses made while the lead car is off-board are discarded immediately. Pointer input releases only when a tap finishes inside the board, and drag or pinch gestures consume their input.

## Roles and progression

| Role | Main behavior |
|---|---|
| Normal | Stays on the loop |
| Heavy | Stays with a 1.5× longitudinal footprint |
| Taxi | Takes the next available exit after one full lap |
| Exit-sign car | Matches the sign and takes the first available exit |
| Ambulance | Takes the first available exit |
| Delivery | Takes the next available exit after two full laps |
| Police | Converts one eligible car ahead and takes the first available exit |
| Fire | Converts up to two eligible cars ahead and takes the first available exit |
| Garbage | Converts one eligible car behind and takes the first available exit |
| Color-marked converted | Retains its model and footprint and takes the next available exit |

Only unmarked sedans, SUVs, and cars using normal cosmetic skins are eligible. Every special, heavy truck, and already-marked car is skipped. Targets are sorted by wrapped arc distance and then stable vehicle ID. Selection happens once after merge. Each target receives the level’s fixed exit color and is excluded from future selections. Exit-sign cars and clearance targets display that color on their body. Autonomous exit vehicles keep their original paint and follow their designated timing. Lap counts start at the successful merge. The asphalt stripes, HUD, and octagonal roadside sign display the same fixed pass color. Sign placement clears all three road paths and reserves room from scenery. An occupied exit defers a departure for one loop. The round finishes at the last queued car’s successful merge, even if an exit is scheduled or in progress. Entry and exit tips have six-unit straight extensions. Contact uses true normalized vehicle footprints on the three-dimensional paths. First impact adds an 80 ms presentation freeze and original synthesized sound. Crash momentum and secondary impacts resume after the brief freeze.

The current save key remains `darehop.loopline.progress`. Existing contiguous completions and selected level migrate by ID. Completed levels grant their listed skin rewards idempotently, and the save stores selected skins by role and viewed tutorial IDs. The single-row level map, reward previews, vehicle tutorial cards, the Taxi and Delivery Truck help pages, and skin previews reuse the existing renderer and UI. The live SDK can pause or mute the game.

## Art and verification

Asset filenames, licenses, archives, and scale conventions are in the [asset manifest](LOOPLINE-ASSET-MANIFEST.md). The A/B/C prefix controls palettes and lot budgets, and each scene seed controls deterministic asset and lot choices. Urban blocks use a continuous city grid with shaded building façades, street-side storefronts and small pedestrian squares. The playable roads cut the grid using sampled clearance, leaving adjoining blocks on both sides. Façade heights are reduced along default camera sightlines.

- `pnpm --filter loopline test` exercises arc length, merge timing, exits, vehicle roles, crash dynamics, saved progress and all authored levels.
- `node games/loopline/scripts/verify-levels.mjs` checks `tests/winning-inputs.json` at 60 FPS by dispatching normal player requests. To regenerate from the deterministic timing driver, pass `--write`.
- Chromium captured all 120 boards at desktop and portrait sizes. Additional smoke checks cover single-row map navigation, model previews, asset loading, an ambulance course and the finale's staged queue.
- Review final scene art and profile on a physical low-end phone before production approval. No DareHop submission is part of this change.

- 2026-12-12 (0.6.11): Enforced the existing one-active-merge rule for board taps, the release button, and keyboard input.
- 2026-12-12 (0.6.12): Restored fast launches; only fresh eligible presses release cars, and taking over a practice replay stops autoplay.
- 2026-12-12 (0.6.13): How to Play uses a shared road image, separate vehicle/title art, and live rules. Skins lists model thumbnails, unlock levels, and equipped state without changing rewards or saves. The map keeps its horizontal route and labels next, completed, and locked levels more clearly.
- 2026-12-12 (0.6.14): Gameplay is the navigation hub. Map Back preserves the active round, modal Help/Skins suspend it, Pause has only a resume action, and View expands without reflowing Release or the skin picker.
- 2026-12-12 (0.6.16): Render original instanced downtown blocks inside and outside the loop when space permits, with decorative lanes, shop fronts, roofs and pockets of green. The road finish uses slate asphalt, pale concrete curbs with gaps at crossings and junctions, and feeder-road zebra crossings. Track paths, driveable width, traffic simulation and the default camera are unchanged. Kenney’s starter-project screenshot was a composition reference only; nothing from that project was imported.
