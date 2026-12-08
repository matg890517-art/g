import { describe, expect, it } from "vitest";
import { boardFromGrid, gridFromBoard, LevelDef, validateLevel } from "../src/logic/level";
import { traceShot, launchPoint, angleTo, HIT_DIST } from "../src/logic/shot";
import { cellX, cellY, MIN_X, MAX_X } from "../src/logic/hex";
import { LevelRun, paidPrice, HELP } from "../src/logic/game";
import { SCORE } from "../src/logic/board";

const E10 = " . . . . . . . . . .";
const E11 = ". . . . . . . . . . .";

function level(grid: string[], extra: Partial<LevelDef> = {}): LevelDef {
  return { id: 0, shots: 10, stars: [100, 200], colors: [0, 1, 2], grid, ...extra };
}

describe("shots and snapping (TC1, TC2)", () => {
  it("a straight-up shot sticks under the first bubble it touches", () => {
    const b = boardFromGrid([". . . . . r . . . . ."]);
    const path = traceShot(b, 90);
    // Launcher is at x = 11, the bubble at (0,5) is at x = 11: lands directly below in row 1.
    expect(path.cell.r).toBe(1);
    expect([4, 5]).toContain(path.cell.c);
    const end = path.points[path.points.length - 1];
    const d = Math.hypot(end.x - cellX(0, 5), end.y - cellY(0));
    expect(d).toBeCloseTo(HIT_DIST, 5);
  });

  it("a shot with nothing in the way reaches the ceiling and takes row 0", () => {
    const b = boardFromGrid(["r . . . . . . . . . ."]);
    const path = traceShot(b, 90);
    expect(path.cell).toEqual({ r: 0, c: 5 });
  });

  it("wall bounce mirrors the angle and the aim path is the real path", () => {
    const b = boardFromGrid([". . . . . . . . . . r"]);
    const path = traceShot(b, 30);
    expect(path.points.length).toBeGreaterThan(2);
    const p0 = path.points[0], p1 = path.points[1], p2 = path.points[2];
    expect(p1.x).toBeCloseTo(MAX_X, 6);
    const inSlope = (p1.y - p0.y) / (p1.x - p0.x);
    const outSlope = (p2.y - p1.y) / (p2.x - p1.x);
    expect(outSlope).toBeCloseTo(-inSlope, 6);
    // Same angle traced twice gives the same landing (aim line = real shot).
    expect(traceShot(b, 30).cell).toEqual(path.cell);
    expect(p1.x).toBeLessThanOrEqual(MAX_X + 1e-9);
    expect(Math.min(...path.points.map((p) => p.x))).toBeGreaterThanOrEqual(MIN_X - 1e-9);
  });

  it("angleTo points at a target", () => {
    const b = boardFromGrid([E11]);
    const lp = launchPoint(b);
    expect(angleTo(b, { x: lp.x, y: 0 })).toBeCloseTo(90);
    expect(angleTo(b, { x: lp.x + 100, y: lp.y })).toBe(10);
  });
});

describe("matching and dropping (TC3, TC4, TC5)", () => {
  it("3 of a colour pop, 2 do not", () => {
    const b = boardFromGrid(["r r . g g . . . . . ."]);
    const two = b.clone().placeAndResolve({ r: 0, c: 5 }, 1); // g g + shot
    expect(two.popped.length).toBe(3);
    const none = b.clone().placeAndResolve({ r: 1, c: 0 }, 0); // r r + shot? (1,0) touches (0,0),(0,1): 3 reds
    expect(none.popped.length).toBe(3);
    const twoOnly = boardFromGrid(["r . . g g . . . . . ."]).placeAndResolve({ r: 0, c: 1 }, 0);
    expect(twoOnly.popped.length).toBe(0);
    const reds = b.clone().placeAndResolve({ r: 0, c: 2 }, 0);
    expect(reds.popped.length).toBe(3);
    expect(reds.score).toBe(3 * SCORE.pop);
  });

  it("bubbles cut off from the top fall and score", () => {
    const b = boardFromGrid([". . . . . r r . . . .", " . . . . . b . . . .", ". . . . . g . . . . ."]);
    // (1,5) b hangs from (0,5) and (0,6); (2,5) g hangs from (1,4)?empty and (1,5) b.
    const res = b.placeAndResolve({ r: 0, c: 4 }, 0);
    expect(res.popped.length).toBe(3);
    expect(res.fallen.length).toBe(2);
    expect(res.score).toBe(3 * SCORE.pop + 2 * SCORE.fall);
    expect(b.count()).toBe(0);
  });

  it("a puffling is freed by a pop next to it, and by falling; it never matches", () => {
    const near = boardFromGrid(["@ r r . . . . . . . ."]);
    const r1 = near.placeAndResolve({ r: 0, c: 3 }, 0);
    expect(r1.freed).toEqual([{ r: 0, c: 0 }]);
    expect(near.creatures()).toBe(0);
    const falls = boardFromGrid(["r r . . . . . . . . .", " y . . . . . . . . .", "@ . . . . . . . . . ."]);
    const r2 = falls.placeAndResolve({ r: 0, c: 2 }, 0);
    expect(r2.fallen.length).toBe(2);
    expect(r2.freed.length).toBe(1);
    // A puffling is not part of a colour group.
    const noMatch = boardFromGrid(["@ @ . . . . . . . . ."]);
    expect(noMatch.placeAndResolve({ r: 0, c: 2 }, 0).popped.length).toBe(0);
    expect(noMatch.shotColors([0, 1, 2])).toEqual([0]);
  });

  it("stone never matches and only falls", () => {
    const b = boardFromGrid(["g g . . . . . . . . .", " S . . . . . . . . ."]);
    const res = b.placeAndResolve({ r: 0, c: 2 }, 1);
    expect(res.fallen.map((f) => f.cell.k)).toEqual(["s"]);
    const b2 = boardFromGrid(["S S . . . . . . . . ."]);
    expect(b2.placeAndResolve({ r: 0, c: 2 }, 0).popped.length).toBe(0);
  });

  it("ice does not match until a pop next to it breaks it", () => {
    const b = boardFromGrid(["1 r r . . . . . . . .", " g g . . . . . . . ."]);
    // A red next to the iced red and the two reds: the two reds + shot pop (3), the iced one stays and thaws.
    const res = b.placeAndResolve({ r: 0, c: 3 }, 0);
    expect(res.popped.length).toBe(3);
    expect(res.iceBroken).toEqual([{ r: 0, c: 0 }]);
    const cell = b.get(0, 0)!;
    expect(cell.k === "c" && !cell.ice && cell.color === 0).toBe(true);
    // Frozen bubbles do not count toward a group.
    const b2 = boardFromGrid(["1 1 . . . . . . . . ."]);
    expect(b2.placeAndResolve({ r: 0, c: 2 }, 0).popped.length).toBe(0);
  });
});

