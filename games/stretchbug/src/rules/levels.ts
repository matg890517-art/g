import type { LevelDef } from './engine';
import { BASE_LEVELS } from './levels-base';
import { MORE_LEVELS } from './levels-more';

/** Packs 1-3 (ids 1-30) are in levels-base.ts; packs 4+ (tools/gen-more-packs.ts) in levels-more.ts. */
export const LEVELS: LevelDef[] = [...BASE_LEVELS, ...MORE_LEVELS];


export const LEVEL_COUNT = LEVELS.length;
export const PACK_SIZE = 10;
export const PACK_COUNT = Math.ceil(LEVELS.length / PACK_SIZE);

/** Pack number (1-based) of an overall level id. */
export function packOf(id: number): number { return levelById(id).pack; }
/** Level number inside its pack (1..10); this is what Level Select and the HUD show. */
export function levelInPack(id: number): number { return id - (packOf(id) - 1) * PACK_SIZE; }
export function levelsOfPack(pack: number): LevelDef[] { return LEVELS.filter((L) => L.pack === pack); }

export function levelById(id: number): LevelDef {
  const L = LEVELS.find((x) => x.id === id);
  if (!L) throw new Error(`missing level ${id}`);
  return L;
}
