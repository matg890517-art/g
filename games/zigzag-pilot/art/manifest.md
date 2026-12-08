# Zigzag Pilot art v2 - manifest

Parsed by tools/build_assets.py: every `## <sheet>.png` section, rows with exactly 5 cells `| row | col | name | cell | box |`, box = x, y, w, h (full untrimmed frame, transparent padding included). Detail tables have 7 columns so the parser ignores them.
Sheets are drawn at 2x; recommended build SCALE is in the detail tables and in `scale_v2.py`. Origins are fractions of the frame (Phaser setOrigin). Alias rows (same box, old 1.0.0 name) keep existing code working.

## 01-world-tiles.png

World tiles and neon edges - sheet 1424x512 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | tile_block | 256x256 | 24, 24, 256, 256 |
| 1 | 2 | tile_rampLR | 256x256 | 304, 24, 256, 256 |
| 1 | 3 | tile_rampLL | 256x256 | 584, 24, 256, 256 |
| 1 | 4 | tile_rampUL | 256x256 | 864, 24, 256, 256 |
| 1 | 5 | tile_rampUR | 256x256 | 1144, 24, 256, 256 |
| 2 | 1 | edge_straight | 336x80 | 24, 304, 336, 80 |
| 2 | 2 | edge_faint | 336x80 | 384, 304, 336, 80 |
| 3 | 1 | edge_diag | 443x80 | 24, 408, 443, 80 |
| 3 | 2 | edge_faint_diag | 443x80 | 491, 408, 443, 80 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| tile_block | 256x256 | 0, 0 | 0.5 | t_block | NORMAL | 256 px = 1 tile; built 128 px; setDisplaySize(PX,PX); seamless 4x4 |
| tile_rampLR | 256x256 | 0, 0 | 0.5 | t_rampLR | NORMAL | '/' solid lower-right; exact 45 deg, transparent outside; setDisplaySize(PX,PX) |
| tile_rampLL | 256x256 | 0, 0 | 0.5 | t_rampLL | NORMAL | '\\' solid lower-left; exact 45 deg, transparent outside; setDisplaySize(PX,PX) |
| tile_rampUL | 256x256 | 0, 0 | 0.5 | t_rampUL | NORMAL | 'A' solid upper-left; exact 45 deg, transparent outside; setDisplaySize(PX,PX) |
| tile_rampUR | 256x256 | 0, 0 | 0.5 | t_rampUR | NORMAL | 'B' solid upper-right; exact 45 deg, transparent outside; setDisplaySize(PX,PX) |
| edge_straight | 336x80 | 0.5, 0.5 | 0.5 | t_edge | ADD | glow core length 256 src px (= 1 tile), 40 px pad each end+side; centre on segment midpoint, rotate atan2; setScale(PX/128) after 0.5 build |
| edge_faint | 336x80 | 0.5, 0.5 | 0.5 | t_edgeF | NORMAL | glow core length 256 src px (= 1 tile), 40 px pad each end+side; centre on segment midpoint, rotate atan2; setScale(PX/128) after 0.5 build |
| edge_diag | 443x80 | 0.5, 0.5 | 0.5 | t_edgeD | ADD | glow core length 362 src px (= tile*sqrt2), 40 px pad each end+side; centre on segment midpoint, rotate atan2; setScale(PX/128) after 0.5 build |
| edge_faint_diag | 443x80 | 0.5, 0.5 | 0.5 | t_edgeF (diag) | NORMAL | glow core length 362 src px (= tile*sqrt2), 40 px pad each end+side; centre on segment midpoint, rotate atan2; setScale(PX/128) after 0.5 build |

## 02-hazards.png

Spikes, thorn wheel, gear (+ spin loops) - sheet 3776x2400 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | spike_up | 360x360 | 24, 24, 360, 360 |
| 1 | 2 | spike_down | 360x360 | 408, 24, 360, 360 |
| 1 | 3 | spike_left | 360x360 | 792, 24, 360, 360 |
| 1 | 4 | spike_right | 360x360 | 1176, 24, 360, 360 |
| 2 | 1 | spike_row_3_up | 872x360 | 24, 408, 872, 360 |
| 2 | 2 | spike_row_3_down | 872x360 | 920, 408, 872, 360 |
| 3 | 1 | thorn_wheel | 512x512 | 24, 792, 512, 512 |
| 3 | 2 | thorn_wheel_spin_0 | 512x512 | 560, 792, 512, 512 |
| 3 | 3 | thorn_wheel_spin_1 | 512x512 | 1096, 792, 512, 512 |
| 3 | 4 | thorn_wheel_spin_2 | 512x512 | 1632, 792, 512, 512 |
| 3 | 5 | thorn_wheel_spin_3 | 512x512 | 2168, 792, 512, 512 |
| 3 | 6 | thorn_wheel_spin_4 | 512x512 | 2704, 792, 512, 512 |
| 3 | 7 | thorn_wheel_spin_5 | 512x512 | 3240, 792, 512, 512 |
| 4 | 1 | thorn_wheel_spin_6 | 512x512 | 24, 1328, 512, 512 |
| 4 | 2 | thorn_wheel_spin_7 | 512x512 | 560, 1328, 512, 512 |
| 4 | 3 | neon_gear | 512x512 | 1096, 1328, 512, 512 |
| 4 | 4 | neon_gear_spin_0 | 512x512 | 1632, 1328, 512, 512 |
| 4 | 5 | neon_gear_spin_1 | 512x512 | 2168, 1328, 512, 512 |
| 4 | 6 | neon_gear_spin_2 | 512x512 | 2704, 1328, 512, 512 |
| 4 | 7 | neon_gear_spin_3 | 512x512 | 3240, 1328, 512, 512 |
| 5 | 1 | neon_gear_spin_4 | 512x512 | 24, 1864, 512, 512 |
| 5 | 2 | neon_gear_spin_5 | 512x512 | 560, 1864, 512, 512 |
| 5 | 3 | neon_gear_spin_6 | 512x512 | 1096, 1864, 512, 512 |
| 5 | 4 | neon_gear_spin_7 | 512x512 | 1632, 1864, 512, 512 |
| 5 | 5 | hazard_aura | 512x512 | 2168, 1864, 512, 512 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| spike_up | 360x360 | 0.5, 0.8528 | 0.5 | t_spike | NORMAL | drawn facing up, do NOT rotate; origin = base midpoint (same role as t_spike 0.5,120/140); base 0.92 tile wide, 0.86 tile tall (= SPIKE_VIS); art > hitbox (SPIKE_HIT .3/.62 unchanged); setScale(PX/128) |
| spike_down | 360x360 | 0.5, 0.1472 | 0.5 | t_spike | NORMAL | drawn facing down, do NOT rotate; origin = base midpoint (same role as t_spike 0.5,120/140); base 0.92 tile wide, 0.86 tile tall (= SPIKE_VIS); art > hitbox (SPIKE_HIT .3/.62 unchanged); setScale(PX/128) |
| spike_left | 360x360 | 0.8528, 0.5 | 0.5 | t_spike | NORMAL | drawn facing left, do NOT rotate; origin = base midpoint (same role as t_spike 0.5,120/140); base 0.92 tile wide, 0.86 tile tall (= SPIKE_VIS); art > hitbox (SPIKE_HIT .3/.62 unchanged); setScale(PX/128) |
| spike_right | 360x360 | 0.1472, 0.5 | 0.5 | t_spike | NORMAL | drawn facing right, do NOT rotate; origin = base midpoint (same role as t_spike 0.5,120/140); base 0.92 tile wide, 0.86 tile tall (= SPIKE_VIS); art > hitbox (SPIKE_HIT .3/.62 unchanged); setScale(PX/128) |
| spike_row_3_up | 872x360 | 0.5, 0.8528 | 0.5 | 3x t_spike | NORMAL | 3 spikes, centres at x=180,436,692 src px (52+128+256k); base line y=307 (up) / 53 (down); width 3 tiles + 52 pad |
| spike_row_3_down | 872x360 | 0.5, 0.1472 | 0.5 | 3x t_spike | NORMAL | 3 spikes, centres at x=180,436,692 src px (52+128+256k); base line y=307 (up) / 53 (down); width 3 tiles + 52 pad |
| thorn_wheel | 512x512 | 0.5, 0.5 | 0.5 | thorn_wheel | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle |
| thorn_wheel_spin_0 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_1 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_2 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_3 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_4 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_5 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_6 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| thorn_wheel_spin_7 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.75 tiles; keep scale 1.75*PX/frame.width; radially shaded, safe to setAngle; 8 frames cover 30 deg (12-fold), loop |
| neon_gear | 512x512 | 0.5, 0.5 | 0.5 | neon_gear | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate |
| neon_gear_spin_0 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_1 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_2 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_3 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_4 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_5 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_6 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| neon_gear_spin_7 | 512x512 | 0.5, 0.5 | 0.5 | new (optional spin loop) | NORMAL | frame = 1.62 tiles; keep scale 1.62*PX/frame.width; safe to rotate; 8 frames cover 45 deg (8 teeth), loop |
| hazard_aura | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | soft violet halo behind wheel/gear, scale same as wheel, alpha 0.5 |

