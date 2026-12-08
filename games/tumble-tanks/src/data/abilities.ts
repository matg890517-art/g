/**
 * Run abilities (the "pick 1 of 3" cards): 16, our own names and numbers. The stat changes are in
 * core/stats.ts (applyAbilities); shell behaviours (pierce, bounce, rebound, seek, burn) and the
 * kill / wreck effects are in core/battle.ts.
 */
import type { CardDef } from "../shared/cards/offer";

export interface AbilityCtx {
  /** Player HP / max HP, 0..1. */
  hpRatio: number;
}

export type AbilityId =
  | "multishot"
  | "bigshell"
  | "hardhitter"
  | "quickload"
  | "thickarmor"
  | "patchup"
  | "turbo"
  | "featherweight"
  | "needle"
  | "drill"
  | "rebound"
  | "skip"
  | "seeker"
  | "hotshell"
  | "scrap"
  | "secondwind";

export const ABILITIES: CardDef<AbilityCtx>[] = [
  { id: "multishot", name: "Twin Shot", text: "+1 shell per shot", icon: "⁑", color: 0xe0623a, maxStacks: 2, weight: 1 },
  { id: "bigshell", name: "Big Shell", text: "+50% damage, slower reload", icon: "●", color: 0xd04848, maxStacks: 2, weight: 1 },
  { id: "hardhitter", name: "Hard Hitter", text: "+25% damage", icon: "✸", color: 0xc8503a, maxStacks: 3, weight: 1.2 },
  { id: "quickload", name: "Quick Load", text: "Reload 25% faster", icon: "↻", color: 0xe2a23a, maxStacks: 3, weight: 1.2 },
  { id: "thickarmor", name: "Thick Armor", text: "+40 max health", icon: "▣", color: 0x4f8f4a, maxStacks: 3, weight: 1 },
  {
    id: "patchup",
    name: "Patch Up",
    text: "Repair 50% health now",
    icon: "✚",
    color: 0x3fa66b,
    maxStacks: Infinity,
    weight: 1.4,
    canOffer: (ctx) => ctx.hpRatio < 0.8,
  },
  { id: "turbo", name: "Turbo", text: "Drive 25% faster", icon: "»", color: 0x3f7fd0, maxStacks: 2, weight: 1 },
  { id: "featherweight", name: "Featherweight", text: "Low gravity: you and your shells fly far", icon: "☁", color: 0x7a6ad8, maxStacks: 1, weight: 0.8 },
  { id: "needle", name: "Needle Shell", text: "Fast, flat shells, -15% damage", icon: "➶", color: 0x2bb5c9, maxStacks: 1, weight: 0.9 },
  { id: "drill", name: "Drill Shell", text: "Shells go through 1 more tank", icon: "⇥", color: 0x7d8ca3, maxStacks: 2, weight: 0.9 },
  { id: "rebound", name: "Rebound", text: "A hit jumps to another enemy (60%)", icon: "↯", color: 0x8a5ad8, maxStacks: 1, weight: 0.9 },
  { id: "skip", name: "Skip Shell", text: "Shells bounce once off the ground", icon: "⌒", color: 0x6cb83a, maxStacks: 2, weight: 1 },
  { id: "seeker", name: "Seeker", text: "Shells curve toward enemies", icon: "◎", color: 0xd04a8a, maxStacks: 1, weight: 0.8 },
  { id: "hotshell", name: "Hot Shell", text: "Hits burn for 3 s (+60% damage)", icon: "♨", color: 0xe8562a, maxStacks: 2, weight: 1 },
  { id: "scrap", name: "Scrap Repair", text: "Each kill repairs 12 health", icon: "⚙", color: 0xb87a3a, maxStacks: 2, weight: 1 },
  { id: "secondwind", name: "Second Wind", text: "Once: come back at 50% health", icon: "♥", color: 0xe24a5a, maxStacks: 1, weight: 0.7 },
];

export const ABILITY_IDS = ABILITIES.map((a) => a.id) as AbilityId[];
