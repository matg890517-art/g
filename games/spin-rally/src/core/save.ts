// The save, and pure functions that change it. The platform layer stores it and sends coinsDelta.
import {
  AwardDef, AWARDS, AwardStat, BATS, bugCoins, CAREER_ROUNDS, careerWinCoins, COINS, LEVEL_COUNT, LEVELS_PER_WORLD, levelReward,
  rankGain, rankLoss, RANK_START, SENSITIVITY, SENSITIVITY_DEFAULT, targetCoins, worldOf, WORLDS, isWorldFinal,
} from './content';
import { CoinAdSave } from './coin-ad';
import { Difficulty } from './cpu';

export interface CareerSave {
  rank: number; // 500 → 1
  season: number; // 0-based
  round: number; // 1–6, the next round to play
  seasonRank: number; // your rank when the season started (fixes the season's opponents)
  results: ('W' | 'L')[]; // this season so far
  wins: number;
  losses: number;
  points: 7 | 11;
  bestOf: 1 | 3;
}

export interface SaveData extends CoinAdSave {
  v: 1;
  unlocked: number; // highest arcade level you may play
  cleared: number[]; // arcade levels won at least once
  perfect: number[]; // levels won without losing a point
  bats: string[]; // owned bat ids
  bat: string; // bat in use
  coins: number; // Coins held in the save (guests, or a game without DareHop Coins)
  classic: { difficulty: Difficulty; bestOf: number; points: number; wins: number; losses: number };
  career: CareerSave;
  best: { target: number; bugs: number };
  bugsTotal: number;
  awards: string[];
  sensitivity: number; // index into SENSITIVITY
  muted: boolean;
  seenHelp: boolean;
}

export function newCareer(): CareerSave {
  return { rank: RANK_START, season: 0, round: 1, seasonRank: RANK_START, results: [], wins: 0, losses: 0, points: 11, bestOf: 3 };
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
    career: newCareer(),
    best: { target: 0, bugs: 0 },
    bugsTotal: 0,
    awards: [],
    sensitivity: SENSITIVITY_DEFAULT,
    muted: false,
    seenHelp: false,
    coinAdAt: 0,
    coinAdDay: -1,
    coinAdCount: 0,
  };
}

const int = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : null;

/** Accepts anything read from storage and returns a valid save. Saves from 0.10.0 load with the new fields at their start values. */
export function loadSave(raw: unknown): SaveData {
  const s = newSave();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Partial<SaveData>;
  if (typeof r.unlocked === 'number') s.unlocked = Math.max(1, Math.min(LEVEL_COUNT, Math.floor(r.unlocked)));
  if (Array.isArray(r.cleared)) s.cleared = r.cleared.filter((n) => typeof n === 'number' && n >= 1 && n <= LEVEL_COUNT);
  if (Array.isArray(r.perfect)) s.perfect = r.perfect.filter((n) => typeof n === 'number' && n >= 1 && n <= LEVEL_COUNT);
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
  if (r.career && typeof r.career === 'object') {
    const c = r.career;
    s.career.rank = int(c.rank, 1, RANK_START) ?? RANK_START;
    s.career.season = int(c.season, 0, 9999) ?? 0;
    s.career.round = int(c.round, 1, CAREER_ROUNDS) ?? 1;
    s.career.seasonRank = int(c.seasonRank, 1, RANK_START) ?? s.career.rank;
    if (Array.isArray(c.results)) s.career.results = c.results.filter((x) => x === 'W' || x === 'L').slice(0, CAREER_ROUNDS - 1);
    s.career.round = s.career.results.length + 1;
    s.career.wins = int(c.wins, 0, 1e6) ?? 0;
    s.career.losses = int(c.losses, 0, 1e6) ?? 0;
    if (c.points === 7 || c.points === 11) s.career.points = c.points;
    if (c.bestOf === 1 || c.bestOf === 3) s.career.bestOf = c.bestOf;
  }
  if (r.best && typeof r.best === 'object') {
    s.best.target = int(r.best.target, 0, 1e6) ?? 0;
    s.best.bugs = int(r.best.bugs, 0, 1e6) ?? 0;
  }
  s.bugsTotal = int(r.bugsTotal, 0, 1e9) ?? 0;
  if (Array.isArray(r.awards)) s.awards = Array.from(new Set(r.awards.filter((a) => AWARDS.some((d) => d.id === a))));
  s.sensitivity = int(r.sensitivity, 0, SENSITIVITY.length - 1) ?? SENSITIVITY_DEFAULT;
  s.muted = !!r.muted;
  s.seenHelp = !!r.seenHelp;
  s.coinAdAt = int(r.coinAdAt, 0, Number.MAX_SAFE_INTEGER) ?? 0;
  s.coinAdDay = int(r.coinAdDay, -1, 1e6) ?? -1;
  s.coinAdCount = int(r.coinAdCount, 0, 1e6) ?? 0;
  return s;
}

