/**
 * Journey levels: 30 in 3 worlds of 10 (Green Ridge, Dust Flats, Frost Peaks), a boss every 5th level.
 *
 * Ground: either explicit control points [x, height] (metres, height up from the base line)
 * or a hills recipe (seed + roughness), which generateHills() turns into points.
 * Enemies wait at their x until the player comes within WAKE_DIST, then fight.
 */
import type { EnemyKind } from "./tanks";
import { generateHills } from "../shared/physics/terrain";

export interface LevelEnemy {
  kind: EnemyKind;
  x: number;
  /** HP and damage multipliers on top of the level's. */
  hp?: number;
  dmg?: number;
}

export type Theme = "green" | "desert" | "snow";

export interface WorldDef {
  n: number;
  name: string;
  theme: Theme;
}

export const WORLDS: WorldDef[] = [
  { n: 1, name: "Green Ridge", theme: "green" },
  { n: 2, name: "Dust Flats", theme: "desert" },
  { n: 3, name: "Frost Peaks", theme: "snow" },
];

export interface LevelDef {
  n: number;
  world: number;
  name: string;
  night?: boolean;
  /** Level length (m): the right wall. */
  length: number;
  ground: [number, number][] | { seed: number; amp: number; step?: number };
  enemies: LevelEnemy[];
  /** HP / damage multiplier for every enemy in the level. */
  hpMul: number;
  dmgMul: number;
  boss?: boolean;
  /** Land mines (x in metres) sitting on the ground. Any tank that rolls onto one sets it off. */
  mines?: number[];
}

export const WAKE_DIST = 24;

const L = (
  n: number,
  name: string,
  length: number,
  ground: LevelDef["ground"],
  /** [kind, x] or [kind, x, HP multiplier]. */
  enemies: [EnemyKind, number, number?][],
  extra: Partial<LevelDef> = {},
): LevelDef => ({
  n,
  world: Math.ceil(n / 10),
  name,
  length,
  ground,
  enemies: enemies.map(([kind, x, hp]) => (hp ? { kind, x, hp } : { kind, x })),
  hpMul: hpMulFor(n),
  dmgMul: dmgMulFor(n),
  ...extra,
});

/**
 * Enemy health and damage multipliers. World 1 climbs 5% / 4% a level; later worlds climb slower,
 * since the player's tank does not grow between levels (only during a run, from the cards).
 */
export function hpMulFor(n: number): number {
  if (n <= 10) return 1 + 0.05 * (n - 1);
  if (n <= 20) return 1.45 + 0.03 * (n - 10);
  return 1.65 + 0.02 * (n - 20);
}
export function dmgMulFor(n: number): number {
  if (n <= 10) return 1 + 0.04 * (n - 1);
  if (n <= 20) return 1.36 + 0.015 * (n - 10);
  return 1.48 + 0.015 * (n - 20);
}

