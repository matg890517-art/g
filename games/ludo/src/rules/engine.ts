// Ludo rules engine (requirements doc: "Turn and dice rules", "Moving, safe squares, blocks and
// capturing", "Winning and end of match"). Pure TypeScript, no Phaser: the game scene and the
// automated tests both drive it. A match is one plain JSON object (MatchState), so it can be saved
// after every move and restored exactly.

import {
  FINISH, IN_BASE, LAST_LOOP_STEP, PATHS, SEATS, cellKey, isSafeCell,
  type Cell, type Seat,
} from './board';

export type Mode = 'vs' | 'local';
export type SeatKind = 'human' | 'computer' | 'empty';
export type PlayerCount = 2 | 3 | 4;

export interface MatchState {
  /** Save format version. */
  v: 1;
  mode: Mode;
  playerCount: PlayerCount;
  /** Per seat (Red, Green, Yellow, Blue). */
  kinds: SeatKind[];
  names: string[];
  /** tokens[seat][i] = step on that seat's path: -1 in base, 0..55 on the board, 56 finished. */
  tokens: number[][];
  /** Seat whose turn it is. */
  current: Seat;
  /** 6s rolled in a row in the current turn. */
  sixes: number;
  /** Finishing order so far; when the match is over it holds every seat in use. */
  places: Seat[];
  over: boolean;
  /** Turns started so far (the first turn is 1). */
  turns: number;
  /** A roll that is waiting for the player to pick a token (saved so a reload can't re-roll it). */
  pendingRoll: number | null;
  /** Play time so far, for analytics. */
  playedMs: number;
}

export interface Capture { seat: Seat; token: number; from: number }

export interface Move {
  seat: Seat;
  token: number;
  from: number;
  to: number;
  leavesBase: boolean;
  finishes: boolean;
  capture: Capture | null;
}

export interface RollInfo {
  roll: number;
  /** The third 6 in a row: cancelled, the turn passes. */
  cancelled: boolean;
  /** Every legal move (one per token). */
  moves: Move[];
  /** One move per different result (tokens in base, or stacked on one square, make the same move). */
  distinct: Move[];
  /** Set when there is exactly one different move: it plays without asking. */
  auto: Move | null;
}

export interface TurnResult {
  seat: Seat;
  roll: number;
  cancelled: boolean;
  noMove: boolean;
  move: Move | null;
  captured: Capture | null;
  tokenFinished: boolean;
  playerFinished: boolean;
  /** 1-based place the mover took when their 4th token finished. */
  place: number | null;
  extraRoll: boolean;
  /** Seat to play next (same seat on an extra roll). */
  next: Seat;
  over: boolean;
}

/** Seats used for each player count (doc: "Players, seats and modes"). */
export const SEATS_FOR: Record<PlayerCount, Seat[]> = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

export interface MatchConfig {
  mode: Mode;
  playerCount: PlayerCount;
  /** Kind of each seat (index = seat). Seats not in use are ignored and become 'empty'. */
  kinds?: SeatKind[];
  names?: string[];
}

export const DEFAULT_LOCAL_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
export const DEFAULT_VS_NAMES = ['You', 'Green', 'Yellow', 'Blue'];

/** A new match with every token in base. `starter` defaults to the first seat in use. */
export function createMatch(cfg: MatchConfig, starter?: Seat): MatchState {
  const used = SEATS_FOR[cfg.playerCount];
  const kinds: SeatKind[] = SEATS.map((s) => {
    if (!used.includes(s)) return 'empty';
    if (cfg.mode === 'vs') return s === 0 ? 'human' : 'computer';
    const k = cfg.kinds?.[s];
    return k === 'computer' ? 'computer' : 'human';
  });
  const defaults = cfg.mode === 'vs' ? DEFAULT_VS_NAMES : DEFAULT_LOCAL_NAMES;
  const names = SEATS.map((s) => {
    const n = (cfg.names?.[s] ?? '').trim().slice(0, 12);
    return n || defaults[s];
  });
  return {
    v: 1,
    mode: cfg.mode,
    playerCount: cfg.playerCount,
    kinds,
    names,
    tokens: SEATS.map(() => [IN_BASE, IN_BASE, IN_BASE, IN_BASE]),
    current: starter ?? used[0],
    sixes: 0,
    places: [],
    over: false,
    turns: 1,
    pendingRoll: null,
    playedMs: 0,
  };
}