## 03-goal-trail.png

Checkpoint flag, finish gate, trails, engine flames - sheet 2499x1895 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | checkpoint_flag | 471x668 | 24, 24, 471, 668 |
| 1 | 2 | checkpoint_flag_wave_0 | 471x668 | 519, 24, 471, 668 |
| 1 | 3 | checkpoint_flag_wave_1 | 471x668 | 1014, 24, 471, 668 |
| 1 | 4 | checkpoint_flag_wave_2 | 471x668 | 1509, 24, 471, 668 |
| 1 | 5 | checkpoint_flag_wave_3 | 471x668 | 2004, 24, 471, 668 |
| 2 | 1 | finish_gate | 661x697 | 24, 716, 661, 697 |
| 2 | 2 | finish_gate_lit | 661x697 | 709, 716, 661, 697 |
| 2 | 3 | trail_up | 349x348 | 1394, 890, 349, 348 |
| 2 | 4 | trail_down | 349x348 | 1767, 890, 349, 348 |
| 3 | 1 | trail_zigzag | 1088x320 | 24, 1437, 1088, 320 |
| 3 | 2 | trail_segment | 320x64 | 1136, 1565, 320, 64 |
| 3 | 3 | trail_head | 128x128 | 1480, 1533, 128, 128 |
| 4 | 1 | engine_flame_cyan_0 | 200x90 | 24, 1781, 200, 90 |
| 4 | 2 | engine_flame_cyan_1 | 200x90 | 248, 1781, 200, 90 |
| 4 | 3 | engine_flame_cyan_2 | 200x90 | 472, 1781, 200, 90 |
| 4 | 4 | engine_flame_magenta_0 | 200x90 | 696, 1781, 200, 90 |
| 4 | 5 | engine_flame_magenta_1 | 200x90 | 920, 1781, 200, 90 |
| 4 | 6 | engine_flame_magenta_2 | 200x90 | 1144, 1781, 200, 90 |
| 4 | 1 | engine_trail | 200x90 | 24, 1781, 200, 90 |
| 3 | 1 | zigzag_trail_segment | 1088x320 | 24, 1437, 1088, 320 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| checkpoint_flag | 471x668 | 0.217, 0.961 | 0.5 | checkpoint_flag | NORMAL | pole right edge x=120 src, base centre x=102,y=642; pole fixed in all wave frames; 8-10 fps loop |
| checkpoint_flag_wave_0 | 471x668 | 0.217, 0.961 | 0.5 | new (wave loop) | NORMAL | pole right edge x=120 src, base centre x=102,y=642; pole fixed in all wave frames; 8-10 fps loop |
| checkpoint_flag_wave_1 | 471x668 | 0.217, 0.961 | 0.5 | new (wave loop) | NORMAL | pole right edge x=120 src, base centre x=102,y=642; pole fixed in all wave frames; 8-10 fps loop |
| checkpoint_flag_wave_2 | 471x668 | 0.217, 0.961 | 0.5 | new (wave loop) | NORMAL | pole right edge x=120 src, base centre x=102,y=642; pole fixed in all wave frames; 8-10 fps loop |
| checkpoint_flag_wave_3 | 471x668 | 0.217, 0.961 | 0.5 | new (wave loop) | NORMAL | pole right edge x=120 src, base centre x=102,y=642; pole fixed in all wave frames; 8-10 fps loop |
| finish_gate | 661x697 | 0.5, 0.963 | 0.5 | finish_gate | NORMAL | _lit = after crossing / pulse; same box as finish_gate |
| finish_gate_lit | 661x697 | 0.5, 0.963 | 0.5 | finish_gate | NORMAL | _lit = after crossing / pulse; same box as finish_gate |
| trail_up | 349x348 | 0.5, 0.5 | 0.5 | trail graphics() | ADD | 45 deg trail piece, 1 tile run x 1 tile rise core, 36 px pad; scale PX/128 |
| trail_down | 349x348 | 0.5, 0.5 | 0.5 | trail graphics() | ADD | 45 deg trail piece, 1 tile run x 1 tile rise core, 36 px pad; scale PX/128 |
| trail_zigzag | 1088x320 | 0.5, 0.5 | 0.5 | zigzag_trail_segment / menu trail | ADD | 4-leg decorative zigzag for menus/preview |
| trail_segment | 320x64 | 0.5, 0.5 | 0.5 | Play trail graphics() | ADD | straight glow 256 core + 32 pad; stretch scaleX to segment length/256, rotate to segment |
| trail_head | 128x128 | 0.5, 0.5 | 0.5 | t_dot glow at ship | ADD | ship glow |
| engine_flame_cyan_0 | 200x90 | 1.0, 0.5 | 0.5 | engine_trail | ADD | optional flicker overlay (frames 0-2, ~15 fps); origin at nozzle; slide/hold/dive already have flame baked; magenta for eclipse |
| engine_flame_cyan_1 | 200x90 | 1.0, 0.5 | 0.5 | engine_trail | ADD | optional flicker overlay (frames 0-2, ~15 fps); origin at nozzle; slide/hold/dive already have flame baked; magenta for eclipse |
| engine_flame_cyan_2 | 200x90 | 1.0, 0.5 | 0.5 | engine_trail | ADD | optional flicker overlay (frames 0-2, ~15 fps); origin at nozzle; slide/hold/dive already have flame baked; magenta for eclipse |
| engine_flame_magenta_0 | 200x90 | 1.0, 0.5 | 0.5 | engine_trail | ADD | optional flicker overlay (frames 0-2, ~15 fps); origin at nozzle; slide/hold/dive already have flame baked; magenta for eclipse |
| engine_flame_magenta_1 | 200x90 | 1.0, 0.5 | 0.5 | engine_trail | ADD | optional flicker overlay (frames 0-2, ~15 fps); origin at nozzle; slide/hold/dive already have flame baked; magenta for eclipse |
| engine_flame_magenta_2 | 200x90 | 1.0, 0.5 | 0.5 | engine_trail | ADD | optional flicker overlay (frames 0-2, ~15 fps); origin at nozzle; slide/hold/dive already have flame baked; magenta for eclipse |
| engine_trail | alias | same as engine_flame_cyan_0 | 0.6 | engine_trail | | alias of engine_flame_cyan_0 |
| zigzag_trail_segment | alias | same as trail_zigzag | 0.5 | zigzag_trail_segment | | alias of trail_zigzag |

