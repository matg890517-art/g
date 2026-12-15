// Worlds, levels, bats, awards, career opponents and the Coin numbers. Built to grow: add a world or bat by adding a row.
import { CpuProfile, Difficulty } from './cpu';
import { Rng, seedFrom } from './rng';

export type ThemeId = 'garden' | 'pier' | 'rooftop' | 'snow' | 'desert' | 'beach' | 'autumn' | 'neon' | 'moon' | 'stadium';
export const THEME_IDS: ThemeId[] = ['garden', 'pier', 'rooftop', 'snow', 'desert', 'beach', 'autumn', 'neon', 'moon', 'stadium'];

export interface World { id: number; name: string; theme: ThemeId; stars: number }

export const WORLDS: World[] = [
  { id: 1, name: 'Garden Court', theme: 'garden', stars: 2 },
  { id: 2, name: 'Harbour Pier', theme: 'pier', stars: 3 },
  { id: 3, name: 'Night Rooftop', theme: 'rooftop', stars: 4 },
  { id: 4, name: 'Snowy Lodge', theme: 'snow', stars: 5 },
  { id: 5, name: 'Canyon Ranch', theme: 'desert', stars: 5 },
  { id: 6, name: 'Palm Beach', theme: 'beach', stars: 5 },
  { id: 7, name: 'Maple Park', theme: 'autumn', stars: 5 },
  { id: 8, name: 'Neon Arcade', theme: 'neon', stars: 5 },
  { id: 9, name: 'Moon Base', theme: 'moon', stars: 5 },
  { id: 10, name: 'Magma Arena', theme: 'stadium', stars: 5 },
];
export const LEVELS_PER_WORLD = 5;
export const LEVEL_COUNT = WORLDS.length * LEVELS_PER_WORLD;

export const worldOf = (level: number) => WORLDS[Math.max(0, Math.min(WORLDS.length - 1, Math.floor((level - 1) / LEVELS_PER_WORLD)))];
/** Star target: 2 in world 1, 3 in world 2, 4 in world 3, 5 from world 4 on. */
export const starTarget = (level: number) => Math.min(5, 2 + Math.floor((level - 1) / LEVELS_PER_WORLD));
export const isWorldFinal = (level: number) => level % LEVELS_PER_WORLD === 0;

export type BatPattern = 'plain' | 'stripe' | 'dots' | 'ring' | 'half' | 'wave' | 'diag' | 'zigzag' | 'star' | 'rays' | 'check';

export interface BatDef {
  id: string;
  name: string;
  face: string; // rubber colour
  edge: string; // edge band colour
  handle: string;
  pattern: BatPattern;
  accent?: string;
  unlock: { kind: 'free' } | { kind: 'world'; world: number } | { kind: 'coins'; price: number };
}

const coins = (price: number) => ({ kind: 'coins' as const, price });
const world = (w: number) => ({ kind: 'world' as const, world: w });

