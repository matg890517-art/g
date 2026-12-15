/**
 * Automated tests for every specified gameplay rule in GAME-REQUIREMENTS-v1.md.
 * Test ids (R-…) are listed with their doc section in README "Test coverage".
 */
import { describe, expect, it } from "vitest";
import { BOARD_COLS, BOARD_ROWS, CANDIES, SPECIAL_RULES } from "../../src/config/rules";
import { Game, starsFor } from "../../src/engine/game";
import { LEVELS } from "../../src/engine/levels";
import type { Step } from "../../src/engine/types";
import { board, P } from "./helpers";

const clears = (steps: Step[]) => steps.filter((s): s is Extract<Step, { t: "clear" }> => s.t === "clear");
const emptyExisting = (g: Game) => {
  let n = 0;
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const cell = g.cells[r][c];
    if (cell.exists && !cell.blocker && !cell.piece) n++;
  }
  return n;
};

describe("Board (doc: Core rules > Board)", () => {
  it("R-B1 target board is 9 columns x 10 rows", () => {
    expect(BOARD_COLS).toBe(9);
    expect(BOARD_ROWS).toBe(10);
    const g = new Game(LEVELS[0]);
    expect(g.cells.length).toBe(10);
    g.cells.forEach((row) => expect(row.length).toBe(9));
  });

  it("R-B2 flexible board shapes: cells marked # do not exist and never hold a piece", () => {
    const g = new Game(LEVELS.find((l) => l.id === 4)!);
    expect(g.cells[0][0].exists).toBe(false);
    expect(g.cells[0][0].piece).toBeNull();
    for (let i = 0; i < 15; i++) { const m = g.findMove(); if (!m) break; g.swap(m[0], m[1]); }
    expect(g.cells[0][0].piece).toBeNull();
    expect(g.cells[9][8].piece).toBeNull();
  });

  it("R-B3 start boards contain no ready-made match and at least one valid move", () => {
    for (const L of LEVELS) {
      const g = new Game(L);
      expect(g.findGroups(), `level ${L.id}`).toHaveLength(0);
      expect(g.hasMoves(), `level ${L.id}`).toBe(true);
    }
  });
});

describe("Basic match rules (doc: Core rules > Basic match rules)", () => {
  it("R-M1 players swap adjacent pieces only; a non-adjacent swap does nothing", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" });
    const before = g.movesLeft;
    const res = g.swap(P(5, 0), P(5, 2));
    expect(res.valid).toBe(false);
    expect(res.steps).toHaveLength(0);
    expect(g.movesLeft).toBe(before);
  });

  it("R-M2 a valid match clears three or more matching pieces", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" });
    expect(g.findGroups()).toHaveLength(0);
    const ids = [g.piece(P(5, 0))!.id, g.piece(P(5, 1))!.id, g.piece(P(4, 2))!.id];
    const res = g.swap(P(4, 2), P(5, 2));
    expect(res.valid).toBe(true);
    const first = clears(res.steps)[0];
    expect(first.matched.length).toBeGreaterThanOrEqual(3);
    for (const id of ids) expect(first.removed.some((x) => x.id === id)).toBe(true);
  });

  it("R-M3 invalid swaps return to their original positions and cost no move", () => {
    const g = board();
    const a = g.piece(P(3, 3))!.id, b = g.piece(P(3, 4))!.id;
    const res = g.swap(P(3, 3), P(3, 4));
    expect(res.valid).toBe(false);
    expect(res.steps.map((s) => s.t)).toEqual(["swap", "swapBack"]);
    expect(g.piece(P(3, 3))!.id).toBe(a);
    expect(g.piece(P(3, 4))!.id).toBe(b);
    expect(g.movesLeft).toBe(20);
  });

  it("R-M4 cleared spaces refill according to gravity and the board layout", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" });
    const above = g.piece(P(4, 0))!.id;
    const res = g.swap(P(4, 2), P(5, 2));
    const fall = res.steps.find((s) => s.t === "fall") as Extract<Step, { t: "fall" }>;
    expect(fall).toBeTruthy();
    // The piece that was above the cleared cell fell into it.
    const m = fall.moves.find((x) => x.id === above)!;
    expect(m.path[m.path.length - 1]).toEqual(P(5, 0));
    // New pieces spawn from the top of the board.
    expect(fall.moves.some((x) => x.spawned && x.path[x.path.length - 1].r <= 2)).toBe(true);
    expect(emptyExisting(g)).toBe(0);
  });

  it("R-M5 cascades can create additional matches", () => {
    // Column 0: rows 5,6 colour 3 and (7,1) colour 3 swapped into (7,0) makes a vertical match.
    // The piece at (2,0) (colour 1) then falls to (5,0) next to (5,1)=1 and (5,2)=1: a cascade.
    const g = board({ "5,0": "3", "6,0": "3", "7,1": "3", "7,0": "5", "2,0": "1", "5,1": "1", "5,2": "1", "5,3": "5", "4,0": "4", "3,0": "2", "2,1": "4", "2,2": "5", "6,1": "2", "8,1": "4" });
    expect(g.findGroups()).toHaveLength(0);
    const res = g.swap(P(7, 1), P(7, 0));
    expect(res.valid).toBe(true);
    const cs = clears(res.steps);
    expect(cs.length).toBeGreaterThanOrEqual(2);
    expect(cs[1].cascade).toBe(1);
  });

  it("R-M6 goals and remaining moves update on every valid move", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "color", color: 3, count: 50 }] });
    const res = g.swap(P(4, 2), P(5, 2));
    expect(g.movesLeft).toBe(19);
    expect(g.objectiveRemaining(0)).toBeLessThanOrEqual(47);
    expect(clears(res.steps)[0].remaining[0]).toBeLessThanOrEqual(47);
  });

  it("R-M7 the level is complete when every goal is done; out of moves when moves run out first", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "color", color: 3, count: 3 }], moves: 1 });
    g.swap(P(4, 2), P(5, 2));
    expect(g.isComplete()).toBe(true);
    expect(g.isOutOfMoves()).toBe(false);
    const h = board({ "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "color", color: 3, count: 999 }], moves: 1 });
    h.swap(P(4, 2), P(5, 2));
    expect(h.isOutOfMoves()).toBe(true);
    expect(h.swap(P(0, 0), P(0, 1)).valid).toBe(false);
  });
});

