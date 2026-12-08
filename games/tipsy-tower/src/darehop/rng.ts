/*
 * rng.ts — seeded random numbers (mulberry32). Use one Rng for anything that changes the game,
 * so ?seed=N repeats the same game and npm test can play fixed seeds.
 */
export class Rng {
  private s: number;
  constructor(readonly seed: number = (Math.random() * 2 ** 32) >>> 0) { this.s = seed >>> 0; }
  /** 0 ≤ x < 1 */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Whole number min ≤ x ≤ max */
  int(min: number, max: number) { return min + Math.floor(this.next() * (max - min + 1)); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  chance(p: number) { return this.next() < p; }
}
