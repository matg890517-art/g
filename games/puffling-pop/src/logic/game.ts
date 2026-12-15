import { Board, RAINBOW, ResolveResult, SCORE } from "./board";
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
  /** The shot did not use up a shot (rainbow). */
  free: boolean;
}

/**
 * Free boosts, a few per try (never sold). Rainbow: the next shot matches every colour it touches and
 * costs no shot. Long aim: the aim line shows the whole path, bounces too, for a few shots.
 * `from` = first level where the boost shows (it gets a tip there).
 */
export const BOOSTS = {
  rainbow: { perTry: 1, from: 8 },
  aim: { perTry: 1, from: 4, shots: 5 },
} as const;

/** Help prices (Coins), doubling with each paid use inside one try of a level. */
export const HELP = {
  freeHints: 1,
  hintPrice: 30,
  freeRevives: 1,
  revivePrice: 40,
  reviveShots: 5,
  /** +5 shots for a watched ad, per try, once the free one is used. Never raises the Coin price. */
  adRevives: 1,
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
  /** +5 shots taken from ads this try; counted apart, so the Coin price stays. */
  adRevivesUsed = 0;
  rainbowsUsed = 0;
  aimsUsed = 0;
  /** Shots left with the long aim line on. */
  aimShots = 0;
  /** Shots won from fish this try (calibration and stats). */
  bonusTaken = 0;
  /** The colour the rainbow pushed out of the shell; it comes back after the rainbow shot. */
  private held: number | null = null;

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

  /** Swaps the shell and the next bubble (not while the rainbow is loaded). */
  swap(): void {
    if (this.state !== "play" || this.current === RAINBOW) return;
    [this.current, this.next] = [this.next, this.current];
  }

  /** Boost uses left in this try; 0 when the boost has not opened yet (`def.id` below its level; editor levels have all). */
  boostLeft(kind: keyof typeof BOOSTS): number {
    const b = BOOSTS[kind];
    if (this.def.id > 0 && this.def.id < b.from) return 0;
    return b.perTry - (kind === "rainbow" ? this.rainbowsUsed : this.aimsUsed);
  }

  boostOpen(kind: keyof typeof BOOSTS): boolean {
    return this.def.id <= 0 || this.def.id >= BOOSTS[kind].from;
  }

  /** Loads the rainbow into the shell; the bubble that was there comes back after the rainbow shot. */
  useRainbow(): boolean {
    if (this.state !== "play" || this.current === RAINBOW || this.boostLeft("rainbow") <= 0) return false;
    this.rainbowsUsed++;
    this.held = this.current;
    this.current = RAINBOW;
    return true;
  }

  /** Turns the long aim line on for the next few shots. */
  useLongAim(): boolean {
    if (this.state !== "play" || this.aimShots > 0 || this.boostLeft("aim") <= 0) return false;
    this.aimsUsed++;
    this.aimShots = BOOSTS.aim.shots;
    return true;
  }

  aim(deg: number): ShotPath {
    return traceShot(this.board, deg);
  }

  shoot(deg: number): ShotOutcome {
    if (this.state !== "play") throw new Error("run is over");
    const color = this.current;
    const free = color === RAINBOW;
    const path = traceShot(this.board, deg);
    const result = this.board.placeAndResolve(path.cell, color);
    this.score += result.score;
    if (!free) this.shotsLeft--;
    this.shotsLeft += result.bonusShots;
    this.bonusTaken += result.bonusShots;
    this.shotsTaken++;
    if (this.aimShots > 0) this.aimShots--;

    // Queue: next moves up (after a rainbow, the bubble it pushed out comes back);
    // a colour no longer on the board is replaced.
    const allowed = this.board.shotColors(this.def.colors);
    if (free) {
      const back = this.held;
      this.held = null;
      this.current = back !== null && allowed.includes(back) ? back : this.pickColor();
      if (!allowed.includes(this.next)) this.next = this.pickColor();
    } else {
      this.current = allowed.includes(this.next) ? this.next : this.pickColor();
      this.next = this.pickColor();
    }

    let bonus = 0;
    if (this.creaturesLeft === 0) {
      this.state = "won";
      bonus = this.shotsLeft * SCORE.shotLeft;
      this.score += bonus;
    } else if (this.shotsLeft <= 0) {
      this.state = "lost";
    }
    return { color, path, result, state: this.state, bonus, free };
  }

  /** +5 shots after running out (free once, then Coins — the caller charges). */
  revive(): void {
    if (this.state !== "lost") return;
    this.revivesUsed++;
    this.shotsLeft += HELP.reviveShots;
    this.state = "play";
  }

  /** +5 shots from an ad may be offered: out of shots, the free one used, none from an ad yet this try. */
  get adReviveOpen(): boolean {
    return this.state === "lost" && this.revivePrice > 0 && this.adRevivesUsed < HELP.adRevives;
  }

  /** +5 shots for a watched ad. False (and nothing changes) when this try may not have them. */
  reviveByAd(): boolean {
    if (!this.adReviveOpen) return false;
    this.adRevivesUsed++;
    this.shotsLeft += HELP.reviveShots;
    this.state = "play";
    return true;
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