export const REPLAY_REWARD = 5;

export interface LevelResult { coins: number; baseCoins: number; firstClear: boolean; newBat: string | null; nextLevel: number | null }

/** Applies an arcade win. Coins are returned, not added: the caller adds them through the wallet. */
export function completeLevel(s: SaveData, level: number, perfect: boolean): LevelResult {
  const firstClear = !s.cleared.includes(level);
  const baseCoins = firstClear ? levelReward(level, false) : REPLAY_REWARD;
  let coins = firstClear ? levelReward(level, perfect) : baseCoins;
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
  return { coins, baseCoins, firstClear, newBat, nextLevel: next };
}

// ---------- career ----------
export interface CareerResult { coins: number; rankBefore: number; rankAfter: number; round: number; season: number; seasonDone: boolean; results: ('W' | 'L')[] }

/** Applies a finished career match: Coins, rank, and the next round (after round 6 a new season starts). */
export function finishCareerMatch(s: SaveData, won: boolean): CareerResult {
  const c = s.career;
  const round = c.round;
  const season = c.season;
  const rankBefore = c.rank;
  const coins = won ? careerWinCoins(season, round) : COINS.careerLoss;
  c.rank = Math.max(1, Math.min(RANK_START, won ? c.rank - rankGain(round) : c.rank + rankLoss(round)));
  if (won) c.wins++; else c.losses++;
  c.results.push(won ? 'W' : 'L');
  const results = [...c.results];
  const seasonDone = round >= CAREER_ROUNDS;
  if (seasonDone) {
    c.season++;
    c.round = 1;
    c.results = [];
    c.seasonRank = c.rank;
  } else {
    c.round = round + 1;
  }
  return { coins, rankBefore, rankAfter: c.rank, round, season, seasonDone, results };
}

// ---------- drills ----------
export interface DrillResult { coins: number; best: number; newBest: boolean }

export function finishTargetRun(s: SaveData, score: number): DrillResult {
  const newBest = score > s.best.target;
  if (newBest) s.best.target = score;
  return { coins: targetCoins(score), best: s.best.target, newBest };
}

export function finishBugRun(s: SaveData, bugs: number): DrillResult {
  const newBest = bugs > s.best.bugs;
  if (newBest) s.best.bugs = bugs;
  s.bugsTotal += bugs;
  return { coins: bugCoins(bugs), best: s.best.bugs, newBest };
}

// ---------- awards ----------
/** Worlds cleared = world finals won. */
export const worldsCleared = (s: SaveData) => WORLDS.filter((w) => s.cleared.includes(w.id * LEVELS_PER_WORLD)).length;

export function awardStat(s: SaveData, stat: AwardStat): number {
  switch (stat) {
    case 'worlds': return worldsCleared(s);
    case 'careerWins': return s.career.wins;
    case 'bats': return s.bats.length;
    case 'bugsTotal': return s.bugsTotal;
    case 'targetBest': return s.best.target;
  }
}

/** Marks newly earned awards in the save and returns them. The caller pays COINS.award for each. */
export function checkAwards(s: SaveData): AwardDef[] {
  const earned = AWARDS.filter((a) => !s.awards.includes(a.id) && awardStat(s, a.stat) >= a.goal);
  for (const a of earned) s.awards.push(a.id);
  return earned;
}
