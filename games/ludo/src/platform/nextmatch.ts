// From the Result screen to the next match: a natural pause, so DareHop may play a break ad first. The only ad
// in Ludo: a rewarded one would give one player help the others don't get, and the game has no Coins.

import type { MatchState } from '../rules/engine';

/** A break ad may follow a finished match only if it was played at least this long. */
export const BREAK_AD_MIN_MS = 60_000;

export interface AdHost {
  readonly adsEnabled: boolean;
  adBreak(placement: string): Promise<{ shown: boolean; status: string }>;
  event(name: string, data?: Record<string, unknown>): void;
}

export const breakAdFits = (s: MatchState) => s.over && s.playedMs >= BREAK_AD_MIN_MS;

/** Resolves when the next match may start, whatever the ad's answer. `wait` runs only if an ad is asked for. */
export async function beforeNextMatch(host: AdHost, s: MatchState, wait: () => void): Promise<void> {
  if (!host.adsEnabled || !breakAdFits(s)) return;
  wait();
  const r = await host.adBreak('match_end');
  if (r.shown) host.event('ad_break', { placement: 'match_end', mode: s.mode, status: r.status });
}
