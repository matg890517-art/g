import { describe, expect, it } from "vitest";
import { BACK_H, shopLayout } from "../src/core/shopLayout";

describe("Coins popup rows", () => {
  it.each([true, false])("never overlap (Coin ad: %s)", (ad) => {
    const at = shopLayout(ad);
    const above = ad ? at.ad + 38 + 12 : at.info + 24; // the line under the ad button, or a two-line balance text
    expect(at.packs).toBeGreaterThan(above);
    expect(at.back - BACK_H / 2).toBeGreaterThan(at.packsEnd + 10);
    expect(at.height).toBeGreaterThan(at.back + BACK_H / 2 + 10);
  });
});
