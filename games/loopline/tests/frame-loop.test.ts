import assert from 'node:assert/strict';
import test from 'node:test';
import { startFrameLoop } from '../src/frame-loop.ts';

function fakeFrames() {
  let next: ((time: number) => void) | undefined;
  return {
    request(callback: (time: number) => void) { next = callback; return 1; },
    cancel() { next = undefined; },
    show(time: number) { const callback = next; next = undefined; callback?.(time); },
    get waiting() { return next !== undefined; },
  };
}

test('each frame gets the time since the last one', () => {
  const frames = fakeFrames();
  const deltas: number[] = [];
  startFrameLoop(delta => deltas.push(delta), frames);
  for (const time of [1000, 1016, 1049, 1049]) frames.show(time);
  assert.deepEqual(deltas, [0, 16, 33, 0]);
});

test('coming back from a hidden tab does not jump the game ahead', () => {
  const frames = fakeFrames();
  const deltas: number[] = [];
  startFrameLoop(delta => deltas.push(delta), frames);
  for (const time of [0, 16, 60_016, 60_032]) frames.show(time);
  assert.deepEqual(deltas, [0, 16, 1000 / 60, 16]);
});

test('stopping ends the loop, also from inside a frame', () => {
  const outside = fakeFrames();
  const stopOutside = startFrameLoop(() => {}, outside);
  stopOutside();
  assert.equal(outside.waiting, false);

  const inside = fakeFrames();
  let count = 0;
  const stopInside = startFrameLoop(() => { count++; stopInside(); }, inside);
  inside.show(0);
  assert.equal(inside.waiting, false);
  assert.equal(count, 1);
});