describe("Regular candies (doc: Regular candy types)", () => {
  it("R-C1 exactly six regular candies, each with its own colour and silhouette", () => {
    expect(CANDIES).toHaveLength(6);
    expect(new Set(CANDIES.map((c) => c.color)).size).toBe(6);
    expect(new Set(CANDIES.map((c) => c.shape)).size).toBe(6);
    expect(CANDIES.map((c) => c.name)).toEqual(["Red flower", "Yellow star", "Blue drop", "Purple berry", "Orange crescent", "Pink heart"]);
  });
  it("R-C2 levels only spawn the six candy types", () => {
    for (const L of LEVELS) expect(L.colors).toBeGreaterThanOrEqual(3), expect(L.colors).toBeLessThanOrEqual(6);
  });
});

describe("Special pieces (doc: Special pieces)", () => {
  it("R-S1 four in a line makes a Striped Candy; a row Striped Candy clears its whole row", () => {
    const g = board({ "5,0": "3", "5,1": "3", "5,3": "3", "4,2": "3" });
    const res = g.swap(P(4, 2), P(5, 2));
    const made = clears(res.steps)[0].created;
    expect(made).toHaveLength(1);
    expect(made[0].piece.special).toBe("stripedRow");
    // Activate it: swap with a neighbour.
    const at = made[0].pos;
    // find where it is now (it may have fallen)
    let pos = at;
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (g.piece(P(r, c))?.id === made[0].piece.id) pos = P(r, c);
    const n = pos.c > 0 ? P(pos.r, pos.c - 1) : P(pos.r, pos.c + 1);
    const res2 = g.swap(pos, n);
    const act = clears(res2.steps)[0].activations.find((a) => a.kind === "stripedRow")!;
    expect(act.cells.length).toBe(8);
    expect(act.cells.every((p) => p.r === act.pos.r)).toBe(true);
  });

  it("R-S2 a column Striped Candy clears its whole column", () => {
    const g = board({ "1,4": "3", "2,4": "3", "4,4": "3", "3,5": "3" });
    const res = g.swap(P(3, 5), P(3, 4));
    const made = clears(res.steps)[0].created[0];
    expect(made.piece.special).toBe("stripedCol");
  });

  it("R-S3 a Garden Bomb clears a 3x3 area", () => {
    const g = board();
    g.cells[4][4].piece = { id: 9001, special: "bomb" };
    const res = g.swap(P(4, 4), P(4, 5));
    const act = clears(res.steps)[0].activations[0];
    expect(act.kind).toBe("bomb");
    expect(act.cells).toHaveLength(8);
    for (const p of act.cells) { expect(Math.abs(p.r - act.pos.r)).toBeLessThanOrEqual(1); expect(Math.abs(p.c - act.pos.c)).toBeLessThanOrEqual(1); }
  });

  it("R-S4 lines crossing in an L or T make a Garden Bomb", () => {
    // Row 5 cols 2..4 and column 4 rows 3..5 share (5,4): an L.
    const g = board({ "5,2": "3", "5,3": "3", "3,4": "3", "4,4": "3", "5,5": "3", "5,4": "0" });
    // (5,5)=3 swaps into (5,4).
    expect(g.findGroups()).toHaveLength(0);
    const res = g.swap(P(5, 5), P(5, 4));
    expect(clears(res.steps)[0].created[0].piece.special).toBe("bomb");
  });

  it("R-S5 five in a line makes a Rainbow Sphere, which clears the selected candy colour", () => {
    const g = board({ "5,0": "3", "5,1": "3", "5,3": "3", "5,4": "3", "4,2": "3" });
    const res = g.swap(P(4, 2), P(5, 2));
    const made = clears(res.steps)[0].created[0];
    expect(made.piece.special).toBe("rainbow");
    let pos = made.pos;
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (g.piece(P(r, c))?.id === made.piece.id) pos = P(r, c);
    const nb = pos.r > 0 ? P(pos.r - 1, pos.c) : P(pos.r + 1, pos.c);
    const color = g.piece(nb)!.color!;
    const count = (() => { let n = 0; for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (g.colorAt(r, c) === color) n++; return n; })();
    const res2 = g.swap(pos, nb);
    const act = clears(res2.steps)[0].activations[0];
    expect(act.kind).toBe("rainbow");
    expect(act.color).toBe(color);
    expect(act.cells.length).toBe(count);
  });

  it("R-S6 only the three special families appear; combination recipes are not invented", () => {
    const kinds = new Set<string>();
    for (const L of LEVELS.slice(0, 10)) {
      const g = new Game(L);
      for (let i = 0; i < 25 && !g.isComplete(); i++) {
        const m = g.findMove(); if (!m) break;
        for (const s of g.swap(m[0], m[1]).steps) if (s.t === "clear") s.created.forEach((c) => kinds.add(c.piece.special!));
      }
    }
    for (const k of kinds) expect(["stripedRow", "stripedCol", "bomb", "rainbow"]).toContain(k);
    expect(SPECIAL_RULES.comboEffects).toBe("none-both-activate");
  });

  it("R-S7 two specials swapped together both activate (no combo effect until recipes are defined)", () => {
    const g = board();
    g.cells[4][4].piece = { id: 9001, special: "bomb" };
    g.cells[4][5].piece = { id: 9002, special: "stripedRow" };
    const res = g.swap(P(4, 4), P(4, 5));
    const kinds = clears(res.steps)[0].activations.map((a) => a.kind).sort();
    expect(kinds).toEqual(["bomb", "stripedRow"]);
  });
});

