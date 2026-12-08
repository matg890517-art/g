import { RC, neighbours, rowLen, valid, cellY, R } from "./hex";

/** Colours 0..4: red, green, blue, yellow, purple. */
export const COLOR_NAMES = ["red", "green", "blue", "yellow", "purple"] as const;
export const COLOR_LETTERS = ["r", "g", "b", "y", "p"] as const;

/**
 * A colour bubble (`color` 0..4, maybe iced), a puffling bubble (`creature`, no colour: `color` = -1)
 * or a stone. Pufflings never match; a pop next to one frees it, and so does falling.
 */
export type Cell =
  | { k: "c"; color: number; creature: boolean; ice: boolean }
  | { k: "s" };

export function isColour(cell: Cell | null | undefined): cell is Cell & { k: "c" } {
  return !!cell && cell.k === "c" && !cell.creature && !cell.ice;
}

export interface ResolveResult {
  popped: (RC & { cell: Cell })[];
  fallen: (RC & { cell: Cell })[];
  iceBroken: RC[];
  freed: RC[]; // creatures freed (popped or fallen)
  score: number;
}

export const SCORE = { pop: 10, fall: 20, free: 100, shotLeft: 50 } as const;

export class Board {
  rows: (Cell | null)[][] = [];

  static empty(): Board {
    return new Board();
  }

  clone(): Board {
    const b = new Board();
    b.rows = this.rows.map((row) => row.map((c) => (c ? { ...c } : null)));
    return b;
  }

  get(r: number, c: number): Cell | null {
    if (!valid(r, c) || r >= this.rows.length) return null;
    return this.rows[r][c];
  }

  set(r: number, c: number, cell: Cell | null): void {
    while (this.rows.length <= r) this.rows.push(new Array(rowLen(this.rows.length)).fill(null));
    this.rows[r][c] = cell;
  }

  *cells(): Generator<RC & { cell: Cell }> {
    for (let r = 0; r < this.rows.length; r++) {
      const row = this.rows[r];
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (cell) yield { r, c, cell };
      }
    }
  }

  count(): number {
    let n = 0;
    for (const _ of this.cells()) n++;
    return n;
  }

  creatures(): number {
    let n = 0;
    for (const { cell } of this.cells()) if (cell.k === "c" && cell.creature) n++;
    return n;
  }

  lowestRow(): number {
    for (let r = this.rows.length - 1; r >= 0; r--) if (this.rows[r].some((c) => c)) return r;
    return -1;
  }

  /** y of the lowest bubble centre, or R when empty. */
  lowestY(): number {
    const r = this.lowestRow();
    return r < 0 ? R : cellY(r);
  }

  /** Colours a new shot may take: matchable colours on the board, else ice colours, else all. */
  shotColors(levelColors: number[]): number[] {
    const live = new Set<number>();
    const iced = new Set<number>();
    for (const { cell } of this.cells()) {
      if (cell.k !== "c" || cell.creature) continue;
      (cell.ice ? iced : live).add(cell.color);
    }
    const pick = live.size ? live : iced.size ? iced : new Set(levelColors);
    return [...pick].sort((a, b) => a - b);
  }

  /** Places a bubble of `color` at (r, c), then pops, breaks ice and drops. */
  placeAndResolve(at: RC, color: number): ResolveResult {
    this.set(at.r, at.c, { k: "c", color, creature: false, ice: false });
    const res: ResolveResult = { popped: [], fallen: [], iceBroken: [], freed: [], score: 0 };

    // 1. Matching group (same colour, not frozen, not stone, not a puffling).
    const group = this.flood(at, (cell) => isColour(cell) && cell.color === color);
    if (group.length < 3) return res;

    for (const p of group) res.popped.push({ ...p, cell: this.get(p.r, p.c)! });
    for (const p of group) this.rows[p.r][p.c] = null;

    // 2. Pufflings next to a popped bubble are freed (their bubble pops too).
    for (const p of group) {
      for (const n of neighbours(p.r, p.c)) {
        const cell = this.get(n.r, n.c);
        if (cell && cell.k === "c" && cell.creature) {
          res.popped.push({ ...n, cell });
          res.freed.push(n);
          this.rows[n.r][n.c] = null;
        }
      }
    }

    // 3. Ice next to a popped bubble breaks (the bubble stays, now matchable).
    for (const p of group) {
      for (const n of neighbours(p.r, p.c)) {
        const cell = this.get(n.r, n.c);
        if (cell && cell.k === "c" && cell.ice) {
          cell.ice = false;
          res.iceBroken.push(n);
        }
      }
    }

    // 4. Everything no longer hanging from the top row falls.
    res.fallen = this.dropLoose();
    for (const f of res.fallen) if (f.cell.k === "c" && f.cell.creature) res.freed.push(f);

    res.score = res.popped.length * SCORE.pop + res.fallen.length * SCORE.fall + res.freed.length * SCORE.free;
    return res;
  }

  /** Removes and returns every bubble not connected to row 0. */
  dropLoose(): (RC & { cell: Cell })[] {
    const seen = new Set<number>();
    const stack: RC[] = [];
    if (this.rows.length) {
      this.rows[0].forEach((cell, c) => {
        if (cell) { seen.add(c); stack.push({ r: 0, c }); }
      });
    }
    while (stack.length) {
      const p = stack.pop()!;
      for (const n of neighbours(p.r, p.c)) {
        const key = n.r * 16 + n.c;
        if (!seen.has(key) && this.get(n.r, n.c)) { seen.add(key); stack.push(n); }
      }
    }
    const fallen: (RC & { cell: Cell })[] = [];
    for (const { r, c, cell } of [...this.cells()]) {
      if (!seen.has(r * 16 + c)) { fallen.push({ r, c, cell }); this.rows[r][c] = null; }
    }
    this.trim();
    return fallen;
  }

  flood(start: RC, ok: (cell: Cell) => boolean): RC[] {
    const first = this.get(start.r, start.c);
    if (!first || !ok(first)) return [];
    const seen = new Set<number>([start.r * 16 + start.c]);
    const out: RC[] = [start];
    for (let i = 0; i < out.length; i++) {
      for (const n of neighbours(out[i].r, out[i].c)) {
        const key = n.r * 16 + n.c;
        const cell = this.get(n.r, n.c);
        if (!seen.has(key) && cell && ok(cell)) { seen.add(key); out.push(n); }
      }
    }
    return out;
  }

  trim(): void {
    while (this.rows.length && !this.rows[this.rows.length - 1].some((c) => c)) this.rows.pop();
  }
}
