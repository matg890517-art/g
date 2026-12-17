/*
 * console.ts — the console helper window.__<short name> (e.g. __blox, __zp).
 *
 * Standard lines every game offers: unlockAll(), goto(n), win(), lose(), setCoins(n), resetSave(),
 * plus state(), app, save, platform, switches, and pause()/resume()/mute()/unmute() to try
 * DareHop's events by hand. Games add their own (e.g. solve(), move("R")).
 * On DareHop for real players (environment "portal") only state() and help() are installed,
 * so the helper can never change a real save or give Coins.
 */
import type { Platform } from "./platform";
import type { SaveStore } from "./save";
import type { Switches } from "./switches";

export interface StandardHelper {
  unlockAll(): void;
  goto(n: number): void;
  win(): void;
  lose(): void;
  state(): unknown;
}

export function installConsoleHelper(
  name: string,
  parts: { platform: Platform; save: SaveStore<any>; switches: Switches; app?: unknown },
  game: StandardHelper & Record<string, unknown>,
) {
  const { platform, save, switches, app } = parts;
  const key = `__${name}`;
  const listing = () => {
    const lines = Object.keys(helper).filter((k) => typeof (helper as any)[k] === "function").map((k) => `  ${key}.${k}()`);
    console.info(`${key} — test helper\n${lines.join("\n")}`);
  };
  let helper: Record<string, unknown>;
  if (platform.isPortal) {
    helper = { state: game.state, help: listing };
  } else {
    const sdkEmit = (ev: string, d: unknown) => {
      const tools = (platform.sdk as any).test ?? (platform.sdk as any);
      if (typeof tools.emit === "function") tools.emit(ev, d); else console.warn("no emit() in this mode");
    };
    helper = {
      ...game,
      app, save, platform, switches,
      setCoins: (n: number) => { save.setCoins(n); return save.coins; },
      coins: () => save.coins,
      resetSave: async () => { await save.reset(); console.info(`${key}: save deleted; reloading`); location.reload(); },
      flush: () => save.flush(),
      pause: () => sdkEmit("pause", { reason: "hidden" }),
      resume: () => sdkEmit("resume", {}),
      mute: () => sdkEmit("settings", { muted: true, language: "en" }),
      unmute: () => sdkEmit("settings", { muted: false, language: "en" }),
      help: listing,
    };
  }
  (window as any)[key] = helper;
  if (!platform.isPortal) console.info(`[${name}] test helper ready: ${key}.help()`);
  return helper;
}