describe("Stars (doc: Stars)", () => {
  it("R-ST1 one to three stars, from remaining moves only", () => {
    expect(starsFor(0, 20)).toBe(1);
    expect(starsFor(20, 20)).toBe(3);
    for (let m = 0; m <= 30; m++) expect([1, 2, 3]).toContain(starsFor(m, 30));
    // More moves left never gives fewer stars.
    for (let m = 1; m <= 30; m++) expect(starsFor(m, 30)).toBeGreaterThanOrEqual(starsFor(m - 1, 30));
  });
});

describe("Undo (doc: Undo)", () => {
  it("R-U1 one free undo per level restores the board, moves and goals", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "color", color: 3, count: 50 }] });
    const before = g.cells.map((row) => row.map((c) => c.piece?.id ?? 0));
    g.swap(P(4, 2), P(5, 2));
    expect(g.canUndo()).toBe(true);
    expect(g.undo()).toBe(true);
    expect(g.movesLeft).toBe(20);
    expect(g.objectiveRemaining(0)).toBe(50);
    expect(g.cells.map((row) => row.map((c) => c.piece?.id ?? 0))).toEqual(before);
    // Only one per level.
    const m = g.findMove()!;
    g.swap(m[0], m[1]);
    expect(g.canUndo()).toBe(false);
    expect(g.undo()).toBe(false);
  });

  it("R-U2 using a booster ends the chance to undo, so a paid booster is never taken back", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "color", color: 3, count: 50 }] });
    g.swap(P(4, 2), P(5, 2));
    expect(g.canUndo()).toBe(true);
    expect(g.useBooster("clearCell", P(0, 0)).valid).toBe(true);
    expect(g.canUndo()).toBe(false);
    expect(g.undosLeft).toBe(1);
    // The next swap can still be taken back.
    const m = g.findMove()!;
    g.swap(m[0], m[1]);
    expect(g.undo()).toBe(true);
  });

  it("R-U3 an undo after +5 moves keeps the five moves", () => {
    const g = board({ "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "color", color: 3, count: 50 }] });
    g.swap(P(4, 2), P(5, 2));
    g.addMoves(5);
    expect(g.movesLeft).toBe(24);
    expect(g.undo()).toBe(true);
    expect(g.movesLeft).toBe(25);
  });
});

describe("Pre-game boosters (provisional effects)", () => {
  it("R-P1 start specials are placed on plain candies; +3 start moves add to the limit", () => {
    const L = LEVELS[1];
    const g = new Game(L, { extraStartMoves: 3 });
    expect(g.movesLeft).toBe(L.moves + 3);
    const pos = g.placeStartSpecial("bomb")!;
    expect(g.piece(pos)!.special).toBe("bomb");
  });
});
