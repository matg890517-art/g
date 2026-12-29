/**
 * Duel arenas: one tank against one tank on a road that is the same from both ends (equal height, the walls and
 * barrels mirrored), with equal health and no upgrades, so only the aim counts.
 */
import type { MissionSpec, ThemeId } from "./missions";

/** Seconds to aim and fire. When they run out the shot goes off as it is aimed. */
export const TURN_TIME = 20;
export const DUEL_HP = 100;

export interface Arena {
  id: string;
  name: string;
  theme: ThemeId;
  distance: number;
  rise: number;
  mounds: { at: number; h: number; len: number }[];
  /** Walls and barrels of one half (dz from the tank at that end); the other half mirrors them. */
  cover: { x: number; dz: number; w: number; d: number; h: number }[];
  props: { kind: "crate" | "barrel"; x: number; dz: number }[];
}

export const ARENAS: Arena[] = [
  {
    id: "canyon",
    name: "Canyon Bridge",
    theme: "canyon",
    distance: 56,
    rise: 1,
    mounds: [],
    cover: [{ x: 0, dz: 11, w: 5, d: 1.5, h: 2 }],
    props: [{ kind: "barrel", x: 4, dz: 7 }, { kind: "crate", x: -4.5, dz: 9 }],
  },
  {
    id: "meadow",
    name: "Green Hills",
    theme: "meadow",
    distance: 54,
    rise: 0,
    mounds: [{ at: 0.5, h: 3, len: 12 }],
    cover: [],
    props: [{ kind: "crate", x: 4, dz: 8 }, { kind: "crate", x: -4, dz: 8 }],
  },
  {
    id: "snow",
    name: "Frozen Fort",
    theme: "snow",
    distance: 60,
    rise: 1,
    mounds: [{ at: 0.5, h: 1, len: 8 }],
    cover: [{ x: -4, dz: 10, w: 4, d: 1.5, h: 3 }, { x: 4, dz: 10, w: 4, d: 1.5, h: 3 }],
    props: [{ kind: "barrel", x: 0, dz: 8 }],
  },
];

/** The arena as a battle map; `skill` is the computer rival's (0..1). */
export function duelMission(a: Arena, rival: string, skill = 0.45): MissionSpec {
  const both = <T extends { x: number; dz: number }>(list: T[]): T[] => [...list, ...list.map((o) => ({ ...o, x: -o.x || 0, dz: a.distance - o.dz }))];
  return {
    n: 1,
    name: a.name,
    theme: a.theme,
    distance: a.distance,
    playerRise: a.rise,
    enemyRise: a.rise,
    mounds: a.mounds,
    cover: both(a.cover),
    props: both(a.props),
    wind: true,
    enemy: { name: rival, hp: DUEL_HP, difficulty: skill, moveChance: 0.4 },
  };
}
