// Missions 11–25, older saves, and the daily chest.
import { describe, expect, it } from "vitest";
import { enemyDamageBonus } from "../src/core/constants";
import { CHEST_REWARDS, chestState, claimChest, dayNumber, defaultSave, fixSave, lastChestWeekDay, mergeSaves, type GameSave } from "../src/core/economy";
import { MISSIONS, MISSION_COUNT, WORLDS } from "../src/core/missions";
import { THEMES } from "../src/render/palette";
import { HALF_WIDTH } from "../src/core/terrain";

describe("missions", () => {
  it("25 missions, numbered in order, bosses at 5, 10, 15, 20 and 25", () => {
    expect(MISSION_COUNT).toBe(25);
    MISSIONS.forEach((m, i) => expect(m.n).toBe(i + 1));
    expect(MISSIONS.filter((m) => m.boss).map((m) => m.n)).toEqual([5, 10, 15, 20, 25]);
  });

  it("every world has a name and colours; worlds 5–7 have five missions each", () => {
    for (const m of MISSIONS) {
      expect(WORLDS[m.theme]).toBeTruthy();
      expect(THEMES[m.theme]).toBeTruthy();
    }
    for (const t of ["autumn", "marsh", "crystal"] as const) expect(MISSIONS.filter((m) => m.theme === t)).toHaveLength(5);
  });

  it("walls and props stay on the road", () => {
    for (const m of MISSIONS) {
      for (const c of m.cover) {
        expect(Math.abs(c.x) + c.w / 2).toBeLessThanOrEqual(HALF_WIDTH);
        expect(c.dz).toBeGreaterThan(0);
        expect(c.dz).toBeLessThan(m.distance);
      }
      for (const p of m.props) expect(Math.abs(p.x)).toBeLessThan(HALF_WIDTH);
    }
  });

  it("enemy damage: same as before up to mission 10, then a gentler climb", () => {
    for (let n = 1; n <= 10; n++) expect(enemyDamageBonus(n)).toBeCloseTo(0.4 * (n - 1));
    expect(enemyDamageBonus(11)).toBeCloseTo(3.8);
    expect(enemyDamageBonus(25)).toBeCloseTo(6.6);
  });
});

/** A save from the 10-mission version: arrays of 10, no chest fields. */
function oldSave(reached: number, beaten: number): GameSave {
  const s = defaultSave() as Partial<GameSave> & GameSave;
  s.stars = new Array(10).fill(0).map((_, i) => (i < beaten ? 2 : 0));
  s.fails = new Array(10).fill(0);
  s.reached = reached;
  delete (s as Partial<GameSave>).chestDay;
  delete (s as Partial<GameSave>).chestStreak;
  return s;
}

describe("older saves", () => {
  it("get one stars / fails slot per mission and the chest fields", () => {
    const s = fixSave(oldSave(4, 3));
    expect(s.stars).toHaveLength(MISSION_COUNT);
    expect(s.fails).toHaveLength(MISSION_COUNT);
    expect(s.reached).toBe(4);
    expect(s.chestDay).toBe(-1);
    expect(s.chestStreak).toBe(0);
  });

  it("a player who beat mission 10 moves on to mission 11", () => {
    expect(fixSave(oldSave(10, 10)).reached).toBe(11);
  });

  it("a player stuck on mission 10 stays on it", () => {
    expect(fixSave(oldSave(10, 9)).reached).toBe(10);
  });

  it("a save conflict with an old save keeps all 25 slots", () => {
    const mine = defaultSave();
    mine.stars[20] = 3;
    const m = mergeSaves(mine, oldSave(10, 10));
    expect(m.stars).toHaveLength(MISSION_COUNT);
    expect(m.stars[20]).toBe(3);
    expect(m.reached).toBe(11);
  });
});

describe("daily chest", () => {
  const D = 20000; // any day number

  it("a new player's chest is ready: day 1", () => {
    const s = defaultSave();
    expect(chestState(s, D)).toMatchObject({ ready: true, streak: 1, weekDay: 1, coins: CHEST_REWARDS[0] });
  });

  it("one chest per day", () => {
    const s = defaultSave();
    expect(claimChest(s, D)).toBe(CHEST_REWARDS[0]);
    expect(claimChest(s, D)).toBe(0);
    expect(chestState(s, D)).toMatchObject({ ready: false, streak: 2, weekDay: 2 });
    expect(lastChestWeekDay(s)).toBe(1);
  });

  it("days in a row climb the week row, day 8 starts it again", () => {
    const s = defaultSave();
    const got: number[] = [];
    for (let i = 0; i < 9; i++) got.push(claimChest(s, D + i));
    expect(got).toEqual([...CHEST_REWARDS, CHEST_REWARDS[0], CHEST_REWARDS[1]]);
    expect(s.chestStreak).toBe(9);
  });

  it("missing a day starts over at day 1", () => {
    const s = defaultSave();
    claimChest(s, D);
    claimChest(s, D + 1);
    claimChest(s, D + 2);
    expect(chestState(s, D + 4)).toMatchObject({ ready: true, streak: 1, weekDay: 1 });
  });

  it("setting the clock back never opens another chest", () => {
    const s = defaultSave();
    claimChest(s, D);
    expect(claimChest(s, D - 1)).toBe(0);
    expect(claimChest(s, D - 5)).toBe(0);
  });

  it("a save conflict keeps the later claim (no second chest on one day)", () => {
    const a = defaultSave();
    const b = defaultSave();
    claimChest(a, D);
    const m = mergeSaves(b, a);
    expect(m.chestDay).toBe(D);
    expect(chestState(m, D).ready).toBe(false);
    const m2 = mergeSaves(a, b);
    expect(m2.chestDay).toBe(D);
  });

  it("day numbers follow the local calendar", () => {
    const a = new Date(2026, 11, 8, 0, 5);
    const b = new Date(2026, 11, 8, 23, 55);
    const c = new Date(2026, 11, 9, 0, 5);
    expect(dayNumber(a)).toBe(dayNumber(b));
    expect(dayNumber(c)).toBe(dayNumber(a) + 1);
  });
});
