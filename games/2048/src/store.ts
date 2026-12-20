/*
 * store.ts: the player's save (one JSON value under one key), with no DOM.
 * Settings, Classic best scores and games per size, Rush, lifetime totals, achievements.
 * Saves from v1.0–1.5 load unchanged (Daily data from 1.4–1.5 is dropped; coins and achievements stay).
 */
import { SIZES, type SavedGame, type Size } from "./engine";
import { MODES, type Mode } from "./modes";

export interface SizeStats { best: number; bestTile: number; games: number }

export interface RushData { best: number; bestTile: number; game: SavedGame | null }

export interface Totals { games: number; moves: number; tiles2048: number; coinsEarned: number }

export interface SaveData {
  v: 1;
  muted: boolean;
  seenHowTo: boolean;
  /** Coins kept in this save (guests and outside DareHop; signed-in players use DareHop's balance). */
  coins: number;
  lastSize: Size;
  /** Home tab last used. */
  tab: Mode;
  /** Look: light (default) or dark. */
  theme: Theme;
  /** Background music on (default) or off; the speaker button still mutes everything. */
  music: boolean;
  stats: Record<Size, SizeStats>;
  /** Classic: the game in progress on each size; null when none (never started, or it ended). */
  games: Record<Size, SavedGame | null>;
  rush: Record<Size, RushData>;
  totals: Totals;
  /** Unlocked achievement ids → unlock time (ms). */
  ach: Record<string, number>;
  /** Coin ads (coinAd.ts): time of the last one (ms), its local day number, and how many that day. */
  coinAdAt: number;
  coinAdDay: number;
  coinAdCount: number;
  /** Reward ads (rewards.ts): when the last one was watched to the end (ms); the next waits 2 minutes. */
  rewardAdAt: number;
}

export type Theme = "light" | "dark";

export const SAVE_KEY = "2048:save";

export function emptySave(): SaveData {
  const stats = {} as Record<Size, SizeStats>;
  const games = {} as Record<Size, SavedGame | null>;
  const rush = {} as Record<Size, RushData>;
  for (const n of SIZES) {
    stats[n] = { best: 0, bestTile: 0, games: 0 };
    games[n] = null;
    rush[n] = { best: 0, bestTile: 0, game: null };
  }
  return {
    v: 1, muted: false, seenHowTo: false, coins: 0, lastSize: 4, tab: "classic", theme: "light", music: true, stats, games,
    rush, totals: { games: 0, moves: 0, tiles2048: 0, coinsEarned: 0 }, ach: {},
    coinAdAt: 0, coinAdDay: 0, coinAdCount: 0, rewardAdAt: 0,
  };
}

const nonNeg = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const gameOf = (g: unknown, n: number) => (g && typeof g === "object" && (g as SavedGame).n === n ? (g as SavedGame) : null);

/** Reads any stored value into a valid SaveData (unknown or damaged parts fall back to defaults). */
export function normalizeSave(raw: unknown): SaveData {
  const s = emptySave();
  const o = raw as Partial<SaveData> | null;
  if (!o || typeof o !== "object") return s;
  s.muted = o.muted === true;
  s.seenHowTo = o.seenHowTo === true;
  s.coins = nonNeg(o.coins);
  if (SIZES.includes(o.lastSize as Size)) s.lastSize = o.lastSize as Size;
  if (MODES.includes(o.tab as Mode)) s.tab = o.tab as Mode;
  if (o.theme === "dark" || o.theme === "light") s.theme = o.theme;
  s.music = o.music !== false;
  for (const n of SIZES) {
    const st = (o.stats as Record<string, Partial<SizeStats>> | undefined)?.[n];
    if (st) s.stats[n] = { best: nonNeg(st.best), bestTile: nonNeg(st.bestTile), games: nonNeg(st.games) };
    s.games[n] = gameOf((o.games as Record<string, unknown> | undefined)?.[n], n);
    const r = (o.rush as Record<string, Partial<RushData>> | undefined)?.[n];
    if (r) s.rush[n] = { best: nonNeg(r.best), bestTile: nonNeg(r.bestTile), game: gameOf(r.game, n) };
  }
  const t = o.totals as Partial<Totals> | undefined;
  if (t) s.totals = { games: nonNeg(t.games), moves: nonNeg(t.moves), tiles2048: nonNeg(t.tiles2048), coinsEarned: nonNeg(t.coinsEarned) };
  if (o.ach && typeof o.ach === "object") for (const [k, v] of Object.entries(o.ach)) if (typeof v === "number") s.ach[k] = v;
  s.coinAdAt = nonNeg(o.coinAdAt);
  s.coinAdDay = nonNeg(o.coinAdDay);
  s.coinAdCount = nonNeg(o.coinAdCount);
  s.rewardAdAt = nonNeg(o.rewardAdAt);
  return s;
}

/** Raises the best score and best tile of a size. Returns true if the best score went up. */
export function recordScore(s: SaveData, n: Size, score: number, tile: number): boolean {
  const st = s.stats[n];
  if (tile > st.bestTile) st.bestTile = tile;
  if (score > st.best) { st.best = score; return true; }
  return false;
}
