// Level modes, limits and stars (1.0.6). Shared by the game, the level report and the checks.
//
// Mode pattern, every 10 levels: x1-x3 Time, x4-x5 Move, x6-x8 Time, x9-x0 Move.
// Time levels: limit = clamp(40 s + 12 s per plank, 60 s, 4:00); no move limit.
// Move levels: limit = max(screws + max(2, round(screws x 0.3)), 3 per plank) (+ `slack` from levels.js
//              where the solver needed more); no timer. A move = moving one screw; boosters never spend
//              one. Screws are shared (one goes through a stack), so levels have ~1.4 screws per plank:
//              the screw part alone gave only ~1.8 moves per plank, too tight for people. 3 per plank wins.
// Stars: Time 3 at >= 50% time left, 2 at >= 20%; Move 3 at >= 20% moves left, 2 at >= 5%; 1 for any
//        win. Bought time/moves don't count as "left". -1 star per booster used, never below 1.

export const levelMode = n => { const k = ((n - 1) % 10) + 1; return (k === 4 || k === 5 || k === 9 || k === 10) ? 'move' : 'time'; };
export const timeLimit = level => Math.max(60, Math.min(240, 40 + 12 * level.planks.length));
export const moveLimit = level => { const s = level.screws.length; return Math.max(s + Math.max(2, Math.round(s * 0.3)), 3 * level.planks.length) + (level.slack || 0); };
export const limitOf = (n, level) => (levelMode(n) === 'move' ? moveLimit(level) : timeLimit(level));

// left: seconds or moves left, not counting bought ones; limit: the level's limit; used: boosters used
export function stars(mode, left, limit, used) {
  const f = limit > 0 ? Math.max(0, left) / limit : 0;
  const base = mode === 'move' ? (f >= 0.2 ? 3 : f >= 0.05 ? 2 : 1) : (f >= 0.5 ? 3 : f >= 0.2 ? 2 : 1);
  return Math.max(1, base - used);
}
// the 3-star target shown on the intro card: seconds left (time) or most moves to use (move)
export function threeStarTarget(mode, limit) {
  return mode === 'move' ? Math.floor(limit * 0.8 + 1e-9) : Math.ceil(limit * 0.5);
}

export const CONTINUE = { time: { add: 60, cost: 75 }, move: { add: 5, cost: 75 } };
