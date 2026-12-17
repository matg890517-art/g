import { describe, expect, it } from "vitest";
import { BACK_H, LOGIN_H, loginLayout, shopLayout } from "../src/core/shopLayout";

describe("Coins popup rows", () => {
  it.each([true, false])("never overlap (Coin ad: %s)", (ad) => {
    const at = shopLayout(ad);
    const above = ad ? at.ad + 38 + 12 : at.info + 24; // the line under the ad button, or a two-line balance text
    expect(at.packs).toBeGreaterThan(above);
    expect(at.back - BACK_H / 2).toBeGreaterThan(at.packsEnd + 10);
    expect(at.height).toBeGreaterThan(at.back + BACK_H / 2 + 10);
  });

  it.each([true, false])("with Log in: no overlap, even with a line that breaks twice, and it fits both small screens (Coin ad: %s)", (ad) => {
    const at = loginLayout(ad);
    const LINE = 1.6; // Baloo 2's line height
    expect(at.info - 18 * LINE).toBeGreaterThan(at.title + 18); // two lines of text under the title
    const top = at.info + 18 * LINE;
    if (ad) expect(at.ad - 24).toBeGreaterThan(top);
    expect(at.login - LOGIN_H / 2).toBeGreaterThan(ad ? at.ad + 38 + 8 * LINE : top);
    expect(at.note).toBeGreaterThan(at.login + LOGIN_H / 2 + 4);
    expect(at.back - BACK_H / 2).toBeGreaterThan(at.note + 3 * 15 * LINE);
    expect(at.height).toBeGreaterThan(at.back + BACK_H / 2 + 10);
    for (const [w, h] of [[360, 640], [740, 360]]) expect(at.height * Math.max(0.7, Math.min(w, h) / 560)).toBeLessThanOrEqual(h - 12);
  });
});
