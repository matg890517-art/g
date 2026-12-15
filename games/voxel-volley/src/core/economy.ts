/**
 * Coins: earned by playing, spent on help and the Hangar. One currency. Prices are our own and are
 * the base for COIN_PACKS.md. Help rule (same in every DareHop game this week):
 * one free hint per battle, one free repair per battle, extra ones cost Coins and double within a
 * battle; skip a mission free after 5 losses in a row on it, never sold.
 */
import { MISSION_COUNT } from "./missions";
import { SHELLS, UPGRADE_MAX, type ShellKind } from "./constants";
import type { Upgrades } from "./battle";

export const WIN_BASE = 50;
export const WIN_PER_STAR = 20;
export const FIRST_CLEAR_BONUS = 50;
export const LOSS_COINS = 10;
export const HINT_PRICE = 30;
export const REVIVE_PRICE = 50;
export const SKIP_AFTER_FAILS = 5;

export function winCoins(stars: number, firstClear: boolean) {
  return WIN_BASE + WIN_PER_STAR * stars + (firstClear ? FIRST_CLEAR_BONUS : 0);
}

/** Price of the n-th paid use in one battle (n = 0 is the first paid one). */
export function doubling(base: number, n: number) {
  return base * Math.pow(2, n);
}

/** Ad repairs per battle, on top of the free one. */
export const AD_REPAIRS = 1;
/** A break ad may follow a battle only after this many shots by the player (never after a quick loss). */
export const BREAK_AD_MIN_SHOTS = 3;

/** Repairs used so far in one battle. */
export interface RepairUse {
  freeUsed: boolean;
  /** Repairs paid with Coins (they alone raise the price). */
  bought: number;
  /** Repairs from a watched ad. */
  ads: number;
}

/**
 * What the Tank down popup offers: the Coin price (0 = the free repair) and whether "watch an ad" stands next to
 * it. The ad comes only after the free repair, once per battle, and never changes the Coin price.
 */
export function repairOffer(u: RepairUse, adsEnabled: boolean): { price: number; ad: boolean } {
  const price = u.freeUsed ? doubling(REVIVE_PRICE, u.bought) : 0;
  return { price, ad: adsEnabled && price > 0 && u.ads < AD_REPAIRS };
}

export function upgradeCost(level: number) {
  return level >= UPGRADE_MAX ? Infinity : 100 + 80 * level;
}

export type UpgradeId = keyof Upgrades;

export const UPGRADE_INFO: Record<UpgradeId, { name: string; text: (l: number) => string }> = {
  armor: { name: "Armor", text: (l) => `Damage taken −${Math.round(l * 6)}%` },
  damage: { name: "Firepower", text: (l) => `Damage dealt +${Math.round(l * 8)}%` },
  fuel: { name: "Fuel tank", text: (l) => `Fuel +${Math.round(l * 15)}%` },
};

export interface GameSave {
  coins: number;
  _wid?: string;
  v: 1;
  /** Highest mission the player may start (1-based). */
  reached: number;
  /** Best stars per mission (index 0 = mission 1). */
  stars: number[];
  upgrades: Upgrades;
  skins: string[];
  skin: string;
  /** Losses in a row per mission (for the free skip). */
  fails: number[];
  /** Missions passed with the free skip. */
  skipped: number[];
  /** The game's own sound switch (DareHop's mute always wins). */
  sound: boolean;
  wins: number;
  /** Daily chest: local day number of the last claim (-1 = never) and the streak it was part of. */
  chestDay: number;
  chestStreak: number;
}

export function defaultSave(): GameSave {
  return {
    coins: 0,
    v: 1,
    reached: 1,
    stars: new Array(MISSION_COUNT).fill(0),
    upgrades: { armor: 0, damage: 0, fuel: 0 },
    skins: ["olive"],
    skin: "olive",
    fails: new Array(MISSION_COUNT).fill(0),
    skipped: [],
    sound: true,
    wins: 0,
    chestDay: -1,
    chestStreak: 0,
  };
}

