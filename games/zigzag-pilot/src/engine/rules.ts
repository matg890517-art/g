/**
 * Progress, unlock, economy and shop rules (doc C1, C7, C11). All functions change the
 * SaveData passed in and return what happened, so the UI can show it.
 */
import { BONUS_COINS, LEVEL_COUNT } from './constants';
import type { SaveData } from './save';
import { shipDef, type ShipId } from './ships';

/** Coins for clearing Classic level n (C7): 40 + 20 × (n − 1). */
export const clearReward = (n: number) => 40 + 20 * (n - 1);

export type CardState = 'cleared' | 'current' | 'locked';

/** Level n (1-based) is open when it is Level 1 or the level before it is cleared (C1). */
export const isUnlocked = (s: SaveData, n: number) => n === 1 || s.levels[n - 2]?.cleared === true;

export function cardState(s: SaveData, n: number): CardState {
  if (s.levels[n - 1].cleared) return 'cleared';
  return isUnlocked(s, n) ? 'current' : 'locked';
}

/** Highest unlocked level (the one Home → Classic points at). */
export function currentLevel(s: SaveData): number {
  for (let n = 1; n <= LEVEL_COUNT; n++) if (!s.levels[n - 1].cleared) return n;
  return LEVEL_COUNT;
}

export interface CrashResult { pct: number; best: number; newBest: boolean; coins: number }

/** A Classic run crashed at pct %. Pays only the newly gained slice of clearReward. */
export function classicCrash(s: SaveData, n: number, pct: number): CrashResult {
  const l = s.levels[n - 1];
  pct = Math.max(0, Math.min(99, Math.floor(pct)));
  if (l.cleared || pct <= l.best) return { pct, best: l.best, newBest: false, coins: 0 };
  const target = Math.floor((pct * clearReward(n)) / 100);
  const pay = Math.max(0, target - l.earned);
  l.best = pct;
  l.earned += pay;
  s.coins += pay;
  return { pct, best: pct, newBest: true, coins: pay };
}

export interface ClearResult { coins: number; firstClear: boolean; unlocked: number | null }

/** A Classic run reached the finish: 100 %, pays what is left of clearReward, opens the next level. */
export function classicClear(s: SaveData, n: number): ClearResult {
  const l = s.levels[n - 1];
  const firstClear = !l.cleared;
  const pay = Math.max(0, clearReward(n) - l.earned);
  l.earned += pay;
  l.best = 100;
  l.cleared = true;
  s.coins += pay;
  const unlocked = firstClear && n < LEVEL_COUNT ? n + 1 : null;
  return { coins: pay, firstClear, unlocked };
}

export interface EndlessResult { distance: number; best: number; newBest: boolean; coins: number }

/** An Endless run ended at `distance` whole metres. A new best pays 1 coin per new whole 10 m (C7). */
export function endlessEnd(s: SaveData, distance: number): EndlessResult {
  distance = Math.max(0, Math.floor(distance));
  if (distance <= s.endlessBest) return { distance, best: s.endlessBest, newBest: false, coins: 0 };
  const pay = Math.floor(distance / 10) - Math.floor(s.endlessBest / 10);
  s.endlessBest = distance;
  s.coins += pay;
  return { distance, best: distance, newBest: true, coins: pay };
}

/**
 * 1.0.6 revive (owner): after a crash in Classic or Endless the player may pay coins to fly on from
 * just before the crash. The first revive in a run costs REVIVE_BASE; each further one doubles.
 */
export const REVIVE_BASE = 50;
export const reviveCost = (used: number) => REVIVE_BASE * 2 ** Math.max(0, used);

/** Takes the price of the next revive from the save; false if there are not enough coins. */
export function payRevive(s: SaveData, used: number): boolean {
  const c = reviveCost(used);
  if (s.coins < c) return false;
  s.coins -= c;
  return true;
}

/**
 * 1.0.9 bonus ring (gold): Classic pays each ring once per level for good (replays can't farm it),
 * Endless pays every ring, Practice pays nothing. Returns the coins paid.
 */
export function collectBonus(s: SaveData, mode: 'classic' | 'practice' | 'endless', level: number, ringId: number): number {
  if (mode === 'practice') return 0;
  if (mode === 'classic') {
    const l = s.levels[level - 1];
    if (!l) return 0;
    l.bonus ??= [];
    if (l.bonus.includes(ringId)) return 0;
    l.bonus.push(ringId);
  }
  s.coins += BONUS_COINS;
  return BONUS_COINS;
}

export type ShopState = 'equipped' | 'owned' | 'buyable' | 'locked';

export function shopState(s: SaveData, id: ShipId): ShopState {
  if (s.equipped === id) return 'equipped';
  if (s.owned.includes(id)) return 'owned';
  return s.coins >= shipDef(id).price ? 'buyable' : 'locked';
}

/** Buys a ship if it is affordable and not owned. Does not equip it (C11). */
export function buyShip(s: SaveData, id: ShipId): boolean {
  if (shopState(s, id) !== 'buyable') return false;
  s.coins -= shipDef(id).price;
  s.owned.push(id);
  return true;
}

/** Equips an owned ship. */
export function equipShip(s: SaveData, id: ShipId): boolean {
  if (!s.owned.includes(id)) return false;
  s.equipped = id;
  return true;
}

/** Coin pill text: thousands comma. */
export const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');
