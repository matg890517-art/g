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
  };
}

/** After a save conflict: keep the best of both (progress never goes back). */
export function mergeSaves(a: GameSave, b: GameSave): GameSave {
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
  return m;
}

/** Special shells open as the player reaches missions. */
export function unlockedShells(reached: number): ShellKind[] {
  return (Object.keys(SHELLS) as ShellKind[]).filter((k) => SHELLS[k].unlockAt <= reached);
}
