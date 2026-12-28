/**
 * Duel arenas (online and practice): short, mirror-image hills, no enemy tanks, no mines.
 * The left team starts at the left end facing right, the right team at the right end facing left.
 */
import type { LevelDef } from "./levels";

const A = (n: number, world: number, name: string, half: [number, number][], extra: Partial<LevelDef> = {}): LevelDef => {
  // `half` runs from the left wall to the middle; the right half mirrors it.
  const mid = half[half.length - 1][0];
  const ground: [number, number][] = [...half, ...half.slice(0, -1).reverse().map(([x, h]) => [mid * 2 - x, h] as [number, number])];
  return { n, world, name, length: mid * 2, ground, enemies: [], hpMul: 1, dmgMul: 1, ...extra };
};

export const ARENAS: LevelDef[] = [
  A(101, 1, "Twin Hills", [[0, 4], [8, 4], [15, 6.2], [22, 4.6], [27, 3.6]]),
  A(102, 2, "Dust Bowl", [[0, 5.5], [7, 5.5], [14, 4.2], [20, 5.6], [26, 3.2], [30, 3.0]]),
  A(103, 3, "Frost Saddle", [[0, 3.6], [8, 3.8], [16, 5.2], [22, 6.8], [28, 6.2]], { night: true }),
];

export const arenaOf = (n: number): LevelDef => ARENAS.find((a) => a.n === n) ?? ARENAS[0];
