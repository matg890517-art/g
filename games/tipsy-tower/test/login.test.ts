/*
 * login.test.ts — login from the game (SDK 1.3): save first, write nothing after it, and the Coins of a guest save
 * reach the DareHop balance exactly once. Also: no save for a player who only opened the game.
 */
import { describe, expect, it, vi } from "vitest";
// @ts-ignore no Node types in this game
import { readFileSync } from "node:fs";
import { mergeProgress, newProgress, type Progress } from "../src/core/progress";
import { LocalSdk, memoryStore, ShellError } from "../src/darehop/local-sdk";
import { Platform } from "../src/darehop/platform";
import { SaveStore } from "../src/darehop/save";
import { Game } from "../src/game";

const lost = () => new ShellError("network_error", "lost");
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const saved = (coins: number, sid = "old") => ({ v: 1, sid, coins, data: { ...newProgress(), unlocked: 4 } });

/** A fake DareHop: one save with revisions, a Coin balance, and a login window. */
class Host extends LocalSdk {
  balance = 100;
  revision = 0;
  calls: string[] = [];
  /** Runs inside the next storage.set, before it is checked. */
  before: (() => void) | null = null;
  /** For the coming writes: "lose" stores it but loses the answer, "drop" loses the write too. */
  fate: ("lose" | "drop")[] = [];
  player?: { login(): Promise<unknown> };
  constructor(private guest: boolean, public value: any = null, login?: () => Promise<unknown>) {
    super("t", memoryStore());
    if (value) this.revision = 1;
    if (login) this.player = { login: () => { this.calls.push("login"); return login(); } };
    (this as any).storage = {
      get: async () => ({ key: "progress", value: structuredClone(this.value), revision: this.revision }),
      set: async (key: string, v: unknown, o: { expectedRevision?: number; coinsDelta?: number } = {}) => {
        const f = this.before; this.before = null; f?.();
        const fate = this.fate.shift();
        if (fate === "drop") throw lost();
        if (o.expectedRevision !== this.revision) { if (fate === "lose") throw lost(); throw new ShellError("save_conflict", "x"); }
        this.value = structuredClone(v); this.revision++; this.calls.push("set");
        if (!this.guest) this.balance += o.coinsDelta ?? 0;
        if (fate === "lose") throw lost();
        return { key, revision: this.revision, ...(this.guest ? {} : { coins: this.balance }) };
      },
    };
    (this as any).economy = { ...this.economy, getCoins: async () => ({ coins: this.balance }) };
  }
  async init() {
    const i = await super.init();
    return { ...i, environment: "portal" as const, player: { id: "p", status: this.guest ? "guest" as const : "signed_in" as const, storage: this.guest ? "local" as const : "cloud" as const },
      capabilities: [...i.capabilities, "economy.balance.read" as const] };
  }
}
async function start(sdk: Host) {
  const platform = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
  const save = new SaveStore<Progress>(platform, { version: 1, defaults: newProgress, merge: mergeProgress, debounceMs: 0 });
  await save.load();
  return { platform, save };
}

