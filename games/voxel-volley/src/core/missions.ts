/**
 * The 10 week-1 missions (v1.0). Our own layouts and numbers. Cover and props are placed relative to
 * the enemy: x across the road, dz = distance in front of the enemy (towards the player).
 * Add missions by appending to MISSIONS; nothing else needs to change.
 */
import type { WallSpec } from "./terrain";

export type ThemeId = "meadow" | "canyon" | "snow" | "ember";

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
    tip: "Final boss. Save your Rocket for when its wall is gone.",
  },
];

export const MISSION_COUNT = MISSIONS.length;

export function wallsFor(m: MissionSpec): WallSpec[] {
  return m.cover.map((c) => ({ x: c.x, z: m.distance - c.dz, w: c.w, d: c.d, h: c.h }));
}
