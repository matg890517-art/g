// Save format of a match in progress (requirements doc: "Settings, saving and DareHop"). The match is
// stored after every move as one JSON value; `restoreMatch` checks it fully so a damaged or
// hand-edited save can never start a broken match (it is then ignored).

import { FINISH, IN_BASE, PATHS, SEATS, cellKey, isSafeCell, type Seat } from './board';
import { SEATS_FOR, type MatchState, type SeatKind } from './engine';

export function snapshot(s: MatchState): MatchState {
  return JSON.parse(JSON.stringify(s)) as MatchState;
}

const isInt = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;

/** A deep copy of a saved match if it is valid and unfinished, otherwise null. */
export function restoreMatch(raw: unknown): MatchState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<MatchState>;
  if (s.v !== 1 || (s.mode !== 'vs' && s.mode !== 'local')) return null;
  if (s.playerCount !== 2 && s.playerCount !== 3 && s.playerCount !== 4) return null;
  if (!Array.isArray(s.kinds) || s.kinds.length !== 4) return null;
  const used = SEATS_FOR[s.playerCount];
  for (const seat of SEATS) {
    const k = s.kinds[seat] as SeatKind;
    if (used.includes(seat) ? k !== 'human' && k !== 'computer' : k !== 'empty') return null;
  }
  if (!Array.isArray(s.names) || s.names.length !== 4 || s.names.some((n) => typeof n !== 'string')) return null;
  if (!Array.isArray(s.tokens) || s.tokens.length !== 4) return null;
  for (const row of s.tokens) {
    if (!Array.isArray(row) || row.length !== 4 || row.some((t) => !isInt(t, IN_BASE, FINISH))) return null;
  }
  if (!isInt(s.current, 0, 3) || !used.includes(s.current as Seat)) return null;
  if (!isInt(s.sixes, 0, 2)) return null;
  if (!Array.isArray(s.places) || s.places.some((p) => !used.includes(p as Seat))) return null;
  if (new Set(s.places).size !== s.places.length) return null; // a seat placed twice
  // Two colours can only share a safe square (anywhere else one would have captured the other).
  const onSquare = new Map<string, Set<number>>();
  for (const seat of used) {
    for (const t of s.tokens[seat]) {
      if (t < 0 || t > 50) continue;
      const cell = PATHS[seat][t];
      if (isSafeCell(cell)) continue;
      const k = cellKey(cell);
      const set = onSquare.get(k) ?? new Set<number>();
      set.add(seat);
      if (set.size > 1) return null;
      onSquare.set(k, set);
    }
  }
  if (s.over) return null;
  if (s.places.includes(s.current as Seat)) return null;
  if (!isInt(s.turns, 1, 1e9)) return null;
  if (s.pendingRoll !== null && !isInt(s.pendingRoll, 1, 6)) return null;
  const copy = snapshot(s as MatchState);
  copy.names = copy.names.map((n) => n.slice(0, 12));
  copy.playedMs = Number.isFinite(copy.playedMs) ? Math.max(0, copy.playedMs) : 0;
  return copy;
}
