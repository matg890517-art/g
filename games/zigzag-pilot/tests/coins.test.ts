/** 1.2 DareHop Coins: what the save store sends as coinsDelta and what it shows. */
import { describe, expect, it } from 'vitest';
import { MemoryBackend, SAVE_KEY, Store } from '../src/engine/store';

async function dareStore(serverCoins: number, saveCoins = 0, moved = false) {
  const b = new MemoryBackend();
  b.coins = serverCoins;
  if (saveCoins || moved) await b.set(SAVE_KEY, { coins: saveCoins, ...(moved ? { coinsMoved: true } : {}) }, 0);
  const s = new Store(b);
  await s.load();
  s.useDareCoins(b.coins);
  await s.save();
  return { b, s };
}

describe('DareHop Coins', () => {
  it('shows the DareHop balance; coins kept in an older save move over once', async () => {
    const { b, s } = await dareStore(300, 120);
    expect(s.data.coins).toBe(420);
    expect(b.coins).toBe(420);
    expect(s.data.coinsMoved).toBe(true);
    // A second start doesn't move them again.
    const s2 = new Store(b);
    await s2.load();
    s2.useDareCoins(b.coins);
    await s2.save();
    expect([s2.data.coins, b.coins]).toEqual([420, 420]);
  });

  it('coins earned and spent travel with the save as one change, sent once', async () => {
    const { b, s } = await dareStore(100, 0, true);
    s.data.coins += 40; // level reward
    s.data.coins -= 50; // revive
    await s.save();
    expect(b.coins).toBe(90);
    expect(s.data.coins).toBe(90);
    await s.save(); // nothing new: no change sent again
    expect(b.coins).toBe(90);
  });

  it('a save conflict retries without counting the change twice', async () => {
    const { b, s } = await dareStore(50, 0, true);
    // Another tab writes in between.
    const cur = (await b.get(SAVE_KEY)).revision;
    await b.set(SAVE_KEY, { other: true }, cur);
    s.data.coins += 25;
    await s.save();
    expect(b.coins).toBe(75);
    expect(s.data.coins).toBe(75);
  });

  it('a Coin package adds to what is shown, keeping changes not saved yet', async () => {
    const { b, s } = await dareStore(10, 0, true);
    s.data.coins += 5; // earned, not saved yet
    b.coins += 1000; // DareHop sold a package
    s.bought(b.coins);
    expect(s.data.coins).toBe(1015);
    await s.save();
    expect([b.coins, s.data.coins]).toEqual([1015, 1015]);
  });

  it('the balance never goes below 0, and the game shows what DareHop holds', async () => {
    const { b, s } = await dareStore(30, 0, true);
    s.data.coins -= 80;
    await s.save();
    expect([b.coins, s.data.coins]).toEqual([0, 0]);
  });

  it('without DareHop Coins the coins stay in the save and no change is sent', async () => {
    const b = new MemoryBackend();
    b.coins = 999;
    const s = new Store(b);
    await s.load();
    s.data.coins = 70;
    await s.save();
    expect(b.coins).toBe(999);
    expect(((await b.get(SAVE_KEY)).value as { coins: number }).coins).toBe(70);
  });
});