## 04-ships.png

Ships: normal (menus/shop), slide, hold (45 up), dive (45 down), crashed - sheet 2704x3240 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | vanguard_normal | 512x512 | 24, 24, 512, 512 |
| 1 | 2 | vanguard_slide | 512x512 | 560, 24, 512, 512 |
| 1 | 3 | vanguard_hold | 512x512 | 1096, 24, 512, 512 |
| 1 | 4 | vanguard_dive | 512x512 | 1632, 24, 512, 512 |
| 1 | 5 | vanguard_crashed | 512x512 | 2168, 24, 512, 512 |
| 2 | 1 | comet_normal | 512x512 | 24, 560, 512, 512 |
| 2 | 2 | comet_slide | 512x512 | 560, 560, 512, 512 |
| 2 | 3 | comet_hold | 512x512 | 1096, 560, 512, 512 |
| 2 | 4 | comet_dive | 512x512 | 1632, 560, 512, 512 |
| 2 | 5 | comet_crashed | 512x512 | 2168, 560, 512, 512 |
| 3 | 1 | orbiter_normal | 512x512 | 24, 1096, 512, 512 |
| 3 | 2 | orbiter_slide | 512x512 | 560, 1096, 512, 512 |
| 3 | 3 | orbiter_hold | 512x512 | 1096, 1096, 512, 512 |
| 3 | 4 | orbiter_dive | 512x512 | 1632, 1096, 512, 512 |
| 3 | 5 | orbiter_crashed | 512x512 | 2168, 1096, 512, 512 |
| 4 | 1 | flux_normal | 512x512 | 24, 1632, 512, 512 |
| 4 | 2 | flux_slide | 512x512 | 560, 1632, 512, 512 |
| 4 | 3 | flux_hold | 512x512 | 1096, 1632, 512, 512 |
| 4 | 4 | flux_dive | 512x512 | 1632, 1632, 512, 512 |
| 4 | 5 | flux_crashed | 512x512 | 2168, 1632, 512, 512 |
| 5 | 1 | prism_normal | 512x512 | 24, 2168, 512, 512 |
| 5 | 2 | prism_slide | 512x512 | 560, 2168, 512, 512 |
| 5 | 3 | prism_hold | 512x512 | 1096, 2168, 512, 512 |
| 5 | 4 | prism_dive | 512x512 | 1632, 2168, 512, 512 |
| 5 | 5 | prism_crashed | 512x512 | 2168, 2168, 512, 512 |
| 6 | 1 | eclipse_normal | 512x512 | 24, 2704, 512, 512 |
| 6 | 2 | eclipse_slide | 512x512 | 560, 2704, 512, 512 |
| 6 | 3 | eclipse_hold | 512x512 | 1096, 2704, 512, 512 |
| 6 | 4 | eclipse_dive | 512x512 | 1632, 2704, 512, 512 |
| 6 | 5 | eclipse_crashed | 512x512 | 2168, 2704, 512, 512 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| vanguard_normal | 512x512 | 0.5, 0.5 | 0.5 | vanguard_normal | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no flame; menus/shop/select (alias keeps SHIPS frames working) |
| vanguard_slide | 512x512 | 0.5, 0.5 | 0.5 | vanguard_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; flame baked; nozzle at (-134,0) from centre (src px) |
| vanguard_hold | 512x512 | 0.5, 0.5 | 0.5 | vanguard_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-up (do not setAngle) |
| vanguard_dive | 512x512 | 0.5, 0.5 | 0.5 | vanguard_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-down (do not setAngle) |
| vanguard_crashed | 512x512 | 0.5, 0.5 | 0.5 | vanguard_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no tint needed |
| comet_normal | 512x512 | 0.5, 0.5 | 0.5 | comet_normal | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no flame; menus/shop/select (alias keeps SHIPS frames working) |
| comet_slide | 512x512 | 0.5, 0.5 | 0.5 | comet_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; flame baked; nozzle at (-154,0) from centre (src px) |
| comet_hold | 512x512 | 0.5, 0.5 | 0.5 | comet_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-up (do not setAngle) |
| comet_dive | 512x512 | 0.5, 0.5 | 0.5 | comet_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-down (do not setAngle) |
| comet_crashed | 512x512 | 0.5, 0.5 | 0.5 | comet_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no tint needed |
| orbiter_normal | 512x512 | 0.5, 0.5 | 0.5 | orbiter_normal | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no flame; menus/shop/select (alias keeps SHIPS frames working) |
| orbiter_slide | 512x512 | 0.5, 0.5 | 0.5 | orbiter_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; flame baked; nozzle at (-154,0) from centre (src px) |
| orbiter_hold | 512x512 | 0.5, 0.5 | 0.5 | orbiter_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-up (do not setAngle) |
| orbiter_dive | 512x512 | 0.5, 0.5 | 0.5 | orbiter_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-down (do not setAngle) |
| orbiter_crashed | 512x512 | 0.5, 0.5 | 0.5 | orbiter_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no tint needed |
| flux_normal | 512x512 | 0.5, 0.5 | 0.5 | flux_normal | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no flame; menus/shop/select (alias keeps SHIPS frames working) |
| flux_slide | 512x512 | 0.5, 0.5 | 0.5 | flux_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; flame baked; nozzle at (-149,0) from centre (src px) |
| flux_hold | 512x512 | 0.5, 0.5 | 0.5 | flux_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-up (do not setAngle) |
| flux_dive | 512x512 | 0.5, 0.5 | 0.5 | flux_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-down (do not setAngle) |
| flux_crashed | 512x512 | 0.5, 0.5 | 0.5 | flux_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no tint needed |
| prism_normal | 512x512 | 0.5, 0.5 | 0.5 | prism_normal | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no flame; menus/shop/select (alias keeps SHIPS frames working) |
| prism_slide | 512x512 | 0.5, 0.5 | 0.5 | prism_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; flame baked; nozzle at (-154,0) from centre (src px) |
| prism_hold | 512x512 | 0.5, 0.5 | 0.5 | prism_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-up (do not setAngle) |
| prism_dive | 512x512 | 0.5, 0.5 | 0.5 | prism_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-down (do not setAngle) |
| prism_crashed | 512x512 | 0.5, 0.5 | 0.5 | prism_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no tint needed |
| eclipse_normal | 512x512 | 0.5, 0.5 | 0.5 | eclipse_normal | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no flame; menus/shop/select (alias keeps SHIPS frames working) |
| eclipse_slide | 512x512 | 0.5, 0.5 | 0.5 | eclipse_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; flame baked; nozzle at (-154,0) from centre (src px) |
| eclipse_hold | 512x512 | 0.5, 0.5 | 0.5 | eclipse_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-up (do not setAngle) |
| eclipse_dive | 512x512 | 0.5, 0.5 | 0.5 | eclipse_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; painted 45 deg nose-down (do not setAngle) |
| eclipse_crashed | 512x512 | 0.5, 0.5 | 0.5 | eclipse_normal + setAngle/tint | NORMAL | 512 frame, hull 360 wide, pivot = frame centre in every pose; display setScale(1.5*PX/180) after 0.5 build; no tint needed |

