/**
 * The 25 missions in 7 worlds (five per world from mission 11), bosses at 5, 10, 15, 20 and 25.
 * Our own layouts and numbers. Cover and props are placed relative to the enemy: x across the road,
 * dz = distance in front of the enemy (towards the player); a wall with dz close to `distance`
 * stands in front of the player instead.
 * Add missions by appending to MISSIONS; nothing else needs to change.
 */
import type { WallSpec } from "./terrain";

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
  /** One-line tip shown on the mission card and at the start. */
  tip: string;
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
    tip: "Drag up or down to aim, let go to fire. The dotted line shows the start of your shot.",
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
    tip: "The enemy fires back now. The Rocket hits harder and is ready every 2nd turn.",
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
    tip: "Walls block shots. Blast a hole through, or aim higher.",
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
    tip: "Red crates explode. Hit one next to the enemy for big damage.",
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
    tip: "Boss mission: beat the guard first, then the Warden rolls in.",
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
    tip: "Wind! The arrow at the top shows which way it pushes your shell.",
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
    tip: "Two crates close together blow up one after the other.",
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
    tip: "Fuel barrels have the widest blast of all.",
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
    tip: "The Cluster splits into bomblets at the top of its arc: good for hiding tanks.",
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
    boss: { name: "Boss · Magma Marshal", hp: 140, difficulty: 0.44, moveChance: 0.5, size: 1.3, boss: true },
    tip: "Boss mission: save your Rocket for when its wall is gone.",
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
    tip: "Drive a few steps between shots: a tank that moves is harder to hit.",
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
    tip: "The enemy sits on a high ledge. Blast the ground under it and it sinks.",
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
    tip: "Two fuel barrels by the enemy: one hit sets off both.",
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
    tip: "Two walls in a row. Lob your shell high to drop it behind both.",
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
    tip: "Boss mission: the Tyrant hides behind three walls. Open a gap, then fire your Rocket.",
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
    tip: "Marsh wind changes a lot. Check the arrow before every shot.",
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
    tip: "The walls are staggered. Turn left or right to find a clear line.",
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
    tip: "A wall in front of you catches low enemy shells. Fire over it.",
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
    tip: "Chain the crates: hit the near one and the blast walks to the enemy.",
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
    boss: { name: "Boss · Bog Juggernaut", hp: 160, difficulty: 0.48, moveChance: 0.55, size: 1.3, boss: true },
    tip: "Boss mission: blow the barrel when the Juggernaut rolls in next to it.",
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
    tip: "The steps climb towards the enemy. Aim a little higher than you think.",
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
    tip: "A tall ridge in the middle. The Cluster bursts over it and rains down.",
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
    tip: "Three crates in a row: one good hit sets off all three.",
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
    tip: "Two full walls. Dig through, or use the hint to drop a shell behind them.",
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
    tip: "Final boss. Upgrade Armor and Firepower in the Hangar before you start.",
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

export function wallsFor(m: MissionSpec): WallSpec[] {
  return m.cover.map((c) => ({ x: c.x, z: m.distance - c.dz, w: c.w, d: c.d, h: c.h }));
}
