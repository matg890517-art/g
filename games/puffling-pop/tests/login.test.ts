/** Log in from the Coins popup (1.4), and the Coins of a guest save becoming DareHop Coins exactly once. A fake DareHop. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { coinsPopupKind, GUEST_COINS_LINE, loginRows } from "../src/logic/coins-layout";

type Save = { coins?: number; stars?: Record<number, number>; starter?: boolean; wid?: string } & Record<string, unknown>;
let platform: (typeof import("../src/platform/platform"))["platform"];
let store: (typeof import("../src/game/save"))["store"];
let ads: (typeof import("../src/game/ads"))["ads"];

const error = (code: string) => Object.assign(new Error(code), { code });
const settle = () => new Promise((r) => setTimeout(r, 20));
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** One save with revisions, and a Coin balance (guests have none). */
function fake(o: { guest?: boolean; value?: Save | null; login?: (() => Promise<unknown>) | null } = {}) {
  const on: Record<string, (d?: unknown) => void> = {};
  const calls: string[] = [];
  const db = { value: o.value ?? null, revision: o.value ? 1 : 0, coins: 100 };
  const next = { before: null as null | (() => void), loseAnswer: false, fail: false, getFails: false };
  const sdk = {
    mode: "host", on: (n: string, f: (d?: unknown) => void) => { on[n] = f; },
    init: async () => ({
      environment: "portal", capabilities: ["economy.balance.read", "economy.exchange"],
      player: { status: o.guest ? "guest" : "signed_in" }, settings: { muted: false },
    }),
    player: o.login ? { login: () => { calls.push("login"); return o.login!(); } } : {},
    game: { loading() {}, gameplayStart() {}, gameplayStop() {} },
    analytics: { event: async () => undefined },
    economy: { getCoins: async () => ({ coins: db.coins }) },
    storage: {
      get: async () => { if (next.getFails) { next.getFails = false; throw error("network_error"); } return copy({ value: db.value, revision: db.revision }); },
      set: async (_k: string, value: Save, w: { expectedRevision: number; coinsDelta?: number }) => {
        next.before?.();
        next.before = null;
        if (next.fail) throw error("server_error");
        if (w.expectedRevision !== db.revision) throw error("save_conflict");
        db.value = copy(value);
        db.revision++;
        if (!o.guest) db.coins += w.coinsDelta ?? 0;
        calls.push("set");
        if (next.loseAnswer) { next.loseAnswer = false; throw error("network_error"); }
        return { revision: db.revision, ...(o.guest ? {} : { coins: db.coins }) };
      },
    },
  };
  vi.stubGlobal("window", { DareHop: sdk });
  return { db, next, calls, on };
}

/** Starts the game's save as main.ts does. */
async function start() {
  vi.resetModules();
  ({ platform } = await import("../src/platform/platform"));
  ({ store } = await import("../src/game/save"));
  ({ ads } = await import("../src/game/ads"));
  await platform.init();
  await store.load();
  await settle();
}

beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

const played = (coins: number, more: Save = {}): Save => ({ v: 1, stars: { 1: 3 }, best: { 1: 900 }, skipped: [], fails: {}, coins, starter: true, tips: [], sound: true, wid: "other", ...more });

describe("login only from the Coin counter", () => {
  it("a guest who opens the Coins popup sees Log in in place of the packs; signed in sees the packs", async () => {
    fake({ guest: true, login: async () => ({}) });
    await start();
    expect(coinsPopupKind(platform.canLogin)).toBe("login");
    expect(GUEST_COINS_LINE).toBe("Log in to use Coins.");
    fake({ guest: false, login: async () => ({}) });
    await start();
    expect(coinsPopupKind(platform.canLogin)).toBe("packs");
    expect(coinsPopupKind(true, true)).toBe("packs"); // editor test
  });

  it("Log in saves first, then calls DareHop's player.login()", async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await start();
    store.win(1, 1, 10);
    await ads.logIn();
    expect(f.calls).toEqual(["set", "login"]);
  });

  it("no other Log in in the game: player.login() is called only from ads.logIn (the Coins popup)", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const files = (d: string): string[] => readdirSync(d).flatMap((n) => statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]);
    const src = files("src").filter((f) => f.endsWith(".ts"));
    const users = src.filter((f) => /platform\.login\(|ads\.logIn\(/.test(readFileSync(f, "utf8")));
    expect(users.map((f) => f.replace(/\\/g, "/")).sort()).toEqual(["src/game/ads.ts", "src/game/popup.ts"]);
    const logIns = src.flatMap((f) => readFileSync(f, "utf8").match(/, "Log in",/g) ?? []);
    expect(logIns.length).toBe(1); // the button in the Coins popup
  });
});

