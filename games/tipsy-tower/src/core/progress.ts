/*
 * progress.ts — what Tipsy Tower saves, a new player's save, and how two saves (tabs, devices) are merged.
 */
import { mergeCoinAds, type CoinAdSave } from "./coin-ad";

export interface Progress extends CoinAdSave {
  unlocked: number;                    // highest level that can be played
  stars: Record<string, number>;       // best stars per level id
  best: Record<string, number>;        // fewest moves per level id
  fails: Record<string, number>;       // falls + restarts since the last clear (skip after 5)
  sound: boolean;
}

/** A new save; older saves get the fields they miss from here. */
export const newProgress = (): Progress => ({ unlocked: 1, stars: {}, best: {}, fails: {}, sound: true, coinAdAt: 0, coinAdDay: 0, coinAdCount: 0 });

export function mergeProgress(r: Progress, l: Progress): Progress {
  const ids = (a: object, b: object) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return {
    unlocked: Math.max(r.unlocked, l.unlocked),
    stars: Object.fromEntries(ids(r.stars, l.stars).map((k) => [k, Math.max(r.stars[k] ?? 0, l.stars[k] ?? 0)])),
    best: Object.fromEntries(ids(r.best, l.best).map((k) => [k, Math.min(r.best[k] ?? Infinity, l.best[k] ?? Infinity)])),
    fails: { ...r.fails, ...l.fails },
    sound: l.sound,
    ...mergeCoinAds(r, l),
  };
}
