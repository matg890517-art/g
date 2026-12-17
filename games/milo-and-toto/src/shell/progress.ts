// The saved stars, and the login that moves a guest's stars to a DareHop account.
import { platform } from "./platform";

const KEY = "milo-toto.v1";
interface Save { schema: 1; best: Record<string, number> }
const clean = (v: unknown): Save => {
  const out: Save = { schema: 1, best: {} };
  const b = (v as Save | null)?.best;
  if (b && typeof b === "object") for (const [k, n] of Object.entries(b)) if (typeof n === "number") out.best[k] = Math.max(0, Math.min(3, Math.round(n)));
  return out;
};

/** How DareHop's login window ended. "done": DareHop starts the game again, signed in. */
export type LoginResult = "done" | "cancelled" | "not_saved" | "error";

export class Progress {
  /** Best stars per finished level. */
  best: Record<string, number> = {};
  /** The login window is open, or the player logged in and DareHop is about to start the game again. */
  loginOpen = false;
  private revision = 0;
  /** Something is not stored yet. */
  private dirty = false;
  private locked = false;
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
    if (this.locked) return Promise.resolve(false);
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

  /**
   * Waits for the save (3 s at most), then opens DareHop's login window. From then on nothing is written: after a login
   * DareHop moves the guest save to the account (when that has none) and starts the game again. Never throws.
   */
  async login(): Promise<LoginResult> {
    if (!platform.canLogin || this.loginOpen) return "cancelled";
    this.loginOpen = true;
    let result: LoginResult = "not_saved";
    if (await Promise.race([this.flush(), new Promise<boolean>((r) => setTimeout(() => r(false), 3000))])) {
      this.locked = true;
      try { await platform.sdk!.player.login(); return "done"; }
      catch (e) { result = (e as { code?: string })?.code === "cancelled" ? "cancelled" : "error"; }
      this.locked = false;
      void this.flush();
    }
    this.loginOpen = false;
    return result;
  }
}
export const progress = new Progress();
