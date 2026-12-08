// All lengths in metres, times in seconds. The table runs along z: your end is +z, the CPU's end is -z.
// Every gameplay number lives here so playtest tuning touches one file.

export const TABLE_Y = 0.76; // table surface height
export const HALF_W = 0.7625; // half of 1.525
export const HALF_L = 1.37; // half of 2.74
export const NET_H = 0.1525;
export const NET_OVERHANG = 0.1525; // net posts stick out past the sides
export const BALL_R = 0.02;
export const GRAVITY = 9.8;
export const BOUNCE_KEEP = 0.86; // share of vertical speed kept on a table bounce
export const BOUNCE_FRICTION = 0.97; // share of horizontal speed kept on a bounce
export const FLOOR_Y = 0; // ball is dead below this
export const DEAD_Y = TABLE_Y - 0.3; // ball under the table edge level and past it: dead

export const STEP = 1 / 120; // fixed simulation step

// Player bat: moves on a horizontal plane above the table near your end.
export const BAT_MIN_X = -1.35;
export const BAT_MAX_X = 1.35;
export const BAT_MIN_Z = 0.55;
export const BAT_MAX_Z = 2.2;
export const BAT_REACH = 0.2; // base reach radius in metres (x-z plane)
export const BAT_REACH_SPREAD = 0.6; // a fast swing widens reach by up to +60%
export const BAT_SPREAD_SPEED = 4; // m/s of bat speed for the full spread
export const BAT_HIT_MAX_HEIGHT = 0.95; // above the table, the bat can't reach higher
export const BAT_AIM_HEIGHT = 0.26; // the pointer is read on a plane this high above the table (serve and bounce height)
export const BAT_REACH_DEPTH = 0.6; // front-to-back distance counts this much (the ball comes toward you anyway)

// Your shot.
export const SWING_FULL_SPEED = 5.5; // forward bat speed (m/s) for full power
export const SHOT_SPEED_MIN = 4.2; // horizontal ball speed (m/s) at power 0
export const SHOT_SPEED_MAX = 8.4; // at power 1
export const SHOT_DEPTH_MIN = 0.3; // landing distance past the net at power 0
export const SHOT_DEPTH_MAX = 1.22; // at power 1 (end line at 1.37)
export const SIDE_FROM_SWING = 0.2; // landing x moves this many metres per m/s of sideways bat speed
export const SIDE_FROM_BALL = 0.35; // and keeps this share of the ball's x
export const SIDE_LIMIT = 0.84; // landing x is clamped here; past HALF_W it is out
export const NET_CLEARANCE = 0.06; // aimed shots pass at least this high over the net

// Rally gets faster with each hit so long rallies end.
export const RALLY_SPEEDUP = 0.025;
export const RALLY_SPEEDUP_MAX = 0.4;

// CPU.
export const CPU_HIT_Z = -(HALF_L + 0.42); // where the CPU likes to meet the ball
export const CPU_REACH = 0.17;
export const CPU_REACTION_BASE = 0.1;
export const CPU_REACTION_SLOW = 0.28; // added at skill 0
export const CPU_SPEED_BASE = 1.5; // m/s bat speed at skill 0
export const CPU_SPEED_SKILL = 2.6; // added at skill 1
export const CPU_SHOT_SPEED_MIN = 4.2;
export const CPU_SHOT_SPEED_POWER = 4.6; // added at power 1
export const CPU_WIDTH_MIN = 0.3; // aim half-width at skill 0
export const CPU_WIDTH_SKILL = 0.4; // added at skill 1
export const CPU_ERROR_BASE = 0.07; // chance of an unforced error per shot at skill 0
export const CPU_SIDESPIN = 1.6; // m/s sideways kick on the bounce at spin 1
export const RUBBER_STEP = 0.025;
export const RUBBER_CAP = 0.25;

// Serve.
export const SERVE_Y = TABLE_Y + 0.28;
export const SERVE_Z = HALF_L + 0.25;
export const SERVE_FIRST_BOUNCE = 0.55; // distance from your end line where the serve first bounces
export const CPU_SERVE_DELAY = 0.9;

export const POINT_PAUSE = 1.1; // seconds between the point ending and the next serve

// Drills (Target challenge, Bug Squash): a feeder at the CPU's end sends balls to you; it never returns yours.
export const FEED_DELAY = 0.75; // s the feeder waits before each ball
export const FEED_SPEED = 4.4; // horizontal speed of a fed ball (m/s)
export const FEED_SPEED_STEP = 0.04; // + per target hit
export const FEED_SPEED_MAX = 6.2;
export const DRILL_PAUSE = 0.45; // s after a ball ends before the feeder gets ready

// Target challenge: a ring sways side to side on the far half; land your return inside it.
export const RING_R0 = 0.28; // radius at the start (m)
export const RING_R_STEP = 0.008; // smaller by this per target hit
export const RING_R_MIN = 0.11;
export const RING_SWAY = 0.45; // half-width of the ring's side-to-side path
export const RING_SPEED0 = 0.08; // top sway speed at the start (m/s)
export const RING_SPEED_STEP = 0.022; // + per target hit
export const RING_SPEED_MAX = 0.6;
export const RING_DEPTH_MIN = 0.45; // ring centre distance past the net
export const RING_DEPTH_MAX = 1.05;

// Bug Squash: bugs wander on the far half; your returns squash them where they bounce.
export const BUG_TIME = 60; // s per run
export const BUG_WAVE_BONUS = 5; // s added when a wave is cleared
export const BUGS_FIRST = 3; // bugs in wave 1, one more each wave
export const BUGS_MAX = 8;
export const BUG_SPEED0 = 0.07; // m/s in wave 1
export const BUG_SPEED_STEP = 0.012; // + per wave
export const BUG_SPEED_MAX = 0.2;
export const SQUASH_R = 0.14; // a bounce this close squashes a bug
export const BUG_AREA = { minX: -0.66, maxX: 0.66, minZ: -1.28, maxZ: -0.22 };