describe("level run (TC6, TC7, TC8, TC9)", () => {
  const def = level(["R r . . . . . . . . .", " g g g . . . . . . ."], { colors: [0, 1], shots: 2, stars: [200, 300] });

  it("shots go down by one; at 0 with pufflings left the level is lost", () => {
    const run = new LevelRun(def, 1);
    run.current = 1;
    run.shoot(170);
    expect(run.shotsLeft).toBe(1);
    run.current = 1;
    if (run.state === "play") run.shoot(170);
    expect(run.state === "lost" || run.creaturesLeft === 0).toBe(true);
  });

  it("winning frees the last puffling and adds 50 per shot left", () => {
    const run = new LevelRun(level(["@ r r . . . . . . . ."], { colors: [0], shots: 5, stars: [100, 999] }), 3);
    const out = run.shoot(angleTo(run.board, { x: cellX(0, 3), y: cellY(0) }));
    expect(out.state).toBe("won");
    expect(out.bonus).toBe(4 * SCORE.shotLeft);
    expect(run.stars()).toBe(2); // 40 + 100 + 200 = 340 >= 100, < 999
  });

  it("stars: 1 for a win, 2 and 3 at the level's score targets", () => {
    const run = new LevelRun(level(["@ r r . . . . . . . ."], { colors: [0], shots: 1, stars: [120, 130] }), 3);
    run.shoot(angleTo(run.board, { x: cellX(0, 3), y: cellY(0) }));
    expect(run.score).toBe(140);
    expect(run.stars()).toBe(3);
  });

  it("the queue only gives colours still on the board", () => {
    const run = new LevelRun(level(["G g b b . . . . . . ."], { colors: [0, 1, 2, 3, 4] }), 9);
    for (let i = 0; i < 50; i++) {
      expect([1, 2]).toContain(run.pickColor());
    }
  });

  it("same seed gives the same queue", () => {
    const d = level(["R g b y p . . . . . ."], { colors: [0, 1, 2, 3, 4] });
    const a = new LevelRun(d, 42), b = new LevelRun(d, 42);
    const qa = Array.from({ length: 20 }, () => a.pickColor());
    const qb = Array.from({ length: 20 }, () => b.pickColor());
    expect(qa).toEqual(qb);
  });

  it("revive gives 5 shots; help prices double after the free use", () => {
    const run = new LevelRun(def, 1);
    run.forceLose();
    expect(run.revivePrice).toBe(0);
    run.revive();
    expect(run.state).toBe("play");
    expect(run.shotsLeft).toBe(HELP.reviveShots);
    expect(run.revivePrice).toBe(40);
    expect(paidPrice(30, 1, 2)).toBe(60);
    expect(paidPrice(30, 1, 3)).toBe(120);
  });

  it("swap exchanges current and next", () => {
    const run = new LevelRun(level(["R g b y p . . . . . ."], { colors: [0, 1, 2, 3, 4] }), 5);
    const [c, n] = [run.current, run.next];
    run.swap();
    expect([run.current, run.next]).toEqual([n, c]);
  });
});

describe("level format", () => {
  it("round-trips and validates", () => {
    const grid = ["r g . R S 1 . . . . .", E10];
    const b = boardFromGrid(grid);
    expect(gridFromBoard(b)).toEqual(["r g . @ S 1 . . . . ."]);
    expect(validateLevel(level(["r g . R S 1 . . . . ."], { colors: [0, 1] }))).toEqual([]);
    expect(validateLevel(level([E11, " r . . . . . . . . ."]))).toContain("no pufflings");
  });
});
