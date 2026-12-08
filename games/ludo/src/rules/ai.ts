// Computer player, level Normal (requirements doc: "Computer player"). For each legal move it adds
// up the points in the doc's table and plays the highest; ties are broken at random.

import { FINISH, LAST_LOOP_STEP, PATHS, SEATS, cellKey, cellOf, isHomeColumnStep, isSafeCell, type Cell, type Seat } from './board';
import { hasOtherBlock, occupancy, type MatchState, type Move } from './engine';

export const POINTS = {
  finish: 100,
  capture: 80,
  leaveBase: 60,
  safe: 40,
  escaped: 30,
  block: 15,
  threatened: -50,
} as const;

/**
 * Whether an opponent of `seat` could land on `cell` with a roll of 1-6 along its own path (blocks on
 * the way can be jumped). Only opponent tokens on the loop count; safe squares and home columns are
 * never threatened, and a square holding a block is never threatened.
 */
export function isThreatened(tokens: number[][], kinds: MatchState['kinds'], seat: Seat, cell: Cell): boolean {
  if (isSafeCell(cell)) return false;
  const occ = occupancy(tokens);
  const key = cellKey(cell);
  for (const opp of SEATS) {
    if (opp === seat || kinds[opp] === 'empty') continue;
    if (hasOtherBlock(occ, cell, opp)) continue; // a square holding a block is never threatened
    for (const step of tokens[opp]) {
      if (step < 0 || step > LAST_LOOP_STEP) continue;
      for (let d = 1; d <= 6; d++) {
        const k = step + d;
        if (k > LAST_LOOP_STEP) break;
        const c = PATHS[opp][k];
        if (cellKey(c) === key) return true;
      }
    }
  }
  return false;
}

/** Points of one move, per the doc's table. */
export function scoreMove(s: MatchState, m: Move): number {
  const before = s.tokens;
  const after = before.map((row) => row.slice());
  after[m.seat][m.token] = m.to;
  if (m.capture) after[m.capture.seat][m.capture.token] = -1;

  let pts = 0;
  if (m.finishes) pts += POINTS.finish;
  if (m.capture) pts += POINTS.capture + m.capture.from / 2;
  if (m.leavesBase) pts += POINTS.leaveBase;

  const toCell = cellOf(m.seat, m.to);
  if (toCell && (isSafeCell(toCell) || isHomeColumnStep(m.to))) pts += POINTS.safe;

  const fromCell = cellOf(m.seat, m.from);
  const wasThreatened = !!fromCell && isThreatened(before, s.kinds, m.seat, fromCell);
  const nowThreatened = !!toCell && m.to <= LAST_LOOP_STEP && isThreatened(after, s.kinds, m.seat, toCell);
  if (wasThreatened && !nowThreatened) pts += POINTS.escaped;

  if (toCell && m.to < FINISH) {
    const mates = after[m.seat].filter((t, i) => i !== m.token && t === m.to).length;
    if (mates > 0) pts += POINTS.block;
  }
  if (nowThreatened) pts += POINTS.threatened;
  pts += m.to / 10;
  return pts;
}

/** The computer's pick among the legal moves. `rand` returns [0, 1). */
export function chooseMove(s: MatchState, moves: Move[], rand: () => number): Move {
  if (!moves.length) throw new Error('no moves');
  let best = -Infinity;
  let top: Move[] = [];
  for (const m of moves) {
    const p = scoreMove(s, m);
    if (p > best + 1e-9) { best = p; top = [m]; } else if (Math.abs(p - best) <= 1e-9) top.push(m);
  }
  return top[Math.min(top.length - 1, Math.floor(rand() * top.length))];
}
