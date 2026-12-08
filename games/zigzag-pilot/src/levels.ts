/** The 18 Classic levels, from our JSON tilemaps in src/levels/ (C10). */
import type { LevelData } from './engine/world';

const files = import.meta.glob<LevelData>('./levels/level-*.json', { eager: true, import: 'default' });
export const LEVELS: LevelData[] = Object.keys(files).sort().map((k) => files[k]);
