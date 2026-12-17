/*
 * Login from the game (SDK 1.3, platform.ts): the game is saved first, nothing is saved while the player logs in, and
 * the coins of a guest save become DareHop Coins exactly once.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Platform = typeof import("../src/platform")["platform"];
type Stored = { value: Record<string, unknown> | null; revision: number };

/** A fake DareHop: one save with revisions, and a Coin balance. */
function fakeDareHop(stored: Stored, login?: () => Promise<unknown>) {
  const calls: string[] = [];
  const dh = {
    coins: 100,
    /** Runs inside the next storage.set, before it is checked. */
    before: null as null | (() => void),
    /** The next storage.set is stored, but its answer is lost. */
    loseAnswer: false,
    player: login ? { login: () => { calls.push("login"); return login(); } } : {},
    storage: {
      get: async () => ({ value: stored.value, revision: stored.revision }),
      set: async (_k: string, value: Record<string, unknown>, o: { expectedRevision: number; coinsDelta?: number }) => {
        dh.before?.();
        dh.before = null;
        if (o.expectedRevision !== stored.revision) throw Object.assign(new Error("x"), { code: "save_conflict", details: { currentRevision: stored.revision } });
        stored.value = JSON.parse(JSON.stringify(value));
        stored.revision++;
        dh.coins += o.coinsDelta ?? 0;
        calls.push("set");
        if (dh.loseAnswer) { dh.loseAnswer = false; throw Object.assign(new Error("x"), { code: "network_error", retryable: true }); }
        return { revision: stored.revision, coins: dh.coins };
      },
    },
  };
  return { dh, calls };
}

let platform: Platform;
/** Connects a fresh platform to the fake. */
function connect(dh: unknown, at: Partial<{ revision: number; coinBase: number; coinsOn: boolean; signedIn: boolean }> = {}) {
  Object.assign(platform as unknown as Record<string, unknown>, { dh, ...at });
}

beforeEach(async () => {
  vi.resetModules();
  ({ platform } = await import("../src/platform"));
});

describe("login", () => {
  it("is offered only to guests, and only when DareHop can do it", () => {
    expect(platform.canLogin).toBe(false);
    connect(fakeDareHop({ value: null, revision: 0 }).dh);
    expect(platform.canLogin).toBe(false);
    connect(fakeDareHop({ value: null, revision: 0 }, async () => ({})).dh);
    expect(platform.canLogin).toBe(true);
    connect(fakeDareHop({ value: null, revision: 0 }, async () => ({})).dh, { signedIn: true });
    expect(platform.canLogin).toBe(false);
  });

  it("saves first, and after a login this page saves nothing more", async () => {
    const stored: Stored = { value: null, revision: 0 };
    const { dh, calls } = fakeDareHop(stored, async () => ({ status: "signed_in" }));
    connect(dh);
    platform.save("k", { coins: 40 });
    expect(await platform.login("k")).toBe(null);
    expect(calls).toEqual(["set", "login"]);
    platform.save("k", { coins: 40 }); // the page closes (pagehide)
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual(["set", "login"]);
    expect(platform.loginOpen).toBe(true);
  });

  it("closed or failed: the game goes on and saves again", async () => {
    const stored: Stored = { value: null, revision: 0 };
    let code = "cancelled";
    const { dh, calls } = fakeDareHop(stored, async () => { platform.save("k", { moves: 2 }); throw Object.assign(new Error("x"), { code }); });
    connect(dh);
    expect(await platform.login("k")).toBe("");
    await vi.waitFor(() => expect(stored.value).toMatchObject({ moves: 2 }));
    expect(calls).toEqual(["login", "set"]);
    expect(platform.loginOpen).toBe(false);
    code = "server_error";
    expect(await platform.login("k")).toMatch(/try again/);
  });
});

describe("coins of a guest save", () => {
  const boot = (dh: unknown) => {
    connect(dh, { revision: 1, coinBase: 100, coinsOn: true, signedIn: true });
    platform.takeSavedCoins(40);
    platform.save("k", { coins: 0 });
  };

  it("go to the DareHop balance with the save that empties them", async () => {
    const stored: Stored = { value: { coins: 40 }, revision: 1 };
    const { dh } = fakeDareHop(stored);
    boot(dh);
    expect(platform.coins).toBe(140);
    await vi.waitFor(() => expect(dh.coins).toBe(140));
    expect(stored.value).toMatchObject({ coins: 0 });
    await vi.waitFor(() => expect(platform.coins).toBe(140));
  });

  it("another tab already moved them: not added again", async () => {
    const stored: Stored = { value: { coins: 40 }, revision: 1 };
    const { dh, calls } = fakeDareHop(stored);
    dh.before = () => { stored.value = { coins: 0 }; stored.revision = 2; dh.coins = 140; };
    boot(dh);
    await vi.waitFor(() => expect(calls).toEqual(["set"]));
    expect(dh.coins).toBe(140);
  });

  it("another tab saved without moving them: still added once", async () => {
    const stored: Stored = { value: { coins: 40 }, revision: 1 };
    const { dh, calls } = fakeDareHop(stored);
    dh.before = () => { stored.revision = 2; };
    boot(dh);
    await vi.waitFor(() => expect(calls).toEqual(["set"]));
    expect(dh.coins).toBe(140);
  });

  it("the answer got lost: not added again on the next try", async () => {
    const stored: Stored = { value: { coins: 40 }, revision: 1 };
    const { dh, calls } = fakeDareHop(stored);
    dh.loseAnswer = true;
    boot(dh);
    await vi.waitFor(() => expect(calls).toEqual(["set"]));
    platform.save("k", { coins: 0, moves: 1 });
    await vi.waitFor(() => expect(calls).toEqual(["set", "set"]));
    expect(dh.coins).toBe(140);
    expect(platform.coins).toBe(140);
  });
});