## 05-effects.png

Effect frame strips and particles - sheet 3240x1930 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | crash_burst_0 | 384x384 | 24, 24, 384, 384 |
| 1 | 2 | crash_burst_1 | 384x384 | 432, 24, 384, 384 |
| 1 | 3 | crash_burst_2 | 384x384 | 840, 24, 384, 384 |
| 1 | 4 | crash_burst_3 | 384x384 | 1248, 24, 384, 384 |
| 1 | 5 | crash_burst_4 | 384x384 | 1656, 24, 384, 384 |
| 1 | 6 | crash_burst_5 | 384x384 | 2064, 24, 384, 384 |
| 2 | 1 | level_burst_0 | 512x512 | 24, 432, 512, 512 |
| 2 | 2 | level_burst_1 | 512x512 | 560, 432, 512, 512 |
| 2 | 3 | level_burst_2 | 512x512 | 1096, 432, 512, 512 |
| 2 | 4 | level_burst_3 | 512x512 | 1632, 432, 512, 512 |
| 2 | 5 | level_burst_4 | 512x512 | 2168, 432, 512, 512 |
| 2 | 6 | level_burst_5 | 512x512 | 2704, 432, 512, 512 |
| 3 | 1 | coin_spark_0 | 256x256 | 24, 1000, 256, 256 |
| 3 | 2 | coin_spark_1 | 256x256 | 304, 1000, 256, 256 |
| 3 | 3 | coin_spark_2 | 256x256 | 584, 1000, 256, 256 |
| 3 | 4 | coin_spark_3 | 256x256 | 864, 1000, 256, 256 |
| 3 | 5 | checkpoint_place_0 | 320x320 | 1144, 968, 320, 320 |
| 3 | 6 | checkpoint_place_1 | 320x320 | 1488, 968, 320, 320 |
| 3 | 7 | checkpoint_place_2 | 320x320 | 1832, 968, 320, 320 |
| 3 | 8 | checkpoint_place_3 | 320x320 | 2176, 968, 320, 320 |
| 4 | 1 | confetti_rect_pink | 64x40 | 24, 1324, 64, 40 |
| 4 | 2 | confetti_rect_cyan | 64x40 | 112, 1324, 64, 40 |
| 4 | 3 | confetti_rect_gold | 64x40 | 200, 1324, 64, 40 |
| 4 | 4 | confetti_rect_violet | 64x40 | 288, 1324, 64, 40 |
| 4 | 5 | confetti_rect_green | 64x40 | 376, 1324, 64, 40 |
| 4 | 6 | confetti_rect_white | 64x40 | 464, 1324, 64, 40 |
| 4 | 7 | confetti_ribbon_pink | 64x64 | 552, 1312, 64, 64 |
| 4 | 8 | confetti_ribbon_cyan | 64x64 | 640, 1312, 64, 64 |
| 4 | 9 | confetti_ribbon_gold | 64x64 | 728, 1312, 64, 64 |
| 4 | 10 | confetti_ribbon_violet | 64x64 | 816, 1312, 64, 64 |
| 4 | 11 | confetti_ribbon_green | 64x64 | 904, 1312, 64, 64 |
| 4 | 12 | confetti_ribbon_white | 64x64 | 992, 1312, 64, 64 |
| 5 | 1 | glow_dot | 128x128 | 24, 1589, 128, 128 |
| 5 | 2 | glow_dot_white | 128x128 | 176, 1589, 128, 128 |
| 5 | 3 | glow_dot_pink | 128x128 | 328, 1589, 128, 128 |
| 5 | 4 | particle_streak | 192x32 | 480, 1637, 192, 32 |
| 5 | 5 | level_complete_confetti | 472x506 | 696, 1400, 472, 506 |
| 1 | 3 | crash_burst | 384x384 | 840, 24, 384, 384 |
| 3 | 2 | coin_spark | 256x256 | 304, 1000, 256, 256 |
| 3 | 6 | checkpoint_place | 320x320 | 1488, 968, 320, 320 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| crash_burst_0 | 384x384 | 0.5, 0.5 | 0.5 | crash_burst | ADD | 6-frame strip, ~20 fps, play once at crash point |
| crash_burst_1 | 384x384 | 0.5, 0.5 | 0.5 | crash_burst | ADD | 6-frame strip, ~20 fps, play once at crash point |
| crash_burst_2 | 384x384 | 0.5, 0.5 | 0.5 | crash_burst | ADD | 6-frame strip, ~20 fps, play once at crash point |
| crash_burst_3 | 384x384 | 0.5, 0.5 | 0.5 | crash_burst | ADD | 6-frame strip, ~20 fps, play once at crash point |
| crash_burst_4 | 384x384 | 0.5, 0.5 | 0.5 | crash_burst | ADD | 6-frame strip, ~20 fps, play once at crash point |
| crash_burst_5 | 384x384 | 0.5, 0.5 | 0.5 | crash_burst | ADD | 6-frame strip, ~20 fps, play once at crash point |
| level_burst_0 | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | 6-frame strip, ~16 fps, level complete centre |
| level_burst_1 | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | 6-frame strip, ~16 fps, level complete centre |
| level_burst_2 | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | 6-frame strip, ~16 fps, level complete centre |
| level_burst_3 | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | 6-frame strip, ~16 fps, level complete centre |
| level_burst_4 | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | 6-frame strip, ~16 fps, level complete centre |
| level_burst_5 | 512x512 | 0.5, 0.5 | 0.5 | new | ADD | 6-frame strip, ~16 fps, level complete centre |
| coin_spark_0 | 256x256 | 0.5, 0.5 | 0.5 | coin_spark | ADD | 4 frames ~16 fps |
| coin_spark_1 | 256x256 | 0.5, 0.5 | 0.5 | coin_spark | ADD | 4 frames ~16 fps |
| coin_spark_2 | 256x256 | 0.5, 0.5 | 0.5 | coin_spark | ADD | 4 frames ~16 fps |
| coin_spark_3 | 256x256 | 0.5, 0.5 | 0.5 | coin_spark | ADD | 4 frames ~16 fps |
| checkpoint_place_0 | 320x320 | 0.5, 0.5 | 0.5 | checkpoint_place | ADD | 4 frames ~16 fps at flag base |
| checkpoint_place_1 | 320x320 | 0.5, 0.5 | 0.5 | checkpoint_place | ADD | 4 frames ~16 fps at flag base |
| checkpoint_place_2 | 320x320 | 0.5, 0.5 | 0.5 | checkpoint_place | ADD | 4 frames ~16 fps at flag base |
| checkpoint_place_3 | 320x320 | 0.5, 0.5 | 0.5 | checkpoint_place | ADD | 4 frames ~16 fps at flag base |
| confetti_rect_pink | 64x40 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_rect_cyan | 64x40 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_rect_gold | 64x40 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_rect_violet | 64x40 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_rect_green | 64x40 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_rect_white | 64x40 | 0.5, 0.5 | 0.5 | t_bit | NORMAL | white, tintable |
| confetti_ribbon_pink | 64x64 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_ribbon_cyan | 64x64 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_ribbon_gold | 64x64 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_ribbon_violet | 64x64 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_ribbon_green | 64x64 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| confetti_ribbon_white | 64x64 | 0.5, 0.5 | 0.5 | t_bit + tint | NORMAL | pre-coloured confetti bit |
| glow_dot | 128x128 | 0.5, 0.5 | 0.5 | t_dot | ADD | 128 src; t_dot was 64 -> multiply old setScale by 0.5 after 0.5 build (=same size) |
| glow_dot_white | 128x128 | 0.5, 0.5 | 0.5 | t_dot | ADD | 128 src; t_dot was 64 -> multiply old setScale by 0.5 after 0.5 build (=same size) |
| glow_dot_pink | 128x128 | 0.5, 0.5 | 0.5 | t_dot | ADD | 128 src; t_dot was 64 -> multiply old setScale by 0.5 after 0.5 build (=same size) |
| particle_streak | 192x32 | 1.0, 0.5 | 0.5 | new | ADD | crash/speed streak, rotate to velocity |
| level_complete_confetti | 472x506 | 0.5, 0.5 | 0.7 | level_complete_confetti | NORMAL |  |
| crash_burst | alias | same as crash_burst_2 | 0.5 | crash_burst | | alias of crash_burst_2 |
| coin_spark | alias | same as coin_spark_1 | 0.5 | coin_spark | | alias of coin_spark_1 |
| checkpoint_place | alias | same as checkpoint_place_1 | 0.5 | checkpoint_place | | alias of checkpoint_place_1 |

