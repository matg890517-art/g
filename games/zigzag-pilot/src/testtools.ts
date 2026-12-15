/**
 * 1.2 test tools (project rule TEST TOOLS). URL switches and TEST MODE work locally and on the
 * playable test link; on DareHop for real players (environment 'portal') all of it is off, so a
 * real save never changes.
 *
 *   ?unlock      every level open in Level Select (the save is not changed)
 *   ?level=N     start straight in Classic level N
 *   ?autoplay    the ship flies the level's planned route
 *   ?speed=N     N physics frames per frame (1-8)
 *   ?bg=flat     plain playfield background (slow computers, screenshots)
 *   ?test        TEST MODE from the start (same as tapping the version 5x in Settings)
 *
 * TEST MODE = ?unlock plus a TEST bar in a level: ◀ Prev · Win · Lose · Next ▶.
 */
import { LEVEL_COUNT } from './engine/constants';
import { platform } from './platform';

const q = new URLSearchParams(location.search);

export const VERSION = '1.3.0';

export const test = {
  /** Test tools are off on DareHop for real players. */
  get allowed() { return !platform.live; },
  /** TEST MODE (5 taps on the version in Settings, or ?test). */
  mode: q.has('test'),
  /** Every level open in Level Select. */
  get unlock() { return this.allowed && (this.mode || q.has('unlock')); },
  get autoplay() { return this.allowed && q.has('autoplay'); },
  get speed() { return this.allowed ? Math.max(1, Math.min(8, Number(q.get('speed')) || 1)) : 1; },
  get flatBg() { return this.allowed && q.get('bg') === 'flat'; },
  /** ?level=N: the Classic level to open first (null = Home as usual). */
  get level(): number | null {
    if (!this.allowed || !q.has('level')) return null;
    const n = Math.floor(Number(q.get('level')));
    return n >= 1 && n <= LEVEL_COUNT ? n : null;
  },
  /** TEST bar shown in a level. */
  get bar() { return this.allowed && this.mode; },
  /** 1.3: no ads with ?autoplay or in TEST MODE. */
  get noAds() { return this.autoplay || this.bar; },
  /** Called when TEST MODE changes (scenes redraw). */
  onChange: null as null | (() => void),
  toggle() {
    if (!this.allowed) return false;
    this.mode = !this.mode;
    this.onChange?.();
    return true;
  },
};

/** Counts quick taps (5 within 2.5 s) on the version label. */
export function tapCounter(n = 5, ms = 2500) {
  let taps: number[] = [];
  return (now: number) => {
    taps = taps.filter((t) => now - t < ms);
    taps.push(now);
    if (taps.length >= n) { taps = []; return true; }
    return false;
  };
}
