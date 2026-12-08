// Worlds, levels, bats and the Coin numbers. Built to grow: add a world or bat by adding a row.
import { Difficulty } from './cpu';

export interface World { id: number; name: string; theme: 'garden' | 'pier' | 'rooftop'; stars: number }

export const WORLDS: World[] = [
  { id: 1, name: 'Garden Court', theme: 'garden', stars: 2 },
  { id: 2, name: 'Harbour Pier', theme: 'pier', stars: 3 },
  { id: 3, name: 'Night Rooftop', theme: 'rooftop', stars: 4 },
];
export const LEVELS_PER_WORLD = 5;
export const LEVEL_COUNT = WORLDS.length * LEVELS_PER_WORLD;

export const worldOf = (level: number) => WORLDS[Math.min(WORLDS.length - 1, Math.floor((level - 1) / LEVELS_PER_WORLD))];
/** Star target: 2 in world 1, 3 in world 2, 4 in world 3, 5 from world 4 on (v1.1). */
export const starTarget = (level: number) => Math.min(5, 2 + Math.floor((level - 1) / LEVELS_PER_WORLD));
export const isWorldFinal = (level: number) => level % LEVELS_PER_WORLD === 0;

export interface BatDef {
  id: string;
  name: string;
  face: string; // rubber colour
  edge: string; // edge band colour
  handle: string;
  pattern: 'plain' | 'stripe' | 'dots' | 'ring' | 'half';
  accent?: string;
  unlock: { kind: 'free' } | { kind: 'world'; world: number } | { kind: 'coins'; price: number };
}

export const BATS: BatDef[] = [
  { id: 'starter', name: 'Starter', face: '#d8342c', edge: '#2b2b2b', handle: '#c98b4a', pattern: 'plain', unlock: { kind: 'free' } },
  { id: 'clover', name: 'Clover', face: '#2f9e44', edge: '#f1f3f5', handle: '#e9c46a', pattern: 'dots', accent: '#b2f2bb', unlock: { kind: 'world', world: 1 } },
  { id: 'tide', name: 'Tide', face: '#1c7ed6', edge: '#ffffff', handle: '#495057', pattern: 'stripe', accent: '#a5d8ff', unlock: { kind: 'world', world: 2 } },
  { id: 'neon', name: 'Neon Night', face: '#7048e8', edge: '#f783ac', handle: '#212529', pattern: 'ring', accent: '#63e6be', unlock: { kind: 'world', world: 3 } },
  { id: 'sunny', name: 'Sunny', face: '#fab005', edge: '#e8590c', handle: '#ffffff', pattern: 'half', accent: '#ff922b', unlock: { kind: 'coins', price: 120 } },
  { id: 'mint', name: 'Mint Chip', face: '#38d9a9', edge: '#343a40', handle: '#8d5524', pattern: 'dots', accent: '#212529', unlock: { kind: 'coins', price: 200 } },
  { id: 'lava', name: 'Lava', face: '#c92a2a', edge: '#ffd43b', handle: '#343a40', pattern: 'stripe', accent: '#ff8787', unlock: { kind: 'coins', price: 320 } },
  { id: 'galaxy', name: 'Galaxy', face: '#1b1f3b', edge: '#ced4da', handle: '#5f3dc4', pattern: 'dots', accent: '#ffffff', unlock: { kind: 'coins', price: 500 } },
];

// Coins earned. The game can always be finished without buying.
export const COINS = {
  level: 20,
  worldFinal: 50,
  perfectBonus: 0.5, // +50% when the level is won without losing a point
  classicWin: { easy: 20, normal: 35, hard: 50 } as Record<Difficulty, number>,
  classicLoss: 5,
  secondChanceBase: 30, // free once per match, then 30, 60, 120 ...
};

export function levelReward(level: number, perfect: boolean): number {
  const base = isWorldFinal(level) ? COINS.worldFinal : COINS.level;
  return Math.round(base * (perfect ? 1 + COINS.perfectBonus : 1));
}

/** Price of the n-th second chance in one match (n = 0 is the free one). */
export function secondChancePrice(used: number): number {
  return used === 0 ? 0 : COINS.secondChanceBase * 2 ** (used - 1);
}
