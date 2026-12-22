/** npm test, part 4: login from the game (SDK 1.3): saved first, nothing written while or after it, guest Coins move once. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {} } }));

import { newSave, type SaveData } from "../src/core/progress";

type Opts = { player?: "guest" | "signed_in"; stored?: Partial<SaveData> | null; login?: () => Promise<unknown> };

/** A fake DareHop: one save with revisions, and a Coin balance of 100. */
function fakeDareHop({ player = "guest", stored = null, login }: Opts = {}) {
  const fail = (code: string) => Object.assign(new Error(code), { code });
  const listeners: Record<string, (d: unknown) => void> = {};
  const dh = {
    mode: "host",
    coins: 100,
    value: (stored && { ...newSave(), id: "old", ...stored }) as SaveData | null,
    revision: stored ? 1 : 0,
    calls: [] as string[],
    /** Runs inside the next storage.set, before it is checked. */
    before: null as null | (() => void),
    /** The next storage.set is stored, but its answer is lost. */
    loseAnswer: false,
    /** Every storage.set fails. */
    down: false,
    emit: (name: string, d: unknown = {}) => listeners[name]?.(d),
    on: (name: string, f: (d: unknown) => void) => (listeners[name] = f),
    init: async () => ({ environment: "portal", settings: { muted: false }, player: { status: player }, capabilities: ["economy.balance.read"] }),
    player: login ? { login: () => (dh.calls.push("login"), login()) } : {},
    analytics: { event() {} },
    economy: { getCoins: async () => ({ coins: dh.coins }) },
    storage: {
      get: async () => ({ value: structuredClone(dh.value), revision: dh.revision }),
      set: async (_k: string, value: SaveData, o: { expectedRevision: number; coinsDelta?: number }) => {
        dh.before?.();
        dh.before = null;
        if (dh.down) throw fail("network_error");
        if (o.expectedRevision !== dh.revision) throw fail("save_conflict");
        dh.value = structuredClone(value);
        dh.revision++;
        dh.calls.push("set");
        if (player === "signed_in") dh.coins += o.coinsDelta ?? 0;
        if (dh.loseAnswer) {
          dh.loseAnswer = false;
          throw fail("network_error");
        }
        return { revision: dh.revision, ...(player === "signed_in" && o.coinsDelta !== undefined ? { coins: dh.coins } : {}) };
      },
    },
  };
  return dh;
}

/** A fresh page: the platform, the save and the login as main.ts starts them. */
async function start(dh: ReturnType<typeof fakeDareHop>) {
  vi.resetModules();
  vi.stubGlobal("window", { DareHop: dh });
  vi.stubGlobal("document", { addEventListener() {}, hidden: false });
  const { platform } = await import("../src/platform/platform");
  const { store } = await import("../src/game/app");
  const ads = await import("../src/game/ads");
  await platform.init();
  await store.load();
  store.takeGuestCoins();
  return { platform, store, ...ads, scene: { input: { enabled: true } } };
}
const idle = () => new Promise((r) => setTimeout(r, 20));
beforeEach(() => void vi.unstubAllGlobals());

