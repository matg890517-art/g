// The save, and pure functions that change it. The platform layer stores it and sends coinsDelta.
import { BATS, LEVEL_COUNT, levelReward, worldOf, isWorldFinal } from './content';
import { Difficulty } from './cpu';

export interface SaveData {
  v: 1;
  unlocked: number; // highest arcade level you may play
  cleared: number[]; // arcade levels won at least once
  perfect: number[]; // levels won without losing a point
  bats: string[]; // owned bat ids
  bat: string; // bat in use
  coins: number; // Coins held in the save (guests, or a game without DareHop Coins)
  classic: { difficulty: Difficulty; bestOf: number; points: number; wins: number; losses: number };
  muted: boolean;
  seenHelp: boolean;
}

export function newSave(): SaveData {
  return {
    v: 1,
    unlocked: 1,
    cleared: [],
    perfect: [],
    bats: BATS.filter((b) => b.unlock.kind === 'free').map((b) => b.id),
    bat: 'starter',
    coins: 0,
    classic: { difficulty: 'normal', bestOf: 1, points: 11, wins: 0, losses: 0 },
    muted: false,
    seenHelp: false,
  };
}

/** Accepts anything read from storage and returns a valid save. */
export function loadSave(raw: unknown): SaveData {
  const s = newSave();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Partial<SaveData>;
  if (typeof r.unlocked === 'number') s.unlocked = Math.max(1, Math.min(LEVEL_COUNT, Math.floor(r.unlocked)));
  if (Array.isArray(r.cleared)) s.cleared = r.cleared.filter((n) => typeof n === 'number');
  if (Array.isArray(r.perfect)) s.perfect = r.perfect.filter((n) => typeof n === 'number');
  if (Array.isArray(r.bats)) s.bats = Array.from(new Set([...s.bats, ...r.bats.filter((b) => BATS.some((d) => d.id === b))]));
  if (typeof r.bat === 'string' && s.bats.includes(r.bat)) s.bat = r.bat;
  if (typeof r.coins === 'number' && r.coins >= 0) s.coins = Math.floor(r.coins);
  if (r.classic && typeof r.classic === 'object') {
    const c = r.classic;
    if (c.difficulty === 'easy' || c.difficulty === 'normal' || c.difficulty === 'hard') s.classic.difficulty = c.difficulty;
    if (c.bestOf === 1 || c.bestOf === 3) s.classic.bestOf = c.bestOf;
    if (c.points === 7 || c.points === 11) s.classic.points = c.points;
    if (typeof c.wins === 'number') s.classic.wins = c.wins;
    if (typeof c.losses === 'number') s.classic.losses = c.losses;
  }
  s.muted = !!r.muted;
  s.seenHelp = !!r.seenHelp;
  return s;
}

export const REPLAY_REWARD = 5;

export interface LevelResult { coins: number; firstClear: boolean; newBat: string | null; nextLevel: number | null }

/** Applies an arcade win. Coins are returned, not added: the caller adds them through the wallet. */
export function completeLevel(s: SaveData, level: number, perfect: boolean): LevelResult {
  const firstClear = !s.cleared.includes(level);
  let coins = firstClear ? levelReward(level, perfect) : REPLAY_REWARD;
  if (!firstClear && perfect && !s.perfect.includes(level)) coins += Math.round(levelReward(level, false) * 0.5);
  if (firstClear) s.cleared.push(level);
  if (perfect && !s.perfect.includes(level)) s.perfect.push(level);
  let newBat: string | null = null;
  if (firstClear && isWorldFinal(level)) {
    const w = worldOf(level).id;
    const bat = BATS.find((b) => b.unlock.kind === 'world' && b.unlock.world === w);
    if (bat && !s.bats.includes(bat.id)) {
      s.bats.push(bat.id);
      newBat = bat.id;
    }
  }
  const next = level < LEVEL_COUNT ? level + 1 : null;
  if (next && s.unlocked < next) s.unlocked = next;
  return { coins, firstClear, newBat, nextLevel: next };
}
