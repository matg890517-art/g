import assert from "node:assert/strict";
import { test } from "node:test";
import { Board, MODES, SHAPES, daily, level, makeTray } from "../src/engine.ts";
import { rng } from "../src/core.ts";

test("clearing intersecting lines counts their shared crate once", () => {
  const board = new Board(6);
  const dot = SHAPES.find(shape => shape.fam === "dot")!;
  for (let i = 1; i < board.n; i++) {
    board.put(dot, 0, i, 2);
    board.put(dot, i, 0, 3);
  }
  const lines = board.wouldClear(dot, 0, 0);
  assert.deepEqual(lines, { rows: [0], cols: [0] });
  assert.equal(board.filled(), 10);
  board.put(dot, 0, 0, 4);
  assert.equal(board.clearLines(lines).length, 11);
  assert.ok(board.empty());
});

test("each Adventure level has a deterministic starting board and valid harbor", () => {
  for (let id = 1; id <= 36; id++) {
    const definition = level(id);
    const board = new Board(MODES.adventure.n);
    assert.deepEqual(definition, level(id));
    assert.equal(definition.harbor.from, 1 + Math.floor((id - 1) / 9) * 9);
    for (const [r, c, color] of definition.pre) board.c[r * board.n + c] = color;
    assert.deepEqual(board.fullLines(), { rows: [], cols: [] });
  }
});

test("Daily deals repeat for the same seed and Mini uses the small-piece pool", () => {
  const { seed } = daily("2026-12-10");
  const board = new Board(MODES.daily.n);
  assert.deepEqual(makeTray(board, rng(seed), MODES.daily, "random"), makeTray(board, rng(seed), MODES.daily, "random"));
  const mini = makeTray(new Board(MODES.mini.n), rng(seed), MODES.mini, "random");
  assert.ok(mini.every(({ shape }) => shape.w <= 3 && shape.h <= 3));
});
