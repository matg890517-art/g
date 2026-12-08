/** npm test, part 2: save, coins (coinsDelta) and help rules. */
import { describe, expect, it } from "vitest";
import { Store, type Backend } from "../src/core/store";
import { levelReward, revivePrice } from "../src/core/economy";

class FakeBackend implements Backend {
  rev = 0;
  value: unknown = null;
  balance = 0;
  sets: { delta?: number }[] = [];
  failNextAnswer = false;
  constructor(public serverCoins = false) {}
  async get<T>() {
    return { value: this.value as T | null, revision: this.rev };
  }
  async set<T>(_k: string, value: T, expected: number, delta?: number) {
    if (expected !== this.rev) throw Object.assign(new Error("conflict"), { code: "save_conflict" });
    this.rev++;
    this.value = JSON.parse(JSON.stringify(value));
    this.sets.push({ delta });
    if (delta) this.balance = Math.max(0, this.balance + delta);
    if (this.failNextAnswer) {
      this.failNextAnswer = false;
      throw Object.assign(new Error("lost"), { code: "save_conflict" });
    }
    return { revision: this.rev, coins: this.serverCoins ? this.balance : undefined };
  }
  async getCoins() {
    return this.serverCoins ? this.balance : null;
  }
}

describe("save and coins", () => {
  it("TC9: a win saves stars, unlocks the next level, pays coins; it holds after reload", async () => {
    const be = new FakeBackend();
    const s = new Store(be);
    await s.load();
    const c = s.recordWin(1, 3);
    expect(c).toBe(levelReward(3, false));
    await s.save();
    const s2 = new Store(be);
    await s2.load();
    expect(s2.data.unlocked).toBe(2);
    expect(s2.data.stars[0]).toBe(3);
    expect(s2.coins).toBe(25);
  });

  it("boss levels pay double", () => {
    expect(levelReward(3, true)).toBe(2 * levelReward(3, false));
  });

  it("revive: first free, then 50, 100, 200", () => {
    expect([0, 1, 2, 3].map(revivePrice)).toEqual([0, 50, 100, 200]);
  });

  it("TC11: a tank can be bought only with enough coins", async () => {
    const s = new Store(new FakeBackend());
    await s.load();
    expect(s.buyTank("bastion")).toBe(false);
    s.addCoins(150);
    expect(s.buyTank("bastion")).toBe(true);
    expect(s.coins).toBe(0);
    expect(s.data.tank).toBe("bastion");
    expect(s.buyTank("bastion")).toBe(false);
  });

  it("skip is offered after 5 fails in a row, free, and unlocks the next level", async () => {
    const s = new Store(new FakeBackend());
    await s.load();
    for (let i = 0; i < 4; i++) s.recordFail(1);
    expect(s.canSkip(1)).toBe(false);
    s.recordFail(1);
    expect(s.canSkip(1)).toBe(true);
    const coins = s.coins;
    s.skip(1);
    expect(s.data.unlocked).toBe(2);
    expect(s.coins).toBe(coins);
  });

  it("DareHop coins: sends coinsDelta = earned − spent, once", async () => {
    const be = new FakeBackend(true);
    be.balance = 100;
    const s = new Store(be);
    await s.load();
    expect(s.coins).toBe(100);
    s.recordWin(1, 3); // +25
    s.spend(50);
    await s.save();
    expect(be.sets[0].delta).toBe(-25);
    expect(be.balance).toBe(75);
    expect(s.coins).toBe(75);
    await s.save();
    expect(be.sets[1].delta).toBe(0);
    expect(be.balance).toBe(75);
  });

  it("a write whose answer was lost is not counted twice", async () => {
    const be = new FakeBackend(true);
    be.balance = 0;
    const s = new Store(be);
    await s.load();
    s.addCoins(40);
    be.failNextAnswer = true;
    await s.save();
    expect(be.balance).toBe(40);
    expect(s.coins).toBe(40);
    await s.save();
    expect(be.balance).toBe(40);
  });

  it("a conflict with another device merges the best of both", async () => {
    const be = new FakeBackend();
    const a = new Store(be);
    await a.load();
    const b = new Store(be);
    await b.load();
    a.recordWin(1, 2);
    await a.save();
    b.recordWin(1, 3);
    b.recordWin(2, 1);
    await b.save();
    const c = new Store(be);
    await c.load();
    expect(c.data.stars.slice(0, 2)).toEqual([3, 1]);
    expect(c.data.unlocked).toBe(3);
    expect(c.coins).toBe(levelReward(2, false) + levelReward(3, false) + levelReward(1, false));
  });

  it("read-only (test switches) never writes", async () => {
    const be = new FakeBackend();
    const s = new Store(be);
    await s.load();
    s.readOnly = true;
    s.recordWin(1, 3);
    await s.save();
    expect(be.sets.length).toBe(0);
  });
});

describe("saves from before worlds 2–3", () => {
  it("a 10-level save opens with 30 levels and keeps its stars", async () => {
    const { normalize } = await import("../src/core/progress");
    const old = { v: 1, unlocked: 10, stars: [3, 3, 2, 3, 3, 1, 2, 3, 3, 2], fails: Array(10).fill(0), skipped: [], coins: 120, tanks: ["rookie", "bastion"], tank: "bastion", muted: false, played: true, id: "x" };
    const d = normalize(old);
    expect(d.stars.length).toBe(30);
    expect(d.stars.slice(0, 10)).toEqual(old.stars);
    expect(d.stars.slice(10).every((s) => s === 0)).toBe(true);
    expect(d.unlocked).toBe(11); // level 10 was cleared, so World 2 opens
    expect(d.tanks).toEqual(["rookie", "bastion"]);
  });

  it("a 10-level save that stopped before level 10 stays where it was", async () => {
    const { normalize } = await import("../src/core/progress");
    const d = normalize({ unlocked: 7, stars: [3, 2, 3, 1, 2, 3, 0, 0, 0, 0], skipped: [] });
    expect(d.unlocked).toBe(7);
  });
});
