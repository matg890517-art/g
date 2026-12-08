// The player's progress (the save). Pure data and rules, no SDK: tested in Node by npm test.

export interface Settings { sfx: boolean; music: boolean; keys: "two" | "one" }

export interface SaveData {
  v: 1;
  stars: Record<string, number>; // best stars per level
  done: Record<string, 1>; // finished (or skipped)
  skipped: Record<string, 1>;
  fails: Record<string, number>;
  coins: number; // in-game Coins, used when DareHop Coins are not available (guests, no grant)
  settings: Settings;
  last: string | null;
}

/** Coins: first clear of a level, and every star the first time it is collected. */
export const EARN = { firstClear: 20, perNewStar: 5 };
/** Help prices: start price, doubling within a level visit. */
export const PRICE = { solution: 40, rewind: 30 };
export const SKIP_AFTER_FAILS = 5;

export function defaultSave(): SaveData {
  return { v: 1, stars: {}, done: {}, skipped: {}, fails: {}, coins: 0, settings: { sfx: true, music: true, keys: "two" }, last: null };
}

export class Progress {
  data: SaveData;
  constructor(d?: SaveData) { this.data = d ?? defaultSave(); }

  /** Reads a stored value; anything broken or from another version starts fresh. */
  static from(v: unknown): Progress {
    const d = defaultSave();
    if (v && typeof v === "object" && (v as SaveData).v === 1) {
      const s = v as SaveData;
      Object.assign(d, s, { settings: { ...d.settings, ...(s.settings ?? {}) } });
    }
    return new Progress(d);
  }

  stars(id: string) { return this.data.stars[id] ?? 0; }
  totalStars() { return Object.values(this.data.stars).reduce((a, b) => a + b, 0); }
  isDone(id: string) { return !!this.data.done[id]; }

  /** A level is open if it's the first one or the one before it is done. */
  isOpen(id: string, order: string[]) {
    const i = order.indexOf(id);
    return i <= 0 || this.isDone(order[i - 1]) || this.isDone(id);
  }

  /** The bonus level opens with every star of the main levels (3 each). */
  bonusOpen(mainIds: string[]) { return mainIds.every((id) => this.stars(id) >= 3); }

  /** Records a win; returns the Coins earned (first clear + new stars). */
  complete(id: string, stars: number, skipped: boolean): { coins: number; newBest: boolean; first: boolean } {
    const first = !this.data.done[id];
    const prev = this.stars(id);
    const best = Math.max(prev, stars);
    let coins = 0;
    if (!skipped) {
      if (first || this.data.skipped[id]) coins += EARN.firstClear;
      coins += (best - prev) * EARN.perNewStar;
      delete this.data.skipped[id];
      this.data.stars[id] = best;
    } else {
      this.data.skipped[id] = 1;
    }
    this.data.done[id] = 1;
    this.data.last = id;
    return { coins, newBest: best > prev, first };
  }

  fail(id: string) { this.data.fails[id] = (this.data.fails[id] ?? 0) + 1; }
  fails(id: string) { return this.data.fails[id] ?? 0; }
  canSkip(id: string) { return !this.isDone(id) && this.fails(id) >= SKIP_AFTER_FAILS; }
}
