// The saved stars. DareHop's own bar lets a guest sign in; it then moves the guest's stars to the account.
import { platform } from "./platform";

const KEY = "milo-toto.v1";
interface Save { schema: 1; best: Record<string, number> }
const clean = (v: unknown): Save => {
  const out: Save = { schema: 1, best: {} };
  const b = (v as Save | null)?.best;
  if (b && typeof b === "object") for (const [k, n] of Object.entries(b)) if (typeof n === "number") out.best[k] = Math.max(0, Math.min(3, Math.round(n)));
  return out;
};

export class Progress {
  /** Best stars per finished level. */
  best: Record<string, number> = {};
  private revision = 0;
  /** Something is not stored yet. */
  private dirty = false;
  private writing: Promise<boolean> | null = null;

  async load() {
    const r = await platform.load(KEY);
    this.best = clean(r.value).best; this.revision = r.revision;
  }
  win(level: string, stars: number) { this.best[level] = Math.max(this.best[level] ?? 0, stars); this.dirty = true; return this.flush(); }
  async reset() { this.best = {}; this.dirty = false; await platform.remove(KEY); this.revision = 0; }

  /** Writes what is not stored yet; nothing for a player who finished no level. True when all is stored. */
  flush(): Promise<boolean> {
    if (this.writing) return this.writing;
    if (!this.dirty) return Promise.resolve(true);
    return this.writing = this.write().finally(() => { this.writing = null; });
  }
  private async write() {
    while (this.dirty) {
      this.dirty = false;
      // Another tab or device saved first (or this save's answer got lost): the best of both, so nothing counts twice.
      const r = await platform.save(KEY, { schema: 1, best: { ...this.best } }, this.revision, 0, (stored) => {
        for (const [k, n] of Object.entries(clean(stored).best)) this.best[k] = Math.max(this.best[k] ?? 0, n);
        return { schema: 1, best: { ...this.best } };
      });
      if (!r) { this.dirty = true; return false; }
      this.revision = r.revision;
    }
    return true;
  }

}
export const progress = new Progress();
