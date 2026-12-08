// URL test switches. They work locally and on the playable test link; on DareHop for real players
// (environment "portal") they are all ignored, so a real save never changes.
import type { Difficulty } from '../core/cpu';
import { LEVEL_COUNT } from '../core/content';

export type ModeSwitch = 'classic' | 'career' | 'target' | 'bugs';
const MODES: ModeSwitch[] = ['classic', 'career', 'target', 'bugs'];

export interface Switches {
  unlock: boolean;
  level: number | null;
  mode: ModeSwitch | null;
  diff: Difficulty | null;
  games: 1 | 3 | null;
  autoplay: boolean;
  speed: number;
  seed: number | null;
  flat: boolean;
}

export const NO_SWITCHES: Switches = { unlock: false, level: null, mode: null, diff: null, games: null, autoplay: false, speed: 1, seed: null, flat: false };

export function readSwitches(search: string): Switches {
  const q = new URLSearchParams(search);
  const num = (k: string) => (q.has(k) && q.get(k) !== '' && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
  const lv = num('level');
  const d = q.get('diff');
  const g = num('games');
  const mode = q.get('mode') === 'quick' ? 'classic' : (q.get('mode') as ModeSwitch | null);
  return {
    unlock: q.has('unlock'),
    level: lv === null ? null : Math.max(1, Math.min(LEVEL_COUNT, Math.floor(lv))),
    mode: mode && MODES.includes(mode) ? mode : null,
    diff: d === 'easy' || d === 'normal' || d === 'hard' ? d : null,
    games: g === 1 || g === 3 ? g : null,
    autoplay: q.has('autoplay'),
    speed: Math.max(1, Math.min(8, Math.floor(num('speed') ?? 1))),
    seed: num('seed'),
    flat: q.get('bg') === 'flat',
  };
}

/**
 * Hash form for pages that can only pass a plain #name (the hosted test link):
 * "#level-12-autoplay-speed-4", "#classic-hard-games-3-autoplay", "#career-autoplay", "#target", "#bugs-speed-4", "#unlock", "#seed-42-flat".
 */
export function hashToQuery(hash: string): string {
  const t = hash.replace(/^#/, '').split('-').filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < t.length; i++) {
    const k = t[i];
    if (['level', 'speed', 'seed', 'games'].includes(k) && i + 1 < t.length) out.push(`${k}=${t[++i]}`);
    else if (k === 'classic' || k === 'quick' || k === 'career' || k === 'target' || k === 'bugs') out.push(`mode=${k}`);
    else if (k === 'easy' || k === 'normal' || k === 'hard') out.push(`diff=${k}`);
    else if (k === 'flat') out.push('bg=flat');
    else if (k === 'unlock' || k === 'autoplay') out.push(k);
  }
  return out.join('&');
}
