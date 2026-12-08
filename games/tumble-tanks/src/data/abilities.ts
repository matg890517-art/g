/**
 * Run abilities (the "pick 1 of 3" cards). v1.0 has 8; add more rows here for v1.1 —
 * the effect code is in core/stats.ts (applyAbilities). Our own names and numbers.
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
  | "featherweight";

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
];

export const ABILITY_IDS = ABILITIES.map((a) => a.id) as AbilityId[];
