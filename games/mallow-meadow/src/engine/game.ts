/**
 * Match-3 engine: board state, swaps, matches, specials, blockers, gravity, refill, objectives.
 *
 * Every public action returns a list of Steps that the view animates in order. The engine is
 * deterministic for a given level seed, so tests can replay exact boards.
 */
import { BLOCKER_HP, BOARD_COLS, BOARD_ROWS, ECONOMY, MAX_COLLECTIBLES_ON_BOARD, STAR_THRESHOLDS } from "../config/rules";
import { Rng } from "./rng";
import type {
  Activation, Blocker, BlockerKind, Cell, CollectKind, Color, LevelDef, MoveResult, ObjectiveDef, Piece, Pos, RemovalReason, SpecialKind, Step,
} from "./types";

const key = (p: Pos) => p.r * 100 + p.c;
const adjacent = (a: Pos, b: Pos) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

interface Group { cells: Pos[]; hRuns: Pos[][]; vRuns: Pos[][] }

interface Snapshot {
  cells: Cell[][];
  movesLeft: number;
  progress: number[];
  rng: number;
  nextId: number;
  spawned: number;
}

export class Game {
  readonly rows = BOARD_ROWS;
  readonly cols = BOARD_COLS;
  readonly level: LevelDef;
  cells: Cell[][] = [];
  movesLeft: number;
  /** Objective progress (how many done), parallel to level.objectives. */
  progress: number[];
  /** Undos left this level (doc: one free undo per level). */
  undosLeft: number = ECONOMY.undosPerLevel;
  /** Extra moves granted this level (second chances). */
  extraMovesGranted = 0;
  private rng: Rng;
  private nextId = 1;
  private spawnedCollectibles = 0;
  private undoSnap: Snapshot | null = null;

  constructor(level: LevelDef, opts: { extraStartMoves?: number } = {}) {
    if (level.layout.length !== BOARD_ROWS || level.layout.some((r) => r.length !== BOARD_COLS)) {
      throw new Error(`level ${level.id}: layout must be ${BOARD_ROWS} rows of ${BOARD_COLS}`);
    }
    this.level = level;
    this.rng = new Rng(level.seed);
    this.movesLeft = level.moves + (opts.extraStartMoves ?? 0);
    this.progress = level.objectives.map(() => 0);
    this.build();
  }

  /* ------------------------------------------------------------------ setup */

