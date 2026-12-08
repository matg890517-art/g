// Who rolls and who picks the token for a seat's turn.
// Autoplay (Settings, vs Computer only) only rolls the dice for you; you still tap the token.

import { chooseMove } from './ai';
import type { Seat } from './board';
import { commitRoll, inspectRoll, type MatchState, type TurnResult } from './engine';

/** The dice is rolled without a tap: computer seats, and your seat with Autoplay on in vs Computer. */
export function isAutoRoll(s: MatchState, seat: Seat, autoplay: boolean): boolean {
  if (s.kinds[seat] === 'computer') return true;
  return autoplay && s.mode === 'vs' && s.kinds[seat] === 'human';
}

/** The token is picked by the computer player: computer seats only (never a human seat). */
export function isAutoPick(s: MatchState, seat: Seat): boolean {
  return s.kinds[seat] === 'computer';
}

/**
 * One roll without the screen, for tests and simulations. Returns 'waiting' when a person has to act
 * (roll, or choose between 2+ tokens) and then changes nothing.
 */
export function autoStep(s: MatchState, autoplay: boolean, roll: number, rand: () => number): TurnResult | 'waiting' {
  if (!isAutoRoll(s, s.current, autoplay)) return 'waiting';
  const info = inspectRoll(s, roll);
  if (info.cancelled || !info.moves.length) return commitRoll(s, roll, null);
  if (info.auto) return commitRoll(s, roll, info.auto); // one possible token, same as the screen
  if (!isAutoPick(s, s.current)) return 'waiting'; // I choose; never call chooseMove for a human seat
  return commitRoll(s, roll, chooseMove(s, info.moves, rand));
}
