/**
 * Core numbers of Zigzag Pilot. World units: 1 tile = 1 unit, y points up.
 * Doc choices: C2 (speed 6 units/s, same everywhere), C6 (1 unit = 1 metre).
 */

/** Horizontal speed in units per second (C2). Vertical speed is ±SPEED (45°). */
export const SPEED = 6;
/** Fixed physics step in seconds. 240 Hz keeps every move at 0.025 units. */
export const SUBSTEP = 1 / 240;
/** Distance moved along each axis per substep. */
export const STEP = SPEED * SUBSTEP;
/** Hitbox: a diamond (|dx| + |dy| <= HIT_R) centred on the ship, well inside the body. */
export const HIT_R = 0.25;
/** Collision tolerance: shapes that only touch do not collide. */
export const EPS = 1e-4;
/** Metres per unit in Endless (C6). */
export const METRES_PER_UNIT = 1;

/** Number of Classic levels. */
export const LEVEL_COUNT = 72; // 1.0.6: 18 from the doc + 18 more; 1.0.11: 72 (owner: "36 is not enough")
/** 1.0.11: Level Select pages are chapters of 18. */
export const CHAPTERS = ['Neon Basics', 'Star Lanes', 'Deep Space', 'Edge of Space'];
/** Practice attempts per Practice run (C5). */
export const PRACTICE_ATTEMPTS = 3;

/** Visual heights of hazards, used by the renderer and hitboxes. */
export const SPIKE_HIT = { halfBase: 0.3, height: 0.62 };
export const SPIKE_VIS = { halfBase: 0.46, height: 0.86 };
export const WHEEL_HIT_R = 0.62;
export const GEAR_HIT_R = 0.6;
/** 1.0.7: neon mine hit radius (drawn ~1.05 tiles across). */
export const MINE_HIT_R = 0.4;
/** 1.0.7 rings: half-height within which flying through counts; boost speed multiplier. */
export const RING_R = 0.95;
export const BOOST = 1.15; // 1.0.8: was 1.35 (owner: "upspeed is too fast")
/** 1.0.9 steep ring: vertical speed per unit forward while steep (about 63°). */
export const STEEP = 2;
/** 1.0.9 bonus ring coins. */
export const BONUS_COINS = 5;
/** 1.0.9 warp pause: 0.5 s plus 1/40 s per unit skipped, at most 1 s (owner: "0.5-1 s"). */
export const warpDelay = (gap: number) => Math.min(1, Math.max(0.5, 0.5 + gap / 40));
/**
 * 1.1 (owner chose "one ring + timer"): Reverse, Boost and Steep each come from one ring and last a
 * fixed time at normal speed. The effect ends a fixed distance after the ring (seconds × SPEED), so
 * the planned path and the replay proofs stay exact; Boost's own seconds pass a little quicker.
 */
export const REVERSE_S = 4, BOOST_S = 3, STEEP_S = 3;
export const effectLen = (seconds: number) => seconds * SPEED;
