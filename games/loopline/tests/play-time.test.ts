import test from 'node:test';
import assert from 'node:assert/strict';
import { connect } from '../src/platform.ts';
import { inPlay } from '../src/play-time.ts';

/** The platform on a fake DareHop that logs every game call, the old round calls included. */
async function platformWithLog() {
  const sent: string[] = [];
  const on: Record<string, () => void> = {};
  const log = (name: string) => () => { sent.push(name); };
  Object.assign(globalThis, { window: { DareHop: {
    mode: 'host', init: async () => ({ environment: 'portal' }),
    game: { loading() {}, gameplayStart: log('start'), gameplayStop: log('stop'), start: log('game.start'), end: log('game.end'), sessionStart: log('sessionStart'), sessionEnd: log('sessionEnd') },
    on: (name: string, fn: () => void) => { on[name] = fn; },
  } } });
  let hostPaused = false;
  const platform = await connect(paused => { hostPaused = paused; }, () => {});
  return { platform, on, sent, isHostPaused: () => hostPaused };
}

test('play time runs only after the first release, while the round is open and running', () => {
  assert.equal(inPlay({ running: true, roundOpen: true, released: true }), true);
  assert.equal(inPlay({ running: true, roundOpen: true, released: false }), false, 'level shown, no car released yet');
  assert.equal(inPlay({ running: false, roundOpen: true, released: true }), false, 'paused, Help, Skins, Map or hidden');
  assert.equal(inPlay({ running: true, roundOpen: false, released: true }), false, 'result card');
});

test('gameplayStart at the first release, gameplayStop at pause and level end, sent only on a change', async () => {
  const { platform, on, sent, isHostPaused } = await platformWithLog();
  // A round as main.ts sees it: each step is one sync().
  const state = { running: true, roundOpen: true, released: false };
  const sync = () => platform.gameplay(inPlayNow());
  const inPlayNow = () => inPlay({ ...state, running: state.running && !isHostPaused() });
  sync(); // level shown
  state.released = true; sync(); // first tap
  sync(); sync(); // more frames: no repeated start
  on.pause(); sync(); // DareHop pause
  on.resume(); sync(); // DareHop resume
  state.running = false; sync(); // the game's own pause
  state.running = true; sync(); // resume from the pause card
  state.roundOpen = false; platform.gameplay(false); sync(); // level complete or crash
  state.roundOpen = true; state.released = false; sync(); // next level: waits for a tap
  assert.deepEqual(sent, ['start', 'stop', 'start', 'stop', 'start', 'stop']);
});

test('the platform has no round or score calls left', async () => {
  const { platform, sent } = await platformWithLog();
  assert.equal('start' in platform, false);
  assert.equal('finish' in platform, false);
  platform.gameplay(true);
  platform.gameplay(false);
  assert.deepEqual(sent.filter(call => call !== 'start' && call !== 'stop'), []);
});