## 06-ui-buttons-icons.png

Buttons (all states), round buttons, toggles, icons, cues (no text) - sheet 3986x2714 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | button_cyan_normal | 972x312 | 24, 24, 972, 312 |
| 1 | 2 | button_cyan_pressed | 950x310 | 1020, 25, 950, 310 |
| 1 | 3 | button_cyan_disabled | 972x312 | 1994, 24, 972, 312 |
| 1 | 4 | button_purple_normal | 972x312 | 2990, 24, 972, 312 |
| 2 | 1 | button_purple_pressed | 950x310 | 24, 361, 950, 310 |
| 2 | 2 | button_purple_disabled | 972x312 | 998, 360, 972, 312 |
| 2 | 3 | button_coral_normal | 972x312 | 1994, 360, 972, 312 |
| 2 | 4 | button_coral_pressed | 950x310 | 2990, 361, 950, 310 |
| 3 | 1 | button_coral_disabled | 972x312 | 24, 696, 972, 312 |
| 3 | 2 | button_pink_normal | 972x312 | 1020, 696, 972, 312 |
| 3 | 3 | button_pink_pressed | 950x310 | 2016, 697, 950, 310 |
| 3 | 4 | button_pink_disabled | 972x312 | 2990, 696, 972, 312 |
| 4 | 1 | button_grey_normal | 972x312 | 24, 1032, 972, 312 |
| 4 | 2 | button_grey_pressed | 944x304 | 1020, 1036, 944, 304 |
| 4 | 3 | button_grey_disabled | 972x312 | 1988, 1032, 972, 312 |
| 5 | 1 | round_icon_button_violet | 332x332 | 24, 1368, 332, 332 |
| 5 | 2 | round_icon_button_violet_pressed | 332x332 | 380, 1368, 332, 332 |
| 5 | 3 | round_icon_button_coral | 332x332 | 736, 1368, 332, 332 |
| 5 | 4 | round_icon_button_coral_pressed | 332x332 | 1092, 1368, 332, 332 |
| 5 | 5 | round_icon_button_disabled | 320x320 | 1448, 1374, 320, 320 |
| 5 | 6 | toggle_on | 448x238 | 1792, 1415, 448, 238 |
| 5 | 7 | toggle_off | 372x164 | 2264, 1452, 372, 164 |
| 6 | 1 | icon_play | 147x188 | 24, 1749, 147, 188 |
| 6 | 2 | icon_pause | 142x178 | 195, 1754, 142, 178 |
| 6 | 3 | icon_settings_gear | 224x230 | 361, 1728, 224, 230 |
| 6 | 4 | icon_home | 206x202 | 609, 1742, 206, 202 |
| 6 | 5 | icon_restart | 188x196 | 839, 1745, 188, 196 |
| 6 | 6 | icon_back_arrow | 123x204 | 1051, 1741, 123, 204 |
| 6 | 7 | icon_close_x | 168x174 | 1198, 1756, 168, 174 |
| 6 | 8 | icon_shop_cart | 226x204 | 1390, 1741, 226, 204 |
| 6 | 9 | icon_book | 216x178 | 1640, 1754, 216, 178 |
| 6 | 10 | icon_infinity_endless | 244x134 | 1880, 1776, 244, 134 |
| 6 | 11 | icon_lock | 162x210 | 2148, 1738, 162, 210 |
| 6 | 12 | icon_check | 190x152 | 2334, 1767, 190, 152 |
| 6 | 13 | icon_sound_on | 207x180 | 2548, 1753, 207, 180 |
| 6 | 14 | icon_sound_off | 210x180 | 2779, 1753, 210, 180 |
| 6 | 15 | icon_music_on | 182x192 | 3013, 1747, 182, 192 |
| 6 | 16 | icon_music_off | 232x238 | 3219, 1724, 232, 238 |
| 6 | 17 | icon_place_checkpoint | 192x229 | 3475, 1728, 192, 229 |
| 6 | 18 | icon_return_to_checkpoint | 201x208 | 3691, 1739, 201, 208 |
| 7 | 1 | icon_gold_star | 232x222 | 24, 2015, 232, 222 |
| 7 | 2 | icon_coin | 280x280 | 280, 1986, 280, 280 |
| 7 | 3 | icon_next_arrow | 200x200 | 584, 2026, 200, 200 |
| 7 | 4 | icon_next_arrow_dim | 200x200 | 808, 2026, 200, 200 |
| 7 | 5 | icon_back_arrow_dim | 200x200 | 1032, 2026, 200, 200 |
| 8 | 1 | page_dot_on | 200x120 | 24, 2430, 200, 120 |
| 8 | 2 | page_dot_off | 120x120 | 248, 2430, 120, 120 |
| 8 | 3 | hold_cue | 400x400 | 392, 2290, 400, 400 |
| 8 | 4 | release_cue | 400x400 | 816, 2290, 400, 400 |
| 8 | 5 | ok_badge | 280x280 | 1240, 2350, 280, 280 |
| 8 | 6 | no_badge | 280x280 | 1544, 2350, 280, 280 |
| 8 | 7 | dash_arrow | 400x280 | 1848, 2350, 400, 280 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| button_cyan_normal | 972x312 | 0.5, 0.5 | 0.5 | button_cyan_normal | NORMAL |  |
| button_cyan_pressed | 950x310 | 0.5, 0.5 | 0.5 | button_cyan_pressed | NORMAL |  |
| button_cyan_disabled | 972x312 | 0.5, 0.5 | 0.5 | button + graphics/tint disabled | NORMAL |  |
| button_purple_normal | 972x312 | 0.5, 0.5 | 0.5 | button_purple_normal | NORMAL |  |
| button_purple_pressed | 950x310 | 0.5, 0.5 | 0.5 | button_purple_pressed | NORMAL |  |
| button_purple_disabled | 972x312 | 0.5, 0.5 | 0.5 | button + graphics/tint disabled | NORMAL |  |
| button_coral_normal | 972x312 | 0.5, 0.5 | 0.5 | button_coral_normal | NORMAL |  |
| button_coral_pressed | 950x310 | 0.5, 0.5 | 0.5 | button_coral_pressed | NORMAL |  |
| button_coral_disabled | 972x312 | 0.5, 0.5 | 0.5 | button + graphics/tint disabled | NORMAL |  |
| button_pink_normal | 972x312 | 0.5, 0.5 | 0.5 | button_pink_normal | NORMAL |  |
| button_pink_pressed | 950x310 | 0.5, 0.5 | 0.5 | button_pink_pressed | NORMAL |  |
| button_pink_disabled | 972x312 | 0.5, 0.5 | 0.5 | button + graphics/tint disabled | NORMAL |  |
| button_grey_normal | 972x312 | 0.5, 0.5 | 0.5 | button_grey_normal | NORMAL |  |
| button_grey_pressed | 944x304 | 0.5, 0.5 | 0.5 | button_grey_pressed | NORMAL |  |
| button_grey_disabled | 972x312 | 0.5, 0.5 | 0.5 | button + graphics/tint disabled | NORMAL |  |
| round_icon_button_violet | 332x332 | 0.5, 0.5 | 0.4 | round_icon_button_violet | NORMAL |  |
| round_icon_button_violet_pressed | 332x332 | 0.5, 0.5 | 0.4 | round_icon_button_violet (pressed scale tween) | NORMAL |  |
| round_icon_button_coral | 332x332 | 0.5, 0.5 | 0.4 | round_icon_button_coral | NORMAL |  |
| round_icon_button_coral_pressed | 332x332 | 0.5, 0.5 | 0.4 | round_icon_button_coral (pressed scale tween) | NORMAL |  |
| round_icon_button_disabled | 320x320 | 0.5, 0.5 | 0.4 | kit.roundButton disabled graphics disc | NORMAL |  |
| toggle_on | 448x238 | 0.5, 0.5 | 0.4 | toggle_on | NORMAL |  |
| toggle_off | 372x164 | 0.5, 0.5 | 0.4 | toggle_off | NORMAL |  |
| icon_play | 147x188 | 0.5, 0.5 | 0.5 | icon_play | NORMAL |  |
| icon_pause | 142x178 | 0.5, 0.5 | 0.5 | icon_pause | NORMAL |  |
| icon_settings_gear | 224x230 | 0.5, 0.5 | 0.5 | icon_settings_gear | NORMAL |  |
| icon_home | 206x202 | 0.5, 0.5 | 0.5 | icon_home | NORMAL |  |
| icon_restart | 188x196 | 0.5, 0.5 | 0.5 | icon_restart | NORMAL |  |
| icon_back_arrow | 123x204 | 0.5, 0.5 | 0.5 | icon_back_arrow | NORMAL |  |
| icon_close_x | 168x174 | 0.5, 0.5 | 0.5 | icon_close_x | NORMAL |  |
| icon_shop_cart | 226x204 | 0.5, 0.5 | 0.5 | icon_shop_cart | NORMAL |  |
| icon_book | 216x178 | 0.5, 0.5 | 0.5 | icon_book | NORMAL |  |
| icon_infinity_endless | 244x134 | 0.5, 0.5 | 0.5 | icon_infinity_endless | NORMAL |  |
| icon_lock | 162x210 | 0.5, 0.5 | 0.5 | icon_lock | NORMAL |  |
| icon_check | 190x152 | 0.5, 0.5 | 0.5 | icon_check | NORMAL |  |
| icon_sound_on | 207x180 | 0.5, 0.5 | 0.5 | icon_sound_on | NORMAL |  |
| icon_sound_off | 210x180 | 0.5, 0.5 | 0.5 | icon_sound_off | NORMAL |  |
| icon_music_on | 182x192 | 0.5, 0.5 | 0.5 | icon_music_on | NORMAL |  |
| icon_music_off | 232x238 | 0.5, 0.5 | 0.5 | icon_music_off | NORMAL |  |
| icon_place_checkpoint | 192x229 | 0.5, 0.5 | 0.5 | icon_place_checkpoint | NORMAL |  |
| icon_return_to_checkpoint | 201x208 | 0.5, 0.5 | 0.5 | icon_return_to_checkpoint | NORMAL |  |
| icon_gold_star | 232x222 | 0.5, 0.5 | 0.5 | icon_gold_star | NORMAL |  |
| icon_coin | 280x280 | 0.5, 0.5 | 0.5 | icon_coin | NORMAL |  |
| icon_next_arrow | 200x200 | 0.5, 0.5 | 0.5 | flipped icon_back_arrow (popups next) | NORMAL |  |
| icon_next_arrow_dim | 200x200 | 0.5, 0.5 | 0.5 | alpha/tint dim of arrow | NORMAL |  |
| icon_back_arrow_dim | 200x200 | 0.5, 0.5 | 0.5 | alpha/tint dim of arrow | NORMAL |  |
| page_dot_on | 200x120 | 0.5, 0.5 | 0.5 | popups how-to page dots graphics | NORMAL |  |
| page_dot_off | 120x120 | 0.5, 0.5 | 0.5 | popups how-to page dots graphics | NORMAL |  |
| hold_cue | 400x400 | 0.5, 0.5 | 0.5 | drawPicture cue graphics + t_dot | NORMAL | label HOLD/RELEASE drawn in code (Baloo 2) |
| release_cue | 400x400 | 0.5, 0.5 | 0.5 | drawPicture cue graphics + t_dot | NORMAL | label HOLD/RELEASE drawn in code (Baloo 2) |
| ok_badge | 280x280 | 0.5, 0.5 | 0.5 | drawPicture OK badge graphics | NORMAL |  |
| no_badge | 280x280 | 0.5, 0.5 | 0.5 | drawPicture OK badge graphics | NORMAL |  |
| dash_arrow | 400x280 | 0.5, 0.5 | 0.5 | drawPicture arrow graphics | NORMAL |  |

