/** Colours per world theme and per tank skin. All art is built from these in code. */
import type { ThemeId } from "../core/missions";

export interface Theme {
  skyTop: number;
  skyBottom: number;
  fog: number;
  top: number;
  topAlt: number;
  dirt: number;
  rock: number;
  outer: number;
  brick: number;
  brickDark: number;
  trunk: number;
  crown: number;
  crownAlt: number;
  /** Tree shape: round crowns, cone pines, stone pillars or bare stumps. */
  scenery: "trees" | "pillars" | "pines" | "stumps";
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  mountain: number;
}

export const THEMES: Record<ThemeId, Theme> = {
  meadow: {
    skyTop: 0x7cc6f5,
    skyBottom: 0xe3f4ff,
    fog: 0xd4ecf8,
    top: 0xa3f26f,
    topAlt: 0x8fe05a,
    dirt: 0xc8743f,
    rock: 0x8a4f2c,
    outer: 0x86d652,
    brick: 0xb8673f,
    brickDark: 0x92492c,
    trunk: 0x7a4a2a,
    crown: 0x3f9a3a,
    crownAlt: 0x58b247,
    scenery: "trees",
    sun: 0xfff2d6,
    sunIntensity: 2.4,
    hemiSky: 0xcfe9ff,
    hemiGround: 0x5a7d3a,
    mountain: 0x9cc7a6,
  },
  canyon: {
    skyTop: 0x6a5bd6,
    skyBottom: 0xffa35a,
    fog: 0xf0a684,
    top: 0xffd27a,
    topAlt: 0xff9447,
    dirt: 0xd27237,
    rock: 0x9a4a2a,
    outer: 0xe8894a,
    brick: 0xffc582,
    brickDark: 0xcd9865,
    trunk: 0xfa7a4f,
    crown: 0xff9962,
    crownAlt: 0xffa575,
    scenery: "pillars",
    sun: 0xffe0b8,
    sunIntensity: 2.6,
    hemiSky: 0xffd3a8,
    hemiGround: 0x8a4a2e,
    mountain: 0xc8613c,
  },
  snow: {
    skyTop: 0x9fc2f6,
    skyBottom: 0xf0f5ff,
    fog: 0xe2ebf8,
    top: 0xf4f8ff,
    topAlt: 0xe6eef9,
    dirt: 0x9db2c9,
    rock: 0x6c7a8d,
    outer: 0xe9f0fa,
    brick: 0xa9d8f4,
    brickDark: 0x80bce3,
    trunk: 0x5a4636,
    crown: 0x2f6b55,
    crownAlt: 0x3c7d63,
    scenery: "pines",
    sun: 0xffffff,
    sunIntensity: 2.2,
    hemiSky: 0xe8f1ff,
    hemiGround: 0x8fa2ba,
    mountain: 0xc9d8ee,
  },
  ember: {
    skyTop: 0x2c1d40,
    skyBottom: 0xff8a52,
    fog: 0x6b3a4c,
    top: 0x7a625a,
    topAlt: 0x6c564f,
    dirt: 0x4d3c3c,
    rock: 0x2e2627,
    outer: 0x56423f,
    brick: 0x4a4058,
    brickDark: 0x342d40,
    trunk: 0x2a2020,
    crown: 0xff7a2e,
    crownAlt: 0xffa040,
    scenery: "stumps",
    sun: 0xffb27a,
    sunIntensity: 2.0,
    hemiSky: 0xff9a6a,
    hemiGround: 0x2a1c22,
    mountain: 0x5a3446,
  },
};

export interface Skin {
  id: string;
  name: string;
  hull: number;
  turret: number;
  trim: number;
  price: number;
}

/** Player tank skins (bought with Coins in the Hangar). */
export const SKINS: Skin[] = [
  { id: "olive", name: "Olive", hull: 0x6f8a3c, turret: 0x86a34a, trim: 0xe8d36a, price: 0 },
  { id: "sky", name: "Sky", hull: 0x3f86c9, turret: 0x5fa2e0, trim: 0xffffff, price: 250 },
  { id: "sunset", name: "Sunset", hull: 0xe0663a, turret: 0xf28c4f, trim: 0xffe08a, price: 400 },
  { id: "night", name: "Night", hull: 0x2f3247, turret: 0x44485f, trim: 0x7ee0ff, price: 600 },
  { id: "gold", name: "Gold", hull: 0xc9a23a, turret: 0xe2bd4f, trim: 0x7a4f12, price: 900 },
];

export const ENEMY_COLORS = { hull: 0x8c3b3b, turret: 0xa84a4a, trim: 0x2b2b2b };
export const BOSS_COLORS = { hull: 0x3b3540, turret: 0x4d4555, trim: 0xff5a3c };
export const DUMMY_COLORS = { hull: 0xd9c8a0, turret: 0xe8d9b5, trim: 0xd23b3b };
export const TRACK = 0x2a2a2e;
