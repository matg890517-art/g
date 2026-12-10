import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { angleDelta, circle, entry, gap, LOOP_LENGTH, MERGE_RUN, RADIUS, STOP_LINE } from '../src/paths.ts';
import { BUFFER_LIMIT, CONTACT, QUEUE_MODELS, SAFE_GAP, SPEED, Traffic } from '../src/traffic.ts';

const pos = new Vector3();
const tangent = new Vector3();

test('orthogonal tangents point forward on all four sides', () => {
  const quadrants = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  quadrants.forEach(([x, z], i) => {
    circle.sample(LOOP_LENGTH * i / 4, pos, tangent);
    assert.ok(tangent.distanceTo(new Vector3(x, 0, z)) < 1e-12);
    assert.ok(Math.abs(Math.hypot(pos.x, pos.z) - RADIUS) < 1e-12);
  });
});

test('ten complete laps preserve travelled distance and continuous heading across seams', () => {
  const traffic = new Traffic();
  const car = traffic.loop[0];
  const start = car.distance;
  const dt = LOOP_LENGTH * 10 / SPEED / 6000;
  let heading = Math.PI / 2 + start / RADIUS;
  const previous = new Vector3();
  circle.sample(start, previous, tangent);
  for (let i = 0; i < 6000; i++) {
    traffic.update(dt);
    circle.sample(car.distance, pos, tangent);
    const desired = Math.atan2(tangent.x, tangent.z);
    const change = angleDelta(heading, desired);
    const arc = SPEED * dt;
    assert.ok(Math.abs(change - arc / RADIUS) < 1e-11);
    assert.ok(Math.abs(pos.distanceTo(previous) - 2 * RADIUS * Math.sin(arc / (2 * RADIUS))) < 1e-10);
    heading += change;
    previous.copy(pos);
  }
  assert.ok(gap(car.distance, start) < 1e-8);
  assert.ok(Math.abs(car.travelled - 10 * LOOP_LENGTH) < 1e-8);
});

test('entry is approximately arc-length parameterized and tangent to the loop at arrival', () => {
  const merge = new Vector3();
  const loopTangent = new Vector3();
  circle.sample(0, merge, loopTangent);
  entry.sample(entry.length, pos, tangent);
  assert.ok(pos.distanceTo(merge) < 1e-12);
  assert.ok(tangent.distanceTo(loopTangent) < 1e-12);
  const previous = new Vector3();
  entry.sample(0, previous, tangent);
  const step = entry.length / 1024;
  for (let i = 1; i <= 1024; i++) {
    entry.sample(step * i, pos, tangent);
    assert.ok(Math.abs(pos.distanceTo(previous) - step) < step * 0.007);
    previous.copy(pos);
  }
});

test('launch position is unchanged and merge carries frame overshoot onto the loop', () => {
  const traffic = new Traffic();
  assert.ok(traffic.safe);
  const car = traffic.queue[0];
  assert.equal(car.distance, STOP_LINE);
  traffic.request();
  assert.equal(traffic.entering, car);
  assert.equal(entry.length + car.distance, STOP_LINE);
  for (let i = 0; i < 50; i++) traffic.update(1 / 60);
  assert.equal(car.phase, 'loop');
  assert.ok(Math.abs(car.distance - (SPEED * 50 / 60 - MERGE_RUN)) < 1e-11);
  assert.equal(traffic.entering, null);
});

test('unsafe taps are rejected; a first tap can wait up to 150 ms', () => {
  const traffic = new Traffic();
  const car = traffic.loop[0];
  car.distance = LOOP_LENGTH - MERGE_RUN;
  traffic.request();
  for (let i = 0; i < 60; i++) traffic.update(1 / 60);
  assert.equal(traffic.queue.length, QUEUE_MODELS.length);
  assert.equal(traffic.entering, null);
  car.distance = LOOP_LENGTH - MERGE_RUN;
  traffic.request();
  assert.equal(traffic.feedback?.kind, 'wait');

  traffic.reset();
  traffic.loop[0].distance = LOOP_LENGTH - MERGE_RUN + SAFE_GAP - SPEED * 0.08;
  assert.equal(traffic.safe, false);
  traffic.request();
  for (let i = 0; i < 7; i++) traffic.update(1 / 60);
  assert.ok(traffic.entering);
});

