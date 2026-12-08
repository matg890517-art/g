# 3D model export notes

The original 0.15.0 game creates its 3D world procedurally in Three.js; it does not load GLB files.
The GLBs in this folder are standalone exports reconstructed from the source geometry/material
definitions in `source-reference/`. They are provided for reuse in other engines or for replacing
procedural construction where that is useful.

Tank models retain the source's voxel-grid layout, material palette, wheel placement, stepped
turret, star decals, and barrel dimensions. The exported hierarchy is intentionally modular:
`TankRoot` → `Hull` and `TurretPivot`; `BarrelPivot` is a child of `TurretPivot`.

- Up axis: +Y
- Tank forward axis: +Z
- One tank voxel: 0.26 game units
- Turret pivot from root: [0, 1.30, -0.13]
- Barrel pivot from turret: [0, 0.26, 0.858]

Terrain cells, destructible wall segments, props and scenery are static modular examples.
The game's live terrain deformation, shell motion, effects timing and instancing remain implemented
in the original TypeScript source. Static VFX GLBs are visual building blocks, not animated clips.
All model meshes use vertex colours and have no external texture dependencies.
