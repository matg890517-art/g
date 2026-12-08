/**
 * Journey levels. v1.0: 10 levels in world 1 (Green Ridge), bosses on 5 and 10.
 * v1.1 adds worlds 2–3 (levels 11–30) as more rows here; nothing else changes.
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
  enemies: [EnemyKind, number][],
  extra: Partial<LevelDef> = {},
): LevelDef => ({
  n,
  world: 1,
  name,
  length,
  ground,
  enemies: enemies.map(([kind, x]) => ({ kind, x })),
  hpMul: 1 + 0.05 * (n - 1),
  dmgMul: 1 + 0.04 * (n - 1),
  ...extra,
});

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
];

/** Control points for a level's ground. */
export function groundPoints(level: LevelDef): [number, number][] {
  if (Array.isArray(level.ground)) return level.ground;
  return generateHills(level.ground.seed, level.length, { amp: level.ground.amp, step: level.ground.step ?? 9, base: 4 });
}

export const LEVEL_COUNT = LEVELS.length;
export const isBossLevel = (n: number): boolean => !!LEVELS[n - 1]?.boss;
