# LOOPLINE — Codex Implementation Requirements
## 3D Car-Circle-inspired gameplay prototype

**Document type:** Engineering implementation brief  
**Target:** Existing DareHop game repository  
**Engine/rendering:** Three.js  
**Priority:** Build and validate the playable 3D gameplay prototype before producing additional menus, marketing art, or content.

---

## 1. Project goal

Build an original one-tap traffic-loop puzzle inspired by the *gameplay concept* described in the supplied Car Circle reverse-requirements document.

The game must use actual 3D vehicle models and a fixed 3D camera. Do not use flat car sprites rotated in 2D.

The prototype should prove that:
1. 3D cars can travel naturally around a closed loop.
2. Each car turns to follow the track direction without spinning, drifting, banking, or visibly snapping.
3. The player can release queued cars into safe gaps with one tap.
4. Collision, failure, retry, and level completion work reliably.
5. The supplied Kenney asset packs can be loaded and used in the current Three.js project.

**Do not begin by building the full game, menus, economy, progression map, or dozens of levels.** First deliver one polished, playable vertical slice.

## 2. Source assets supplied

The following ZIP files are supplied with this task. Locate them in the repository/workspace or use the uploaded copies if they have been placed there:

- `kenney_car-kit.zip`
- `kenney_city-kit-roads.zip`

Both packs contain GLB models and a `License.txt`. The supplied packs are Kenney CC0 assets. Preserve the license files and include appropriate attribution only if required by the pack's actual license; do not remove license information.

### 2.1 Car Kit

The archive contains 50 GLB models under:

`Models/GLB format/`

Relevant model filenames include:

- `sedan.glb`
- `taxi.glb`
- `suv.glb`
- `police.glb`
- `firetruck.glb`
- `ambulance.glb`
- `delivery.glb`
- `van.glb`
- `truck.glb`
- `race.glb`
- `race-future.glb`
- `hatchback-sports.glb`
- `sedan-sports.glb`
- `wheel-default.glb`
- `wheel-dark.glb`
- `wheel-racing.glb`

The archive also contains additional vehicles and wheel models. Inspect the actual models before deciding which ones to use.

### 2.2 City Kit Roads

The archive contains 95 GLB models under:

`Models/GLB format/`

Relevant road and prop filenames include:

- `road-straight.glb`
- `road-straight-half.glb`
- `road-curve.glb`
- `road-bend.glb`
- `road-square.glb`
- `road-roundabout.glb`
- `road-side-entry.glb`
- `road-side-exit.glb`
- `road-end.glb`
- `road-bridge.glb`
- `road-intersection.glb`
- `road-crossroad.glb`
- `road-straight-barrier.glb`
- `road-curve-barrier.glb`
- `road-roundabout-barrier.glb`
- `construction-cone.glb`
- `construction-barrier.glb`
- `traffic-light.glb`
- road signs and other street props

Use the road kit where it fits. Do not force modular pieces into a circular or figure-eight track if the seams, curvature, scale, or road width look wrong. A custom procedural road mesh is preferred when necessary.

## 3. Mandatory first step: inspect the existing repository

Before changing code:

1. Inspect the repository structure, `README`, package scripts, game entry points, current Three.js version, renderer setup, asset conventions, and existing gameplay architecture.
2. Identify whether the game already has a working scene, camera, resize handling, input handling, asset loader, audio manager, and test setup.
3. Reuse the existing architecture and conventions. Do not replace the app, rewrite the build system, or introduce a second rendering/game framework.
4. Check whether the two ZIP archives are already present. If not, locate the supplied uploaded files or report exactly what is missing. Do not silently substitute online assets.
5. Record the asset paths and current project assumptions in a short implementation note.

If the repository is not a Three.js project, stop and report the mismatch before attempting a rewrite.

## 4. Visual direction

### 4.1 Target look

- Stylized low-poly 3D miniature traffic puzzle.
- Use the supplied Kenney cars as the main vehicle art.
- Fixed orthographic camera, elevated three-quarter/isometric view.
- Bright, clean, readable materials.
- A compact miniature road scene with restrained scenery.
- Soft shadows if supported by the existing renderer and performance budget.
- 2D HTML/UI overlay for level number, queue, controls, and result messages.

The world scenery is secondary. Gameplay readability and vehicle animation are the priority.

### 4.2 Camera

- Use a fixed orthographic camera unless the existing project has a strong technical reason to use another camera.
- The camera must not rotate to follow cars.
- Keep the entire track and the entry queue visible.
- Keep the play area centered and framed responsively for desktop and mobile aspect ratios.
- On resize, update camera bounds without changing the camera's viewing direction.
- Avoid excessive perspective distortion. The player must be able to judge car spacing and track occupancy.

