/**
 * Saved progress, as versioned JSON (doc "Settings, saving and DareHop").
 * New player: 0 coins, Vanguard owned and equipped, Level 1 open (C7, starting state).
 */
import { LEVEL_COUNT } from './constants';
import { SHIPS, type ShipId } from './ships';

export const SAVE_VERSION = 1;

export interface LevelSave { cleared: boolean; best: number; earned: number; /** 1.0.9: bonus rings already paid (ring ids). */ bonus?: number[] }

export interface SaveData {
  v: number;
  coins: number;
  sound: boolean;
  music: boolean;
  levels: LevelSave[];
  owned: ShipId[];
  equipped: ShipId;
  endlessBest: number;
  howToSeen: boolean;
  /** 1.2: the coins kept in this save were handed over to DareHop Coins (done once). */
  coinsMoved?: boolean;
  /** 1.4: which write this is, so a write whose answer got lost is recognised later. */
  id?: string;
  /** 1.3 Coin ads: when the last one paid (ms, 0 = never), its local day number, and how many paid that day. */
  coinAdAt: number;
  coinAdDay: number;
  coinAdCount: number;
}

export function defaultSave(): SaveData {
  return {
    v: SAVE_VERSION, coins: 0, sound: true, music: true,
    levels: Array.from({ length: LEVEL_COUNT }, () => ({ cleared: false, best: 0, earned: 0 })),
    owned: ['vanguard'], equipped: 'vanguard', endlessBest: 0, howToSeen: false,
    coinAdAt: 0, coinAdDay: -1, coinAdCount: 0,
  };
}

const int = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d;

/** Reads any stored value into a valid SaveData (unknown or broken fields fall back to defaults). */
export function migrate(raw: unknown): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<SaveData>;
  // Version 1 is the first format; later versions convert here.
  const ids = SHIPS.map((s) => s.id);
  const owned = Array.isArray(r.owned) ? r.owned.filter((x): x is ShipId => ids.includes(x as ShipId)) : [];
  if (!owned.includes('vanguard')) owned.unshift('vanguard');
  const levels = d.levels.map((def, k) => {
    const l = Array.isArray(r.levels) ? r.levels[k] : undefined;
    if (!l || typeof l !== 'object') return def;
    const cleared = l.cleared === true;
    const out: LevelSave = { cleared, best: cleared ? 100 : int(l.best, 0, 99, 0), earned: int(l.earned, 0, 100000, 0) };
    if (Array.isArray(l.bonus)) out.bonus = [...new Set(l.bonus.filter((x) => Number.isInteger(x) && x >= 0))].slice(0, 200);
    return out;
  });
  return {
    v: SAVE_VERSION,
    coins: int(r.coins, 0, 1e9, 0),
    sound: r.sound !== false,
    music: r.music !== false,
    levels,
    owned: [...new Set(owned)],
    equipped: owned.includes(r.equipped as ShipId) ? (r.equipped as ShipId) : 'vanguard',
    endlessBest: int(r.endlessBest, 0, 1e9, 0),
    howToSeen: r.howToSeen === true,
    coinAdAt: int(r.coinAdAt, 0, Number.MAX_SAFE_INTEGER, 0),
    coinAdDay: int(r.coinAdDay, -1, 1e9, -1),
    coinAdCount: int(r.coinAdCount, 0, 1e6, 0),
    ...(r.coinsMoved === true ? { coinsMoved: true } : {}),
    ...(typeof r.id === 'string' ? { id: r.id } : {}),
  };
}
