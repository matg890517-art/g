import { rewards, type Skins } from './levels.ts';

export const LEVEL_COUNT = 120;
export interface Progress {
  completed: number[];
  selected: number;
  skins: Skins;
  tutorials: number[];
}

export function highestUnlocked(progress: Progress) {
  return Math.min(LEVEL_COUNT, 1 + Math.max(0, ...progress.completed));
}

export function readProgress(raw: string | null): Progress {
  const progress: Progress = { completed: [], selected: 1, skins: {}, tutorials: [] };
  try {
    const data = JSON.parse(raw ?? 'null');
    const all = Array.isArray(data?.completed) ? data.completed : [];
    while (progress.completed.length < LEVEL_COUNT && all.includes(progress.completed.length + 1)) {
      progress.completed.push(progress.completed.length + 1);
    }
    progress.selected = Number.isInteger(data?.selected)
      ? Math.max(1, Math.min(highestUnlocked(progress), data.selected)) : 1;
    if (highestUnlocked(progress) >= 2 && data?.skins?.normal === 'suv') progress.skins.normal = 'suv';
    for (const [level, model, role] of rewards) {
      if (progress.completed.includes(level) && data?.skins?.[role] === model) progress.skins[role] = model;
    }
    if (Array.isArray(data?.tutorials)) {
      progress.tutorials = [...new Set<number>(data.tutorials.filter((id: number) => Number.isInteger(id) && id >= 1 && id <= LEVEL_COUNT))];
    }
  } catch { /* Invalid saves use the default state. */ }
  return progress;
}

export function markComplete(progress: Progress, level: number) {
  if (!Number.isInteger(level) || level < 1 || level > highestUnlocked(progress) || progress.completed.includes(level)) return;
  progress.completed.push(level);
}