### 4.3 Track appearance

- Build one closed loop and one entry lane for the first prototype.
- Use a consistent road width and smooth edges.
- Road surface should be clearly distinguishable from the surrounding ground.
- Add simple lane markings only if they do not interfere with vehicle readability.
- The entry lane must visually join the loop cleanly.
- Do not add decorative buildings, trees, signs, or traffic lights until the track and cars look correct.

## 5. Vehicle model integration

### 5.1 Initial vehicle selection

Start with these models, if their actual GLB files load and look appropriate:

- Normal traffic: `sedan.glb`, `taxi.glb`, `suv.glb`
- Special vehicle for prototype: `police.glb`

Do not implement firetruck/tow-truck gameplay in the first vertical slice unless the prototype is already stable.

### 5.2 Model inspection and normalization

For every selected GLB:

1. Load it with `GLTFLoader`.
2. Inspect its scene hierarchy, mesh names, materials, bounding box, dimensions, and local forward direction.
3. Determine whether wheel meshes are actually separate and independently animatable. Do not assume this based on the filename.
4. Normalize its scale to a shared gameplay length and width while preserving proportions.
5. Place its pivot/origin at a useful point near the vehicle's ground-plane center.
6. Correct the model's local forward axis with a parent wrapper or a one-time model correction. Do not add arbitrary per-frame rotation offsets.
7. Ensure all wheels and the body remain attached to the vehicle root.
8. Reuse loaded geometry/materials or cached clones appropriately; do not reload the same GLB for every car.

Create a small vehicle configuration table so each model can have a scale correction, forward-axis correction, wheel references, and gameplay dimensions without hardcoding special cases throughout the movement code.

### 5.3 Vehicle orientation — critical requirement

Cars must face the direction in which they are travelling.

Use the tangent of the path at the car's current progress to calculate the desired heading. Rotate the vehicle around the world vertical axis only.

Requirements:
- Smoothly interpolate heading across the 0/2π boundary.
- Do not use ordinary linear interpolation on raw Euler angles if it causes a long-way rotation.
- Use a shortest-angle interpolation or quaternion-based orientation.
- Keep the vehicle body level; no automatic banking or leaning.
- Do not rotate the camera or the entire scene.
- No visible snapping at the loop's start/end seam.
- No cars driving sideways or backwards due to an incorrect GLB forward axis.
- The car's front must consistently point along its movement direction at every point of the loop.
- Entry-lane movement must blend smoothly into loop movement, including heading.

**Acceptance test:** Run one car around the loop repeatedly. Record or inspect it at the top, bottom, left, right, and entry/merge sections. It must face the correct tangent at all positions and complete repeated laps without a heading discontinuity.

### 5.4 Wheel animation

- If the GLB has separate wheel meshes, identify and animate them.
- Wheel rotation should be proportional to distance travelled and wheel radius.
- Determine the correct local wheel axle from the model; do not assume every asset uses the same axis.
- If wheel animation is not reliable for a model, leave wheels static rather than visibly rotating them incorrectly.
- The vehicle body should not bounce excessively. A subtle suspension effect is optional and should be omitted if it harms readability.

### 5.5 Vehicle shadows

- Use the existing shadow system if practical.
- If real-time shadows are too expensive or visually unstable, use a subtle fake ground shadow.
- Shadows must remain beneath vehicles and must not rotate independently.

## 6. Track path and movement system

### 6.1 Path representation

Create a reusable path abstraction for:
- Closed-loop path.
- Entry path.
- Optional exit path (not required for the first prototype).

The path system must provide:
- Position at normalized progress `t`.
- Tangent/direction at normalized progress `t`.
- Approximate or sampled arc length.
- Position and tangent by distance travelled, preferably in world units.
- A consistent mapping between progress and travelled distance.

Prefer a Three.js curve or a custom path representation with arc-length lookup. Do not advance cars by simply incrementing `t` if the curve parameterization causes visible speed changes around the loop.

### 6.2 Constant-speed movement

- Cars on the loop move at a constant world-space speed.
- Movement must be time-step based using `deltaTime`.
- Avoid frame-rate-dependent movement.
- Use a stable update loop and clamp unusually large frame deltas after tab switching.
- Cars must maintain consistent spacing when travelling at the same speed.
- The first prototype should use one shared loop speed.

### 6.3 Queue and merge

- Show queued cars visibly on the entry lane.
- The next car in the queue is released on a tap/click/keyboard input.
- It moves along the entry path and merges onto the loop.
- It must join at the defined merge point with a smooth position and heading transition.
- It must not teleport, cut across the road, or rotate abruptly.
- Prevent a release if the merge is unsafe.
- The queue order must remain deterministic.