## 07-ui-panels.png

Panels, cards, ribbons, pills, bars, frames (no text) - sheet 3996x5440 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | popup_frame | 1772x1332 | 24, 24, 1772, 1332 |
| 1 | 2 | equipped_ship_panel | 2132x672 | 1820, 354, 2132, 672 |
| 2 | 1 | title_ribbon_coral | 1043x312 | 24, 1380, 1043, 312 |
| 2 | 2 | title_ribbon_cyan | 1043x312 | 1091, 1380, 1043, 312 |
| 2 | 3 | title_ribbon_violet | 1043x312 | 2158, 1380, 1043, 312 |
| 3 | 1 | message_banner | 1644x312 | 24, 1716, 1644, 312 |
| 4 | 1 | level_card_cleared | 648x560 | 24, 2166, 648, 560 |
| 4 | 2 | level_card_current | 660x596 | 696, 2148, 660, 596 |
| 4 | 3 | level_card_locked | 607x543 | 1380, 2175, 607, 543 |
| 4 | 4 | ship_card_equipped | 1093x789 | 2011, 2052, 1093, 789 |
| 5 | 1 | ship_card_priced | 1067x763 | 24, 2865, 1067, 763 |
| 5 | 2 | ship_card_locked | 1038x734 | 1115, 2879, 1038, 734 |
| 6 | 1 | hud_pill | 497x285 | 24, 3652, 497, 285 |
| 6 | 2 | hud_pill_practice_ring | 480x260 | 545, 3664, 480, 260 |
| 6 | 3 | coin_pill | 638x246 | 1049, 3671, 638, 246 |
| 6 | 4 | progress_bar_track | 1505x245 | 1711, 3672, 1505, 245 |
| 7 | 1 | progress_bar_fill | 1500x219 | 24, 3961, 1500, 219 |
| 7 | 2 | loading_bar_track | 1200x200 | 1548, 3970, 1200, 200 |
| 7 | 3 | loading_bar_fill | 1200x200 | 2772, 3970, 1200, 200 |
| 8 | 1 | dark_pill_gold | 680x224 | 24, 4204, 680, 224 |
| 8 | 2 | dark_pill_violet | 680x224 | 728, 4204, 680, 224 |
| 8 | 3 | dark_pill_pink | 680x224 | 1432, 4204, 680, 224 |
| 8 | 4 | dark_pill_cyan | 680x224 | 2136, 4204, 680, 224 |
| 9 | 1 | settings_row_panel | 1440x340 | 24, 4452, 1440, 340 |
| 10 | 1 | preview_card_frame | 840x600 | 24, 4816, 840, 600 |
| 10 | 2 | howto_frame | 840x600 | 888, 4816, 840, 600 |
| 10 | 3 | ui_separator_v | 80x260 | 1752, 4986, 80, 260 |
| 10 | 4 | ui_line_cyan | 400x80 | 1856, 5076, 400, 80 |
| 10 | 5 | ui_line_magenta | 400x80 | 2280, 5076, 400, 80 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| popup_frame | 1772x1332 | 0.5, 0.5 | 0.5 | popup_frame | NORMAL |  |
| equipped_ship_panel | 2132x672 | 0.5, 0.5 | 0.5 | equipped_ship_panel | NORMAL |  |
| title_ribbon_coral | 1043x312 | 0.5, 0.5 | 0.5 | title_ribbon_coral | NORMAL |  |
| title_ribbon_cyan | 1043x312 | 0.5, 0.5 | 0.5 | title_ribbon_cyan | NORMAL |  |
| title_ribbon_violet | 1043x312 | 0.5, 0.5 | 0.5 | title_ribbon_violet | NORMAL |  |
| message_banner | 1644x312 | 0.5, 0.5 | 0.5 | message_banner | NORMAL |  |
| level_card_cleared | 648x560 | 0.5, 0.5 | 0.5 | level_card_cleared | NORMAL |  |
| level_card_current | 660x596 | 0.5, 0.5 | 0.5 | level_card_current | NORMAL |  |
| level_card_locked | 607x543 | 0.5, 0.5 | 0.5 | level_card_locked | NORMAL |  |
| ship_card_equipped | 1093x789 | 0.5, 0.5 | 0.5 | ship_card_equipped | NORMAL |  |
| ship_card_priced | 1067x763 | 0.5, 0.5 | 0.5 | ship_card_priced | NORMAL |  |
| ship_card_locked | 1038x734 | 0.5, 0.5 | 0.5 | ship_card_locked | NORMAL |  |
| hud_pill | 497x285 | 0.5, 0.5 | 0.5 | hud_pill | NORMAL |  |
| hud_pill_practice_ring | 480x260 | 0.5, 0.5 | 0.5 | Play practice pink outline strokes | NORMAL |  |
| coin_pill | 638x246 | 0.5, 0.5 | 0.5 | coin_pill | NORMAL |  |
| progress_bar_track | 1505x245 | 0.5, 0.5 | 0.5 | progress_bar_track | NORMAL |  |
| progress_bar_fill | 1500x219 | 0.5, 0.5 | 0.5 | progress_bar_fill | NORMAL |  |
| loading_bar_track | 1200x200 | 0.5, 0.5 | 0.5 | Boot.ts loading track/fill graphics | NORMAL | fill: crop width (setCrop) by progress, origin 0,0.5 at track inner left |
| loading_bar_fill | 1200x200 | 0, 0.5 | 0.5 | Boot.ts loading track/fill graphics | NORMAL | fill: crop width (setCrop) by progress, origin 0,0.5 at track inner left |
| dark_pill_gold | 680x224 | 0.5, 0.5 | 0.5 | kit.darkPill graphics | NORMAL | 9-slice friendly (stretch centre) |
| dark_pill_violet | 680x224 | 0.5, 0.5 | 0.5 | kit.darkPill graphics | NORMAL | 9-slice friendly (stretch centre) |
| dark_pill_pink | 680x224 | 0.5, 0.5 | 0.5 | kit.darkPill graphics | NORMAL | 9-slice friendly (stretch centre) |
| dark_pill_cyan | 680x224 | 0.5, 0.5 | 0.5 | kit.darkPill graphics | NORMAL | 9-slice friendly (stretch centre) |
| settings_row_panel | 1440x340 | 0.5, 0.5 | 0.5 | popups settings row graphics | NORMAL |  |
| preview_card_frame | 840x600 | 0.5, 0.5 | 0.5 | Menu home preview card graphics | NORMAL |  |
| howto_frame | 840x600 | 0.5, 0.5 | 0.5 | popups how-to picture frame graphics | NORMAL |  |
| ui_separator_v | 80x260 | 0.5, 0.5 | 0.5 | Play logo/endless separators, Menu select sep | NORMAL |  |
| ui_line_cyan | 400x80 | 0.5, 0.5 | 0.5 | Menu title flank lines | NORMAL |  |
| ui_line_magenta | 400x80 | 0.5, 0.5 | 0.5 | Menu title flank lines | NORMAL |  |