test('cooldown buffer caps at two and consumes at most one release per update', () => {
  const traffic = new Traffic();
  traffic.request();
  for (let i = 0; i < 20; i++) traffic.request();
  assert.equal(traffic.buffered, BUFFER_LIMIT);
  for (let i = 0; i < 300; i++) {
    const before = traffic.queue.length;
    traffic.update(1 / 120);
    assert.ok(before - traffic.queue.length <= 1);
  }
  assert.equal(traffic.buffered, 0);
  assert.ok(traffic.queue.length >= QUEUE_MODELS.length - 1 - BUFFER_LIMIT);
});

test('contact across the seam freezes exactly one failure and retry restores the level', () => {
  const traffic = new Traffic();
  const initial = structuredClone(traffic.cars);
  traffic.loop[0].distance = 0;
  traffic.loop[1].distance = LOOP_LENGTH - CONTACT + 0.01;
  traffic.update(1 / 60);
  assert.equal(traffic.state, 'failed');
  const crashed = traffic.crash;
  const world = structuredClone(traffic.cars);
  traffic.update(1);
  traffic.request();
  assert.equal(traffic.crash, crashed);
  assert.deepEqual(traffic.cars, world);
  traffic.reset();
  assert.deepEqual(traffic.cars, initial);
  assert.equal(traffic.state, 'playing');
  assert.equal(traffic.buffered, 0);
});

test('the shared merge corridor detects unsafe separation before loop arrival', () => {
  const traffic = new Traffic();
  traffic.request();
  const car = traffic.entering!;
  car.distance = -0.75;
  traffic.loop[0].distance = LOOP_LENGTH + car.distance;
  traffic.update(1 / 60);
  assert.equal(traffic.state, 'failed');
  assert.ok(traffic.crash?.includes(car));
});

for (const fps of [30, 60, 120]) {
  test(`30 seconds at ${fps} FPS preserves speed and spacing`, () => {
    const traffic = new Traffic();
    const separation = gap(traffic.loop[0].distance, traffic.loop[1].distance);
    for (let frame = 0; frame < fps * 30; frame++) traffic.update(1 / fps);
    assert.ok(Math.abs(traffic.loop[0].travelled - SPEED * 30) < 1e-9);
    assert.ok(Math.abs(gap(traffic.loop[0].distance, traffic.loop[1].distance) - separation) < 1e-9);
  });

  test(`the whole queue can merge at ${fps} FPS and wins only after the last merge`, () => {
    const traffic = new Traffic();
    let sawFinalMerge = false;
    for (let frame = 0; frame < 45 * fps && traffic.state === 'playing'; frame++) {
      if (traffic.safe) traffic.request();
      if (!traffic.queue.length && traffic.entering) {
        assert.equal(traffic.state, 'playing');
        sawFinalMerge = true;
      }
      traffic.update(1 / fps);
    }
    assert.ok(sawFinalMerge);
    assert.equal(traffic.state, 'complete');
    assert.equal(traffic.entering, null);
    assert.equal(traffic.loop.length, QUEUE_MODELS.length + 3);
  });
}

test('large frame deltas are clamped after a suspended frame', () => {
  const traffic = new Traffic();
  traffic.update(10);
  assert.equal(traffic.loop[0].travelled, SPEED * 0.05);
});

test('a buffered launch starts in about 0.42 seconds when the next gap is safe', () => {
  const traffic = new Traffic();
  traffic.request();
  traffic.request();
  const dt = 1 / 120;
  let elapsed = 0;
  while (traffic.queue.length === QUEUE_MODELS.length - 1 && elapsed < 1) {
    traffic.update(dt);
    elapsed += dt;
  }
  assert.equal(traffic.queue.length, QUEUE_MODELS.length - 2);
  assert.ok(elapsed >= 0.41 && elapsed <= 0.43, `release took ${elapsed} seconds`);
  assert.equal(traffic.state, 'playing');
});