export const LEVELS: LevelDef[] = [
  L(1, "First Roll", 150, { seed: 11, amp: 1.6 }, [["scout", 34], ["scout", 58], ["scout", 80], ["scout", 104], ["scout", 128]], { mines: [70] }),
  L(2, "Bumpy Lane", 165, { seed: 23, amp: 2.0 }, [["scout", 36], ["dasher", 55], ["scout", 78], ["dasher", 100], ["scout", 122]], { mines: [66, 132] }),
  L(3, "Brute Hill", 175, { seed: 37, amp: 2.4 }, [["scout", 34], ["dasher", 56], ["scout", 76], ["brute", 100], ["dasher", 124]], { mines: [46, 88, 142] }),
  L(4, "Dusk Patrol", 185, { seed: 41, amp: 2.6 }, [["dasher", 34], ["scout", 52], ["brute", 74], ["dasher", 96], ["scout", 116], ["brute", 140]], { night: true, mines: [62, 108, 156] }),
  L(5, "Old Tusk", 110, { seed: 5, amp: 1.2, step: 12 }, [["boss_tusk", 70]], { boss: true }),
  L(6, "Shell Rain", 190, { seed: 61, amp: 2.8 }, [["scout", 34], ["lobber", 62], ["dasher", 80], ["scout", 100], ["lobber", 128], ["dasher", 146], ["brute", 168]], { mines: [48, 90, 152] }),
  L(7, "Twin Ridges", 200, { seed: 73, amp: 3.0 }, [["dasher", 34], ["brute", 56], ["lobber", 80], ["scout", 98], ["dasher", 118], ["lobber", 142], ["brute", 164]], { mines: [44, 70, 130, 176] }),
  L(8, "Night Crossing", 205, { seed: 89, amp: 3.1 }, [["scout", 32], ["dasher", 46], ["lobber", 72], ["brute", 92], ["dasher", 112], ["scout", 130], ["lobber", 152], ["brute", 172]], { night: true, mines: [60, 102, 160] }),
  L(9, "Steel Gauntlet", 215, { seed: 97, amp: 3.3 }, [["brute", 36], ["dasher", 52], ["lobber", 74], ["brute", 112], ["dasher", 128], ["lobber", 150], ["scout", 168], ["brute", 186]], { mines: [46, 84, 120, 178] }),
  L(10, "Magma King", 120, { seed: 7, amp: 1.4, step: 12 }, [["boss_magma", 78]], { boss: true, night: true }),
  // World 2 — Dust Flats (desert): long sight lines, more Lobbers
  L(11, "Dune Gate", 190, { seed: 101, amp: 2.4 }, [["scout", 34], ["lobber", 58], ["dasher", 78], ["scout", 100], ["lobber", 126], ["brute", 150]], { mines: [50, 92, 140] }),
  L(12, "Sandblast", 200, { seed: 113, amp: 2.6 }, [["dasher", 32], ["dasher", 46], ["scout", 70], ["lobber", 94], ["brute", 118], ["dasher", 140], ["scout", 162]], { mines: [60, 104, 150, 176] }),
  L(13, "Mirage Run", 205, { seed: 127, amp: 2.2 }, [["scout", 36], ["lobber", 56], ["lobber", 80], ["brute", 104], ["dasher", 124], ["scout", 146], ["brute", 170]], { mines: [48, 90, 136] }),
  L(14, "Desert Night", 210, { seed: 131, amp: 2.8 }, [["dasher", 34], ["brute", 56], ["lobber", 78], ["scout", 98], ["dasher", 118], ["lobber", 142], ["brute", 166]], { night: true, mines: [64, 110, 156, 184] }),
  L(15, "Tusk Returns", 115, { seed: 17, amp: 1.4, step: 12 }, [["boss_tusk", 72]], { boss: true }),
  L(16, "Canyon Crawl", 215, { seed: 149, amp: 3.0 }, [["scout", 36], ["brute", 54], ["lobber", 76], ["dasher", 96], ["brute", 120], ["lobber", 146], ["dasher", 166], ["scout", 186]], { mines: [46, 86, 132, 176] }),
  L(17, "Scorpion Ridge", 220, { seed: 157, amp: 3.1 }, [["dasher", 32], ["dasher", 44], ["brute", 66], ["lobber", 90], ["scout", 110], ["brute", 134], ["lobber", 160], ["dasher", 182]], { mines: [58, 100, 148, 196] }),
  L(18, "Starlit Sands", 220, { seed: 163, amp: 2.9 }, [["scout", 34], ["lobber", 52], ["brute", 74], ["dasher", 96], ["lobber", 120], ["brute", 142], ["scout", 164], ["dasher", 186]], { night: true, mines: [44, 88, 130, 174] }),
  L(19, "Oasis Siege", 230, { seed: 173, amp: 3.2 }, [["brute", 36], ["lobber", 58], ["dasher", 76], ["brute", 100], ["lobber", 126], ["dasher", 146], ["scout", 168], ["brute", 196]], { mines: [52, 92, 138, 182, 208] }),
  L(20, "Iron Warden", 125, { seed: 19, amp: 1.5, step: 12 }, [["boss_warden", 80]], { boss: true }),
  // World 3 — Frost Peaks (snow): steeper hills, more Brutes
  L(21, "Frostbite Pass", 200, { seed: 211, amp: 3.2 }, [["scout", 34], ["dasher", 52], ["brute", 76], ["lobber", 100], ["scout", 122], ["brute", 148]], { mines: [64, 110, 160] }),
  L(22, "Icicle Hills", 210, { seed: 223, amp: 3.4 }, [["dasher", 32], ["lobber", 54], ["scout", 74], ["brute", 98], ["dasher", 120], ["lobber", 144], ["scout", 168]], { mines: [46, 88, 134, 182] }),
  L(23, "Avalanche Road", 215, { seed: 227, amp: 3.6 }, [["brute", 36], ["dasher", 54], ["lobber", 78], ["brute", 102], ["scout", 124], ["dasher", 146], ["lobber", 172]], { mines: [62, 112, 158, 190] }),
  L(24, "Polar Night", 220, { seed: 229, amp: 3.3 }, [["scout", 34], ["brute", 56], ["lobber", 80], ["dasher", 98], ["brute", 122], ["lobber", 148], ["dasher", 170], ["scout", 192]], { night: true, mines: [48, 90, 136, 180] }),
  L(25, "Magma Thaw", 125, { seed: 23, amp: 1.5, step: 12 }, [["boss_magma", 80, 0.85]], { boss: true }),
  L(26, "Glacier Climb", 225, { seed: 239, amp: 3.7 }, [["dasher", 32], ["brute", 52], ["lobber", 76], ["scout", 96], ["brute", 120], ["dasher", 140], ["lobber", 166], ["brute", 190]], { mines: [44, 84, 130, 178, 204] }),
  L(27, "Whiteout", 230, { seed: 241, amp: 3.5 }, [["scout", 40], ["brute", 60], ["dasher", 80], ["lobber", 104], ["dasher", 128], ["scout", 150], ["brute", 172], ["lobber", 198]], { mines: [54, 96, 140, 186] }),
  L(28, "Aurora Watch", 222, { seed: 251, amp: 3.6 }, [["scout", 34], ["dasher", 50], ["brute", 72], ["lobber", 96], ["dasher", 118], ["scout", 140], ["brute", 170]], { night: true, mines: [60, 106, 150, 200] }),
  L(29, "Summit Fortress", 240, { seed: 257, amp: 3.8 }, [["brute", 36], ["lobber", 58], ["dasher", 78], ["brute", 102], ["lobber", 128], ["dasher", 150], ["brute", 176], ["lobber", 204]], { mines: [50, 90, 136, 186, 222] }),
  L(30, "Warden's Last Stand", 130, { seed: 29, amp: 1.6, step: 12 }, [["boss_warden", 84]], { boss: true, night: true }),
];

/** Control points for a level's ground. */
export function groundPoints(level: LevelDef): [number, number][] {
  if (Array.isArray(level.ground)) return level.ground;
  return generateHills(level.ground.seed, level.length, { amp: level.ground.amp, step: level.ground.step ?? 9, base: 4 });
}

export const LEVEL_COUNT = LEVELS.length;
export const isBossLevel = (n: number): boolean => !!LEVELS[n - 1]?.boss;
export const worldOf = (n: number): WorldDef => WORLDS[Math.max(0, Math.min(WORLDS.length - 1, Math.ceil(n / 10) - 1))];
/** True for the last level of a world (10, 20, 30). */
export const isWorldEnd = (n: number): boolean => n % 10 === 0;
