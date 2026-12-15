import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BREAK_MIN_SECONDS, createLevelBreak } from '../src/level-break.ts';
import { connect } from '../src/platform.ts';

/** The platform connected to a fake DareHop with the given `ads`. */
async function platformWith(ads: unknown) {
  const on: Record<string, () => void> = {};
  const paused: boolean[] = [];
  Object.assign(globalThis, { window: { DareHop: {
    mode: 'host', ads, init: async () => ({ environment: 'portal' }), game: {},
    on: (name: string, fn: () => void) => { on[name] = fn; },
  } } });
  const platform = await connect(value => paused.push(value), () => {});
  return { platform, on, paused };
}

test('asks for a level_end break and returns the answer', async () => {
  const asked: string[] = [];
  const { platform } = await platformWith({ enabled: true, break: async (place: string) => { asked.push(place); return { shown: true, status: 'viewed' }; } });
  assert.deepEqual(await platform.adBreak('level_end'), { shown: true, status: 'viewed' });
  assert.deepEqual(asked, ['level_end']);
});

test('answers disabled or error instead of failing', async () => {
  for (const ads of [undefined, { enabled: false, break: () => assert.fail() }]) {
    assert.equal((await (await platformWith(ads)).platform.adBreak('level_end')).status, 'disabled');
  }
  const { platform } = await platformWith({ enabled: true, break: async () => { throw new Error('x'); } });
  assert.deepEqual(await platform.adBreak('level_end'), { shown: false, status: 'error' });
});

test('the next round starts once whatever the answer, and double taps ask once', async () => {
  for (const status of ['viewed', 'too_soon', 'no_fill', 'disabled', 'error']) {
    let asked = 0, started = 0;
    let answer!: (result: object) => void;
    const step = createLevelBreak(() => { asked++; return new Promise(done => { answer = done; }); }, () => {});
    const first = step.next(BREAK_MIN_SECONDS, () => started++);
    assert.equal(step.busy, true);
    await step.next(BREAK_MIN_SECONDS, () => started++);
    assert.equal(started, 0);
    answer({ status });
    await first;
    assert.deepEqual([asked, started, step.busy], [1, 1, false]);
  }
});

test('no ad after a short round: the next one starts at once', () => {
  let started = 0;
  void createLevelBreak(() => assert.fail(), () => {}).next(BREAK_MIN_SECONDS - .01, () => started++);
  assert.equal(started, 1);
});

test('an answer before the host resumes waits for the resume', async () => {
  let started = 0;
  const step = createLevelBreak(async () => { step.hostPause(true); }, () => {});
  const done = step.next(60, () => started++);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual([started, step.busy], [0, true]);
  step.hostPause(false);
  await done;
  assert.deepEqual([started, step.busy], [1, false]);
});

test('only the result card asks for a break, and no name is one ad blockers hide', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.equal(main.split('levelBreak.next(').length, 2);
  assert.match(main, /action\.addEventListener\('click'[\s\S]{0,700}levelBreak\.next\(autoplay \? 0 : playedSeconds/);
  for (const file of ['src/main.ts', 'src/style.css', 'index.html']) {
    assert.doesNotMatch(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), /["'\s.#/]ads?-[a-z]/);
  }
});
