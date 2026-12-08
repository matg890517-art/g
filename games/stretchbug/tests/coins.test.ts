import { describe, expect, it } from 'vitest';
import { PRICE, REWARD, rewardFor } from '../src/coins';
import { Backend, CoinChannel, Saved, Store } from '../src/platform/store';

describe('coin rules', () => {
  it('a clear pays by stars; a replay pays only what beats the best', () => {
    expect(rewardFor(0, 3)).toBe(REWARD[3]);
    expect(rewardFor(0, 1)).toBe(REWARD[1]);
    expect(rewardFor(1, 3)).toBe(REWARD[3] - REWARD[1]);
    expect(rewardFor(2, 3)).toBe(REWARD[3] - REWARD[2]);
    expect(rewardFor(3, 3)).toBe(0);
    expect(rewardFor(3, 1)).toBe(0);
  });
  it('a whole level is worth at most 15 Coins; Undo and Hint cost Coins', () => {
    expect(rewardFor(0, 1) + rewardFor(1, 2) + rewardFor(2, 3)).toBe(REWARD[3]);
    expect(PRICE.undo).toBeGreaterThan(0);
    expect(PRICE.hint).toBeGreaterThan(PRICE.undo);
  });
});

/** DareHop-like storage: revision-checked saves that add `coinsDelta` to a balance (never below 0). */
class FakeDareHop implements Backend {
  value: unknown = null; revision = 0; coins = 0;
  /** next set: 'lost-after' = applied but the answer is lost; 'lost-before' = never arrived */
  fail: null | 'lost-after' | 'lost-before' = null;
  async get(): Promise<Saved> { return { value: this.value, revision: this.revision }; }
  async set(_k: string, value: unknown, expectedRevision: number, coinsDelta?: number) {
    if (expectedRevision !== this.revision) throw Object.assign(new Error('conflict'), { code: 'save_conflict' });
    const f = this.fail; this.fail = null;
    if (f === 'lost-before') throw Object.assign(new Error('timeout'), { code: 'timeout', retryable: true });
    this.value = value; this.revision++; this.coins = Math.max(0, this.coins + (coinsDelta ?? 0));
    if (f === 'lost-after') throw Object.assign(new Error('timeout'), { code: 'timeout', retryable: true });
    return { revision: this.revision, coins: this.coins };
  }
}
type TestChannel = CoinChannel & { total: number; change: number };
function channel(dh: FakeDareHop, start: number): TestChannel {
  const ch: TestChannel = {
    total: dh.coins, change: start,
    pending: () => ch.change,
    accepted: (sent: number, bal?: number) => { ch.change -= sent; if (typeof bal === 'number') ch.total = bal; },
    refresh: async () => { ch.total = dh.coins; },
  };
  return ch;
}

describe('Coin changes reach DareHop exactly once', () => {
  it('a normal save carries the change and shows DareHop\'s balance', async () => {
    const dh = new FakeDareHop(); const ch = channel(dh, 50);
    await new Store(dh).save('p', { a: 1 }, ch);
    expect(dh.coins).toBe(50); expect(ch.change).toBe(0); expect(ch.total).toBe(50);
  });
  it('a save whose answer was lost is not counted twice (sid check)', async () => {
    const dh = new FakeDareHop(); dh.coins = 100; const ch = channel(dh, -25);
    dh.fail = 'lost-after';
    await new Store(dh).save('p', { a: 1 }, ch);
    expect(dh.coins).toBe(75);          // not 50
    expect(ch.change).toBe(0); expect(ch.total).toBe(75);
  });
  it('a save that never arrived is sent again', async () => {
    const dh = new FakeDareHop(); const ch = channel(dh, 15);
    dh.fail = 'lost-before';
    await new Store(dh).save('p', { a: 1 }, ch);
    expect(dh.coins).toBe(15); expect(ch.change).toBe(0);
  });
  it('every change ends up at DareHop once across queued saves', async () => {
    const dh = new FakeDareHop(); const ch = channel(dh, 10);
    const st = new Store(dh);
    const first = st.save('p', { a: 1 }, ch);
    ch.change += 5;                     // earned right after asking for the save
    await first;
    await st.save('p', { a: 2 }, ch);
    expect(dh.coins).toBe(15); expect(ch.change).toBe(0);
  });
});
