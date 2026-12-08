/*
 * help.ts — the one help rule used by every game this week (owner decision, 6 Dec 2026):
 *   - one free hint per level; extra hints cost Coins, doubling within the level;
 *   - skip a level free after 5 fails on it (never sold);
 *   - one free revive / second chance per level or run; extra revives cost Coins, doubling;
 *   - undo is always free in puzzles (nothing to count here).
 * Prices are game-specific (set hintBase / reviveBase); doubling resets on each new level or run.
 */
export interface HelpConfig {
  freeHints: number;       // per level (1)
  hintBase: number;        // Coins for the first paid hint
  freeRevives: number;     // per level or run (1)
  reviveBase: number;      // Coins for the first paid revive
  skipAfterFails: number;  // 5
  maxPrice: number;        // doubling stops here
}

export const DEFAULT_HELP: HelpConfig = { freeHints: 1, hintBase: 30, freeRevives: 1, reviveBase: 50, skipAfterFails: 5, maxPrice: 960 };

/** Price of the (used+1)-th use when `free` are free: 0, …, base, 2·base, 4·base … up to max. */
export function doublingPrice(used: number, free: number, base: number, max = Infinity): number {
  if (used < free) return 0;
  return Math.min(max, base * 2 ** (used - free));
}

/** Help counters for one level or run. Make a new one at each level start or run start. */
export class LevelHelp {
  hintsUsed = 0;
  revivesUsed = 0;
  constructor(readonly cfg: HelpConfig = DEFAULT_HELP) {}
  get hintPrice() { return doublingPrice(this.hintsUsed, this.cfg.freeHints, this.cfg.hintBase, this.cfg.maxPrice); }
  get revivePrice() { return doublingPrice(this.revivesUsed, this.cfg.freeRevives, this.cfg.reviveBase, this.cfg.maxPrice); }
  /**
   * Uses a hint: free, or paid through `spend` (SaveStore.spend). Returns false when the player
   * can't pay (show the Coins popup then).
   */
  useHint(spend: (n: number, why: string) => boolean): boolean {
    const p = this.hintPrice;
    if (p > 0 && !spend(p, "hint")) return false;
    this.hintsUsed++;
    return true;
  }
  useRevive(spend: (n: number, why: string) => boolean): boolean {
    const p = this.revivePrice;
    if (p > 0 && !spend(p, "revive")) return false;
    this.revivesUsed++;
    return true;
  }
}

/** Fail counts per level live in the save: `fails[levelId]`. Skip is offered once fails ≥ skipAfterFails. */
export function canSkip(fails: Record<string, number> | undefined, levelId: string | number, cfg: HelpConfig = DEFAULT_HELP) {
  return (fails?.[String(levelId)] ?? 0) >= cfg.skipAfterFails;
}