## 08-howto-landscape.png

How to Play diagram pictures, landscape (2x of 992x436) - sheet 4040x2712 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | howto_1_L | 1984x872 | 24, 24, 1984, 872 |
| 1 | 2 | howto_2_L | 1984x872 | 2032, 24, 1984, 872 |
| 2 | 1 | howto_3_L | 1984x872 | 24, 920, 1984, 872 |
| 2 | 2 | howto_4_L | 1984x872 | 2032, 920, 1984, 872 |
| 3 | 1 | howto_5_L | 1984x872 | 24, 1816, 1984, 872 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| howto_1_L | 1984x872 | 0, 0 | 0.5 | popups drawPicture() page 1 | NORMAL | design 1x 992x436 at x464,y244 (landscape); origin 0,0 at area top-left; NO baked text; draw "HOLD" (Baloo 2) centred at (833,271) inside diagram, design 1x px |
| howto_2_L | 1984x872 | 0, 0 | 0.5 | popups drawPicture() page 2 | NORMAL | design 1x 992x436 at x464,y244 (landscape); origin 0,0 at area top-left; NO baked text; draw "RELEASE" (Baloo 2) centred at (833,264) inside diagram, design 1x px |
| howto_3_L | 1984x872 | 0, 0 | 0.5 | popups drawPicture() page 3 | NORMAL | design 1x 992x436 at x464,y244 (landscape); origin 0,0 at area top-left; NO baked text |
| howto_4_L | 1984x872 | 0, 0 | 0.5 | popups drawPicture() page 4 | NORMAL | design 1x 992x436 at x464,y244 (landscape); origin 0,0 at area top-left; NO baked text |
| howto_5_L | 1984x872 | 0, 0 | 0.5 | popups drawPicture() page 5 | NORMAL | design 1x 992x436 at x464,y244 (landscape); origin 0,0 at area top-left; NO baked text |

