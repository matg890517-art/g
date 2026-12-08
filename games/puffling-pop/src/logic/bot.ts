import { Board, RAINBOW, isColour } from "./board";
import { LevelRun } from "./game";
import { neighbours, RC } from "./hex";
import { Rng } from "./rng";
import { MAX_ANGLE, MIN_ANGLE, exposedTargets, launchPoint, traceShot } from "./shot";

export interface BotMove {
  swap: boolean;
  angle: number;
  cell: RC;
  value: number;
}

/**
 * Greedy one-shot player used by ?autoplay, the hint button and npm test.
 * Tries every aim angle with the current and the next bubble and picks the best landing.
 */
export function bestMove(run: LevelRun, opts: { step?: number; noise?: Rng; allowSwap?: boolean; fuzz?: number } = {}): BotMove {
  const step = opts.step ?? 0.5;
  const board = run.board;
  const from = launchPoint(board);
  const targets = exposedTargets(board);
  const colours = [run.current];
  if ((opts.allowSwap ?? true) && run.next !== run.current && run.current !== RAINBOW) colours.push(run.next);

  let best: BotMove = { swap: false, angle: 90, cell: { r: 0, c: 5 }, value: -Infinity };
  const seen = new Map<string, number>();
  for (let ci = 0; ci < colours.length; ci++) {
    const colour = colours[ci];
    for (let a = MIN_ANGLE; a <= MAX_ANGLE + 1e-9; a += step) {
      const path = traceShot(board, a, from, targets);
      const key = `${colour}:${path.cell.r}:${path.cell.c}`;
      let value = seen.get(key);
      if (value === undefined) {
        value = evaluate(board, path.cell, colour, run.creaturesLeft);
        seen.set(key, value);
      }
      // Small preference for not swapping and for straighter shots; optional noise breaks ties.
      let v = value - ci * 0.5 - Math.abs(a - 90) * 0.002;
      if (opts.noise) v += opts.noise.next() * (opts.fuzz ?? 1.5);
      if (v > best.value) best = { swap: ci === 1, angle: a, cell: path.cell, value: v };
    }
  }
  return best;
}

function evaluate(board: Board, cell: RC, colour: number, creaturesBefore: number): number {
  const b = board.clone();
  const res = b.placeAndResolve(cell, colour);
  const left = creaturesBefore - res.freed.length;
  if (left === 0) return 1e6;
  let v = res.freed.length * 1000 + res.popped.length * 10 + res.fallen.length * 25 + res.iceBroken.length * 15 + res.bonusShots * 60;
  if (res.popped.length === 0) {
    // Building a group: count same-colour neighbours (2 neighbours = a pop next time).
    let same = 0;
    let nearPuff = 0;
    for (const n of neighbours(cell.r, cell.c)) {
      const nc = board.get(n.r, n.c);
      if (isColour(nc) && nc.color === colour) same++;
      if (nc && nc.k === "c" && nc.creature) nearPuff++;
    }
    // A pair next to a puffling is one shot away from freeing it.
    v += same * 8 + (same > 0 ? nearPuff * 6 : 0);
    if (same === 0) v -= 20;
    v -= cell.r * 0.8; // low bubbles block the view
  } else {
    // Pops that open a way to the pufflings are worth more.
    v += closeness(b) * 4;
  }
  return v;
}

/** How many pufflings now touch an empty cell (reachable soon). */
function closeness(b: Board): number {
  let n = 0;
  for (const { r, c, cell } of b.cells()) {
    if (cell.k === "c" && cell.creature && neighbours(r, c).some((x) => !b.get(x.r, x.c))) n++;
  }
  return n;
}

export interface BotGame {
  won: boolean;
  shotsUsed: number;
  /** Fewest starting shots that would have let this same game finish (fish give shots back on the way). */
  shotsNeeded: number;
  score: number;
  stars: number;
}

/** Plays one level to the end with a fixed seed. `maxShots` lets calibration see how many shots it needs. */
export function playLevel(run: LevelRun, opts: { noiseSeed?: number; maxShots?: number; human?: boolean } = {}): BotGame {
  const noise = opts.noiseSeed !== undefined ? new Rng(opts.noiseSeed) : undefined;
  if (opts.maxShots) run.shotsLeft = opts.maxShots;
  const aimRng = new Rng((opts.noiseSeed ?? 7) * 31 + 5);
  let need = 0;
  while (run.state === "play") {
    // "human": coarser search, a fuzzier sense of value and about ±1.5° aim error.
    const m = opts.human
      ? bestMove(run, { noise: aimRng, step: 1.5, fuzz: 8 })
      : bestMove(run, { noise });
    if (m.swap) run.swap();
    const err = opts.human ? (aimRng.next() + aimRng.next() + aimRng.next() - 1.5) * 1.4 : 0;
    run.shoot(m.angle + err);
    // Shots spent minus shots won so far; the level is lost at 0 left unless that shot won.
    const net = run.shotsTaken - run.bonusTaken;
    const won = (run.state as string) === "won"; // shoot() changed the state
    need = Math.max(need, won ? net : net + 1);
  }
  return { won: run.state === "won", shotsUsed: run.shotsTaken, shotsNeeded: need, score: run.score, stars: run.stars() };
}
