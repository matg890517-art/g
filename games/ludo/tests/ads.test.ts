// The break ad between matches (src/platform/nextmatch.ts) and the platform call behind it.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { platform } from '../src/platform/darehop';
import { BREAK_AD_MIN_MS, beforeNextMatch, breakAdFits } from '../src/platform/nextmatch';
import { autoStep } from '../src/rules/control';
import { rollDie } from '../src/rules/dice';
import { createMatch } from '../src/rules/engine';

/** A match the computer players really finish. */
function finished(playedMs: number) {
  const s = createMatch({ mode: 'local', playerCount: 2, kinds: ['computer', 'computer', 'computer', 'computer'] }, 0);
  for (let i = 0; i < 20000 && !s.over; i++) autoStep(s, false, rollDie(), Math.random);
  expect(s.over).toBe(true);
  s.playedMs = playedMs;
  return s;
}
const host = (status: string, adsEnabled = true) => ({ adsEnabled, event: vi.fn(), adBreak: vi.fn(async () => ({ shown: status === 'viewed', status })) });

describe('break ad before the next match', () => {
  it('only after a finished match of at least a minute', () => {
    expect(breakAdFits(finished(BREAK_AD_MIN_MS))).toBe(true);
    expect(breakAdFits(finished(BREAK_AD_MIN_MS - 1))).toBe(false);
    const open = createMatch({ mode: 'vs', playerCount: 4 }, 0);
    open.playedMs = 600_000;
    expect(breakAdFits(open)).toBe(false);
  });
  it('is asked once, the buttons wait, and the next match always follows', async () => {
    for (const status of ['viewed', 'dismissed', 'too_soon', 'no_fill', 'disabled', 'busy', 'error']) {
      const h = host(status);
      const wait = vi.fn();
      await beforeNextMatch(h, finished(300_000), wait);
      expect(h.adBreak).toHaveBeenCalledExactlyOnceWith('match_end');
      expect(wait).toHaveBeenCalledOnce();
      expect(h.event).toHaveBeenCalledTimes(status === 'viewed' ? 1 : 0);
    }
  });
  it('not after a short match or where DareHop shows no ads', async () => {
    for (const [h, ms] of [[host('viewed'), 5000], [host('viewed', false), 300_000]] as const) {
      const wait = vi.fn();
      await beforeNextMatch(h, finished(ms), wait);
      expect(h.adBreak).not.toHaveBeenCalled();
      expect(wait).not.toHaveBeenCalled();
    }
  });
  it('only the Result screen asks, and nothing in the game asks for a rewarded ad', () => {
    for (const f of ['Game', 'Home', 'Setup', 'Decide', 'Overlay']) expect(readFileSync(`src/scenes/${f}.ts`, 'utf8')).not.toMatch(/beforeNextMatch|adBreak/);
    const result = readFileSync('src/scenes/Result.ts', 'utf8');
    expect(result.match(/beforeNextMatch\(/g)).toHaveLength(1);
    expect(result).not.toMatch(/rewarded/);
  });
});

describe('platform', () => {
  afterEach(() => vi.unstubAllGlobals());
  const hooks = { mute() {}, pause() {}, resume() {} };
  const connect = async (ads: unknown) => {
    vi.stubGlobal('window', { DareHop: { mode: 'host', ads, on: () => () => {}, init: async () => ({ environment: 'portal', capabilities: [], settings: { muted: false } }) } });
    await platform.init(hooks);
  };
  it('is disabled without the SDK', async () => {
    vi.stubGlobal('window', {});
    await platform.init(hooks);
    expect(platform.adsEnabled).toBe(false);
    expect(await platform.adBreak('match_end')).toEqual({ shown: false, status: 'disabled' });
  });
  it('passes the placement on; off, older hosts and failures never throw', async () => {
    const brk = vi.fn(async () => ({ shown: true, status: 'viewed' }));
    await connect({ enabled: true, break: brk });
    expect(await platform.adBreak('match_end')).toEqual({ shown: true, status: 'viewed' });
    expect(brk).toHaveBeenCalledWith('match_end');
    for (const ads of [undefined, { enabled: false, break: brk }]) {
      await connect(ads);
      expect(await platform.adBreak('match_end')).toEqual({ shown: false, status: 'disabled' });
    }
    await connect({ enabled: true, break: async () => Promise.reject(new Error('x')) });
    expect(await platform.adBreak('match_end')).toEqual({ shown: false, status: 'error' });
  });
});
