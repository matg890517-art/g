/*
 * worlds.ts — the level select shows the levels as worlds of 20 (one page each).
 */
export const WORLD_SIZE = 20;
export const WORLD_NAMES = ["Sky Temple", "Frozen Steps", "Twin Gardens", "Starlight Summit"];

/** Worlds for `count` levels (a last, shorter world if the count isn't a multiple of 20). */
export function worldsFor(count: number) {
  const out: { name: string; from: number; to: number }[] = [];
  for (let i = 0; i * WORLD_SIZE < count; i++) out.push({ name: WORLD_NAMES[i] ?? `World ${i + 1}`, from: i * WORLD_SIZE + 1, to: Math.min(count, (i + 1) * WORLD_SIZE) });
  return out;
}