/** 30 bats: 1 free, 10 world prizes, 19 for Coins (50 → 1,500). Listed in the order the Bats screen shows them. */
export const BATS: BatDef[] = [
  { id: 'starter', name: 'Starter', face: '#d8342c', edge: '#2b2b2b', handle: '#c98b4a', pattern: 'plain', unlock: { kind: 'free' } },
  // World prizes.
  { id: 'clover', name: 'Clover', face: '#2f9e44', edge: '#f1f3f5', handle: '#e9c46a', pattern: 'dots', accent: '#b2f2bb', unlock: world(1) },
  { id: 'tide', name: 'Tide', face: '#1c7ed6', edge: '#ffffff', handle: '#495057', pattern: 'stripe', accent: '#a5d8ff', unlock: world(2) },
  { id: 'neon', name: 'Neon Night', face: '#7048e8', edge: '#f783ac', handle: '#212529', pattern: 'ring', accent: '#63e6be', unlock: world(3) },
  { id: 'frost', name: 'Frost', face: '#4dabf7', edge: '#ffffff', handle: '#d0ebff', pattern: 'star', accent: '#ffffff', unlock: world(4) },
  { id: 'cactus', name: 'Cactus', face: '#2b8a3e', edge: '#e8590c', handle: '#ffd8a8', pattern: 'stripe', accent: '#69db7c', unlock: world(5) },
  { id: 'coconut', name: 'Coconut', face: '#8d5524', edge: '#fff9db', handle: '#2b8a3e', pattern: 'half', accent: '#fff9db', unlock: world(6) },
  { id: 'maple', name: 'Maple', face: '#e8590c', edge: '#5c3d2e', handle: '#5c3d2e', pattern: 'diag', accent: '#ffc078', unlock: world(7) },
  { id: 'pixel', name: 'Pixel', face: '#212529', edge: '#20c997', handle: '#f06595', pattern: 'check', accent: '#f06595', unlock: world(8) },
  { id: 'comet', name: 'Comet', face: '#1b1f3b', edge: '#a5d8ff', handle: '#868e96', pattern: 'ring', accent: '#ffd43b', unlock: world(9) },
  { id: 'champion', name: 'Champion', face: '#fab005', edge: '#fff3bf', handle: '#212529', pattern: 'star', accent: '#ffffff', unlock: world(10) },
  // Coin bats, cheapest first.
  { id: 'bubblegum', name: 'Bubblegum', face: '#f783ac', edge: '#ffffff', handle: '#e64980', pattern: 'dots', accent: '#ffdeeb', unlock: coins(50) },
  { id: 'lime', name: 'Lime', face: '#94d82d', edge: '#2b8a3e', handle: '#f8f9fa', pattern: 'half', accent: '#c0eb75', unlock: coins(60) },
  { id: 'ocean', name: 'Ocean', face: '#1971c2', edge: '#a5d8ff', handle: '#e9ecef', pattern: 'wave', accent: '#74c0fc', unlock: coins(75) },
  { id: 'peach', name: 'Peach', face: '#ffa94d', edge: '#fff4e6', handle: '#8d5524', pattern: 'plain', unlock: coins(90) },
  { id: 'sunny', name: 'Sunny', face: '#fab005', edge: '#e8590c', handle: '#ffffff', pattern: 'half', accent: '#ff922b', unlock: coins(120) },
  { id: 'cherry', name: 'Cherry', face: '#e03131', edge: '#ffffff', handle: '#2f9e44', pattern: 'diag', accent: '#ff8787', unlock: coins(140) },
  { id: 'zebra', name: 'Zebra', face: '#f8f9fa', edge: '#212529', handle: '#212529', pattern: 'stripe', accent: '#212529', unlock: coins(170) },
  { id: 'mint', name: 'Mint Chip', face: '#38d9a9', edge: '#343a40', handle: '#8d5524', pattern: 'dots', accent: '#212529', unlock: coins(200) },
  { id: 'tiger', name: 'Tiger', face: '#fd7e14', edge: '#212529', handle: '#343a40', pattern: 'zigzag', accent: '#212529', unlock: coins(240) },
  { id: 'melon', name: 'Melon', face: '#ff6b6b', edge: '#51cf66', handle: '#2b8a3e', pattern: 'dots', accent: '#212529', unlock: coins(280) },
  { id: 'lava', name: 'Lava', face: '#c92a2a', edge: '#ffd43b', handle: '#343a40', pattern: 'stripe', accent: '#ff8787', unlock: coins(320) },
  { id: 'royal', name: 'Royal', face: '#364fc7', edge: '#fcc419', handle: '#fcc419', pattern: 'star', accent: '#fcc419', unlock: coins(380) },
  { id: 'candy', name: 'Candy', face: '#ffffff', edge: '#f03e3e', handle: '#f03e3e', pattern: 'rays', accent: '#ff8787', unlock: coins(440) },
  { id: 'galaxy', name: 'Galaxy', face: '#1b1f3b', edge: '#ced4da', handle: '#5f3dc4', pattern: 'dots', accent: '#ffffff', unlock: coins(500) },
  { id: 'ember', name: 'Ember', face: '#212529', edge: '#ff922b', handle: '#495057', pattern: 'rays', accent: '#e8590c', unlock: coins(600) },
  { id: 'aurora', name: 'Aurora', face: '#0b7285', edge: '#e599f7', handle: '#212529', pattern: 'wave', accent: '#63e6be', unlock: coins(750) },
  { id: 'thunder', name: 'Thunder', face: '#343a40', edge: '#ffd43b', handle: '#212529', pattern: 'zigzag', accent: '#ffd43b', unlock: coins(950) },
  { id: 'diamond', name: 'Diamond', face: '#d0ebff', edge: '#ffffff', handle: '#74c0fc', pattern: 'check', accent: '#a5d8ff', unlock: coins(1200) },
  { id: 'dragon', name: 'Dragon', face: '#c92a2a', edge: '#fab005', handle: '#fab005', pattern: 'diag', accent: '#fab005', unlock: coins(1500) },
];

