// Login from the game (SDK 1.3): saved first, nothing written while or after it, and guest Coins reach DareHop once.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import { defaultSave, fixSave, mergeSaves, type GameSave } from "../src/core/economy";
import { Platform } from "../src/platform/darehop";
import { SaveStore } from "../src/platform/saveStore";

type Opts = { player?: "guest" | "signed_in"; stored?: Partial<GameSave> | null; login?: () => Promise<unknown> };

/** A fake DareHop: one save with revisions, and a Coin balance of 100. */
function fakeDareHop({ player = "guest", stored = null, login }: Opts = {}) {
  const fail = (code: string) => Object.assign(new Error(code), { code });
  const listeners: Record<string, (d: unknown) => void> = {};
  const dh = {
    mode: "host",
    coins: 100,
    value: (stored && { ...defaultSave(), ...stored }) as GameSave | null,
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
    economy: { getCoins: async () => ({ coins: dh.coins }) },
    storage: {
      get: async () => ({ value: dh.value && structuredClone(dh.value), revision: dh.revision }),
      set: async (_k: string, value: GameSave, o: { expectedRevision: number; coinsDelta?: number }) => {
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
        return { revision: dh.revision, ...(o.coinsDelta ? { coins: dh.coins } : {}) };
      },
    },
  };
  return dh;
}

/** The start of the game as main.ts does it, without the screen. */
async function start(dh: ReturnType<typeof fakeDareHop>) {
  vi.stubGlobal("window", { DareHop: dh });
  vi.stubGlobal("document", { addEventListener() {}, hidden: false });
  const platform = new Platform("voxel-volley");
  await platform.init();
  const save = new SaveStore<GameSave>(platform, defaultSave, mergeSaves);
  await save.load();
  fixSave(save.data);
  save.takeGuestCoins();
  return { platform, save };
}
const idle = () => new Promise((r) => setTimeout(r, 20));
afterEach(() => vi.unstubAllGlobals());

