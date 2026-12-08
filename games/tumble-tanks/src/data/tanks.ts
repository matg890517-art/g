/**
 * Tank bodies and stats — player tanks, enemy types and bosses. Our own numbers (to tune by playtest).
 * Sizes in metres, speeds in m/s, times in seconds.
 */

export interface TankSpec {
  /** Hull width and height (m). */
  w: number;
  h: number;
  /** Wheel radius and wheel x positions from the hull centre (m). */
  wheelR: number;
  wheelX: number[];
  /** Hull density (heavier tanks push lighter ones). */
  density: number;
  /** Top driving speed (m/s) and climbing force. */
  speed: number;
  torque: number;
  hp: number;
  /** Damage per shell. */
  dmg: number;
  /** Seconds between shots. */
  reload: number;
  /** Shell speed (m/s), radius (m), gravity scale (1 = full gravity). */
  shellSpeed: number;
  shellR: number;
  shellGravity: number;
  /** Shells per shot and spread between them (degrees). */
  shots: number;
  spreadDeg: number;
  /** Barrel elevation above the hull line (degrees). */
  elevationDeg: number;
  /** Enemies only: how far the barrel may turn from the hull line to aim (degrees). Player: 0 (slope is the aim). */
  aimConeDeg: number;
  /** Recoil push on the tank when it fires (N·s). */
  recoil: number;
  /** Plain-shape colours. */
  color: number;
  trim: number;
}

export type PlayerTankId = "rookie" | "bastion" | "sapper" | "skyhook";
export type BoosterId = "repair" | "shield" | "mine" | "airstrike";

export interface PlayerTankDef {
  id: PlayerTankId;
  name: string;
  blurb: string;
  /** Coins to unlock (0 = owned from the start). */
  price: number;
  booster: BoosterId;
  spec: TankSpec;
  /** Garage bars 1–5. */
  bars: { armor: number; damage: number; speed: number };
}

const base: TankSpec = {
  w: 3.0,
  h: 0.9,
  wheelR: 0.42,
  wheelX: [-1.05, 0, 1.05],
  density: 1.6,
  speed: 6.5,
  torque: 36,
  hp: 100,
  dmg: 20,
  reload: 0.8,
  shellSpeed: 27,
  shellR: 0.17,
  shellGravity: 0.35,
  shots: 1,
  spreadDeg: 6,
  elevationDeg: 2.5,
  aimConeDeg: 0,
  recoil: 4.5,
  color: 0x5b8c3a,
  trim: 0x2f4a20,
};

export const PLAYER_TANKS: PlayerTankDef[] = [
  {
    id: "rookie",
    name: "Rookie",
    blurb: "Light and quick.",
    price: 0,
    booster: "repair",
    spec: { ...base },
    bars: { armor: 2, damage: 2, speed: 4 },
  },
  {
    id: "bastion",
    name: "Bastion",
    blurb: "Heavy armor, hard-hitting shells.",
    price: 150,
    booster: "shield",
    spec: { ...base, w: 3.3, h: 1.05, wheelR: 0.46, wheelX: [-1.2, 0, 1.2], density: 2.0, speed: 5.4, torque: 52, hp: 140, dmg: 24, reload: 0.95, recoil: 5.5, color: 0x3d6fa8, trim: 0x1f3a5c },
    bars: { armor: 4, damage: 3, speed: 2 },
  },
  {
    id: "sapper",
    name: "Sapper",
    blurb: "Lays mines ahead. Heavy, high shells.",
    price: 350,
    booster: "mine",
    spec: { ...base, w: 3.2, h: 1.0, wheelR: 0.44, wheelX: [-1.15, 0, 1.15], density: 1.8, speed: 5.9, torque: 44, hp: 120, dmg: 23, reload: 0.9, shellSpeed: 25, shellR: 0.2, shellGravity: 0.45, elevationDeg: 5, recoil: 5, color: 0x8a8a2a, trim: 0x46461a },
    bars: { armor: 3, damage: 3, speed: 3 },
  },
  {
    id: "skyhook",
    name: "Skyhook",
    blurb: "Fast and light. Calls in an airstrike.",
    price: 600,
    booster: "airstrike",
    spec: { ...base, w: 2.9, h: 0.82, wheelR: 0.4, wheelX: [-1.0, 1.0], density: 1.4, speed: 7.4, torque: 34, hp: 95, dmg: 18, reload: 0.6, shellSpeed: 29, recoil: 3.5, color: 0x7a48cc, trim: 0x3e2470 },
    bars: { armor: 2, damage: 2, speed: 5 },
  },
];

export interface BoosterDef {
  id: BoosterId;
  name: string;
  text: string;
  cooldown: number;
  icon: string;
}