// ---------- Coins ----------
// Coins earned. The game can always be finished without buying.
export const COINS = {
  level: 20,
  worldFinal: 50,
  perfectBonus: 0.5, // +50% when the level is won without losing a point
  classicWin: { easy: 20, normal: 35, hard: 50 } as Record<Difficulty, number>,
  classicLoss: 5,
  careerWinBase: 50, // + 10 a season + the round number
  careerLoss: 25,
  award: 25,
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

/** Ad second chances per match, on top of the free one. */
export const AD_CHANCES = 1;
/** A break ad may follow a match only after this many seconds of play (never after a quick one). */
export const BREAK_AD_MIN_SECONDS = 20;

/**
 * Whether "Watch ad" stands next to the paid second chance: only after the free one, once per match. It is counted
 * apart from `used`, so watching an ad never makes the Coin price go up.
 */
export function adChanceOffered(used: number, adUsed: number, adsEnabled: boolean): boolean {
  return adsEnabled && secondChancePrice(used) > 0 && adUsed < AD_CHANCES;
}

/** Target challenge: 1 Coin for every 2 targets. */
export const targetCoins = (score: number) => Math.floor(score / 2);
/** Bug Squash: 1 Coin for every 2 bugs, rounded up. */
export const bugCoins = (bugs: number) => Math.ceil(bugs / 2);

// ---------- Career ----------
export const CAREER_ROUNDS = 6;
export const RANK_START = 500;

const COUNTRIES = [
  'Brazil', 'Japan', 'Kenya', 'Canada', 'Norway', 'Mexico', 'India', 'Egypt', 'Chile', 'Korea', 'Spain', 'Ghana',
  'Peru', 'France', 'Vietnam', 'Poland', 'Morocco', 'Sweden', 'Nigeria', 'Ireland', 'Greece', 'Turkey', 'Portugal', 'Iceland',
  'Jamaica', 'Austria', 'Finland', 'Colombia', 'Denmark', 'Tunisia', 'Croatia', 'Uruguay', 'Thailand', 'Hungary', 'Senegal', 'Nepal',
];

export interface Opponent { name: string; code: string; rank: number; color: string; cpu: CpuProfile }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const OPP_COLORS = ['#e03131', '#1c7ed6', '#2f9e44', '#f08c00', '#7048e8', '#0c8599', '#d6336c', '#5c940d'];

/**
 * The CPU opponent for a career round. Fixed by season and round (and your rank when the season started),
 * so leaving and coming back shows the same opponent. Later rounds bring better-ranked opponents.
 */
export function careerOpponent(season: number, round: number, seasonRank: number): Opponent {
  const r = new Rng(seedFrom(season + 1, round, 77));
  const country = COUNTRIES[(season * 7 + round * 5 + r.int(0, COUNTRIES.length - 1)) % COUNTRIES.length];
  const rank = Math.max(1, Math.min(RANK_START, Math.round(seasonRank * (1 - 0.07 * round)) + r.int(-8, 8)));
  const s = (RANK_START - rank) / (RANK_START - 1); // 0 = weakest, 1 = number one
  return {
    name: country,
    code: country.slice(0, 3).toUpperCase(),
    rank,
    color: OPP_COLORS[(season + round) % OPP_COLORS.length],
    cpu: {
      skill: clamp01(0.12 + 0.6 * s + r.range(0, 0.08)),
      power: clamp01(0.12 + 0.58 * s + r.range(0, 0.08)),
      spin: clamp01(0.05 + 0.5 * s + r.range(0, 0.08)),
    },
  };
}

export const careerWinCoins = (season: number, round: number) => COINS.careerWinBase + 10 * season + round;
/** Rank moves 5 → 25 places: a win in a later round gains more, a loss in an early round costs more. */
export const rankGain = (round: number) => 5 + 4 * (round - 1);
export const rankLoss = (round: number) => 25 - 4 * (round - 1);

// ---------- Awards ----------
export type AwardStat = 'worlds' | 'careerWins' | 'bats' | 'bugsTotal' | 'targetBest';
export interface AwardDef { id: string; name: string; stat: AwardStat; goal: number; text: string }

export const AWARDS: AwardDef[] = [
  { id: 'world-1', name: 'First World', stat: 'worlds', goal: 1, text: 'Clear world 1' },
  { id: 'world-3', name: 'Globetrotter', stat: 'worlds', goal: 3, text: 'Clear 3 worlds' },
  { id: 'world-6', name: 'World Tour', stat: 'worlds', goal: 6, text: 'Clear 6 worlds' },
  { id: 'world-10', name: 'Grand Champion', stat: 'worlds', goal: 10, text: 'Clear all 10 worlds' },
  { id: 'career-1', name: 'Pro Debut', stat: 'careerWins', goal: 1, text: 'Win a career match' },
  { id: 'career-3', name: 'Contender', stat: 'careerWins', goal: 3, text: 'Win 3 career matches' },
  { id: 'career-6', name: 'Season Star', stat: 'careerWins', goal: 6, text: 'Win 6 career matches' },
  { id: 'bats-10', name: 'Collector', stat: 'bats', goal: 10, text: 'Own 10 bats' },
  { id: 'bats-20', name: 'Bat Rack', stat: 'bats', goal: 20, text: 'Own 20 bats' },
  { id: 'bats-30', name: 'Full Set', stat: 'bats', goal: 30, text: 'Own all 30 bats' },
  { id: 'bugs-25', name: 'Squasher', stat: 'bugsTotal', goal: 25, text: 'Squash 25 bugs in all' },
  { id: 'bugs-75', name: 'Pest Control', stat: 'bugsTotal', goal: 75, text: 'Squash 75 bugs in all' },
  { id: 'bugs-200', name: 'Bug Buster', stat: 'bugsTotal', goal: 200, text: 'Squash 200 bugs in all' },
  { id: 'target-10', name: 'Sharp Eye', stat: 'targetBest', goal: 10, text: 'Hit 10 targets in one run' },
  { id: 'target-20', name: 'Sniper', stat: 'targetBest', goal: 20, text: 'Hit 20 targets in one run' },
  { id: 'target-30', name: 'Bullseye', stat: 'targetBest', goal: 30, text: 'Hit 30 targets in one run' },
];

// ---------- Settings ----------
/** Swing sensitivity: a swipe this many times slower than normal still hits at full power. */
export const SENSITIVITY = [0.6, 0.8, 1, 1.25, 1.6];
export const SENSITIVITY_NAMES = ['Very low', 'Low', 'Normal', 'High', 'Very high'];
export const SENSITIVITY_DEFAULT = 2;
