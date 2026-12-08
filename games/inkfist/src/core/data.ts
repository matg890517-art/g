import heroJson from "./data/hero.json";
import attacksJson from "./data/attacks.json";
import propsJson from "./data/props.json";
import enemiesJson from "./data/enemies.json";
import abilitiesJson from "./data/abilities.json";
import stagesJson from "./data/stages.json";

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
}

export interface PropDef {
  w: number; h: number; density: number; hits: number; dmgMul: number; weapon?: boolean;
  loot?: { coins: number[]; kitChance: number };
}

export interface EnemyDef {
  name: string; hp: number; atk: number; speed: number; scale: number; color: string; mark: string;
  ai: "rush" | "ranged" | "guard" | "boss";
  range?: number; prefer?: number[]; cooldown: number[]; draw?: number; arrowSpeed?: number; blockMul?: number;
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
}

export const HERO = heroJson;
export const ATTACKS = attacksJson as unknown as {
  fist: AttackDef[]; sweep: AttackDef; air: AttackDef; prop: AttackDef; sword: AttackDef[]; bow: AttackDef;
};
export const PROPS = propsJson as Record<string, PropDef>;
export const ENEMIES = enemiesJson as unknown as Record<string, EnemyDef>;
export const ABILITIES = abilitiesJson as AbilityDef[];
export const STAGES = stagesJson as unknown as StageDef[];
