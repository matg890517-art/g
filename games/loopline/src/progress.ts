export const LEVEL_COUNT = 12;

export interface Progress {
  completed: number[];
  selected: number;
}

export function highestUnlocked(progress: Progress) {
  return Math.min(LEVEL_COUNT, 1 + Math.max(0, ...progress.completed));
}

export function readProgress(raw: string | null): Progress {
  try {
    const data = JSON.parse(raw ?? 'null');
    const all = Array.isArray(data?.completed) ? data.completed : [];
    const completed: number[] = [];
    while (completed.length < LEVEL_COUNT && all.includes(completed.length + 1)) completed.push(completed.length + 1);
    const progress = { completed, selected: 1 };
    progress.selected = Number.isInteger(data?.selected)
      ? Math.max(1, Math.min(highestUnlocked(progress), data.selected)) : 1;
    return progress;
  } catch {
    return { completed: [], selected: 1 };
  }
}

export function markComplete(progress: Progress, level: number) {
  if (!Number.isInteger(level) || level < 1 || level > highestUnlocked(progress) || progress.completed.includes(level)) return;
  progress.completed.push(level);
}
