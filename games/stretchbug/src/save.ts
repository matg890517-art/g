import { platform } from './platform/darehop';
import { LEVEL_COUNT } from './rules/levels';
import { wallet, type Purse } from './coins';
import { stricterCoinAds, type CoinAdLimit } from './coin-ad-limit';

export interface Progress extends CoinAdLimit, Purse {
  v: 1;
  unlocked: number;
  complete: Record<string, number>;
  sound: boolean;
  music: boolean;
  /** @deprecated v1.0-1.1 free daily hints; Hints cost Coins since 1.2. Kept so old saves still load. */
  hintsDay?: string;
  /** @deprecated see hintsDay */
  hintsLeft?: number;
  howtoSeen: boolean;
  /** Settings > Flowers: 'light' = fewer flower effects and none drifting behind the buttons (slow phones). */
  effects?: 'full' | 'light';
}

const KEY = 'stretchbug.progress';

export function defaultProgress(): Progress {
  return {
    v: 1,
    unlocked: 1,
    complete: {},
    sound: true,
    music: true,
    howtoSeen: false,
  };
}

let cache: Progress = defaultProgress();

export async function loadProgress(): Promise<Progress> {
  const raw = await platform.store.load<string | Progress>(KEY);
  if (!raw) { cache = defaultProgress(); return cache; }
  try {
    const p = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Progress;
    if (p.v !== 1) { cache = defaultProgress(); return cache; }
    // New packs: the level after the highest cleared one is always open (old saves capped `unlocked` at the old last level).
    const top = Math.max(0, ...Object.keys(p.complete ?? {}).map(Number).filter((n) => Number.isFinite(n)));
    p.unlocked = Math.min(LEVEL_COUNT, Math.max(p.unlocked ?? 1, top + 1));
    cache = p;
    return cache;
  } catch {
    cache = defaultProgress();
    return cache;
  }
}

export function getProgress(): Progress { return cache; }

/** True when this player has a stored save. */
export const hasSave = (): boolean => platform.store.revision(KEY) > 0;

/** Set by the first save of this visit. */
let touched = false;
/** Before a login: stores the newest progress, unless there is none. False when it can't be stored. */
export async function saveForLogin(): Promise<boolean> { return hasSave() || touched ? saveProgress() : true; }

/** Saves progress (true when stored); the save also carries the player's Coin change when Coins live on DareHop. */
export async function saveProgress(p: Progress = cache): Promise<boolean> {
  cache = p;
  touched = true;
  // the newest progress wins, but the Coin ad limit of another tab or device still counts
  return platform.store.save(KEY, p, wallet, (stored) => {
    try {
      const other = (typeof stored === 'string' ? JSON.parse(stored) : stored) as Progress | null;
      stricterCoinAds(p, other);
      wallet.otherSaved(other);
    } catch { /* unreadable */ }
  });
}

/** Settings > Reset progress: levels and stars start over. Coins, the Coin ad limit, sound/music/flowers settings and the How to Play flag stay. */
export async function resetProgress(): Promise<void> {
  const keep = { sound: cache.sound, music: cache.music, coinGift: cache.coinGift, effects: cache.effects, howtoSeen: cache.howtoSeen, coins: cache.coins, coinsFrom: cache.coinsFrom,
    coinAdAt: cache.coinAdAt, coinAdDay: cache.coinAdDay, coinAdCount: cache.coinAdCount };
  cache = { ...defaultProgress(), ...keep };
  wallet.follow(cache);
  await saveProgress(cache);
}

export async function onWin(levelId: number, stars: number, totalLevels: number): Promise<void> {
  const p = cache;
  const prev = p.complete[String(levelId)] ?? 0;
  if (stars > prev) p.complete[String(levelId)] = stars;
  if (levelId >= p.unlocked && levelId < totalLevels) p.unlocked = levelId + 1;
  if (levelId === totalLevels) p.unlocked = Math.max(p.unlocked, totalLevels);
  await saveProgress(p);
}

