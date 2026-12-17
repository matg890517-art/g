/*
 * boot.ts — the usual start-up in one call:
 *   loading(0.1) → Platform.create → read switches → load the save → (game loads its assets) → ready().
 *
 *   const shell = await bootShell({ gameId: "bloxorz", save: { version: 1, defaults: () => ({ ... }) } });
 *   ... build the game ...
 *   shell.ready();   // loading(1)
 */
import { Platform } from "./platform";
import { SaveStore, type SaveOptions } from "./save";
import { readSwitches, type Switches } from "./switches";

export interface Shell<T> {
  platform: Platform;
  save: SaveStore<T>;
  switches: Switches;
  /** Report loading progress 0..1 (the shell already sent 0.1 → 0.4). */
  progress(p: number): void;
  /** Loading done: hides DareHop's loading screen. */
  ready(): void;
}

export async function bootShell<T>(o: { gameId: string; save: SaveOptions<T>; search?: string }): Promise<Shell<T>> {
  const platformLoading = (p: number) => { try { (window as any).DareHop?.game?.loading(p); } catch { /* none */ } };
  platformLoading(0.1); // allowed before init
  const platform = await Platform.create({ gameId: o.gameId });
  platform.loading(0.25);
  const switches = readSwitches(o.search ?? (typeof location !== "undefined" ? location.search : ""), platform.environment);
  const save = new SaveStore<T>(platform, o.save);
  await save.load();
  platform.loading(0.4);
  platform.onPlayer((d) => { if (d.reloadRecommended && !save.loginOpen) offerReload(); });
  if (typeof window !== "undefined") {
    // Write any pending change when the page is hidden or closed.
    window.addEventListener("pagehide", () => void save.flush());
    document.addEventListener("visibilitychange", () => { if (document.hidden) void save.flush(); });
  }
  return {
    platform, save, switches,
    progress: (p) => platform.loading(0.4 + 0.6 * Math.max(0, Math.min(1, p)) * 0.99),
    ready: () => platform.loading(1),
  };
}

/** Small DOM notice after sign-in: "Reload to load your account's progress". */
export function offerReload(text = "You signed in. Reload to load your saved progress.") {
  if (typeof document === "undefined" || document.getElementById("dh-reload")) return;
  const box = document.createElement("div");
  box.id = "dh-reload";
  box.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;background:#1d2340;color:#fff;font:600 15px system-ui,sans-serif;padding:10px 14px;border-radius:12px;box-shadow:0 6px 20px #0006;display:flex;gap:10px;align-items:center";
  const msg = document.createElement("span");
  msg.textContent = text;
  const btn = document.createElement("button");
  btn.textContent = "Reload";
  btn.style.cssText = "font:700 15px system-ui,sans-serif;border:0;border-radius:8px;padding:6px 12px;background:#ffd24a;color:#1d2340;cursor:pointer";
  btn.onclick = () => location.reload();
  const close = document.createElement("button");
  close.textContent = "Later";
  close.style.cssText = "font:600 14px system-ui,sans-serif;border:0;background:none;color:#cfd6ff;cursor:pointer";
  close.onclick = () => box.remove();
  box.append(msg, btn, close);
  document.body.appendChild(box);
}
