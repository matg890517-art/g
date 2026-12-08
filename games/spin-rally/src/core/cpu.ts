import { RUBBER_CAP, RUBBER_STEP } from './constants';
import { Rng } from './rng';

export interface CpuProfile { skill: number; power: number; spin: number }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Arcade level L (1-based). Our own curve: the CPU starts gentle and climbs fast through worlds 1–3
 * (skill about 0.6 by level 15), then slowly to about 0.71 by level 50 while the star target stays at 5.
 */
export function arcadeCpu(level: number, rng: Rng): CpuProfile {
  const late = Math.max(0, level - 15);
  return {
    skill: clamp01(rng.range(0, 0.1) + Math.min(0.05 + level * 0.037, 0.605) + late * 0.003),
    power: clamp01(rng.range(0, 0.1) + Math.min(level * 0.042, 0.63) + late * 0.003),
    spin: clamp01(rng.range(0, 0.1) + Math.min(level * 0.03, 0.45) + late * 0.005),
  };
}

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

export function classicCpu(d: Difficulty): CpuProfile {
  if (d === 'easy') return { skill: 0.15, power: 0.15, spin: 0.05 };
  if (d === 'normal') return { skill: 0.45, power: 0.45, spin: 0.3 };
  return { skill: 0.72, power: 0.7, spin: 0.5 };
}

/** Rubber band: +step after a point you win, -step after one you lose, capped. */
export function rubberBand(adj: number, youWon: boolean): number {
  const n = adj + (youWon ? RUBBER_STEP : -RUBBER_STEP);
  return Math.max(-RUBBER_CAP, Math.min(RUBBER_CAP, Math.round(n * 1000) / 1000));
}

export function withAdjust(p: CpuProfile, adj: number): CpuProfile {
  return { skill: clamp01(p.skill + adj), power: clamp01(p.power + adj), spin: clamp01(p.spin + adj) };
}
