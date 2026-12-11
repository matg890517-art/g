# LOOPLINE implementation

Starter Circuit extends the approved 0.2.0 prototype in place. The single Phaser 4 scene drives Three.js and the existing DareHop SDK lifecycle. Level 1 keeps the prototype’s rounded loop, merge lane, miniature board, camera orientation, colors, and HUD. Merge timing remains decisive, with immediate release when the first input arrives. Vehicle contact can end the round anywhere along the routes. This release uses the vehicle specification's chapter schedule for exits and police alongside the level design's road shapes and traffic counts.

## Level data

`src/levels.ts` defines the 12 authored layouts, speed multipliers, initial arc-length fractions, and ordered queue model and role. Loop traffic has one speed and one normalized collision length per level. The deterministic autoplay driver checks projected clearance before tapping. These results use 120 FPS and empty input state.

| Level | Layout | Initial + queue | Speed | Special queue positions, one-based | Cars left in autoplay |
|---|---|---:|---:|---|---:|
| 01 First Lap | Prototype circle | 2 + 5 | .85× | | 7 |
| 02 Keep the Rhythm | Large circle | 3 + 6 | .90× | | 9 |
| 03 The Long Oval | Horizontal oval | 3 + 7 | .95× | | 10 |
| 04 Tall Loop | Reverse vertical oval | 4 + 6 | .95× | | 10 |
| 05 Rounded Square | Rounded square | 4 + 7 | 1× | | 11 |
| 06 Tight Circle | Compact circle | 4 + 6 | 1× | Green 1 | 9 |
| 07 Long Corners | Reverse long capsule | 5 + 7 | 1× | Green 2, 5 | 10 |
| 08 The Long Approach | Circle with longer run | 5 + 8 | 1.05× | Green 3, 7 | 11 |
| 09 Figure Eight | Grade-separated figure eight | 4 + 6 | 1× | Green 1 | 9 |
| 10 Diamond Circuit | Rounded diamond | 5 + 7 | 1.05× | Police 1 | 10 |
| 11 Double Loop | Reverse grade-separated figure eight | 5 + 8 | 1.05× | Green 4, police 2 and 7 | 8 |
| 12 Grand Circuit | Rounded keyhole | 6 + 8 | 1.10× | Green 3 and 8, police 1 and 6 | 8 |

Vehicle IDs start at zero, with the initial loop cars followed by the queue. At 120 FPS autoplay, the police conversions target ID 0 in Level 10, IDs 5 then 10 in Level 11, and IDs 0 then 10 in Level 12. Human release timing can change the nearest eligible target.

## Roads and movement

`paths.ts` retains the original analytic circle and adds sampled 3D arc-length tables for the remaining loops, entry roads, and exit ramps. All courses are stretched 14% horizontally before their world distances are measured. The same widened centerline drives vehicle poses and the asphalt ribbons. Polyline position and tangent interpolation preserve smooth joins, and pitch follows the real road height on ramps. The upper figure-eight branches reach 1.95 world units above the lower branches and have a solid deck edge and rails. The camera starts at the original viewing angle. The View controls orbit around the board, cycle through three tilt angles, and apply bounded orthographic zoom. Rotation and tilt refit the board before zoom is applied. The camera uses the same renderer and does not alter traffic simulation or release input.

The standard speed is 4.86 world units per second. Stop lines give waiting cars enough clearance from passing traffic. Entry runs are measured along each widened approach, roughly 2.23 units in Level 1, 2.89 in Level 5, 3.06 in Level 8, and 2.56 elsewhere. `contact.ts` samples the same 3D path poses used by the renderer and builds an oriented box per active car from the normalized GLB dimensions. It checks queued, entering, circulating, and exiting cars in short movement increments, then narrows the first overlap to locate the impact. Retired cars are excluded. Bridge clearance separates cars by height. Each impact takes the involved cars off their paths. An in-plane impulse with partial restitution transfers momentum along the contact normal, and off-center contact adds spin. The wrecks retain the road height at impact. Drag settles their slide and spin, and their bounds stay active throughout. Survivors continue on their routes unless they crash. Wrecks can be hit again while moving or after settling. The first impact fails the round and closes the release controls. Retry becomes available while the pileup can still be unfolding. A two-input buffer releases after the previous car has merged and the next car has reached the stop line. The first tap launches immediately, even when the approach is occupied.

## Vehicle and exit behavior

`vehicles.ts` loads and caches the Kenney models. The five cars use +Y up and +Z forward, confirmed by the front wheel node positions. Each loaded model is recentered at ground height and uniformly normalized to length 1.14. The four road wheel meshes roll about local X with a native radius of 0.30, scaled with the body. The SUV spare stays fixed. The exit palette replaces paint swatches while retaining window, tire, and lamp colors. Source geometry, materials, and textures are shared across instances.

`traffic.ts` tracks queued, entering, circulating, exiting, and removed phases. Green cars take the next exit, including the first time a queued green car reaches it. Police still run a full lap before exiting. Police converts exactly one normal car in the forward half of the loop, choosing the nearest by forward arc distance. A car behind or already special is ineligible. When no target is eligible, the police completes its own route. The target changes role in place, shows a green pulse, and takes the next exit. The tangent ramp preserves position and speed and keeps the exit paved through the removal point. Completion waits for the queue, entering car, and every required exit.

## Scene, feedback, and progression

`stage.ts` fits, lights and renders a single reusable diorama. It uses low-scale Suburban and Nature trees and rocks at positions checked against the road and queue samples. Entry cones are from City Kit Roads. Wrecks render from their simulated world-space pose with a small cosmetic tilt and squash. Every impact uses a radial spray of instanced embers, a short flame burst, a flash, and fading smoke. The rebound coefficient is .68, twice the previous .34, and lower slide drag keeps wrecks moving longer. Bridge supports and flared asphalt at both junctions clarify the road shape. Reduced-motion users see the wreck without waiting for the reveal animation. Retry restores the original vehicle list and clears transient effects.

`main.ts` handles the HUD, outcome overlays, map and SDK round lifecycle. `progress.ts` validates the local save, unlocks the next level, preserves completed levels for replay, and records the last selected one. One renderer and one update loop serve all levels. Level changes dispose generated geometry and materials while preserving reusable GLB resources until shutdown.

## Verification and chapter limits

- `pnpm --filter loopline test` checks all levels at 30/60/120 FPS, arc-length joins and heading, bridge separation, first contact, multi-car pileups, retry, the release cadence and immediate first tap, exit accounting, police targeting, and saved unlocks.
- In the browser, test an occupied approach and Retry, finish Level 1 and Continue, return to the map through Pause, replay Level 1, and reload to verify the saved unlock. Use `?unlock` to inspect all routes at desktop and portrait widths and `?level=12&autoplay&speed=8` to verify the finale.
- Fire-truck mechanics, cosmetics and audio are reserved for later work. This chapter uses local progression. Physical device performance and the live DareHop console require a separate check.