  private build() {
    const L = this.level.layout;
    this.cells = [];
    for (let r = 0; r < this.rows; r++) {
      const row: Cell[] = [];
      for (let c = 0; c < this.cols; c++) {
        const ch = L[r][c];
        const cell: Cell = { exists: ch !== "#", piece: null, blocker: null };
        const blk = ({ B: "biscuit", M: "marshmallow", C: "chocolate", D: "donut" } as Record<string, BlockerKind>)[ch];
        if (blk) cell.blocker = { kind: blk, hp: BLOCKER_HP[blk] };
        if (ch === "b") cell.blocker = { kind: "biscuit", hp: 1 };
        if (ch >= "0" && ch <= "5") cell.piece = this.newPiece({ color: Number(ch) as Color });
        const col = ({ d: "drop", o: "bottle", k: "chick" } as Record<string, CollectKind>)[ch];
        if (col) { cell.piece = this.newPiece({ collect: col }); this.spawnedCollectibles++; }
        row.push(cell);
      }
      this.cells.push(row);
    }
    // Random candies that never form a match on the start board.
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const ch = L[r][c];
      const cell = this.cells[r][c];
      if (ch === "." || ch === "L") {
        cell.piece = this.newPiece({ color: this.safeColor(r, c) });
        if (ch === "L") cell.piece.cage = BLOCKER_HP.licorice;
      }
    }
    if (!this.hasMoves()) this.shuffle(false);
  }

  private newPiece(p: Omit<Piece, "id">): Piece { return { id: this.nextId++, ...p }; }

  private randomColor(): Color { return this.rng.int(this.level.colors) as Color; }

  /** A colour that does not complete a line of three with the pieces left of / above (r, c). */
  private safeColor(r: number, c: number): Color {
    for (let tries = 0; tries < 30; tries++) {
      const col = this.randomColor();
      const h = c >= 2 && this.colorAt(r, c - 1) === col && this.colorAt(r, c - 2) === col;
      const v = r >= 2 && this.colorAt(r - 1, c) === col && this.colorAt(r - 2, c) === col;
      const h2 = c + 2 < this.cols && this.colorAt(r, c + 1) === col && this.colorAt(r, c + 2) === col;
      const v2 = r + 2 < this.rows && this.colorAt(r + 1, c) === col && this.colorAt(r + 2, c) === col;
      if (!h && !v && !h2 && !v2) return col;
    }
    return this.randomColor();
  }

  /* ---------------------------------------------------------------- queries */

  inBounds(p: Pos) { return p.r >= 0 && p.r < this.rows && p.c >= 0 && p.c < this.cols; }
  cell(p: Pos): Cell | null { return this.inBounds(p) ? this.cells[p.r][p.c] : null; }
  piece(p: Pos): Piece | null { return this.cell(p)?.piece ?? null; }

  /** Colour of a regular candy at (r, c), or -1. */
  colorAt(r: number, c: number): number {
    const p = this.cells[r]?.[c]?.piece;
    return p && p.color !== undefined && !p.special && !p.collect ? p.color : -1;
  }

  /** A piece the player may swap or that may fall: exists, not caged. */
  movable(p: Pos): boolean {
    const cell = this.cell(p);
    return !!cell && cell.exists && !cell.blocker && !!cell.piece && !cell.piece.cage;
  }

  objectiveRemaining(i: number) { return Math.max(0, this.level.objectives[i].count - this.progress[i]); }
  remaining(): number[] { return this.level.objectives.map((_, i) => this.objectiveRemaining(i)); }
  isComplete(): boolean { return this.level.objectives.every((_, i) => this.objectiveRemaining(i) === 0); }
  isOutOfMoves(): boolean { return this.movesLeft <= 0 && !this.isComplete(); }

  /** Stars for a completed level: depend only on moves left (doc: not speed). Thresholds are TBD. */
  stars(): 1 | 2 | 3 {
    return starsFor(this.movesLeft, this.level.moves);
  }

  /* ---------------------------------------------------------------- matches */

  /** All match groups (runs of 3+ of the same colour, crossing runs merged). */
  findGroups(): Group[] {
    const runs: { cells: Pos[]; dir: "h" | "v" }[] = [];
    for (let r = 0; r < this.rows; r++) {
      let c = 0;
      while (c < this.cols) {
        const col = this.colorAt(r, c);
        let e = c + 1;
        while (col >= 0 && e < this.cols && this.colorAt(r, e) === col) e++;
        if (col >= 0 && e - c >= 3) runs.push({ dir: "h", cells: range(c, e).map((x) => ({ r, c: x })) });
        c = col >= 0 ? e : c + 1;
      }
    }
    for (let c = 0; c < this.cols; c++) {
      let r = 0;
      while (r < this.rows) {
        const col = this.colorAt(r, c);
        let e = r + 1;
        while (col >= 0 && e < this.rows && this.colorAt(e, c) === col) e++;
        if (col >= 0 && e - r >= 3) runs.push({ dir: "v", cells: range(r, e).map((y) => ({ r: y, c })) });
        r = col >= 0 ? e : r + 1;
      }
    }
    // Merge runs that share a cell.
    const groups: Group[] = [];
    const owner = new Map<number, Group>();
    for (const run of runs) {
      const hits = new Set<Group>();
      for (const p of run.cells) { const g = owner.get(key(p)); if (g) hits.add(g); }
      let g: Group;
      if (hits.size === 0) { g = { cells: [], hRuns: [], vRuns: [] }; groups.push(g); }
      else {
        const list = [...hits];
        g = list[0];
        for (const o of list.slice(1)) {
          g.hRuns.push(...o.hRuns); g.vRuns.push(...o.vRuns);
          for (const p of o.cells) { owner.set(key(p), g); if (!g.cells.some((q) => key(q) === key(p))) g.cells.push(p); }
          groups.splice(groups.indexOf(o), 1);
        }
      }
      (run.dir === "h" ? g.hRuns : g.vRuns).push(run.cells);
      for (const p of run.cells) { if (!owner.has(key(p))) g.cells.push(p); owner.set(key(p), g); }
    }
    return groups;
  }

  /** Special created by a group, if any (provisional creation rules, see config SPECIAL_RULES). */
  specialFor(g: Group): SpecialKind | null {
    const longest = Math.max(0, ...g.hRuns.map((r) => r.length), ...g.vRuns.map((r) => r.length));
    if (longest >= 5) return "rainbow";
    if (g.hRuns.length > 0 && g.vRuns.length > 0) return "bomb";
    if (longest === 4) return g.hRuns.some((r) => r.length === 4) ? "stripedRow" : "stripedCol";
    return null;
  }

  /** Whether swapping a and b would be a valid move (without changing the board). */
  isValidSwap(a: Pos, b: Pos): boolean {
    if (!adjacent(a, b) || !this.movable(a) || !this.movable(b)) return false;
    const pa = this.piece(a)!, pb = this.piece(b)!;
    if (pa.special || pb.special) return true;
    this.rawSwap(a, b);
    const ok = this.lineAt(a) || this.lineAt(b);
    this.rawSwap(a, b);
    return ok;
  }

  /** Whether the candy at p is part of a line of 3+. */
  private lineAt(p: Pos): boolean {
    const col = this.colorAt(p.r, p.c);
    if (col < 0) return false;
    let h = 1, v = 1;
    for (let c = p.c - 1; c >= 0 && this.colorAt(p.r, c) === col; c--) h++;
    for (let c = p.c + 1; c < this.cols && this.colorAt(p.r, c) === col; c++) h++;
    for (let r = p.r - 1; r >= 0 && this.colorAt(r, p.c) === col; r--) v++;
    for (let r = p.r + 1; r < this.rows && this.colorAt(r, p.c) === col; r++) v++;
    return h >= 3 || v >= 3;
  }

  hasMoves(): boolean { return this.findMove() !== null; }

  /** A valid swap if one exists (used for hints and deadlock detection). */
  findMove(): [Pos, Pos] | null {
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const a = { r, c };
      for (const b of [{ r, c: c + 1 }, { r: r + 1, c }]) if (this.inBounds(b) && this.isValidSwap(a, b)) return [a, b];
    }
    return null;
  }

  private rawSwap(a: Pos, b: Pos) {
    const ca = this.cells[a.r][a.c], cb = this.cells[b.r][b.c];
    [ca.piece, cb.piece] = [cb.piece, ca.piece];
  }

  /* ------------------------------------------------------------------ moves */

  /**
   * The player swaps two pieces. Valid moves cost one move and resolve fully (matches, specials,
   * cascades, refill). Invalid swaps return to their original positions and cost nothing.
   */
  swap(a: Pos, b: Pos): MoveResult {
    if (this.movesLeft <= 0 || this.isComplete()) return { valid: false, steps: [] };
    if (!adjacent(a, b) || !this.movable(a) || !this.movable(b)) return { valid: false, steps: [] };
    const pa = this.piece(a)!, pb = this.piece(b)!;
    if (!pa.special && !pb.special && !this.isValidSwap(a, b)) {
      return { valid: false, steps: [{ t: "swap", a, b }, { t: "swapBack", a, b }] };
    }
    this.saveUndo();
    this.movesLeft--;
    const steps: Step[] = [{ t: "swap", a, b }];
    this.rawSwap(a, b);
    // After the swap, pa is at b and pb is at a.
    const acts: { pos: Pos; color?: Color }[] = [];
    if (pa.special && pb.special) {
      // Provisional: no combination effect (recipes TBD). Both specials activate.
      acts.push({ pos: b }, { pos: a });
    } else if (pa.special) {
      acts.push({ pos: b, color: pb.color });
    } else if (pb.special) {
      acts.push({ pos: a, color: pa.color });
    }
    this.resolve(steps, [a, b], acts);
    return { valid: true, steps };
  }

  /** Booster effects (provisional placeholders, see config BOOSTERS). They cost no move. */
  useBooster(effect: "clearCell" | "clearRow" | "clearColumn" | "shuffle", target?: Pos): MoveResult {
    if (this.isComplete() || this.movesLeft <= 0) return { valid: false, steps: [] };
    const steps: Step[] = [];
    // Undo takes back the last swap only. A booster is paid for, so using one ends the chance to undo.
    this.undoSnap = null;
    if (effect === "shuffle") {
      const s = this.shuffle(true);
      if (s) steps.push(s);
      this.resolve(steps, [], []);
      return { valid: true, steps };
    }
    if (!target || !this.cell(target)?.exists) return { valid: false, steps: [] };
    let cells: Pos[] = [target];
    if (effect === "clearRow") cells = range(0, this.cols).map((c) => ({ r: target.r, c }));
    if (effect === "clearColumn") cells = range(0, this.rows).map((r) => ({ r, c: target.c }));
    this.resolve(steps, [], [], cells);
    return { valid: true, steps };
  }

  /** Second chance: +5 moves (doc: specified). Price and the free daily chance are handled by the economy. */
  addMoves(n: number) {
    this.movesLeft += n; this.extraMovesGranted += n;
    if (this.undoSnap) this.undoSnap.movesLeft += n; // an undo afterwards keeps them
  }

  /** Pre-game booster: put a special on a random plain candy cell. */
  placeStartSpecial(kind: SpecialKind): Pos | null {
    const spots: Pos[] = [];
    for (let r = 2; r < this.rows - 2; r++) for (let c = 1; c < this.cols - 1; c++) {
      const p = this.piece({ r, c });
      if (p && p.color !== undefined && !p.special && !p.cage && !this.cells[r][c].blocker) spots.push({ r, c });
    }
    if (!spots.length) return null;
    const pos = spots[this.rng.int(spots.length)];
    this.cells[pos.r][pos.c].piece = this.newPiece({ special: kind });
    return pos;
  }

  /** Deep copy (used by the bot and hint search). */
  clone(reseed?: number): Game {
    const g = Object.create(Game.prototype) as Game;
    Object.assign(g, this);
    const s = this.snap();
    g.cells = s.cells; g.progress = s.progress;
    (g as unknown as { rng: Rng }).rng = new Rng(1); (g as unknown as { rng: Rng }).rng.state = reseed ?? s.rng;
    (g as unknown as { undoSnap: null }).undoSnap = null;
    return g;
  }

  /* -------------------------------------------------------------------- undo */

  private snap(): Snapshot {
    return {
      cells: this.cells.map((row) => row.map((c) => ({ exists: c.exists, piece: c.piece ? { ...c.piece } : null, blocker: c.blocker ? { ...c.blocker } : null }))),
      movesLeft: this.movesLeft, progress: [...this.progress], rng: this.rng.state, nextId: this.nextId, spawned: this.spawnedCollectibles,
    };
  }

  private saveUndo() { if (this.undosLeft > 0) this.undoSnap = this.snap(); }

  canUndo(): boolean { return this.undosLeft > 0 && this.undoSnap !== null && !this.isComplete(); }

  /** One free undo per level: puts the board, moves and goals back to before the last swap. */
  undo(): boolean {
    if (!this.canUndo()) return false;
    const s = this.undoSnap!;
    this.cells = s.cells; this.movesLeft = s.movesLeft; this.progress = s.progress;
    this.rng.state = s.rng; this.nextId = s.nextId; this.spawnedCollectibles = s.spawned;
    this.undoSnap = null; this.undosLeft--;
    return true;
  }

  /* -------------------------------------------------------------- resolving */

  private bump(o: (d: ObjectiveDef) => boolean, n = 1) {
    this.level.objectives.forEach((d, i) => { if (o(d)) this.progress[i] = Math.min(d.count, this.progress[i] + n); });
  }

  /**
   * Resolves the board until stable.
   * @param swapped cells the player just swapped (specials are created there when possible)
   * @param acts    specials to activate first (from a swap)
   * @param forced  cells hit by a booster
   */
  private resolve(steps: Step[], swapped: Pos[], acts: { pos: Pos; color?: Color }[], forced: Pos[] = []) {
    let cascade = 0;
    let first = true;
    for (let guard = 0; guard < 60; guard++) {
      const groups = this.findGroups();
      if (!groups.length && !(first && (acts.length || forced.length))) break;
      const step = this.clearStep(cascade, groups, first ? swapped : [], first ? acts : [], first ? forced : []);
      steps.push(step);
      first = false;
      cascade++;
      this.settle(steps);
    }
    if (!this.isComplete() && !this.hasMoves()) {
      const s = this.shuffle(true);
      if (s) steps.push(s);
      // A shuffle never creates matches, so nothing more to resolve.
    }
  }

  /** One clear phase: matches, special creation, activations (with chains), blocker damage. */
  private clearStep(cascade: number, groups: Group[], swapped: Pos[], acts: { pos: Pos; color?: Color }[], forced: Pos[]): Extract<Step, { t: "clear" }> {
    const step: Extract<Step, { t: "clear" }> = { t: "clear", cascade, matched: [], removed: [], activations: [], created: [], blockerHits: [], cageHits: [], remaining: [] };
    const hitBlockers = new Set<number>();
    const doneCells = new Set<number>();
    const creations: { pos: Pos; kind: SpecialKind }[] = [];
    const queue: { pos: Pos; color?: Color }[] = [...acts];
    const activated = new Set<number>();

    const hitBlocker = (p: Pos) => {
      const cell = this.cell(p);
      if (!cell?.blocker || hitBlockers.has(key(p))) return;
      hitBlockers.add(key(p));
      const b: Blocker = cell.blocker;
      b.hp--;
      step.blockerHits.push({ pos: p, kind: b.kind, hp: b.hp });
      if (b.hp <= 0) { cell.blocker = null; this.bump((d) => d.kind === "blocker" && d.blocker === b.kind); }
    };

    /** Removes (or damages) whatever is in a cell. Returns true if a piece was removed. */
    const clearCell = (p: Pos, reason: RemovalReason, fromMatch: boolean) => {
      const k = key(p);
      if (doneCells.has(k)) return;
      const cell = this.cell(p);
      if (!cell || !cell.exists) return;
      if (cell.blocker) { if (!fromMatch) hitBlocker(p); return; }
      const pc = cell.piece;
      if (!pc) return;
      if (pc.collect) return; // collectibles are only collected at the bottom
      doneCells.add(k);
      if (pc.cage) {
        pc.cage--;
        step.cageHits.push({ pos: p, id: pc.id, hp: pc.cage });
        if (pc.cage <= 0) { delete pc.cage; this.bump((d) => d.kind === "blocker" && d.blocker === "licorice"); }
        return;
      }
      if (pc.special) {
        if (!activated.has(pc.id)) queue.push({ pos: p });
        return; // removed when it activates
      }
      cell.piece = null;
      step.removed.push({ id: pc.id, pos: p, piece: pc, reason });
      if (pc.color !== undefined) this.bump((d) => d.kind === "color" && d.color === pc.color);
      if (fromMatch) for (const n of neighbors(p)) hitBlocker(n);
    };

    // 1. Matches and the specials they create.
    for (const g of groups) {
      step.matched.push(...g.cells);
      const kind = this.specialFor(g);
      if (kind) {
        const pick = g.cells.find((p) => swapped.some((s) => key(s) === key(p)) && !this.piece(p)?.cage)
          ?? middleOf(longestRun(g)).find((p) => !this.piece(p)?.cage);
        if (pick) creations.push({ pos: pick, kind });
      }
    }
    for (const g of groups) for (const p of g.cells) clearCell(p, "match", true);

    // 2. Booster hits.
    for (const p of forced) clearCell(p, "booster", false);

    // 3. Special activations, chaining through specials they hit.
    while (queue.length) {
      const a = queue.shift()!;
      const pc = this.piece(a.pos);
      if (!pc?.special || activated.has(pc.id)) continue;
      activated.add(pc.id);
      const cells = this.activationCells(a.pos, pc.special, a.color);
      const act: Activation = { pos: a.pos, kind: pc.special, cells: cells.cells, color: cells.color };
      step.activations.push(act);
      this.cells[a.pos.r][a.pos.c].piece = null;
      doneCells.add(key(a.pos));
      step.removed.push({ id: pc.id, pos: a.pos, piece: pc, reason: "blast" });
      for (const p of cells.cells) clearCell(p, "blast", false);
    }

    // 4. New specials appear where they were made (cell must be empty now).
    for (const cr of creations) {
      const cell = this.cell(cr.pos)!;
      if (cell.piece || cell.blocker) continue;
      cell.piece = this.newPiece({ special: cr.kind });
      step.created.push({ pos: cr.pos, piece: cell.piece });
    }
    step.remaining = this.remaining();
    return step;
  }

  private activationCells(pos: Pos, kind: SpecialKind, color?: Color): { cells: Pos[]; color?: Color } {
    const out: Pos[] = [];
    if (kind === "stripedRow") for (let c = 0; c < this.cols; c++) out.push({ r: pos.r, c });
    else if (kind === "stripedCol") for (let r = 0; r < this.rows; r++) out.push({ r, c: pos.c });
    else if (kind === "bomb") for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) out.push({ r: pos.r + dr, c: pos.c + dc });
    else {
      const col = color ?? this.mostCommonColor();
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (this.colorAt(r, c) === col) out.push({ r, c });
      return { cells: out, color: col as Color };
    }
    return { cells: out.filter((p) => this.inBounds(p) && key(p) !== key(pos)) };
  }

  private mostCommonColor(): Color {
    const n = [0, 0, 0, 0, 0, 0];
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) { const col = this.colorAt(r, c); if (col >= 0) n[col]++; }
    return n.indexOf(Math.max(...n)) as Color;
  }

  /* ------------------------------------------------------- gravity + refill */

  /** Spawner: an existing cell with nothing above it in the board (top row or below a hole). */
  private isSpawner(r: number, c: number) { return this.cells[r][c].exists && (r === 0 || !this.cells[r - 1][c].exists); }

  /** Whether a piece can still arrive in (r, c) by falling straight down. */
  private fedFromAbove(r: number, c: number): boolean {
    for (let y = r; y >= 0; y--) {
      const cell = this.cells[y][c];
      if (!cell.exists || cell.blocker || (y < r && cell.piece?.cage)) return false;
      if (this.isSpawner(y, c)) return true;
    }
    return false;
  }

  /** Lets pieces fall (straight, then diagonally around blockers), refills, and collects collectibles. */
  private settle(steps: Step[]) {
    for (let round = 0; round < 20; round++) {
      const paths = new Map<number, { piece: Piece; path: Pos[]; spawned: boolean }>();
      const track = (pc: Piece, from: Pos | null, to: Pos) => {
        let e = paths.get(pc.id);
        if (!e) { e = { piece: pc, path: from ? [from] : [{ r: to.r - 1, c: to.c }], spawned: !from }; paths.set(pc.id, e); }
        e.path.push(to);
      };
      for (let tick = 0; tick < 200; tick++) {
        let moved = false;
        // Straight falls, bottom-up.
        for (let r = this.rows - 2; r >= 0; r--) for (let c = 0; c < this.cols; c++) {
          const below = this.cells[r + 1][c];
          if (!below.exists || below.blocker || below.piece) continue;
          if (!this.movable({ r, c })) continue;
          below.piece = this.cells[r][c].piece; this.cells[r][c].piece = null;
          track(below.piece!, { r, c }, { r: r + 1, c }); moved = true;
        }
        // Diagonal slides into empty cells that can't be fed from above.
        for (let r = this.rows - 1; r >= 1; r--) for (let c = 0; c < this.cols; c++) {
          const cell = this.cells[r][c];
          if (!cell.exists || cell.blocker || cell.piece || this.fedFromAbove(r, c)) continue;
          for (const dc of [-1, 1]) {
            const src = { r: r - 1, c: c + dc };
            if (!this.inBounds(src) || !this.movable(src)) continue;
            const srcBelow = this.cells[r][src.c];
            if (srcBelow.exists && !srcBelow.blocker && !srcBelow.piece) continue; // it will fall straight instead
            cell.piece = this.cells[src.r][src.c].piece; this.cells[src.r][src.c].piece = null;
            track(cell.piece!, src, { r, c }); moved = true;
            break;
          }
        }
        // Refill spawners.
        for (let c = 0; c < this.cols; c++) for (let r = 0; r < this.rows; r++) {
          if (!this.isSpawner(r, c)) continue;
          const cell = this.cells[r][c];
          if (cell.piece || cell.blocker) continue;
          cell.piece = this.spawnPiece();
          track(cell.piece, null, { r, c }); moved = true;
        }
        if (!moved) break;
      }
      if (paths.size) steps.push({ t: "fall", moves: [...paths.entries()].map(([id, e]) => ({ id, piece: e.piece, path: e.path, spawned: e.spawned })) });
      // Collectibles on the bottom cell of their column are collected.
      const items: { id: number; pos: Pos; kind: CollectKind }[] = [];
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
        const pc = this.cells[r][c].piece;
        if (!pc?.collect) continue;
        const bottom = r === this.rows - 1 || !this.cells[r + 1][c].exists;
        if (!bottom) continue;
        this.cells[r][c].piece = null;
        items.push({ id: pc.id, pos: { r, c }, kind: pc.collect });
        const kind = pc.collect;
        this.bump((d) => d.kind === "collect" && d.item === kind);
      }
      if (!items.length) return;
      steps.push({ t: "collect", items, remaining: this.remaining() });
    }
  }

  private collectiblesOnBoard(): number {
    let n = 0;
    for (const row of this.cells) for (const c of row) if (c.piece?.collect) n++;
    return n;
  }

  private spawnPiece(): Piece {
    const sp = this.level.spawn;
    if (sp && this.spawnedCollectibles < sp.total && this.collectiblesOnBoard() < MAX_COLLECTIBLES_ON_BOARD && this.rng.next() < 0.25) {
      this.spawnedCollectibles++;
      return this.newPiece({ collect: sp.item });
    }
    return this.newPiece({ color: this.randomColor() });
  }

  /* ---------------------------------------------------------------- shuffle */

  /** Rearranges movable pieces until there is a valid move and no ready-made match. */
  shuffle(emit: boolean): Extract<Step, { t: "shuffle" }> | null {
    const spots: Pos[] = [];
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (this.movable({ r, c }) && !this.piece({ r, c })!.collect) spots.push({ r, c });
    const original = spots.map((p) => this.piece(p)!);
    for (let attempt = 0; attempt < 200; attempt++) {
      const order = this.rng.shuffle([...original]);
      spots.forEach((p, i) => { this.cells[p.r][p.c].piece = order[i]; });
      if (attempt > 150) {
        // Very tight boards: recolour plain candies.
        for (const p of spots) { const pc = this.piece(p)!; if (pc.color !== undefined) pc.color = this.safeColor(p.r, p.c); }
      }
      if (!this.findGroups().length && this.hasMoves()) break;
    }
    if (!emit) return null;
    const from = new Map(spots.map((p, i) => [original[i].id, p]));
    return { t: "shuffle", moves: spots.map((p) => { const pc = this.piece(p)!; return { id: pc.id, from: from.get(pc.id)!, to: p }; }) };
  }
}

/** Stars from moves left (provisional thresholds, doc TBD #5). */
export function starsFor(movesLeft: number, levelMoves: number): 1 | 2 | 3 {
  const share = movesLeft / Math.max(1, levelMoves);
  if (share >= STAR_THRESHOLDS.three) return 3;
  if (share >= STAR_THRESHOLDS.two) return 2;
  return 1;
}

function range(a: number, b: number) { const out: number[] = []; for (let i = a; i < b; i++) out.push(i); return out; }
function neighbors(p: Pos): Pos[] { return [{ r: p.r - 1, c: p.c }, { r: p.r + 1, c: p.c }, { r: p.r, c: p.c - 1 }, { r: p.r, c: p.c + 1 }]; }
function longestRun(g: Group): Pos[] { return [...g.hRuns, ...g.vRuns].sort((a, b) => b.length - a.length)[0]; }
function middleOf(run: Pos[]): Pos[] { const m = Math.floor((run.length - 1) / 2); return [run[m], ...run.filter((_, i) => i !== m)]; }