export const BOOSTERS: Record<BoosterId, BoosterDef> = {
  repair: { id: "repair", name: "Repair Kit", text: "Repairs 35 health", cooldown: 14, icon: "✚" },
  shield: { id: "shield", name: "Force Shield", text: "Blocks all shells for 4 s", cooldown: 16, icon: "◯" },
  mine: { id: "mine", name: "Mine Toss", text: "3 mines ahead that only enemies set off", cooldown: 12, icon: "◒" },
  airstrike: { id: "airstrike", name: "Airstrike", text: "5 bombs on the nearest enemy", cooldown: 18, icon: "✈" },
};

export type EnemyKind = "scout" | "dasher" | "brute" | "lobber" | "boss_tusk" | "boss_magma" | "boss_warden";

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  spec: TankSpec;
  xp: number;
  /** Keeps this distance band to the player (m). */
  rangeMin: number;
  rangeMax: number;
  /** Lobber: high arc shots. */
  lob?: boolean;
  boss?: boolean;
}

const enemyBase: TankSpec = { ...base, color: 0xa8553a, trim: 0x5c2a1c, aimConeDeg: 18, recoil: 3 };

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  scout: {
    kind: "scout",
    name: "Scout",
    xp: 1,
    rangeMin: 9,
    rangeMax: 14,
    spec: { ...enemyBase, w: 2.6, h: 0.8, wheelR: 0.38, wheelX: [-0.9, 0, 0.9], density: 1.3, speed: 3.2, hp: 40, dmg: 10, reload: 1.9, shellSpeed: 22 },
  },
  dasher: {
    kind: "dasher",
    name: "Dasher",
    xp: 1,
    rangeMin: 5,
    rangeMax: 8,
    spec: { ...enemyBase, w: 2.3, h: 0.7, wheelR: 0.36, wheelX: [-0.8, 0.8], density: 1.1, speed: 6.5, torque: 32, hp: 30, dmg: 8, reload: 1.2, shellSpeed: 24, color: 0xc9873a, trim: 0x6a4316 },
  },
  brute: {
    kind: "brute",
    name: "Brute",
    xp: 2,
    rangeMin: 12,
    rangeMax: 16,
    spec: { ...enemyBase, w: 3.4, h: 1.15, wheelR: 0.48, wheelX: [-1.25, 0, 1.25], density: 2.4, speed: 2.2, torque: 64, hp: 95, dmg: 16, reload: 2.4, shellSpeed: 21, shellR: 0.26, color: 0x7d3a3a, trim: 0x3e1a1a },
  },
  lobber: {
    kind: "lobber",
    name: "Lobber",
    xp: 2,
    rangeMin: 16,
    rangeMax: 26,
    lob: true,
    spec: { ...enemyBase, w: 2.8, h: 0.9, wheelR: 0.4, wheelX: [-1.0, 0, 1.0], density: 1.6, speed: 2.0, hp: 50, dmg: 18, reload: 3.0, shellSpeed: 19, shellR: 0.22, shellGravity: 0.6, aimConeDeg: 80, color: 0x8a6a9c, trim: 0x46324f },
  },
  boss_tusk: {
    kind: "boss_tusk",
    name: "Old Tusk",
    xp: 6,
    rangeMin: 10,
    rangeMax: 17,
    boss: true,
    spec: { ...enemyBase, w: 5.6, h: 1.9, wheelR: 0.7, wheelX: [-2.1, -0.7, 0.7, 2.1], density: 2.2, speed: 2.4, torque: 220, hp: 360, dmg: 10, reload: 2.2, shellSpeed: 22, shellR: 0.24, shots: 3, spreadDeg: 7, aimConeDeg: 22, recoil: 6, color: 0x6b4a2a, trim: 0x2e1f10 },
  },
  boss_magma: {
    kind: "boss_magma",
    name: "Magma King",
    xp: 8,
    rangeMin: 12,
    rangeMax: 20,
    boss: true,
    spec: { ...enemyBase, w: 6.2, h: 2.1, wheelR: 0.75, wheelX: [-2.3, -0.8, 0.8, 2.3], density: 2.3, speed: 2.6, torque: 260, hp: 480, dmg: 11, reload: 2.0, shellSpeed: 23, shellR: 0.26, shots: 3, spreadDeg: 8, aimConeDeg: 26, recoil: 6, color: 0x8c2f22, trim: 0x2b0f0a },
  },
  /** World 2 and 3 boss: twin lobbed shells, every 3rd volley a fast flat rail shell; a shield at half health. */
  boss_warden: {
    kind: "boss_warden",
    name: "Iron Warden",
    xp: 10,
    rangeMin: 13,
    rangeMax: 22,
    boss: true,
    spec: { ...enemyBase, w: 6.0, h: 2.0, wheelR: 0.72, wheelX: [-2.2, -0.75, 0.75, 2.2], density: 2.3, speed: 2.3, torque: 240, hp: 420, dmg: 10, reload: 2.1, shellSpeed: 24, shellR: 0.24, shots: 2, spreadDeg: 6, aimConeDeg: 30, recoil: 6, color: 0x5a6a80, trim: 0x262f3e },
  },
};
