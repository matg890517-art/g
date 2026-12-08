/*
 * modes.ts: Rush rules (pure, tested). Spec: claude/2048-v1.4-spec.md (Daily was removed in 1.6.0).
 *  - Rush: 120 s clock that starts at the first move; +5 s per merge into 128 or more; max 300 s.
 */
export type Mode = "classic" | "rush";
export const MODES: Mode[] = ["classic", "rush"];
export const MODE_LABEL: Record<Mode, string> = { classic: "Classic", rush: "Rush" };

export const RUSH_START_MS = 120_000;
export const RUSH_BONUS_MS = 5_000;
export const RUSH_MAX_MS = 300_000;
export const RUSH_BONUS_TILE = 128;
export const RUSH_WARN_MS = 10_000;

/** Extra Rush time for one move's merges. */
export function rushBonusMs(mergedValues: number[]): number {
  return mergedValues.filter((v) => v >= RUSH_BONUS_TILE).length * RUSH_BONUS_MS;
}

/** Rush clock after adding a bonus (never above the cap). */
export function addRushTime(left: number, bonus: number): number {
  return Math.min(RUSH_MAX_MS, left + bonus);
}

/** "1:05" from milliseconds (rounded up so 0:00 only shows at the very end). */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