### 6.4 Safe-gap behavior

Implement safety based on distance along the path, not just 2D screen-space distance.

- Each vehicle has a collision length (or effective longitudinal half-length).
- Calculate the gap between the entering vehicle and nearby loop vehicles at the merge point.
- A release is allowed only if the entering car can merge without violating the minimum safe separation.
- The first input on a level may wait briefly for a safe gap (maximum 150 ms), matching the supplied reverse-requirements concept.
- If no safe gap is available, keep the queued car waiting; do not force a collision.
- Provide a clear visual response when the tap is accepted or when the player must wait.

### 6.5 Input buffering

- Tap/click anywhere in the gameplay area to request the next car.
- Space or Enter may also be supported for desktop testing.
- Buffer at most two additional tap requests during the release cooldown.
- Do not allow unbounded buffered input.
- Do not release multiple cars in a single frame.
- Ignore gameplay input while the level is failed, completed, or paused.

## 7. First prototype gameplay rules

Keep the initial rules deliberately small.

### 7.1 Level setup

Create one deterministic test level containing:
- One closed circular loop.
- One entry lane.
- A small number of cars already moving on the loop.
- A queue of approximately 6–8 cars.
- At least two visually different normal vehicle models.
- A fixed shared speed.

The level must be deterministic so movement, merging, and collision bugs can be reproduced.

### 7.2 Win condition

The player wins when:
- The queue is empty.
- No car is still entering or merging.
- No required gameplay vehicle remains in a transitional state.

Show a simple completion message and a restart/next-level action. Do not build the full progression system yet.

### 7.3 Lose condition

- A collision occurs when two cars violate the defined minimum separation.
- Trigger one clear failure state.
- Stop or reset gameplay safely; do not leave cars continuing to move behind the failure UI.
- Provide a retry action.
- Retry must reset the exact same deterministic level state.

### 7.4 Special vehicles

For the first prototype, the police model may be loaded and displayed in the queue, but its removal mechanic is optional. Prioritize normal cars and correct movement first.

Do not implement tow truck, fire truck, exit car, wave levels, unlocks, skins, or procedural level generation until the base prototype passes acceptance tests.

## 8. UI requirements for the prototype

Keep UI minimal and functional:

- Level label.
- Remaining queue count.
- A clear tap/click hint before the first release.
- Pause/resume control if the existing project already has a standard pause pattern.
- Failure overlay with Retry.
- Completion overlay with Continue/Retry.

UI should be a 2D overlay and must not be rendered as text floating in the 3D world.

Do not spend time designing a complete home screen, world map, shop, settings screen, or reward system in this task.

## 9. Technical and performance requirements

- Use the project's existing Three.js version and architecture.
- Use `GLTFLoader` from the matching Three.js version.
- Avoid introducing a second Three.js copy.
- Cache GLB loading and share immutable geometry/material resources where safe.
- Clone materials only when a car needs an individual color or state.
- Avoid creating new vectors, quaternions, or temporary objects unnecessarily inside every car update if the project performance profile makes this significant.
- Use a single animation loop.
- Dispose of temporary geometries, materials, and render targets correctly when scenes are destroyed.
- Avoid memory leaks when retrying or restarting.
- Keep the prototype responsive on a typical modern mobile browser.
- If the existing project has a quality/performance setting, follow it.

## 10. Suggested code organization

Adapt names and locations to the existing repository rather than blindly creating this exact structure.

Potential separation:

- `VehicleAssetLoader` — load/cache GLB models and inspect/normalize them.
- `VehicleConfig` — model-specific scale, forward-axis, wheel, and dimension settings.
- `TrackPath` — path position, tangent, arc length, and distance lookup.
- `TrackBuilder` — road surface and entry lane geometry.
- `VehicleController` — movement, heading, wheel animation, and state.
- `TrafficManager` — loop traffic, queue, safe merge, and collision checks.
- `LevelDefinition` — deterministic initial vehicle positions and queue.
- `GameplayScene` — scene composition and lifecycle.
- `GameplayUI` — HTML/UI overlay and user actions.

Do not create unnecessary abstractions if the current project already has equivalent systems.

## 11. Testing requirements

Add automated tests where the repository supports them. At minimum, create a reproducible manual test checklist.

Required cases:

