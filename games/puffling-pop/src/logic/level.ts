import { Board, COLOR_LETTERS, Cell } from "./board";
import { rowLen } from "./hex";

/**
 * Level format (our own). `grid` is one string per row, cells separated by spaces;
 * even rows have 11 cells, odd rows 10.
 *   r g b y p   colour bubble (red, green, blue, yellow, purple)
 *   @           puffling in a clear bubble (the goal; R G B Y P are read as @ too)
 *   1 2 3 4 5   ice-covered bubble of colour r g b y p
 *   S           stone (never matches, only falls)
 *   F           fire bubble (a pop next to it sets it off: it pops everything around it)
 *   +           fish bubble (a pop next to it, or falling, gives +3 shots)
 *   .           empty
 */
export interface LevelDef {
  id: number;
  name?: string;
  shots: number;
  /** Score needed for star 2 and star 3. Star 1 = level won. */
  stars: [number, number];
  /** Colours the queue may use (0..4). */
  colors: number[];
  grid: string[];
  /** Short tip shown at the start of the level (new bubble types). */
  tip?: string;
}

export function parseCell(ch: string): Cell | null {
  if (ch === ".") return null;
  if (ch === "S") return { k: "s" };
  if (ch === "F") return { k: "f" };
  if (ch === "+") return { k: "m" };
  if (ch === "@") return { k: "c", color: -1, creature: true, ice: false };
  const lower = COLOR_LETTERS.indexOf(ch as (typeof COLOR_LETTERS)[number]);
  if (lower >= 0) return { k: "c", color: lower, creature: false, ice: false };
  const upper = COLOR_LETTERS.indexOf(ch.toLowerCase() as (typeof COLOR_LETTERS)[number]);
  if (upper >= 0) return { k: "c", color: -1, creature: true, ice: false };
  const digit = Number(ch);
  if (digit >= 1 && digit <= 5) return { k: "c", color: digit - 1, creature: false, ice: true };
  throw new Error(`Unknown cell "${ch}"`);
}

export function cellChar(cell: Cell | null): string {
  if (!cell) return ".";
  if (cell.k === "s") return "S";
  if (cell.k === "f") return "F";
  if (cell.k === "m") return "+";
  if (cell.creature) return "@";
  if (cell.ice) return String(cell.color + 1);
  return COLOR_LETTERS[cell.color];
}

export function boardFromGrid(grid: string[]): Board {
  const b = Board.empty();
  grid.forEach((line, r) => {
    const cells = line.trim().split(/\s+/);
    if (cells.length !== rowLen(r)) throw new Error(`Row ${r} has ${cells.length} cells, expected ${rowLen(r)}`);
    cells.forEach((ch, c) => {
      const cell = parseCell(ch);
      b.set(r, c, cell);
    });
  });
  b.trim();
  return b;
}

export function gridFromBoard(b: Board): string[] {
  return b.rows.map((row, r) => (r % 2 ? " " : "") + row.map(cellChar).join(" "));
}

/** Problems that make a level unplayable (empty list = fine). */
export function validateLevel(def: LevelDef): string[] {
  const errs: string[] = [];
  let board: Board;
  try {
    board = boardFromGrid(def.grid);
  } catch (e) {
    return [(e as Error).message];
  }
  if (board.creatures() === 0) errs.push("no pufflings");
  if (def.shots < 1) errs.push("no shots");
  if (def.stars[0] >= def.stars[1]) errs.push("star targets out of order");
  const loose = board.clone().dropLoose();
  if (loose.length) errs.push(`${loose.length} bubbles not hanging from the top`);
  for (const { cell } of board.cells()) {
    if (cell.k === "c" && !cell.creature && !def.colors.includes(cell.color)) errs.push(`colour ${cell.color} not in level colours`);
  }
  return errs;
}