export const seatsInUse = (s: MatchState): Seat[] => SEATS.filter((x) => s.kinds[x] !== 'empty');
export const isFinished = (s: MatchState, seat: Seat) => s.places.includes(seat);
export const tokensHome = (s: MatchState, seat: Seat) => s.tokens[seat].filter((t) => t === FINISH).length;
export const stepsTravelled = (s: MatchState, seat: Seat) => s.tokens[seat].reduce((a, t) => a + Math.max(0, t), 0);

/** Random starting seat among the seats in use. `rand` returns [0, 1). */
export function drawStarter(s: MatchState, rand: () => number): Seat {
  const used = seatsInUse(s);
  return used[Math.min(used.length - 1, Math.floor(rand() * used.length))];
}

/** Next seat clockwise after `from` that is in use and not finished. */
export function nextSeat(s: MatchState, from: Seat): Seat {
  for (let i = 1; i <= 4; i++) {
    const seat = ((from + i) % 4) as Seat;
    if (s.kinds[seat] !== 'empty' && !isFinished(s, seat)) return seat;
  }
  return from;
}

/** Tokens standing on each cell: key "c,r" -> list of { seat, token }. */
export function occupancy(tokens: number[][]): Map<string, { seat: Seat; token: number }[]> {
  const map = new Map<string, { seat: Seat; token: number }[]>();
  for (const seat of SEATS) {
    tokens[seat].forEach((step, token) => {
      if (step < 0 || step >= FINISH) return;
      const k = cellKey(PATHS[seat][step]);
      const list = map.get(k);
      if (list) list.push({ seat, token }); else map.set(k, [{ seat, token }]);
    });
  }
  return map;
}

/** Whether `cell` holds a block (2+ tokens of one colour) of a colour other than `seat`. */
export function hasOtherBlock(occ: ReturnType<typeof occupancy>, cell: Cell, seat: Seat): boolean {
  const list = occ.get(cellKey(cell));
  if (!list) return false;
  const counts = [0, 0, 0, 0];
  for (const o of list) if (o.seat !== seat) counts[o.seat]++;
  return counts.some((n) => n >= 2);
}

/** The legal move of one token for `roll`, or null. */
export function moveFor(tokens: number[][], seat: Seat, token: number, roll: number, occ = occupancy(tokens)): Move | null {
  const from = tokens[seat][token];
  if (from === FINISH) return null;
  if (from === IN_BASE) {
    // Leave base only on a 6; a token leaving base onto its start square is never stopped,
    // and the start square is safe, so nothing is captured there.
    if (roll !== 6) return null;
    return { seat, token, from, to: 0, leavesBase: true, finishes: false, capture: null };
  }
  const to = from + roll;
  if (to > FINISH) return null; // exact finish
  // Blocks of other colours can't be landed on, but they can be passed (doc choice C5: blocks that
  // only stop landing). Only on the shared loop; the home column belongs to one colour.
  if (to <= LAST_LOOP_STEP && hasOtherBlock(occ, PATHS[seat][to], seat)) return null;
  let capture: Capture | null = null;
  if (to <= LAST_LOOP_STEP) {
    const cell = PATHS[seat][to];
    if (!isSafeCell(cell)) {
      const others = (occ.get(cellKey(cell)) ?? []).filter((o) => o.seat !== seat);
      if (others.length === 1) {
        const o = others[0];
        capture = { seat: o.seat, token: o.token, from: tokens[o.seat][o.token] };
      }
    }
  }
  return { seat, token, from, to, leavesBase: false, finishes: to === FINISH, capture };
}

