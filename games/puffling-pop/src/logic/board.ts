import { RC, neighbours, rowLen, valid, cellY, R } from "./hex";

/** Colours 0..4: red, green, blue, yellow, purple. */
export const COLOR_NAMES = ["red", "green", "blue", "yellow", "purple"] as const;
export const COLOR_LETTERS = ["r", "g", "b", "y", "p"] as const;
/** Shot "colour" of the rainbow boost: it matches every colour it touches. Never on the board. */
export const RAINBOW = 5;
/** Shots a fish bubble gives when it is caught (a pop next to it, or it falls). */
export const FISH_SHOTS = 3;

/**
 * A colour bubble (`color` 0..4, maybe iced), a puffling bubble (`creature`, no colour: `color` = -1),
 * a stone (`s`), a fire bubble (`f`) or a fish bubble (`m`, +shots).
 * Pufflings, fire and fish never match. A pop next to a puffling frees it, next to a fish catches it
 * (+3 shots), next to fire sets it off; falling frees pufflings and catches fish too.
 */
export type Cell =
  | { k: "c"; color: number; creature: boolean; ice: boolean }
  | { k: "s" }
  | { k: "f" }
  | { k: "m" };

export function isColour(cell: Cell | null | undefined): cell is Cell & { k: "c" } {
  return !!cell && cell.k === "c" && !cell.creature && !cell.ice;
}

export function isCreature(cell: Cell | null | undefined): boolean {
  return !!cell && cell.k === "c" && cell.creature;
}

export interface ResolveResult {
  popped: (RC & { cell: Cell })[];
  fallen: (RC & { cell: Cell })[];
  iceBroken: RC[];
  freed: RC[]; // creatures freed (popped or fallen)
  /** Fire bubbles that went off, in order (each pops everything around it). */
  blasts: RC[];
  /** Fish bubbles caught (popped next to a pop, blown up or fallen). */
  caught: RC[];
  /** Shots won from fish. */
  bonusShots: number;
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

  /**
   * Places a bubble of `color` at (r, c) (or the rainbow, `RAINBOW`), then pops, frees, catches,
   * sets off fire, breaks ice and drops.
   */
  placeAndResolve(at: RC, color: number): ResolveResult {
    this.set(at.r, at.c, { k: "c", color, creature: false, ice: false });
    const res: ResolveResult = { popped: [], fallen: [], iceBroken: [], freed: [], blasts: [], caught: [], bonusShots: 0, score: 0 };

    // 1. The group that pops: 3+ of the shot's colour (not frozen, stone, fire, fish or puffling).
    //    The rainbow always pops, with every whole colour group it touches.
    let group: RC[];
    if (color === RAINBOW) {
      group = [at];
      const seen = new Set<number>([at.r * 16 + at.c]);
      for (const n of neighbours(at.r, at.c)) {
        const cell = this.get(n.r, n.c);
        if (!isColour(cell) || seen.has(n.r * 16 + n.c)) continue;
        for (const p of this.flood(n, (x) => isColour(x) && x.color === cell.color)) {
          const key = p.r * 16 + p.c;
          if (!seen.has(key)) { seen.add(key); group.push(p); }
        }
      }
    } else {
      group = this.flood(at, (cell) => isColour(cell) && cell.color === color);
      if (group.length < 3) return res;
    }

    for (const p of group) res.popped.push({ ...p, cell: this.get(p.r, p.c)! });
    for (const p of group) this.rows[p.r][p.c] = null;

    // 2. Next to a popped bubble: pufflings are freed, fish are caught, fire is set off, ice cracks.
    const fires: RC[] = [];
    for (const p of group) {
      for (const n of neighbours(p.r, p.c)) {
        const cell = this.get(n.r, n.c);
        if (!cell) continue;
        if (cell.k === "f") fires.push(n);
        else if (cell.k === "m" || isCreature(cell)) this.take(n, res);
        else if (cell.k === "c" && cell.ice) {
          cell.ice = false;
          res.iceBroken.push(n);
        }
      }
    }

    // 3. Fire goes off: it pops everything around it (stone and ice too); fire next to fire goes off as well.
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const cell = this.get(f.r, f.c);
      if (!cell || cell.k !== "f") continue; // already gone
      res.blasts.push(f);
      res.popped.push({ ...f, cell });
      this.rows[f.r][f.c] = null;
      for (const n of neighbours(f.r, f.c)) {
        const nc = this.get(n.r, n.c);
        if (!nc) continue;
        if (nc.k === "f") fires.push(n);
        else this.take(n, res);
      }
    }
    res.iceBroken = res.iceBroken.filter((p) => this.get(p.r, p.c));

    // 4. Everything no longer hanging from the top row falls.
    res.fallen = this.dropLoose();
    for (const f of res.fallen) {
      if (isCreature(f.cell)) res.freed.push(f);
      if (f.cell.k === "m") { res.caught.push(f); res.bonusShots += FISH_SHOTS; }
    }

    res.score = res.popped.length * SCORE.pop + res.fallen.length * SCORE.fall + res.freed.length * SCORE.free;
    return res;
  }

  /** Pops the bubble at `p` (not fire), counting pufflings freed and fish caught. */
  private take(p: RC, res: ResolveResult): void {
    const cell = this.get(p.r, p.c);
    if (!cell) return;
    res.popped.push({ ...p, cell });
    if (isCreature(cell)) res.freed.push(p);
    if (cell.k === "m") { res.caught.push(p); res.bonusShots += FISH_SHOTS; }
    this.rows[p.r][p.c] = null;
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