## 09-howto-portrait.png

How to Play diagram pictures, portrait (2x of 838x611) - sheet 3424x3762 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | howto_1_P | 1676x1222 | 24, 24, 1676, 1222 |
| 1 | 2 | howto_2_P | 1676x1222 | 1724, 24, 1676, 1222 |
| 2 | 1 | howto_3_P | 1676x1222 | 24, 1270, 1676, 1222 |
| 2 | 2 | howto_4_P | 1676x1222 | 1724, 1270, 1676, 1222 |
| 3 | 1 | howto_5_P | 1676x1222 | 24, 2516, 1676, 1222 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| howto_1_P | 1676x1222 | 0, 0 | 0.5 | popups drawPicture() page 1 | NORMAL | design 1x 838x611 at x121,y448 (portrait); origin 0,0 at area top-left; NO baked text; draw "HOLD" (Baloo 2) centred at (704,375) inside diagram, design 1x px |
| howto_2_P | 1676x1222 | 0, 0 | 0.5 | popups drawPicture() page 2 | NORMAL | design 1x 838x611 at x121,y448 (portrait); origin 0,0 at area top-left; NO baked text; draw "RELEASE" (Baloo 2) centred at (704,365) inside diagram, design 1x px |
| howto_3_P | 1676x1222 | 0, 0 | 0.5 | popups drawPicture() page 3 | NORMAL | design 1x 838x611 at x121,y448 (portrait); origin 0,0 at area top-left; NO baked text |
| howto_4_P | 1676x1222 | 0, 0 | 0.5 | popups drawPicture() page 4 | NORMAL | design 1x 838x611 at x121,y448 (portrait); origin 0,0 at area top-left; NO baked text |
| howto_5_P | 1676x1222 | 0, 0 | 0.5 | popups drawPicture() page 5 | NORMAL | design 1x 838x611 at x121,y448 (portrait); origin 0,0 at area top-left; NO baked text |

## 10-logo.png

Logo wordmark (clean alpha) and HUD size - sheet 1088x495 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | logo | 1040x301 | 24, 24, 1040, 301 |
| 2 | 1 | logo_hud | 420x122 | 24, 349, 420, 122 |
| 1 | 1 | zigzag_pilot_logo | 1040x301 | 24, 24, 1040, 301 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| logo | 1040x301 | 0.5, 0.5 | 1.0 | zigzag_pilot_logo -> logo.png | NORMAL | clean alpha, no fix_logo needed |
| logo_hud | 420x122 | 0.5, 0.5 | 1.0 | new small HUD wordmark | NORMAL |  |
| zigzag_pilot_logo | alias | same as logo | 1.0 | zigzag_pilot_logo | | alias of logo |

## 11-home-preview.png

Home preview corridor cards (2x), ship + trail animate on top - sheet 1752x1320 RGBA

| row | col | name | cell | box |
|---|---|---|---|---|
| 1 | 1 | home_preview_corridor_L | 1584x648 | 24, 24, 1584, 648 |
| 2 | 1 | home_preview_corridor_P | 1704x600 | 24, 696, 1704, 600 |

| name | size | origin | SCALE | replaces (1.0.0) | blend | notes |
|---|---|---|---|---|---|---|
| home_preview_corridor_L | 1584x648 | 0.5, 0.5 | 0.5 | Menu home preview polyline ceilings/floors + t_spike | NORMAL | static corridor art with frame; draw ship sprite (vanguard_hold/_dive) and trail_zigzag/trail sprites on top |
| home_preview_corridor_P | 1704x600 | 0.5, 0.5 | 0.5 | Menu home preview polyline ceilings/floors + t_spike | NORMAL | static corridor art with frame; draw ship sprite (vanguard_hold/_dive) and trail_zigzag/trail sprites on top |

## Backgrounds (backgrounds/, not atlas)

| file | size | use | blend | depth | scroll factor | notes |
|---|---|---|---|---|---|---|
| bg_full_L.png / bg_full_P.png | 1920x1080 / 1080x1920 | single flattened background (replaces 07-background-*.png -> bg-*.jpg) | NORMAL | back | 0 | opaque, convert to JPEG q86; drop the 0xa8a8cc setTint or lighten it to taste |
| bg_far_L/P.png | 1920x1080 / 1080x1920 | parallax layer 0 (deep space) | NORMAL | -100 | 0.0-0.05 | opaque -> JPEG |
| bg_nebula_L/P.png | same | parallax layer 1 | NORMAL (or SCREEN) | -90 | 0.1 | RGBA |
| bg_mid_L/P.png | same | parallax layer 2 (asteroids/crystals) | NORMAL | -80 | 0.25 | RGBA, tile horizontally with tileSprite or 2 copies |
| bg_near_L/P.png | same | parallax layer 3 (planet horizon) | NORMAL | -70 | 0.4 | RGBA, bottom-anchored |
| starfield_tile_1024.png | 1024x1024 | replaces t_stars tile | ADD or NORMAL | -95 | 0.15 | seamless wrap, use tileSprite |

Total unique frames: 214 (+6 alias rows) + 11 background files.
