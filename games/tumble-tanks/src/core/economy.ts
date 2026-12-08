/**
 * Coins: earn and spend numbers (the source for COIN_PACKS.md). One currency: Coins.
 * Help rule (same in every DareHop game this week): one free revive per level, then Coins,
 * doubling within the level; skip a level free after 5 fails on it, never sold.
 */
export const LEVEL_COINS = 10;
export const STAR_COINS = 5;
/** Boss levels pay double. */
export const BOSS_MULT = 2;
/** Revive prices after the free one: 50, 100, 200, … */
export const REVIVE_BASE = 50;
export const FREE_REVIVES = 1;
export const SKIP_AFTER_FAILS = 5;

/** Coins for clearing a level with `stars` stars. */
export function levelReward(stars: number, boss: boolean): number {
  return (LEVEL_COINS + STAR_COINS * stars) * (boss ? BOSS_MULT : 1);
}

/** Price of the next revive in this level (0 = free), given how many were used already. */
export function revivePrice(used: number): number {
  if (used < FREE_REVIVES) return 0;
  return REVIVE_BASE * Math.pow(2, used - FREE_REVIVES);
}
