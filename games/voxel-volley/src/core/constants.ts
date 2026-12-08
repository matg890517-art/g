/**
 * Our own numbers for Voxel Volley. Units are world units (about 1 m). Tune by playtest; every
 * value lives here so balancing never needs a search through the code.
 */

/** Fixed simulation step (120 Hz). */
export const DT = 1 / 120;

// ---- Ballistics ----
export const SHELL_SPEED = 40; // units/s at the muzzle
export const GRAVITY = 18; // units/s²
export const ELEV_MIN = 8; // degrees
export const ELEV_MAX = 50;
export const YAW_MAX = 15; // ± degrees
export const MUZZLE_HEIGHT = 1.5; // above the tank's ground point
export const MUZZLE_FORWARD = 2.0;
/** Part of the path the aim preview shows (the rest is skill). */
export const PREVIEW_FRACTION = 0.5;
/** Shells that fly this long are removed (missed into nothing). */
export const MAX_FLIGHT_TIME = 9;

// ---- Wind (from mission 6) ----
/** Wind pushes along the road (z), units/s². Rolled each player turn. */
export const WIND_MAX = 4;

// ---- Tanks ----
export const TANK_HALF_W = 1.3;
export const TANK_HALF_L = 1.7;
export const TANK_HEIGHT = 1.7;
export const PLAYER_MAX_HP = 100;
export const DRIVE_SPEED = 5; // units/s
export const DRIVE_BACK = 4; // how far behind the start the player may drive
export const DRIVE_FORWARD = 12; // how far ahead
export const FUEL_MAX = 100;
export const FUEL_PER_SEC = 10;

// ---- Shells ----
export type ShellKind = "shell" | "rocket" | "cluster";

export interface ShellSpec {
  kind: ShellKind;
  name: string;
  /** Damage of a direct hit, before upgrades; + random 0..spread. */
  damage: number;
  spread: number;
  /** Crater radius in units. */
  crater: number;
  /** Player turns between uses (0 = always ready). */
  recharge: number;
  /** Mission that unlocks it (1-based). */
  unlockAt: number;
}

export const SHELLS: Record<ShellKind, ShellSpec> = {
  shell: { kind: "shell", name: "Shell", damage: 18, spread: 3, crater: 2.4, recharge: 0, unlockAt: 1 },
  rocket: { kind: "rocket", name: "Rocket", damage: 32, spread: 4, crater: 3.3, recharge: 2, unlockAt: 2 },
  cluster: { kind: "cluster", name: "Cluster", damage: 11, spread: 2, crater: 2.0, recharge: 3, unlockAt: 4 },
};
/** Cluster: number of bomblets released at the top of the arc and their own numbers. */
export const CLUSTER_BOMBLETS = 4;
export const BOMBLET_DAMAGE = 9;
export const BOMBLET_CRATER = 1.6;
export const BOMBLET_SPREAD_SPEED = 3.2;

/** Splash reaches this far past the crater edge. */
export const SPLASH_EXTRA = 1.4;
/** Splash damage = SPLASH_FACTOR × damage × (1 − d / reach) + 1. */
export const SPLASH_FACTOR = 0.55;

// ---- Explosive props ----
export const CRATE_BLAST = { radius: 8, damage: 34, chain: 6.5, crater: 2.8 };
export const BARREL_BLAST = { radius: 10, damage: 30, chain: 8, crater: 3.2 };

// ---- Enemy ----
export const ENEMY_DAMAGE = 12; // base damage of an enemy shell to the player, + 0..3
export const BOSS_DAMAGE = 15;
/** Enemy shells hit harder in later missions: +0.4 per mission up to mission 10, then +0.2 per mission. */
export const ENEMY_DAMAGE_STEP = 0.4;
export const ENEMY_DAMAGE_STEP_LATE = 0.2;
export const ENEMY_DAMAGE_LATE_FROM = 10;
export function enemyDamageBonus(mission: number) {
  const early = Math.min(mission, ENEMY_DAMAGE_LATE_FROM) - 1;
  const late = Math.max(0, mission - ENEMY_DAMAGE_LATE_FROM);
  return ENEMY_DAMAGE_STEP * early + ENEMY_DAMAGE_STEP_LATE * late;
}
export const ENEMY_AIM_RATE = 30; // degrees per second while it lines up
export const ENEMY_MIN_THINK = 1.2; // seconds before it may fire

// ---- Timing ----
export const COUNTDOWN_STEP = 0.7;
export const HOLD_AFTER_IMPACT = 1.0;
export const RESULT_DELAY = 2.6;

// ---- Upgrades (Hangar) ----
export const UPGRADE_MAX = 10;
export const ARMOR_PER_LEVEL = 0.06; // incoming damage × (1 − 0.06 L)
export const DAMAGE_PER_LEVEL = 0.08; // outgoing damage × (1 + 0.08 L)
export const FUEL_PER_LEVEL = 0.15; // fuel × (1 + 0.15 L)