/** Every legal move of `seat` for `roll`. */
export function legalMoves(s: MatchState, seat: Seat, roll: number): Move[] {
  const occ = occupancy(s.tokens);
  const out: Move[] = [];
  for (let t = 0; t < 4; t++) {
    const m = moveFor(s.tokens, seat, t, roll, occ);
    if (m) out.push(m);
  }
  return out;
}

/** What a roll allows for the current player, without changing the match. */
export function inspectRoll(s: MatchState, roll: number): RollInfo {
  const cancelled = roll === 6 && s.sixes >= 2;
  const moves = cancelled ? [] : legalMoves(s, s.current, roll);
  const seen = new Set<number>();
  const distinct = moves.filter((m) => (seen.has(m.from) ? false : (seen.add(m.from), true)));
  return { roll, cancelled, moves, distinct, auto: distinct.length === 1 ? distinct[0] : null };
}

function passTurn(s: MatchState) {
  s.sixes = 0;
  s.current = nextSeat(s, s.current);
  s.turns++;
}

/** Places the seats still playing, by tokens home and then by steps travelled (vs Computer end). */
export function rankRemaining(s: MatchState): Seat[] {
  return seatsInUse(s)
    .filter((x) => !isFinished(s, x))
    .sort((a, b) => tokensHome(s, b) - tokensHome(s, a) || stepsTravelled(s, b) - stepsTravelled(s, a) || a - b);
}

/**
 * Plays a roll for the current player: the chosen move (or null when there is no legal move),
 * then extra roll / turn passing / places / end of match. Mutates `s`.
 */
export function commitRoll(s: MatchState, roll: number, move: Move | null): TurnResult {
  if (s.over) throw new Error('match is over');
  if (!Number.isInteger(roll) || roll < 1 || roll > 6) throw new Error(`bad roll ${roll}`);
  const seat = s.current;
  const info = inspectRoll(s, roll);
  s.pendingRoll = null;
  const res: TurnResult = {
    seat, roll, cancelled: false, noMove: false, move: null, captured: null, tokenFinished: false,
    playerFinished: false, place: null, extraRoll: false, next: seat, over: false,
  };
  s.sixes = roll === 6 ? s.sixes + 1 : 0;

  if (info.cancelled) {
    res.cancelled = true;
    passTurn(s);
    res.next = s.current;
    return res;
  }

  if (!move) {
    if (info.moves.length) throw new Error('a legal move must be played');
    res.noMove = true;
    // Doc, turn step 6: a 6 earns the extra roll even when it could not be used.
    res.extraRoll = roll === 6;
    if (!res.extraRoll) passTurn(s);
    res.next = s.current;
    return res;
  }

  // Re-check the move against the rules so a stale or forged move can't be played.
  const legal = info.moves.find((m) => m.token === move.token);
  if (!legal || move.seat !== seat) throw new Error('illegal move');
  res.move = legal;
  s.tokens[seat][legal.token] = legal.to;
  if (legal.capture) {
    s.tokens[legal.capture.seat][legal.capture.token] = IN_BASE;
    res.captured = legal.capture;
  }
  res.tokenFinished = legal.finishes;
  if (legal.finishes && tokensHome(s, seat) === 4) {
    res.playerFinished = true;
    s.places.push(seat);
    res.place = s.places.length;
    const left = seatsInUse(s).filter((x) => !isFinished(s, x));
    if (s.mode === 'vs' && s.kinds[seat] === 'human') {
      // vs Computer: the match ends as soon as you finish.
      s.places.push(...rankRemaining(s));
      s.over = true;
    } else if (left.length <= 1) {
      s.places.push(...left);
      s.over = true;
    }
  }
  res.over = s.over;
  if (s.over) return res;
  res.extraRoll = !res.playerFinished && (roll === 6 || !!legal.capture || legal.finishes);
  if (!res.extraRoll) passTurn(s);
  res.next = s.current;
  return res;
}