1. A car completes at least 10 full laps without position or heading discontinuity.
2. A car faces the tangent correctly at top, bottom, left, and right sides of a circle.
3. A car enters from the queue and smoothly joins the loop.
4. A car never teleports or visibly snaps at the merge.
5. An unsafe release is rejected or waits; it does not create an immediate overlap.
6. A safe release enters correctly.
7. Two cars that violate the collision threshold trigger failure exactly once.
8. Retry restores the exact same initial positions, queue, and speed.
9. Win occurs only after the queue is empty and no car is entering.
10. Buffered taps never exceed the two-request cap.
11. Movement speed is effectively the same at 30, 60, and 120 FPS.
12. Resizing the browser does not crop the track or rotate the camera.
13. Restarting repeatedly does not duplicate render loops or leak scene objects.
14. All chosen GLB assets load without missing textures or console errors.

If the project has a browser automation or screenshot workflow, use it to capture the prototype at desktop and mobile aspect ratios.

## 12. Acceptance criteria

The task is complete only when all of the following are true:

- The game runs in the existing project using its normal development command.
- The scene displays real Kenney 3D car models.
- The camera is fixed and orthographic (unless a documented existing constraint prevents it).
- Cars follow a smooth circular track at constant speed.
- Cars face their direction of travel naturally.
- The queue, one-tap release, safe merge, collision, retry, and win condition work.
- The scene is readable at desktop and mobile sizes.
- No placeholder 2D car sprites are used for the main vehicles.
- No external or unlicensed replacement assets have been introduced.
- No major console errors, broken model loads, or duplicate animation loops remain.
- The implementation includes a concise report of changed files, asset paths, test results, and known limitations.

## 13. Out of scope for this task

Do not implement these yet:

- Full home screen and menu flow.
- World map or level-select screen.
- 40 handcrafted levels.
- Procedural level generator.
- Car skin shop or unlock economy.
- Daily challenges, leaderboards, achievements.
- Ads or rewarded-ad mechanics.
- Multiple worlds and scenery themes.
- Full sound design.
- Tow truck/fire truck removal mechanics.
- Wave levels.
- Production polish beyond what is needed to validate the 3D gameplay prototype.

These can be planned after the core prototype is approved.

## 14. Important design constraints

- This is an original DareHop game. Use Car Circle only as a reference for the broad one-tap traffic-loop puzzle concept.
- Do not copy its name, logo, screenshots, exact level layouts, artwork, sounds, code, or proprietary assets.
- Use the supplied Kenney GLB models and original project code.
- Do not generate replacement car art if the supplied models are usable.
- Do not change the game's art direction halfway through implementation.
- Do not add unnecessary gameplay features before the core loop is proven.
- Prioritize correct car orientation and smooth movement over scenery.

---

## 15. Codex final response

When finished, report:

1. What you found in the existing repository.
2. Which car and road GLB models were actually used.
3. How you determined each model's forward direction and wheel hierarchy.
4. How the track path, arc-length movement, orientation, and merge logic work.
5. Which gameplay features are implemented.
6. Tests run and their results.
7. How to run the prototype.
8. Any remaining visual or technical issues.

If an asset is missing, malformed, or unsuitable, explain the issue and propose the smallest compatible fix. Do not silently replace it.


## 16. Documentation updates after implementation

After the prototype is implemented and tested, update the repository documentation to describe what was actually built.

This is a required part of the task, not an optional follow-up.

1. Update the existing `README.md` (or the project's current game documentation entry point) with:
   - What LOOPLINE is and how the prototype works.
   - Prerequisites and the exact commands to install, run, build, and test it.
   - Controls and current prototype gameplay rules.
   - Where the supplied Kenney assets are stored and which models are used.
   - Any required asset preparation or model-loading notes.
2. Add or update a concise technical document in the repository (for example, `docs/LOOPLINE-IMPLEMENTATION.md`) describing:
   - Scene and camera setup.
   - Track/path representation and how constant-speed movement is calculated.
   - Vehicle model normalization, forward-axis correction, and wheel animation (if implemented).
   - Queue, safe-gap/merge, collision, win, and retry behavior.
   - Important configuration values and where to change them.
   - Current limitations and known issues.
3. Update the documentation to match the final code, not the original plan. Clearly mark anything not implemented.
4. Do not overwrite or silently rewrite this requirements document as if planned features were completed. Keep the original requirements as the specification; add implementation notes separately.
5. Do not document commands, features, models, tests, or results that were not actually verified.
6. If the project already has a documentation structure, follow it rather than creating duplicate README or docs files.
7. Include the documentation files among the changed files in the final Codex report.

### Documentation acceptance criteria

The task is not complete until another developer can clone/open the repository, follow the documented setup instructions, run the prototype, understand the controls, and locate the vehicle and road assets without needing this conversation.
