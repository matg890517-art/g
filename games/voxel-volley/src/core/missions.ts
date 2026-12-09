/**
 * The 25 missions in 7 worlds (five per world from mission 11), bosses at 5, 10, 15, 20 and 25.
 * Our own layouts and numbers. Cover and props are placed relative to the enemy: x across the road,
 * dz = distance in front of the enemy (towards the player); a wall with dz close to `distance`
 * stands in front of the player instead.
 * Add missions by appending to MISSIONS; nothing else needs to change.
 */
import type { WallSpec, WallTier } from "./terrain";

export type ThemeId = "meadow" | "canyon" | "snow" | "ember" | "autumn" | "marsh" | "crystal";

export interface EnemySpec {
  name: string;
  hp: number;
  /** 0..1: how fast its aim error shrinks. */
  difficulty: number;
  /** Chance the enemy drives a little before it fires (0 = never). */
  moveChance: number;
  /** A practice target that never fires. */
  dummy?: boolean;
  /** Size factor (bosses are bigger). */
  size?: number;
  boss?: boolean;
}

export interface PropSpec {
  kind: "crate" | "barrel";
  x: number;
  dz: number;
}

export interface MissionSpec {
  n: number;
  name: string;
  theme: ThemeId;
  distance: number;
  playerRise: number;
  enemyRise: number;
  mounds: { at: number; h: number; len: number }[];
  /** Walls: x, dz from the enemy, width, depth, height. */
  cover: { x: number; dz: number; w: number; d: number; h: number }[];
  props: PropSpec[];
  wind: boolean;
  /** First enemy. With a boss, this is the guard. */
  enemy: EnemySpec;
  boss?: EnemySpec;
}

