/**
 * Gear: helmets (head) and hand wraps (hands) found by clearing stages, worn in the menu, raised with Coins.
 * Each piece trades health for damage; its rarity sets a multiplier and how high it can be raised.
 * Pure rules (no Phaser, no save), so tests can check them.
 */
import gearJson from "./data/gear.json";
import type { Rng } from "./rng";

export type GearSlot = "head" | "hands";
export interface GearItemDef { id: string; slot: GearSlot; name: string; hp: number; atk: number }
export interface RarityDef { id: string; name: string; color: string; mul: number; max: number; weight: number }
/** One piece the player owns. u: unique id in the save, r: rarity index, lv: level (1…rarity max). */
export interface GearItem { u: number; id: string; r: number; lv: number }
export interface GearSave { items: GearItem[]; head: number; hands: number; next: number }

export const GEAR = gearJson as unknown as {
  rarities: RarityDef[]; perLevel: number; upgradeCost: number; scrapValue: number; slots: number;
  repeatChance: number; rarityPerStage: number; items: GearItemDef[];
};
export const GEAR_SLOTS: GearSlot[] = ["head", "hands"];

export function freshGear(): GearSave {
  return { items: [], head: 0, hands: 0, next: 1 };
}

export function gearDef(id: string): GearItemDef | undefined {
  return GEAR.items.find((g) => g.id === id);
}
export function rarityOf(it: GearItem): RarityDef {
  return GEAR.rarities[Math.max(0, Math.min(GEAR.rarities.length - 1, it.r))];
}

/** Health and damage a piece gives at its level. */
export function itemStats(it: GearItem): { hp: number; atk: number } {
  const d = gearDef(it.id);
  if (!d) return { hp: 0, atk: 0 };
  const k = rarityOf(it).mul * (1 + GEAR.perLevel * (it.lv - 1));
  return { hp: Math.round(d.hp * k), atk: Math.round(d.atk * k * 10) / 10 };
}

/** What the worn pieces add together. */
export function gearTotals(g: GearSave): { hp: number; atk: number } {
  let hp = 0, atk = 0;
  for (const slot of GEAR_SLOTS) {
    const it = g.items.find((x) => x.u === g[slot]);
    if (!it) continue;
    const s = itemStats(it);
    hp += s.hp;
    atk += s.atk;
  }
  return { hp, atk: Math.round(atk * 10) / 10 };
}

/** Coins to raise a piece one level, or null at its rarity's max. */
export function upgradeCost(it: GearItem): number | null {
  const r = rarityOf(it);
  if (it.lv >= r.max) return null;
  return Math.round(GEAR.upgradeCost * r.mul * it.lv);
}

/** Coins for breaking a piece down (also what a find is worth when the bag is full). */
export function scrapValue(it: GearItem): number {
  return Math.round(GEAR.scrapValue * rarityOf(it).mul * (1 + 0.5 * (it.lv - 1)));
}

/** Rarity weights for a stage: later stages make the better rarities likelier. */
export function rarityWeights(stageIndex: number): number[] {
  return GEAR.rarities.map((r, i) => r.weight * (i === 0 ? 1 : 1 + GEAR.rarityPerStage * stageIndex * i));
}

/**
 * The piece a cleared stage gives (level 1), or null. A first clear and the boss always give one;
 * a repeat clear gives one by chance. Uses the stage's seeded random numbers, so the same seed finds the same piece.
 */
export function rollGear(rng: Rng, stageIndex: number, firstClear: boolean, boss: boolean): Omit<GearItem, "u"> | null {
  if (!firstClear && !boss && !rng.chance(GEAR.repeatChance)) return null;
  const w = rarityWeights(stageIndex);
  let roll = rng.next() * w.reduce((a, b) => a + b, 0);
  let r = 0;
  while (r < w.length - 1 && roll >= w[r]) { roll -= w[r]; r++; }
  const def = rng.pick(GEAR.items);
  return { id: def.id, r, lv: 1 };
}

/** Puts a found piece in the bag. A full bag breaks it down for Coins instead (returned as scrap). */
export function addGear(g: GearSave, found: Omit<GearItem, "u">): { item: GearItem | null; scrap: number } {
  const it: GearItem = { ...found, u: g.next };
  if (g.items.length >= GEAR.slots) return { item: null, scrap: scrapValue(it) };
  g.next++;
  g.items.push(it);
  // an empty slot gets the new piece straight away
  const slot = gearDef(it.id)?.slot;
  if (slot && !g.items.some((x) => x.u === g[slot])) g[slot] = it.u;
  return { item: it, scrap: 0 };
}

/** A clean copy of a saved gear block (drops unknown pieces, clamps levels, fixes worn ids). */
export function sanitizeGear(v: any): GearSave {
  const g = freshGear();
  if (!v || typeof v !== "object") return g;
  const seen = new Set<number>();
  if (Array.isArray(v.items)) {
    for (const x of v.items) {
      const u = Math.floor(Number(x?.u));
      if (!(u > 0) || seen.has(u) || !gearDef(String(x?.id))) continue;
      const r = Math.max(0, Math.min(GEAR.rarities.length - 1, Math.floor(Number(x.r) || 0)));
      const lv = Math.max(1, Math.min(GEAR.rarities[r].max, Math.floor(Number(x.lv) || 1)));
      seen.add(u);
      g.items.push({ u, id: String(x.id), r, lv });
      if (g.items.length >= GEAR.slots) break;
    }
  }
  for (const slot of GEAR_SLOTS) {
    const u = Math.floor(Number(v[slot]) || 0);
    const it = g.items.find((x) => x.u === u);
    g[slot] = it && gearDef(it.id)?.slot === slot ? u : 0;
  }
  g.next = Math.max(Math.floor(Number(v.next) || 1), ...g.items.map((x) => x.u + 1), 1);
  return g;
}

/** After a save conflict: every piece from both, the higher level of a shared one, a's worn pieces. */
export function mergeGear(a: GearSave, b: GearSave): GearSave {
  const byU = new Map<number, GearItem>();
  for (const it of [...b.items, ...a.items]) {
    const o = byU.get(it.u);
    if (!o || (o.id === it.id && it.lv > o.lv) || o.id !== it.id) byU.set(it.u, { ...it, lv: o && o.id === it.id ? Math.max(o.lv, it.lv) : it.lv });
  }
  return sanitizeGear({ items: [...byU.values()].sort((x, y) => x.u - y.u), head: a.head, hands: a.hands, next: Math.max(a.next, b.next) });
}
