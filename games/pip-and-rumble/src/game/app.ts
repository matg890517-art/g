// Global game state: levels, the save, Coins, switches. Scenes read and change it through here.
import levelsJson from "../levels/levels.json";
import type { LevelDef } from "../sim/types";
import { Progress, type SaveData } from "./progress";
import { platform } from "../shell/platform";
import { readSwitches, type Switches } from "../shell/switches";

const SAVE_KEY = "pip-and-rumble:progress"; // slug-prefixed: all games share one origin on the test site

class App {
  levels: LevelDef[] = levelsJson as LevelDef[];
  progress = new Progress();
  sw: Switches = readSwitches(false);
  private revision = 0;
  // DareHop Coins: last balance DareHop told us + change not yet sent with a save
  private dhBase = 0;
  private pending = 0;
  private saving: Promise<void> | null = null;
  private again = false;
  coinListeners: ((n: number) => void)[] = [];

  async boot() {
    this.sw = readSwitches(platform.isPortal);
    const r = await platform.load(SAVE_KEY);
    this.progress = Progress.from(r.value);
    this.revision = r.revision;
    if (platform.hasDareHopCoins) this.dhBase = (await platform.getCoins()) ?? 0;
  }

  get order() { return this.levels.map((l) => l.id); }
  /** Levels 1–20 (the bonus level is not part of the chain). */
  get mainIds() { return this.levels.filter((l) => !l.bonus).map((l) => l.id); }
  /** Stars needed to open the bonus level. */
  get bonusNeed() { return this.mainIds.length * 3; }
  isOpen(i: number) {
    const lv = this.levels[i];
    if (this.sw.unlock) return true;
    return lv.bonus ? this.progress.bonusOpen(this.mainIds) : this.progress.isOpen(lv.id, this.mainIds);
  }
  /** Is there a next level and is it open? (Autoplay goes on to the bonus level anyway.) */
  nextOpen(i: number, autoplay = false) { return i < this.levels.length - 1 && (autoplay || this.isOpen(i + 1)); }

  // ---------- coins ----------
  get coins(): number { return platform.hasDareHopCoins ? Math.max(0, this.dhBase + this.pending) : this.progress.data.coins; }
  earn(n: number) {
    if (n <= 0) return;
    if (platform.hasDareHopCoins) this.pending += n; else this.progress.data.coins += n;
    this.emitCoins();
  }
  spend(n: number): boolean {
    if (this.coins < n) return false;
    if (platform.hasDareHopCoins) this.pending -= n; else this.progress.data.coins -= n;
    this.emitCoins();
    return true;
  }
  setCoins(n: number) {
    if (platform.hasDareHopCoins) this.pending = n - this.dhBase; else this.progress.data.coins = n;
    this.emitCoins();
  }
  /** After a Coin package purchase DareHop holds the new total. */
  boughtCoins(total: number) { this.dhBase = total - this.pending; this.emitCoins(); }
  private emitCoins() { this.coinListeners.forEach((f) => f(this.coins)); }

  // ---------- saving ----------
  /** Saves now (one save in flight at a time; a save asked for meanwhile runs right after). */
  save(): Promise<void> {
    if (this.saving) { this.again = true; return this.saving; }
    this.saving = (async () => {
      do {
        this.again = false;
        const sent = this.pending;
        const r = await platform.save(SAVE_KEY, this.progress.data, this.revision, sent, (stored) => this.merge(stored));
        if (r) {
          this.revision = r.revision;
          if (typeof r.coins === "number") { this.pending -= sent; this.dhBase = r.coins; }
        }
      } while (this.again);
      this.saving = null;
      this.emitCoins();
    })();
    return this.saving;
  }

  /** A newer save exists (another tab or device): keep the best of both. */
  private merge(stored: unknown): SaveData {
    const other = Progress.from(stored).data;
    const me = this.progress.data;
    for (const [id, s] of Object.entries(other.stars)) me.stars[id] = Math.max(me.stars[id] ?? 0, s);
    for (const id of Object.keys(other.done)) me.done[id] = 1;
    for (const [id, n] of Object.entries(other.fails)) me.fails[id] = Math.max(me.fails[id] ?? 0, n);
    for (const id of Object.keys(me.skipped)) if (me.stars[id]) delete me.skipped[id];
    if (!platform.hasDareHopCoins) me.coins = Math.max(me.coins, other.coins);
    return me;
  }

  async resetSave() {
    await platform.remove(SAVE_KEY);
    this.progress = new Progress();
    this.revision = 0;
    const r = await platform.load(SAVE_KEY);
    this.revision = r.revision;
    this.emitCoins();
  }
}

export const app = new App();
