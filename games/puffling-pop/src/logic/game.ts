import { Board, ResolveResult, SCORE } from "./board";
import { LevelDef, boardFromGrid } from "./level";
import { Rng } from "./rng";
import { ShotPath, traceShot } from "./shot";

export type RunState = "play" | "won" | "lost";

export interface ShotOutcome {
  color: number;
  path: ShotPath;
  result: ResolveResult;
  state: RunState;
  bonus: number; // shots-left bonus added on a win
}

/** Help prices (Coins), doubling with each paid use inside one try of a level. */
export const HELP = {
  freeHints: 1,
  hintPrice: 30,
  freeRevives: 1,
  revivePrice: 40,
  reviveShots: 5,
  skipAfterFails: 5,
} as const;

export function paidPrice(base: number, freeCount: number, used: number): number {
  const paid = used - freeCount; // paid uses so far
  return paid < 0 ? 0 : base * 2 ** paid;
}

/** One try of one level: board, shots, queue, score. No drawing, no timing. */
export class LevelRun {
  readonly def: LevelDef;
  board: Board;
  rng: Rng;
  shotsLeft: number;
  shotsTaken = 0;
  score = 0;
  current: number;
  next: number;
  state: RunState = "play";
  readonly creaturesStart: number;
  hintsUsed = 0;
  revivesUsed = 0;

  constructor(def: LevelDef, seed: number) {
    this.def = def;
    this.board = boardFromGrid(def.grid);
    this.rng = new Rng(seed);
    this.shotsLeft = def.shots;
    this.creaturesStart = this.board.creatures();
    this.current = this.pickColor();
    this.next = this.pickColor();
  }

  get creaturesLeft(): number {
    return this.board.creatures();
  }

  pickColor(): number {
    return this.rng.pick(this.board.shotColors(this.def.colors));
  }

  swap(): void {
    if (this.state !== "play") return;
    [this.current, this.next] = [this.next, this.current];
  }

  aim(deg: number): ShotPath {
    return traceShot(this.board, deg);
  }

  shoot(deg: number): ShotOutcome {
    if (this.state !== "play") throw new Error("run is over");
    const color = this.current;
    const path = traceShot(this.board, deg);
    const result = this.board.placeAndResolve(path.cell, color);
    this.score += result.score;
    this.shotsLeft--;
    this.shotsTaken++;

    // Queue: next moves up; a colour no longer on the board is replaced.
    const allowed = this.board.shotColors(this.def.colors);
    this.current = allowed.includes(this.next) ? this.next : this.pickColor();
    this.next = this.pickColor();

    let bonus = 0;
    if (this.creaturesLeft === 0) {
      this.state = "won";
      bonus = this.shotsLeft * SCORE.shotLeft;
      this.score += bonus;
    } else if (this.shotsLeft <= 0) {
      this.state = "lost";
    }
    return { color, path, result, state: this.state, bonus };
  }

  /** +5 shots after running out (free once, then Coins — the caller charges). */
  revive(): void {
    if (this.state !== "lost") return;
    this.revivesUsed++;
    this.shotsLeft += HELP.reviveShots;
    this.state = "play";
  }

  get hintPrice(): number {
    return paidPrice(HELP.hintPrice, HELP.freeHints, this.hintsUsed);
  }

  get revivePrice(): number {
    return paidPrice(HELP.revivePrice, HELP.freeRevives, this.revivesUsed);
  }

  stars(): number {
    if (this.state !== "won") return 0;
    if (this.score >= this.def.stars[1]) return 3;
    if (this.score >= this.def.stars[0]) return 2;
    return 1;
  }

  /** Test helper: frees every puffling at once. */
  forceWin(): void {
    for (const { r, c, cell } of [...this.board.cells()]) if (cell.k === "c" && cell.creature) this.board.rows[r][c] = null;
    this.board.dropLoose();
    this.state = "won";
    this.score += this.shotsLeft * SCORE.shotLeft;
  }

  forceLose(): void {
    this.shotsLeft = 0;
    this.state = "lost";
  }
}