describe("login", () => {
  it("is offered to guests only, and only where DareHop can do it", async () => {
    const login = async () => {};
    expect((await start(new Host(true, null, login))).platform.canLogin).toBe(true);
    expect((await start(new Host(true))).platform.canLogin).toBe(false);
    expect((await start(new Host(false, null, login))).platform.canLogin).toBe(false);
    expect((await Platform.create({ gameId: "t", sdk: new LocalSdk("t", memoryStore()) })).canLogin).toBe(false);
  });
  it("saves first; after it this page writes nothing more", async () => {
    const host = new Host(true, null, async () => {}), { save } = await start(host);
    save.earn(20);
    expect(await save.login()).toBeNull();
    expect(host.calls).toEqual(["set", "login"]);
    expect(host.value.coins).toBe(20);
    save.earn(5); await save.flush(); await settle();     // the old page is being closed
    expect(host.calls).toEqual(["set", "login"]);
    expect(save.loginOpen).toBe(true);
  });
  it("closed or failed: what waited is written, and saving works again", async () => {
    let code: "cancelled" | "server_error" = "cancelled";
    const host: Host = new Host(true, null, async () => { save.earn(5); await save.flush(); await settle(); throw new ShellError(code, "x"); });
    const { save } = await start(host);
    expect(await save.login()).toBe("");
    await settle();
    expect(host.calls).toEqual(["login", "set"]);
    expect(host.value.coins).toBe(5);
    expect(save.loginOpen).toBe(false);
    code = "server_error";
    expect(await save.login()).toMatch(/try again/);
  });
  it("does not open when the progress can't be saved", async () => {
    const host = new Host(true, null, async () => {}), { save } = await start(host);
    save.earn(5); host.fate = ["drop"];
    expect(await save.login()).toMatch(/couldn't be saved/);
    (host as any).storage.set = () => new Promise(() => {});  // no answer at all: 3 s, then give up
    expect(await save.login()).toMatch(/couldn't be saved/);
    expect(host.calls).toEqual([]);
  });
  it("the popup stays shut to taps after a login, closes when cancelled, shows an error, and waits for a running ad", async () => {
    for (const [answer, busy] of [[null, [[true]]], ["", [[true], [false]]], ["Login didn't work.", [[true], [false]]]] as const) {
      const ui = { setLoginAsk: vi.fn(), setCoinsBusy: vi.fn(), popup: vi.fn() }, login = vi.fn(async () => answer);
      const game = Object.create(Game.prototype) as Game;
      Object.assign(game, { shell: { platform: { canLogin: true, event: vi.fn(), setMenuPause: vi.fn() }, save: { login } }, ui, adBusy: true, test: null });
      await game.login();
      expect(login).not.toHaveBeenCalled();
      game.adBusy = false;
      await Promise.all([game.login(), game.login()]);
      expect(login).toHaveBeenCalledOnce();
      expect(ui.setCoinsBusy.mock.calls).toEqual(busy);
      if (answer === "") { expect(ui.popup).toHaveBeenCalledWith(null); expect(ui.setLoginAsk).not.toHaveBeenCalled(); }
      else expect(ui.setLoginAsk.mock.lastCall![0]).toMatch(answer === null ? /Loading/ : /didn't work/);
    }
  });
});

/** Game.openCoins over a real platform and save: the UI calls only. */
async function coinsPopup(host: Host, shop: boolean) {
  const { platform, save } = await start(host);
  (host as any).economy = { ...host.economy, getPackages: async () => ({ packages: [{ id: "p1", title: "Pack", coins: 100 }] }) };
  const ui = { coins: vi.fn(), setLoginAsk: vi.fn(), setCoinAd: vi.fn(), setAdHint: vi.fn(), setCoinsBusy: vi.fn(), isOpen: () => false };
  const game = Object.create(Game.prototype) as Game;
  Object.assign(game, { shell: { platform, save, switches: { autoplay: false } }, ui, adBusy: false, test: null, help: { hintPrice: 30 } });
  await game.openCoins(shop);
  return { ui, game, save };
}

describe("Coin counter (Shop / + / Need more Coins)", () => {
  it("a guest gets 'Log in to use Coins' in place of the packs, from every Coins popup", async () => {
    for (const shop of [true, false]) {
      const { ui } = await coinsPopup(new Host(true, null, async () => {}), shop);
      expect(ui.setLoginAsk).toHaveBeenLastCalledWith("");
      expect(ui.coins.mock.lastCall![2]).toEqual([]);
    }
  });
  it("the guest's Log in saves first, then opens DareHop's login", async () => {
    const host = new Host(true, null, () => new Promise(() => {}));
    const { game, save } = await coinsPopup(host, true);
    save.update((d) => { d.unlocked = 7; });
    void game.login();
    await settle();
    expect(host.calls).toEqual(["set", "login"]);
    expect(host.value.data.unlocked).toBe(7);
  });
  it("a signed-in player gets the packs, no login", async () => {
    const host = new Host(false, null, async () => {});
    (host as any).init = async () => { const i = await Host.prototype.init.call(host); return { ...i, capabilities: [...i.capabilities, "economy.exchange"] }; };
    const { ui } = await coinsPopup(host, true);
    expect(ui.setLoginAsk).toHaveBeenLastCalledWith(null);
    expect(ui.coins.mock.lastCall![2]).toEqual([{ id: "p1", title: "Pack", coins: 100 }]);
    expect(host.calls).not.toContain("login");
  });
  it("no in-game Log in button anywhere but the guest message in the Coins popup", () => {
    const ui = readFileSync(new URL("../src/ui/ui.ts", import.meta.url), "utf8");
    expect(ui.match(/data-a="login"/g)?.length).toBe(1);
    expect(ui).toMatch(/id="login-ask"[\s\S]*Log in to use Coins[\s\S]*data-a="login"/);
    expect(ui).not.toMatch(/offer-login|save your progress/i);
  });
});

describe("Coins of a guest save, at the first start with DareHop Coins", () => {
  it("move to the balance with the write that empties them, once (older saves too)", async () => {
    const host = new Host(false, saved(80)), { save } = await start(host);
    expect(save.coins).toBe(180);
    await settle();
    expect([host.balance, host.value.coins, host.value.data.unlocked, save.coins]).toEqual([180, 0, 4, 180]);
    const again = await start(host); await again.save.flush(); await settle();
    expect([host.balance, again.save.coins]).toEqual([180, 180]);
    expect(host.calls).toEqual(["set"]);
  });
  it("another tab moved them first: not added again", async () => {
    const host = new Host(false, saved(80));
    host.before = () => { host.value = saved(0, "other"); host.revision = 2; host.balance = 180; };
    const { save } = await start(host); await settle();
    expect([host.balance, save.coins]).toEqual([180, 180]);
  });
  it("another tab saved without moving them: added once, with what that save holds", async () => {
    const host = new Host(false, saved(80));
    host.before = () => { host.value = saved(85, "other"); host.revision = 2; };
    const { save } = await start(host); await settle();
    expect([host.balance, host.value.coins, save.coins]).toEqual([185, 0, 185]);
  });
  it("answers got lost, once or twice in a row: not added twice", async () => {
    for (const fate of [["lose"], ["lose", "lose"], ["drop", "lose"]] as ("lose" | "drop")[][]) {
      const host = new Host(false, saved(80)); host.fate = [...fate];
      const { save } = await start(host); await settle();
      for (let i = 0; i < 2; i++) { save.earn(5); await save.flush(); }
      expect([host.balance, save.coins, host.value.coins], fate.join()).toEqual([190, 190, 0]);
    }
  });
  it("two guest tabs: Coins of both add up", async () => {
    const host = new Host(true, saved(80)), a = await start(host), b = await start(host);
    a.save.spend(30); await a.save.flush();
    b.save.earn(5); await b.save.flush();
    expect([host.value.coins, b.save.coins]).toEqual([55, 55]);
  });
});

describe("no empty save", () => {
  it("opening and closing the game writes nothing", async () => {
    for (const guest of [true, false]) {
      const host = new Host(guest), { save } = await start(host);
      await save.flush(); await settle();
      expect(host.calls).toEqual([]);
    }
  });
});