describe("login", () => {
  it("only for guests, and only where DareHop can do it", async () => {
    for (const [guest, login, can] of [[true, async () => ({}), true], [true, null, false], [false, async () => ({}), false]] as const) {
      fake({ guest, login });
      await start();
      expect(platform.canLogin).toBe(can);
    }
  });

  it("saves first; after a login this page writes nothing more and shows no reload question", async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await start();
    const asked = vi.fn();
    platform.on("player", asked);
    store.win(1, 3, 900);
    expect(await ads.logIn()).toEqual({ done: true, message: "" });
    f.on.player({ reloadRecommended: true, status: "signed_in" });
    store.win(2, 3, 900);
    await settle();
    expect(f.calls).toEqual(["set", "login"]);
    expect(f.db.value).toMatchObject({ coins: 80, stars: { 1: 3 } });
    expect(asked).not.toHaveBeenCalled();
    expect(await ads.logIn()).toBeNull();
  });

  it("closed or failed: what waited is written, and saving goes on", async () => {
    let code = "cancelled";
    const f = fake({ guest: true, login: async () => { store.win(1, 1, 10); await settle(); expect(f.calls).toEqual(["login"]); throw error(code); } });
    await start();
    expect(await ads.logIn()).toEqual({ done: false, message: "" });
    await settle();
    expect(f.calls).toEqual(["login", "set"]);
    expect([platform.loginOpen, ads.busy]).toEqual([false, false]);
    code = "server_error";
    f.calls.length = 0;
    expect((await ads.logIn())?.message).toMatch(/try again/);
  });

  it("no login when the game can't be saved", async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await start();
    f.next.fail = true;
    store.win(1, 1, 10);
    expect((await ads.logIn())?.message).toMatch(/couldn't be saved/);
    expect(f.calls).toEqual([]);
    f.next.fail = false;
    expect((await ads.logIn())?.done).toBe(true);
    expect(f.calls).toEqual(["set", "login"]);
  });

  it("one at a time with an ad, and no taps meanwhile", async () => {
    let close = () => undefined as void;
    fake({ guest: true, login: () => new Promise((_r, no) => { close = () => no(error("cancelled")); }) });
    await start();
    const locks: boolean[] = [];
    ads.lockInput = (on) => locks.push(on);
    const first = ads.logIn();
    expect(await ads.logIn()).toBeNull();
    expect(await ads.coins()).toBeNull();
    await settle();
    close();
    await first;
    expect(locks).toEqual([true, false]);
  });

  it.each([true, false])("popup rows do not overlap and fit the screen (Coin ad: %s)", (ad) => {
    const at = loginRows(ad);
    const line = 0.36 * 1.6;
    expect(at.login - 0.55).toBeGreaterThan(ad ? 3.9 + 0.3 : 1.6 + 0.6);
    expect(at.note).toBeGreaterThan(at.login + 0.55);
    const general = at.height - 2.4; // two lines, centred, above Close
    expect(general - line).toBeGreaterThan(at.note + 4 * line);
    expect(at.height - 1.1 - 0.525).toBeGreaterThan(general + line);
    expect(at.height).toBeLessThan(12.6); // the Coins popup with packs
  });
});

describe("the welcome gift", () => {
  it.each([true, false])("an unplayed game writes no save, and the gift goes out with the first one (guest: %s)", async (guest) => {
    const f = fake({ guest });
    await start();
    f.on.pause({ reason: "hidden" });
    await settle();
    expect(f.calls).toEqual([]);
    expect(store.coins).toBe(guest ? 50 : 150);
    store.win(1, 1, 10);
    await settle();
    expect([store.coins, f.calls.length]).toEqual([guest ? 60 : 160, 1]);
    await start();
    expect(store.coins).toBe(guest ? 60 : 160);
  });

  it.each([true, false])("not twice when two tabs start a new game (guest: %s)", async (guest) => {
    const f = fake({ guest });
    await start();
    f.next.before = () => { f.db.value = played(guest ? 80 : 0); f.db.revision++; if (!guest) f.db.coins = 180; };
    store.win(2, 1, 10);
    await settle();
    expect(store.coins).toBe(guest ? 90 : 190);
    expect(store.p.stars).toEqual({ 1: 3, 2: 1 });
  });
});

describe("Coins earned as a guest become DareHop Coins once", () => {
  it("in the write that empties them, and not again at the next start", async () => {
    const f = fake({ value: played(40) });
    await start();
    expect([f.db.coins, f.db.value?.coins, store.coins, f.calls.length]).toEqual([140, 0, 140, 1]);
    await start();
    expect([f.db.coins, store.coins, f.calls.length]).toEqual([140, 140, 1]);
  });

  it("another tab moved them first", async () => {
    const f = fake({ value: played(40) });
    f.next.before = () => { f.db.value = played(0); f.db.revision++; f.db.coins = 140; };
    await start();
    expect([f.db.coins, store.coins]).toEqual([140, 140]);
  });

  it("another writer had not moved them: they still count once", async () => {
    const f = fake({ value: played(40) });
    f.next.before = () => { f.db.value = played(45, { stars: { 1: 3, 2: 2 } }); f.db.revision++; };
    await start();
    expect([f.db.coins, store.coins, f.db.value?.coins]).toEqual([145, 145, 0]);
    expect(f.db.value?.stars).toEqual({ 1: 3, 2: 2 });
  });

  it("the answer was lost: the next save does not add them again", async () => {
    const f = fake({ value: played(40) });
    f.next.loseAnswer = true;
    await start();
    expect(f.db.coins).toBe(140);
    store.win(2, 1, 10);
    await settle();
    expect([f.db.coins, store.coins, f.calls.length]).toEqual([150, 150, 2]);
  });

  it("the write never arrived: the next save adds them", async () => {
    const f = fake({ value: played(40) });
    f.next.fail = true;
    await start();
    f.next.fail = false;
    store.win(2, 1, 10);
    await settle();
    expect([f.db.coins, store.coins]).toEqual([150, 150]);
  });

  it("the save could not be read at the start: nothing is lost, and no second gift", async () => {
    const f = fake({ value: played(40) });
    f.next.getFails = true;
    await start();
    store.win(2, 1, 10);
    await settle();
    expect([f.db.coins, f.db.value?.coins]).toEqual([150, 0]);
    expect(f.db.value?.stars).toEqual({ 1: 3, 2: 1 });
  });
});