describe("login", () => {
  it("is offered to guests only, and only where DareHop can do it", async () => {
    const login = async () => ({});
    expect((await start(fakeDareHop())).platform.canLogin).toBe(false);
    expect((await start(fakeDareHop({ login }))).platform.canLogin).toBe(true);
    expect((await start(fakeDareHop({ login, player: "signed_in" }))).platform.canLogin).toBe(false);
  });

  it("a login outside the game: no button, and Coins stay in the guest save until the next start", async () => {
    const dh = fakeDareHop({ login: async () => ({}), stored: { coins: 40 } });
    const { platform, save } = await start(dh);
    dh.emit("player", { status: "signed_in", storage: "cloud", reloadRecommended: true });
    expect(platform.canLogin).toBe(false);
    save.addCoins(10);
    await save.save();
    expect(dh.value!.coins).toBe(50);
  });

  /** The App's login on a bare App: no screen, no WebGL. */
  async function bareApp(dh: ReturnType<typeof fakeDareHop>) {
    const { platform, save } = await start(dh);
    const app = Object.create(App.prototype);
    Object.assign(app, { platform, save, adBusy: false, popupLayer: { inert: false }, layer: { inert: false } });
    platform.event = vi.fn();
    return { app, save, platform, note: { textContent: "" } };
  }

  it("saves first; after a login this page writes nothing more and stays closed", async () => {
    const dh = fakeDareHop({ login: async () => ({}) });
    const { app, save, platform, note } = await bareApp(dh);
    save.addCoins(40);
    void save.save();
    await app.logIn(note);
    expect(dh.calls).toEqual(["set", "login"]);
    expect(dh.value!.coins).toBe(40);
    save.addCoins(5);
    void save.save();
    await idle();
    expect(dh.calls).toEqual(["set", "login"]);
    expect([platform.loginOpen, app.popupLayer.inert, app.layer.inert]).toEqual([true, true, true]);
  });

  it("cancelled or failed: what waited is written, and the buttons work again", async () => {
    for (const [code, words] of [["cancelled", /^$/], ["server_error", /try again/]] as const) {
      let save!: SaveStore<GameSave>;
      const dh = fakeDareHop({
        login: async () => {
          save.addCoins(7);
          void save.save();
          await idle();
          expect(dh.calls).toEqual(["login"]);
          throw Object.assign(new Error("x"), { code });
        },
      });
      const b = await bareApp(dh);
      save = b.save;
      await b.app.logIn(b.note);
      await idle();
      expect(dh.calls).toEqual(["login", "set"]);
      expect(dh.value!.coins).toBe(7);
      expect([b.platform.loginOpen, b.app.popupLayer.inert]).toEqual([false, false]);
      expect(b.note.textContent).toMatch(words);
    }
  });

  it("a game that can't be saved: no login, and saving goes on later", async () => {
    const dh = fakeDareHop({ login: async () => ({}) });
    const { app, save, note } = await bareApp(dh);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    dh.down = true;
    save.addCoins(40);
    await save.save();
    await app.logIn(note);
    expect(dh.calls).toEqual([]);
    expect(note.textContent).toMatch(/couldn't be saved/);
    dh.down = false;
    await save.save();
    expect(dh.value!.coins).toBe(40);
  });

  it("gives up waiting for a save that never ends", async () => {
    const dh = fakeDareHop();
    const { save } = await start(dh);
    dh.storage.set = () => new Promise(() => {});
    void save.save();
    expect(await save.saveAndLock(30)).toBe(false);
  });

  it("starting the game writes nothing", async () => {
    for (const player of ["guest", "signed_in"] as const) {
      const dh = fakeDareHop({ player });
      await start(dh);
      await idle();
      expect(dh.calls).toEqual([]);
    }
  });
});

describe("Coins of a guest save", () => {
  const moved = (o: Opts = {}) => fakeDareHop({ player: "signed_in", stored: { coins: 40, reached: 3 }, ...o });

  it("go to the balance with the write that empties them, and not again at the next start", async () => {
    const dh = moved();
    const { save } = await start(dh);
    expect(save.coins).toBe(140);
    await idle();
    expect([dh.coins, dh.value!.coins, dh.value!.reached, save.coins]).toEqual([140, 0, 3, 140]);
    await start(dh);
    await idle();
    expect([dh.coins, dh.calls.length]).toEqual([140, 1]);
  });

  it("stay in the save of a guest", async () => {
    const dh = fakeDareHop({ stored: { coins: 40 } });
    const { save } = await start(dh);
    await idle();
    expect([save.coins, dh.calls.length]).toEqual([40, 0]);
  });

  it("another tab moved them first: not added again", async () => {
    const dh = moved();
    dh.before = () => {
      dh.value!.coins = 0;
      dh.revision++;
      dh.coins = 140;
    };
    const { save } = await start(dh);
    await idle();
    expect([dh.coins, dh.value!.coins]).toEqual([140, 0]);
    save.addCoins(10);
    await save.save();
    expect([dh.coins, save.coins]).toEqual([150, 150]);
  });

  it("another tab saved without moving them: added once", async () => {
    const dh = moved();
    dh.before = () => {
      dh.value!.reached = 5;
      dh.revision++;
    };
    const { save } = await start(dh);
    await idle();
    expect([dh.coins, dh.value!.coins, dh.value!.reached, save.coins]).toEqual([140, 0, 5, 140]);
  });

  it("the answer got lost: the next save doesn't add them again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const dh = moved();
    dh.loseAnswer = true;
    const { save } = await start(dh);
    await idle();
    save.addCoins(10);
    save.data.reached = 4;
    await save.save();
    expect([dh.coins, dh.value!.coins, dh.value!.reached, save.coins]).toEqual([150, 0, 4, 150]);
  });

  it("the answer got lost and another tab wrote after it: not added again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const dh = moved();
    dh.loseAnswer = true;
    const { save } = await start(dh);
    await idle();
    dh.value = { ...dh.value!, _wid: "other" };
    dh.revision++;
    await save.save();
    expect([dh.coins, dh.value!.coins]).toEqual([140, 0]);
  });

  it("the save could not be loaded at the start: moved at the first write", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const dh = moved();
    const get = dh.storage.get;
    dh.storage.get = async () => Promise.reject(new Error("x"));
    const { save } = await start(dh);
    dh.storage.get = get;
    save.addCoins(10);
    await save.save();
    expect([dh.coins, dh.value!.coins, save.coins]).toEqual([150, 0, 150]);
  });
});

describe("Log in only from the Coin counter", () => {
  async function bare(dh: ReturnType<typeof fakeDareHop>) {
    const { platform, save } = await start(dh);
    const app = Object.create(App.prototype);
    Object.assign(app, { platform, save, adBusy: false, popupLayer: { inert: false }, layer: { inert: false } });
    platform.event = vi.fn();
    return { app, save, platform };
  }
  it("a guest's Log in saves first, then calls player.login(); cancelled closes the popup", async () => {
    const dh = fakeDareHop({ login: async () => Promise.reject(Object.assign(new Error("x"), { code: "cancelled" })) });
    const { app, save } = await bare(dh);
    save.addCoins(9);
    void save.save();
    const close = vi.fn();
    const note = { textContent: "" };
    await app.logIn(note, close);
    expect(dh.calls.slice(0, 2)).toEqual(["set", "login"]);
    expect([close.mock.calls.length, note.textContent]).toEqual([1, ""]);
  });
  it("the guest message stands in place of the packs; a signed-in player gets the packs; no other Log in", () => {
    const src = readFileSync("src/app.ts", "utf8");
    expect(src).toMatch(/if \(this\.platform\.canLogin\) packs\.replaceWith\(this\.loginOffer\([^;]*;\s*else void this\.fillPacks\(packs\);/);
    expect(src).toContain('"Log in to use Coins"');
    expect(src.match(/btn\("Log in"/g)?.length).toBe(1);
    expect(src).not.toMatch(/save your progress|Log in to buy|LOGIN_NOTE/i);
  });
});
