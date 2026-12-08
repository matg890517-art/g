/**
 * "Pick 1 of 3" ability cards — the logic part (no Phaser), shared by Tumble Tanks and Stickman Archero.
 *
 * You describe your cards as data (CardDef). offerCards() draws 3 different cards the player may still
 * take, weighted, from a seeded Rng, so ?seed=N repeats the same offers. Stacks are counted per run in a
 * plain object { id: count }.
 */
import type { Rng } from "../rng";

export interface CardDef<C = unknown> {
  /** Stable id, lowercase, used in saves, analytics and ?pick=id. */
  id: string;
  /** Short name on the card (≤ 16 characters reads well on a phone). */
  name: string;
  /** One line under the name (≤ 40 characters). */
  text: string;
  /** Icon key for the art stage (a texture key, or a glyph for plain shapes). */
  icon?: string;
  /** Card colour for plain shapes and the rarity strip (0xRRGGBB). */
  color?: number;
  /** How many times one run can take it. Default 1. Infinity for "Heal"-type cards. */
  maxStacks?: number;
  /** Relative chance to be offered. Default 1. */
  weight?: number;
  /** Extra rule: offered only when this returns true (e.g. "Heal" only when hurt). */
  canOffer?: (ctx: C, stacks: number) => boolean;
}

export type Stacks = Record<string, number>;

/**
 * Draws up to `count` different cards. Cards at their max stacks or failing canOffer are skipped.
 * `force` (e.g. from ?pick=id) puts that card first when it may still be taken.
 */
export function offerCards<C>(
  defs: readonly CardDef<C>[],
  stacks: Stacks,
  rng: Rng,
  ctx: C,
  count = 3,
  force?: string | null,
): CardDef<C>[] {
  const ok = defs.filter((d) => (stacks[d.id] ?? 0) < (d.maxStacks ?? 1) && (!d.canOffer || d.canOffer(ctx, stacks[d.id] ?? 0)));
  const out: CardDef<C>[] = [];
  if (force) {
    const f = ok.find((d) => d.id === force);
    if (f) out.push(f);
  }
  const pool = ok.filter((d) => !out.includes(d));
  while (out.length < count && pool.length) {
    const total = pool.reduce((s, d) => s + (d.weight ?? 1), 0);
    let r = rng.next() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= pool[i].weight ?? 1;
      if (r < 0) break;
    }
    out.push(pool[i]);
    pool.splice(i, 1);
  }
  return out;
}

/** Adds one stack of a card. */
export function takeCard(stacks: Stacks, id: string): number {
  stacks[id] = (stacks[id] ?? 0) + 1;
  return stacks[id];
}

/**
 * XP curve helper: how much XP the next level-up needs.
 * Default: 3 for the first, then +2 each time (3, 5, 7, 9 …).
 */
export function xpForLevel(runLevel: number, first = 3, add = 2): number {
  return first + add * Math.max(0, runLevel - 1);
}
