import { describe, expect, it } from "vitest";
import { BASE_TOP, CELL, Terrain } from "../src/core/terrain";

const flat = { distance: 40, playerRise: 0, enemyRise: 0, mounds: [], walls: [] };

describe("terrain grid", () => {
  it("ground and walls use half-unit cells", () => {
    expect(CELL).toBe(0.5);
    const t = new Terrain(flat, 1);
    expect(t.groundAt(0.25, 10)).toBe(BASE_TOP);
  });

  it("a shell carves a round bowl, deepest in the middle, in half-unit steps", () => {
    const t = new Terrain(flat, 1);
    const n = t.carve(0, BASE_TOP, 20, 2.4);
    expect(n).toBeGreaterThan(150);
    const mid = BASE_TOP - t.groundAt(0.25, 20.25);
    const side = BASE_TOP - t.groundAt(1.75, 20.25);
    expect(mid).toBeGreaterThan(side);
    expect(side).toBeGreaterThan(0);
    expect((side / CELL) % 1).toBe(0);
    // Just past the radius nothing moves.
    expect(t.groundAt(2.75, 20.25)).toBe(BASE_TOP);
  });

  it("keeps the bedrock row and logs every removed cell for the debris", () => {
    const t = new Terrain(flat, 1);
    const n = t.carve(0, 0, 20, 4);
    expect(t.groundAt(0.25, 20.25)).toBe(CELL);
    expect(t.removed.length).toBe(n * 4);
  });

  it("marks only the blasted slice for redrawing", () => {
    const t = new Terrain(flat, 1);
    t.clearDirty();
    expect(t.dirtyK1).toBeLessThan(t.dirtyK0);
    t.carve(0, BASE_TOP, 20, 2);
    expect(t.dirtyK0).toBeGreaterThan(0);
    expect(t.dirtyK1).toBeLessThan(t.nz - 1);
    expect((t.dirtyK1 - t.dirtyK0 + 1) * CELL).toBeLessThanOrEqual(5);
  });
});