/**
 * Brings an older save up to date (call after loading): one stars / fails slot per mission, and a
 * player who beat the last mission of an older version moves on to the missions added after it.
 */
export function fixSave(s: GameSave): GameSave {
  while (s.stars.length < MISSION_COUNT) s.stars.push(0);
  while (s.fails.length < MISSION_COUNT) s.fails.push(0);
  while (s.reached < MISSION_COUNT && (s.stars[s.reached - 1] > 0 || s.skipped.includes(s.reached))) s.reached++;
  if (typeof s.chestDay !== "number") s.chestDay = -1;
  if (typeof s.chestStreak !== "number") s.chestStreak = 0;
  return s;
}

/** After a save conflict: keep the best of both (progress never goes back). */
export function mergeSaves(a: GameSave, b: GameSave): GameSave {
  fixSave(a);
  fixSave(b);
  const m = { ...b };
  m.reached = Math.max(a.reached, b.reached);
  m.stars = b.stars.map((s, i) => Math.max(s, a.stars[i] ?? 0));
  m.upgrades = {
    armor: Math.max(a.upgrades.armor, b.upgrades.armor),
    damage: Math.max(a.upgrades.damage, b.upgrades.damage),
    fuel: Math.max(a.upgrades.fuel, b.upgrades.fuel),
  };
  m.skins = Array.from(new Set([...a.skins, ...b.skins]));
  m.skin = a.skin;
  m.wins = Math.max(a.wins, b.wins);
  m.coins = Math.max(a.coins, b.coins);
  m.skipped = Array.from(new Set([...a.skipped, ...b.skipped]));
  // Daily chest: the later claim wins, so a chest is never claimed twice on one day.
  if (a.chestDay > b.chestDay || (a.chestDay === b.chestDay && a.chestStreak > b.chestStreak)) {
    m.chestDay = a.chestDay;
    m.chestStreak = a.chestStreak;
  }
  return m;
}

// ---------------- Daily chest ----------------

/** Coins in the daily chest by streak day; day 8 starts the week again. Missing a day starts over at day 1. */
export const CHEST_REWARDS = [30, 40, 50, 60, 80, 100, 200];

/** Local calendar day number (days since 1970-01-01 in the player's time zone). */
export function dayNumber(d = new Date()): number {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}

export interface ChestState {
  /** A chest can be opened today. */
  ready: boolean;
  /** Streak of the chest that is ready, or (not ready) of tomorrow's chest. */
  streak: number;
  /** Day of the week row, 1–7, for that chest. */
  weekDay: number;
  coins: number;
}

const weekDay = (streak: number) => ((streak - 1) % CHEST_REWARDS.length) + 1;

export function chestState(s: GameSave, today: number): ChestState {
  // A clock set back never reopens a chest: only a later day does.
  const ready = today > s.chestDay;
  const streak = ready ? (today - s.chestDay === 1 ? s.chestStreak + 1 : 1) : s.chestStreak + 1;
  const wd = weekDay(streak);
  return { ready, streak, weekDay: wd, coins: CHEST_REWARDS[wd - 1] };
}

/** Opens today's chest: records the claim in the save and returns the Coins to add (0 if not ready). */
export function claimChest(s: GameSave, today: number): number {
  const c = chestState(s, today);
  if (!c.ready) return 0;
  s.chestDay = today;
  s.chestStreak = c.streak;
  return c.coins;
}

/** Week-row day (1–7) of the last claimed chest, 0 if none. */
export function lastChestWeekDay(s: GameSave): number {
  return s.chestStreak > 0 ? weekDay(s.chestStreak) : 0;
}

/** Special shells open as the player reaches missions. */
export function unlockedShells(reached: number): ShellKind[] {
  return (Object.keys(SHELLS) as ShellKind[]).filter((k) => SHELLS[k].unlockAt <= reached);
}
