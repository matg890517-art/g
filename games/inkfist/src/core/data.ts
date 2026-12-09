import heroJson from "./data/hero.json";
import attacksJson from "./data/attacks.json";
import propsJson from "./data/props.json";
import enemiesJson from "./data/enemies.json";
import abilitiesJson from "./data/abilities.json";
import stagesJson from "./data/stages.json";
import talentsJson from "./data/talents.json";

export interface AttackDef {
  id: string;
  dmg: number;
  dur: number;
  hit: number;
  reach?: number;
  height?: number[];
  push: number[];
  knockdown?: boolean;
  lunge?: number;
  guardBreak?: boolean;
  arrowSpeed?: number;
  radius?: number;
  /** Dive kick: how fast the hero drops (m/s, at 45° down and forward). */
  speed?: number;
}

export interface PropDef {
  w: number; h: number; density: number; hits: number; dmgMul: number; weapon?: boolean;
  loot?: { coins: number[]; kitChance: number };
}

export interface EnemyDef {
  name: string; hp: number; atk: number; speed: number; scale: number; color: string; line?: string; mark: string;
  ai: "rush" | "ranged" | "guard" | "boss";
  range?: number; prefer?: number[]; cooldown: number[]; draw?: number; arrowSpeed?: number; blockMul?: number;
  /** Armored: ordinary hits don't flinch it; only knockdown hits (uppercut, spin kick, sweep, throws) stop it. */
  armor?: boolean;
  attack: AttackDef; slam?: AttackDef; summonAt?: number[]; summon?: string[]; boss?: boolean;
  xp: number; coins: number; kitChance: number;
}

export interface AbilityDef { id: string; name: string; text: string; max: number; value: number }

export interface StageDef {
  id: number; name: string; theme: string; length: number; clearToExit: boolean; boss?: boolean;
  steps: { x: number; w: number; h: number }[];
  platforms?: { x: number; y: number; w: number }[];
  props: { type: string; x: number; y?: number }[];
  waves: { at: number; lock?: boolean; lockLeft?: number; lockRight?: number; spawn: { type: string; x: number; y?: number }[] }[];
  tips: { at: number; until: number; text: string; desk: string; touch: string }[];
  /** A variant of a theme's painted layers: tint per layer (far, mid, near), sky colour, weather, snow on the ground. */
  look?: { tint?: string[]; sky?: string; weather?: "rain" | "snow" | "fireflies"; snow?: boolean };
}

export const HERO = heroJson;
export const ATTACKS = attacksJson as unknown as {
  /** fist: the punch chain (J / click); kick: the kick chain (K); air: punch in the air; dive: K in the air. */
  fist: AttackDef[]; kick: AttackDef[]; sweep: AttackDef; air: AttackDef; dive: AttackDef;
  prop: AttackDef; sword: AttackDef[]; axe: AttackDef[]; bow: AttackDef;
};
/** Weapons the hero can carry (picked up in a stage; E throws them). */
export type WeaponType = "sword" | "axe" | "bow";
export const WEAPONS: WeaponType[] = ["sword", "axe", "bow"];
export const PROPS = propsJson as Record<string, PropDef>;
export const ENEMIES = enemiesJson as unknown as Record<string, EnemyDef>;
export const ABILITIES = abilitiesJson as AbilityDef[];
export const STAGES = stagesJson as unknown as StageDef[];

/** Permanent upgrades bought with Coins in the menu (the Dojo). They apply from the start of the next run. */
export interface TalentDef {
  id: "health" | "power" | "healing" | "block" | "recovery" | "stash" | "stuff" | "stature";
  name: string; text: string; icon: string; value: number; costs: number[];
}
export type TalentLevels = Partial<Record<TalentDef["id"], number>>;
export const TALENTS = talentsJson as TalentDef[];

export function talentMax(id: string): number {
  return TALENTS.find((t) => t.id === id)?.costs.length ?? 0;
}
/** Coin price of the next level, or null when maxed. */
export function talentCost(id: string, level: number): number | null {
  const t = TALENTS.find((x) => x.id === id);
  return t && level < t.costs.length ? t.costs[level] : null;
}
/** Every talent at its last level (?unlock). */
export function maxedTalents(): TalentLevels {
  return Object.fromEntries(TALENTS.map((t) => [t.id, t.costs.length])) as TalentLevels;
}
