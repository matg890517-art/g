// DareHop rule: a break ad follows a level only after some real play (20 s in the level).
import { describe, expect, it } from "vitest";
import { BREAK_MIN_MS, breakAllowed } from "../src/core/ad-wait";

describe("break ad after 20 s of play", () => {
  it("not before 20 s, from 20 s on, and not when the clock goes back", () => {
    expect(BREAK_MIN_MS).toBe(20_000);
    expect(breakAllowed(1_000, 20_999)).toBe(false);
    expect(breakAllowed(1_000, 21_000)).toBe(true);
    expect(breakAllowed(50_000, 10_000)).toBe(false);
  });
});