export const MISSIONS: MissionSpec[] = [
  {
    n: 1,
    name: "Practice Range",
    theme: "meadow",
    distance: 50,
    playerRise: 0,
    enemyRise: 0,
    mounds: [],
    cover: [],
    props: [],
    wind: false,
    enemy: { name: "Practice target", hp: 36, difficulty: 0, moveChance: 0, dummy: true },
  },
  {
    n: 2,
    name: "Green Valley",
    theme: "meadow",
    distance: 52,
    playerRise: 0,
    enemyRise: 0,
    mounds: [{ at: 0.5, h: 1, len: 8 }],
    cover: [],
    props: [],
    wind: false,
    enemy: { name: "Bot · Scout", hp: 45, difficulty: 0.12, moveChance: 0 },
  },
  {
    n: 3,
    name: "Hedge Line",
    theme: "meadow",
    distance: 54,
    playerRise: 0,
    enemyRise: 1,
    mounds: [{ at: 0.35, h: 1, len: 6 }],
    cover: [{ x: 0, dz: 6, w: 7, d: 1, h: 2.5 }],
    props: [],
    wind: false,
    enemy: { name: "Bot · Ranger", hp: 55, difficulty: 0.16, moveChance: 0.3 },
  },
  {
    n: 4,
    name: "Red Gulch",
    theme: "canyon",
    distance: 56,
    playerRise: 1,
    enemyRise: 2,
    mounds: [{ at: 0.55, h: 2, len: 7 }],
    cover: [{ x: -1, dz: 6.5, w: 6, d: 1, h: 2.5 }],
    props: [{ kind: "crate", x: 3, dz: 3 }],
    wind: false,
    enemy: { name: "Bot · Ranger", hp: 60, difficulty: 0.2, moveChance: 0.35 },
  },
  {
    n: 5,
    name: "Canyon Gate",
    theme: "canyon",
    distance: 56,
    playerRise: 0,
    enemyRise: 1,
    mounds: [{ at: 0.45, h: 2, len: 6 }],
    cover: [
      { x: -3.5, dz: 7, w: 5, d: 1, h: 2.5 },
      { x: 3.5, dz: 7, w: 5, d: 1, h: 2.5 },
    ],
    props: [],
    wind: false,
    enemy: { name: "Gate guard", hp: 32, difficulty: 0.1, moveChance: 0 },
    boss: { name: "Boss · Rampart Warden", hp: 120, difficulty: 0.36, moveChance: 0.4, size: 1.25, boss: true },
  },
  {
    n: 6,
    name: "Snow Drift",
    theme: "snow",
    distance: 56,
    playerRise: 0,
    enemyRise: 0,
    mounds: [{ at: 0.4, h: 1, len: 6 }, { at: 0.7, h: 1, len: 5 }],
    cover: [{ x: 0, dz: 6, w: 6, d: 1, h: 2.5 }],
    props: [{ kind: "crate", x: -3, dz: 2.5 }],
    wind: true,
    enemy: { name: "Bot · Frost", hp: 65, difficulty: 0.28, moveChance: 0.4 },
  },
  {
    n: 7,
    name: "Frozen Lanes",
    theme: "snow",
    distance: 58,
    playerRise: 1,
    enemyRise: 0,
    mounds: [{ at: 0.5, h: 2, len: 6 }],
    cover: [
      { x: -2.5, dz: 7.5, w: 4.5, d: 1, h: 2.5 },
      { x: 2.5, dz: 4.5, w: 4.5, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "crate", x: 3, dz: 4.5 },
      { kind: "crate", x: -3, dz: 5.5 },
    ],
    wind: true,
    enemy: { name: "Bot · Frost", hp: 70, difficulty: 0.32, moveChance: 0.45 },
  },
  {
    n: 8,
    name: "Ice Shelf",
    theme: "snow",
    distance: 60,
    playerRise: 0,
    enemyRise: 3,
    mounds: [{ at: 0.3, h: 1, len: 5 }],
    cover: [{ x: 0, dz: 6, w: 6, d: 1, h: 2.5 }],
    props: [{ kind: "barrel", x: -2.5, dz: 3 }],
    wind: true,
    enemy: { name: "Bot · Lancer", hp: 75, difficulty: 0.36, moveChance: 0.45 },
  },
  {
    n: 9,
    name: "Ember Ridge",
    theme: "ember",
    distance: 58,
    playerRise: 2,
    enemyRise: 1,
    mounds: [{ at: 0.5, h: 3, len: 6 }],
    cover: [
      { x: -2, dz: 7, w: 5, d: 1, h: 2.5 },
      { x: 3, dz: 5, w: 4, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "crate", x: -3.5, dz: 2.5 },
      { kind: "barrel", x: 3.5, dz: 2.5 },
    ],
    wind: true,
    enemy: { name: "Bot · Lancer", hp: 80, difficulty: 0.4, moveChance: 0.5 },
  },
  {
    n: 10,
    name: "Magma Keep",
    theme: "ember",
    distance: 60,
    playerRise: 1,
    enemyRise: 2,
    mounds: [{ at: 0.45, h: 2, len: 7 }],
    cover: [{ x: 0, dz: 7.5, w: 7, d: 1, h: 2.5 }],
    props: [
      { kind: "barrel", x: -3.5, dz: 3 },
      { kind: "barrel", x: 3.5, dz: 3 },
      { kind: "crate", x: 0, dz: 4.5 },
    ],
    wind: true,
    enemy: { name: "Keep guard", hp: 36, difficulty: 0.12, moveChance: 0 },
    boss: { name: "Boss · Magma Marshal", hp: 128, difficulty: 0.44, moveChance: 0.5, size: 1.3, boss: true },
  },

  // ---- Autumn Woods (11–15) ----
  {
    n: 11,
    name: "Amber Grove",
    theme: "autumn",
    distance: 56,
    playerRise: 0,
    enemyRise: 1,
    mounds: [{ at: 0.4, h: 1, len: 6 }, { at: 0.65, h: 2, len: 5 }],
    cover: [{ x: 0, dz: 6.5, w: 6, d: 1, h: 2.5 }],
    props: [
      { kind: "crate", x: 3.5, dz: 2.5 },
      { kind: "crate", x: -3.5, dz: 4 },
    ],
    wind: true,
    enemy: { name: "Bot · Hunter", hp: 82, difficulty: 0.42, moveChance: 0.5 },
  },
  {
    n: 12,
    name: "Leaf Ledge",
    theme: "autumn",
    distance: 58,
    playerRise: 0,
    enemyRise: 4,
    mounds: [{ at: 0.5, h: 1, len: 6 }],
    cover: [{ x: -2, dz: 5, w: 4, d: 1, h: 2.5 }],
    props: [{ kind: "barrel", x: 2.5, dz: 1.5 }],
    wind: true,
    enemy: { name: "Bot · Hunter", hp: 85, difficulty: 0.43, moveChance: 0.5 },
  },
  {
    n: 13,
    name: "Twin Barrels",
    theme: "autumn",
    distance: 58,
    playerRise: 1,
    enemyRise: 1,
    mounds: [{ at: 0.45, h: 2, len: 6 }],
    cover: [
      { x: -3.5, dz: 7, w: 4.5, d: 1, h: 2.5 },
      { x: 3.5, dz: 7, w: 4.5, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "barrel", x: -2, dz: 2.5 },
      { kind: "barrel", x: 2, dz: 2.5 },
    ],
    wind: true,
    enemy: { name: "Bot · Woodsman", hp: 88, difficulty: 0.44, moveChance: 0.55 },
  },
  {
    n: 14,
    name: "Hollow Fort",
    theme: "autumn",
    distance: 60,
    playerRise: 0,
    enemyRise: 2,
    mounds: [{ at: 0.3, h: 1, len: 5 }, { at: 0.55, h: 2, len: 6 }],
    cover: [
      { x: 0, dz: 8, w: 7, d: 1, h: 2.5 },
      { x: 0, dz: 4.5, w: 5, d: 1, h: 2.5 },
    ],
    props: [{ kind: "crate", x: -3.5, dz: 3 }],
    wind: true,
    enemy: { name: "Bot · Woodsman", hp: 90, difficulty: 0.45, moveChance: 0.55 },
  },
  {
    n: 15,
    name: "Timber Fort",
    theme: "autumn",
    distance: 60,
    playerRise: 1,
    enemyRise: 2,
    mounds: [{ at: 0.5, h: 2, len: 7 }],
    cover: [
      { x: -3, dz: 7.5, w: 5, d: 1, h: 2.5 },
      { x: 3, dz: 7.5, w: 5, d: 1, h: 2.5 },
      { x: 0, dz: 4, w: 4, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "crate", x: -4, dz: 2.5 },
      { kind: "crate", x: 4, dz: 2.5 },
    ],
    wind: true,
    enemy: { name: "Fort guard", hp: 40, difficulty: 0.14, moveChance: 0 },
    boss: { name: "Boss · Timber Tyrant", hp: 150, difficulty: 0.46, moveChance: 0.5, size: 1.3, boss: true },
  },

  // ---- Misty Marsh (16–20) ----
  {
    n: 16,
    name: "Bog Road",
    theme: "marsh",
    distance: 56,
    playerRise: 0,
    enemyRise: 0,
    mounds: [{ at: 0.35, h: 1, len: 5 }, { at: 0.6, h: 1, len: 5 }, { at: 0.8, h: 1, len: 4 }],
    cover: [{ x: 1, dz: 6, w: 6, d: 1, h: 2.5 }],
    props: [{ kind: "barrel", x: -3, dz: 3 }],
    wind: true,
    enemy: { name: "Bot · Wader", hp: 90, difficulty: 0.46, moveChance: 0.55 },
  },
  {
    n: 17,
    name: "Reed Maze",
    theme: "marsh",
    distance: 58,
    playerRise: 0,
    enemyRise: 1,
    mounds: [{ at: 0.5, h: 2, len: 6 }],
    cover: [
      { x: -3, dz: 8, w: 4, d: 1, h: 2.5 },
      { x: 2.5, dz: 6, w: 4, d: 1, h: 2.5 },
      { x: -1, dz: 3.5, w: 3, d: 1, h: 2.5 },
    ],
    props: [{ kind: "crate", x: 3.5, dz: 3 }],
    wind: true,
    enemy: { name: "Bot · Wader", hp: 92, difficulty: 0.47, moveChance: 0.55 },
  },
  {
    n: 18,
    name: "Sunken Lanes",
    theme: "marsh",
    distance: 58,
    playerRise: 2,
    enemyRise: 0,
    mounds: [{ at: 0.4, h: 3, len: 5 }],
    cover: [
      { x: 0, dz: 6, w: 6, d: 1, h: 2.5 },
      { x: 0, dz: 51, w: 5, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "crate", x: -3, dz: 2.5 },
      { kind: "crate", x: 3, dz: 2.5 },
    ],
    wind: true,
    enemy: { name: "Bot · Mudder", hp: 95, difficulty: 0.48, moveChance: 0.6 },
  },
  {
    n: 19,
    name: "Firefly Hollow",
    theme: "marsh",
    distance: 60,
    playerRise: 1,
    enemyRise: 3,
    mounds: [{ at: 0.45, h: 2, len: 6 }, { at: 0.7, h: 1, len: 5 }],
    cover: [{ x: -2, dz: 6.5, w: 5, d: 1, h: 2.5 }],
    props: [
      { kind: "crate", x: 3, dz: 3 },
      { kind: "crate", x: 3.5, dz: 6.5 },
      { kind: "barrel", x: -3.5, dz: 2.5 },
    ],
    wind: true,
    enemy: { name: "Bot · Mudder", hp: 98, difficulty: 0.49, moveChance: 0.6 },
  },
  {
    n: 20,
    name: "Marsh Bastion",
    theme: "marsh",
    distance: 60,
    playerRise: 0,
    enemyRise: 2,
    mounds: [{ at: 0.4, h: 2, len: 6 }, { at: 0.65, h: 2, len: 5 }],
    cover: [
      { x: 0, dz: 8, w: 8, d: 1, h: 2.5 },
      { x: -3, dz: 4.5, w: 3, d: 1, h: 2.5 },
      { x: 3, dz: 4.5, w: 3, d: 1, h: 2.5 },
      { x: 0, dz: 53, w: 4, d: 1, h: 2.5 },
    ],
    props: [{ kind: "barrel", x: 0, dz: 2.5 }],
    wind: true,
    enemy: { name: "Bastion guard", hp: 42, difficulty: 0.16, moveChance: 0 },
    boss: { name: "Boss · Bog Juggernaut", hp: 138, difficulty: 0.48, moveChance: 0.55, size: 1.3, boss: true },
  },

  // ---- Crystal Peaks (21–25) ----
  {
    n: 21,
    name: "Glass Steps",
    theme: "crystal",
    distance: 58,
    playerRise: 1,
    enemyRise: 3,
    mounds: [{ at: 0.3, h: 1, len: 5 }, { at: 0.5, h: 2, len: 5 }, { at: 0.7, h: 3, len: 5 }],
    cover: [{ x: 0, dz: 6, w: 5, d: 1, h: 2.5 }],
    props: [{ kind: "crate", x: -3, dz: 2.5 }],
    wind: true,
    enemy: { name: "Bot · Prism", hp: 98, difficulty: 0.49, moveChance: 0.6 },
  },
  {
    n: 22,
    name: "Prism Pass",
    theme: "crystal",
    distance: 60,
    playerRise: 0,
    enemyRise: 2,
    mounds: [{ at: 0.5, h: 3, len: 7 }],
    cover: [
      { x: -3.5, dz: 7, w: 4, d: 1, h: 2.5 },
      { x: 3.5, dz: 7, w: 4, d: 1, h: 2.5 },
      { x: 0, dz: 5, w: 3, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "barrel", x: -3, dz: 3 },
      { kind: "barrel", x: 3, dz: 3 },
    ],
    wind: true,
    enemy: { name: "Bot · Prism", hp: 100, difficulty: 0.5, moveChance: 0.6 },
  },
  {
    n: 23,
    name: "Shard Field",
    theme: "crystal",
    distance: 60,
    playerRise: 2,
    enemyRise: 2,
    mounds: [{ at: 0.35, h: 2, len: 5 }, { at: 0.6, h: 2, len: 5 }],
    cover: [
      { x: -2.5, dz: 8, w: 4, d: 1, h: 2.5 },
      { x: 2.5, dz: 5.5, w: 4, d: 1, h: 2.5 },
      { x: -1, dz: 53, w: 4, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "crate", x: -3.5, dz: 3 },
      { kind: "crate", x: 0, dz: 3 },
      { kind: "crate", x: 3.5, dz: 3 },
    ],
    wind: true,
    enemy: { name: "Bot · Shardback", hp: 102, difficulty: 0.5, moveChance: 0.65 },
  },
  {
    n: 24,
    name: "Echo Rampart",
    theme: "crystal",
    distance: 62,
    playerRise: 1,
    enemyRise: 3,
    mounds: [{ at: 0.45, h: 2, len: 7 }],
    cover: [
      { x: 0, dz: 8.5, w: 8, d: 1, h: 2.5 },
      { x: 0, dz: 5, w: 6, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "barrel", x: -3.5, dz: 2.5 },
      { kind: "crate", x: 3.5, dz: 2.5 },
    ],
    wind: true,
    enemy: { name: "Bot · Shardback", hp: 105, difficulty: 0.51, moveChance: 0.65 },
  },
  {
    n: 25,
    name: "Crystal Citadel",
    theme: "crystal",
    distance: 62,
    playerRise: 1,
    enemyRise: 3,
    mounds: [{ at: 0.4, h: 2, len: 6 }, { at: 0.7, h: 2, len: 5 }],
    cover: [
      { x: -3, dz: 8, w: 5, d: 1, h: 2.5 },
      { x: 3, dz: 8, w: 5, d: 1, h: 2.5 },
      { x: 0, dz: 5, w: 5, d: 1, h: 2.5 },
      { x: 0, dz: 55, w: 5, d: 1, h: 2.5 },
    ],
    props: [
      { kind: "barrel", x: -4, dz: 2.5 },
      { kind: "barrel", x: 4, dz: 2.5 },
      { kind: "crate", x: 0, dz: 6.5 },
    ],
    wind: true,
    enemy: { name: "Citadel guard", hp: 45, difficulty: 0.18, moveChance: 0 },
    boss: { name: "Boss · Prism Overlord", hp: 175, difficulty: 0.5, moveChance: 0.6, size: 1.35, boss: true },
  },
];

/** World names, in mission order (five missions per world from mission 11). */
export const WORLDS: Record<ThemeId, string> = {
  meadow: "Meadow",
  canyon: "Canyon",
  snow: "Snowfield",
  ember: "Ember",
  autumn: "Autumn Woods",
  marsh: "Misty Marsh",
  crystal: "Crystal Peaks",
};

export const MISSION_COUNT = MISSIONS.length;

/** Walls get sturdier as the missions go on: brick (2 hits) to 5, stone (3) to 15, reinforced (4) after. */
export function wallTierFor(n: number): WallTier {
  return n <= 5 ? 1 : n <= 15 ? 2 : 3;
}

export function wallsFor(m: MissionSpec): WallSpec[] {
  return m.cover.map((c) => ({ x: c.x, z: m.distance - c.dz, w: c.w, d: c.d, h: c.h }));
}