describe("login", () => {
  it("is offered to guests only, where DareHop can do it, and opens Get Coins to them", async () => {
    const login = async () => ({});
    expect((await start(fakeDareHop())).coinsOffered()).toBe(false);
    const guest = await start(fakeDareHop({ login }));
    expect([guest.loginOn(), guest.coinsOffered()]).toEqual([true, true]);
    expect((await start(fakeDareHop({ login, player: "signed_in" }))).loginOn()).toBe(false);
  });

  it("a login outside the game: no button, and coins stay in the guest save until the next start", async () => {
    const dh = fakeDareHop({ login: async () => ({}), stored: { coins: 40 } });
    const { store, loginOn } = await start(dh);
    dh.emit("player", { status: "signed_in", storage: "cloud", reloadRecommended: true });
    expect(loginOn()).toBe(false);
    store.addCoins(10);
    await store.save();
    expect(dh.value!.coins).toBe(50);
  });

  it("saves first; after a login this page writes nothing more and takes no taps", async () => {
    const dh = fakeDareHop({ login: async () => ({}) });
    const { store, logIn, scene, platform, adBusy } = await start(dh);
    store.addCoins(40);
    void store.save();
    expect(await logIn(scene)).toMatch(/Loading/);
    expect(dh.calls).toEqual(["set", "login"]);
    expect(dh.value!.coins).toBe(40);
    store.addCoins(5);
    void store.save();
    await idle();
    expect(dh.calls).toEqual(["set", "login"]);
    expect([platform.loginOpen, scene.input.enabled, adBusy()]).toEqual([true, false, true]);
  });

  it("cancelled or failed: what waited is written, and taps work again; a double tap asks once", async () => {
    for (const [code, words] of [["cancelled", /^$/], ["server_error", /try again/]] as const) {
      let t!: Awaited<ReturnType<typeof start>>;
      const dh = fakeDareHop({
        login: async () => {
          t.store.addCoins(7);
          void t.store.save();
          await idle();
          expect(dh.calls).toEqual(["login"]);
          throw Object.assign(new Error("x"), { code });
        },
      });
      t = await start(dh);
      const first = t.logIn(t.scene);
      expect(await t.logIn(t.scene)).toBeNull();
      expect(await first).toMatch(words);
      await idle();
      expect(dh.calls).toEqual(["login", "set"]);
      expect(dh.value!.coins).toBe(7);
      expect([t.platform.loginOpen, t.scene.input.enabled, t.adBusy()]).toEqual([false, true, false]);
    }
  });

  it("a game that can't be saved: no login, and saving goes on later", async () => {
    const dh = fakeDareHop({ login: async () => ({}) });
    const { store, logIn, scene } = await start(dh);
    dh.down = true;
    store.addCoins(40);
    await store.save();
    expect(await logIn(scene)).toMatch(/couldn't be saved/);
    expect([dh.calls, scene.input.enabled]).toEqual([[], true]);
    dh.down = false;
    await store.save();
    expect(dh.value!.coins).toBe(40);
  });

  it("gives up waiting for a save that never ends", async () => {
    const dh = fakeDareHop();
    const { store } = await start(dh);
    dh.storage.set = () => new Promise(() => {});
    void store.save();
    expect(await store.saveAndLock(30)).toBe(false);
  });
});

describe("Coins of a guest save", () => {
  const moved = () => fakeDareHop({ player: "signed_in", stored: { coins: 40, unlocked: 3 } });

  it("go to the balance with the write that empties them, and not again at the next start", async () => {
    const dh = moved();
    const { store } = await start(dh);
    expect(store.coins).toBe(140);
    await idle();
    expect([dh.coins, dh.value!.coins, dh.value!.unlocked, store.coins]).toEqual([140, 0, 3, 140]);
    const again = await start(dh);
    await idle();
    expect([dh.coins, dh.calls.length, again.store.coins]).toEqual([140, 1, 140]);
  });

  it("stay in the save of a guest, and a start without coins writes nothing", async () => {
    for (const o of [{ stored: { coins: 40 } }, {}, { player: "signed_in" as const }]) {
      const dh = fakeDareHop(o);
      await start(dh);
      await idle();
      expect(dh.calls).toEqual([]);
    }
  });

  it("another tab moved them first: not added again", async () => {
    const dh = moved();
    dh.before = () => {
      dh.value = { ...dh.value!, coins: 0, id: "other" };
      dh.revision++;
      dh.coins = 140;
    };
    const { store } = await start(dh);
    await idle();
    expect([dh.coins, dh.value!.coins]).toEqual([140, 0]);
    store.addCoins(10);
    await store.save();
    expect([dh.coins, store.coins]).toEqual([150, 150]);
  });

  it("another tab saved without moving them: added once", async () => {
    const dh = moved();
    dh.before = () => {
      dh.value = { ...dh.value!, unlocked: 5, id: "other" };
      dh.revision++;
    };
    const { store } = await start(dh);
    await idle();
    expect([dh.coins, dh.value!.coins, dh.value!.unlocked, store.coins]).toEqual([140, 0, 5, 140]);
  });

  it("the answer got lost: the next save doesn't add them again", async () => {
    const dh = moved();
    dh.loseAnswer = true;
    const { store } = await start(dh);
    await idle();
    store.addCoins(10);
    store.data.unlocked = 4;
    await store.save();
    expect([dh.coins, dh.value!.coins, dh.value!.unlocked, store.coins]).toEqual([150, 0, 4, 150]);
  });

  it("the answer got lost and another tab wrote after it: not added again", async () => {
    const dh = moved();
    dh.loseAnswer = true;
    const { store } = await start(dh);
    await idle();
    dh.value = { ...dh.value!, id: "other" };
    dh.revision++;
    await store.save();
    expect([dh.coins, dh.value!.coins]).toEqual([140, 0]);
  });
});

describe("no Log in button in the game", () => {
  it("the only Log in is the guest message in the Get Coins popups, in place of the packs", async () => {
    // @ts-ignore no Node types in this game
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = new URL("../src/", import.meta.url);
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts"));
    const withButton = files.filter((f) => /label: "Log in"/.test(readFileSync(new URL(f.replace(/\\/g, "/"), dir), "utf8")));
    expect(withButton.map((f) => f.replace(/\\/g, "/"))).toEqual(["ui/login.ts"]);
    const login = readFileSync(new URL("ui/login.ts", dir), "utf8");
    expect(login).toContain('"Log in to use Coins"');
    for (const f of files) expect(readFileSync(new URL(f.replace(/\\/g, "/"), dir), "utf8")).not.toMatch(/save your progress|Log in to buy/i);
    for (const scene of ["scenes/GarageScene.ts", "scenes/HudScene.ts"]) {
      const src = readFileSync(new URL(scene, dir), "utf8");
      // a guest's Get Coins popup: the login, then no packs
      expect(src).toMatch(/if \(loginOn\(\)\) \{\s*addLogin\([^)]*\)[^}]*(return|break);/);
    }
  });
  it("a guest's Log in saves first, then calls player.login(); a signed-in player gets no login", async () => {
    const dh = fakeDareHop({ login: () => new Promise(() => {}) });
    const t = await start(dh);
    t.store.addCoins(3);
    t.store.data.unlocked = 4;
    (t.store as any).unsaved = true; // a change not written yet
    void t.logIn(t.scene);
    await idle();
    expect(dh.calls).toEqual(["set", "login"]);
    expect(dh.value!.unlocked).toBe(4);
    const signed = fakeDareHop({ login: async () => ({}), player: "signed_in" });
    const s = await start(signed);
    expect([s.loginOn(), await s.logIn(s.scene)]).toEqual([false, null]);
    expect(signed.calls).not.toContain("login");
  });
});
