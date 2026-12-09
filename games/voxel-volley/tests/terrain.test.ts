import { describe, expect, it } from "vitest";
import { wallTierFor } from "../src/core/missions";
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

describe("wall quality", () => {
  const wall = { x: 0, z: 20, w: 6, d: 1, h: 4 };
  const make = (wallTier: 1 | 2 | 3) => new Terrain({ ...flat, walls: [wall], wallTier }, 1);
  const y = BASE_TOP + 2;
  // A point in the outer half of a 2.4 crater centred at (0, y, 20).
  const edge = { x: 1.75, y, z: 20.25 };

  it("walls get sturdier as the missions go on", () => {
    expect([1, 5, 6, 15, 16, 25].map(wallTierFor)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it("brick: a shell breaks the middle and cracks the edge; a second shell clears the edge", () => {
    const brick = make(1);
    brick.carve(0, y, 20, 2.4);
    expect(brick.wallCell(0, y, 20)).toBe(0);
    expect(brick.wallCell(edge.x, edge.y, edge.z)).not.toBe(0);
    brick.carve(0, y, 20, 2.4);
    expect(brick.wallCell(edge.x, edge.y, edge.z)).toBe(0);
  });

  it("stone needs two shells to break even the middle", () => {
    const stone = make(2);
    stone.carve(0, y, 20, 2.4);
    expect(stone.wallCell(0, y, 20)).not.toBe(0);
    stone.carve(0, y, 20, 2.4);
    expect(stone.wallCell(0, y, 20)).toBe(0);
  });

  it("a reinforced wall survives one rocket but not two", () => {
    const t = make(3);
    t.carve(0, y, 20, 3.3, 2);
    expect(t.wallCell(0, y, 20)).not.toBe(0);
    t.carve(0, y, 20, 3.3, 2);
    expect(t.wallCell(0, y, 20)).toBe(0);
  });
});
