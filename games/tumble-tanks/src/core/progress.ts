/**
 * The save: levels, stars, tanks, coins. One key "tumble-tanks:progress" in DareHop storage (cloud for signed-in
 * players, this browser for guests).
 *
 * Coins
 * - With the DareHop grant (economy.balance.read, signed in): DareHop holds the balance; the game
 *   keeps the change since the last save and sends it as coinsDelta with expectedRevision.
 * - Otherwise (guests, no grant): coins live in the save itself.
 * Each save carries a random id; on save_conflict, if the stored save has our id the write did land
 * (its coins were counted), otherwise the two saves are merged and written again.
 */
import { LEVEL_COUNT } from "../data/levels";
import { mergeCoinAds, type CoinAdSave } from "./coinAd";

export interface SaveData extends CoinAdSave {
  v: 1;
  /** Highest level the player may start. */
  unlocked: number;
  /** Best stars per level (index = level - 1); 0 = not cleared. */
  stars: number[];
  /** Fails in a row per level (reset on a win); skip is offered at 5. */
  fails: number[];
  /** Levels skipped (cleared without stars). */
  skipped: number[];
  /** Coins kept in the save (guests and games without the DareHop coin grant). */
  coins: number;
  tanks: string[];
  tank: string;
  muted: boolean;
  /** Started level 1 at least once (first launch opens straight into level 1). */
  played: boolean;
  /** Random id of the last write. */
  id: string;
}

export function newSave(): SaveData {
  return {
    v: 1,
    unlocked: 1,
    stars: Array(LEVEL_COUNT).fill(0),
    fails: Array(LEVEL_COUNT).fill(0),
    skipped: [],
    coins: 0,
    tanks: ["rookie"],
    tank: "rookie",
    muted: false,
    played: false,
    coinAdAt: 0,
    coinAdDay: -1,
    coinAdCount: 0,
    id: "",
  };
}

/** Cleans a save read from storage (older or damaged values). */
export function normalize(raw: unknown): SaveData {
  const d = newSave();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Partial<SaveData>;
  const num = (v: unknown, def: number) => (typeof v === "number" && isFinite(v) ? v : def);
  d.unlocked = Math.max(1, Math.min(LEVEL_COUNT, Math.floor(num(r.unlocked, 1))));
  d.stars = d.stars.map((_, i) => Math.max(0, Math.min(3, Math.floor(num(r.stars?.[i], 0)))));
  d.fails = d.fails.map((_, i) => Math.max(0, Math.floor(num(r.fails?.[i], 0))));
  d.skipped = Array.isArray(r.skipped) ? r.skipped.filter((n) => typeof n === "number") : [];
  // A cleared or skipped level opens the next one (saves from the 10-level build stopped at 10).
  for (let i = 0; i < LEVEL_COUNT - 1; i++) if (d.stars[i] > 0 || d.skipped.includes(i + 1)) d.unlocked = Math.max(d.unlocked, i + 2);
  d.coins = Math.max(0, Math.floor(num(r.coins, 0)));
  d.tanks = Array.isArray(r.tanks) && r.tanks.length ? Array.from(new Set(["rookie", ...r.tanks.filter((t) => typeof t === "string")])) : ["rookie"];
  d.tank = typeof r.tank === "string" && d.tanks.includes(r.tank) ? r.tank : "rookie";
  d.muted = !!r.muted;
  d.played = !!r.played;
  d.coinAdAt = Math.max(0, num(r.coinAdAt, 0));
  d.coinAdDay = Math.floor(num(r.coinAdDay, -1));
  d.coinAdCount = Math.max(0, Math.floor(num(r.coinAdCount, 0)));
  d.id = typeof r.id === "string" ? r.id : "";
  return d;
}

/** Merges two saves (another device or tab wrote meanwhile): keeps the best of both. */
export function merge(mine: SaveData, theirs: SaveData): SaveData {
  const m = normalize(mine);
  const t = normalize(theirs);
  return {
    ...m,
    unlocked: Math.max(m.unlocked, t.unlocked),
    stars: m.stars.map((s, i) => Math.max(s, t.stars[i])),
    fails: m.fails.map((f, i) => Math.min(f, t.fails[i])),
    skipped: Array.from(new Set([...m.skipped, ...t.skipped])),
    tanks: Array.from(new Set([...m.tanks, ...t.tanks])),
    played: m.played || t.played,
    ...mergeCoinAds(m, t),
    coins: t.coins, // local coins: the caller adds its unsent change on top
  };
}

/** Total stars. */
export const totalStars = (d: SaveData): number => d.stars.reduce((a, b) => a + b, 0);

export function randomId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
