import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { angleDelta, circle, LOOP_LENGTH, QUEUE_SPACING, RADIUS, wrap } from '../src/paths.ts';
import { levels, type Level } from '../src/levels.ts';
import { BUFFER_LIMIT, CONTACT, Traffic } from '../src/traffic.ts';
import { highestUnlocked, markComplete, readProgress } from '../src/progress.ts';

const pos = new Vector3();
const tangent = new Vector3();
const dt = 1 / 120;
const advance = (traffic: Traffic, seconds: number, fps = 120) => {
  for (let i = 0; i < Math.round(seconds * fps); i++) traffic.update(1 / fps);
};

test('cardinal tangents point forward through ten continuous laps', () => {
  const quadrants = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  quadrants.forEach(([x, z], i) => {
    circle.sample(LOOP_LENGTH * i / 4, pos, tangent);
    assert.ok(tangent.distanceTo(new Vector3(x, 0, z)) < 1e-12);
  });
  let heading = Math.PI / 2;
  for (let i = 1; i <= 6000; i++) {
    circle.sample(i * LOOP_LENGTH / 600, pos, tangent);
    const change = angleDelta(heading, Math.atan2(tangent.x, tangent.z));
    assert.ok(Math.abs(change - Math.PI / 300) < 1e-11);
    heading += change;
    assert.ok(Math.abs(Math.hypot(pos.x, pos.z) - RADIUS) < 1e-11);
  }
});

for (const level of levels) {
  test(`Level ${level.id} fits the queue, has tangent joins and remains beatable at 30, 60 and 120 FPS`, () => {
    const { loop, entry, stop, exit } = level.course;
    assert.ok(stop >= (level.queue.length - 1) * QUEUE_SPACING);
    const p = new Vector3();
    const t = new Vector3();
    loop.sample(0, pos, tangent);
    entry.sample(entry.length, p, t);
    assert.ok(pos.distanceTo(p) < 1e-8 && tangent.angleTo(t) < .02);
    if (exit) {
      loop.sample(exit.at, pos, tangent);
      exit.path.sample(0, p, t);
      assert.ok(pos.distanceTo(p) < 1e-8 && tangent.angleTo(t) < .02);
    }
    for (const path of [loop, entry, ...(exit ? [exit.path] : [])]) {
      const step = path.length / 250;
      path.sample(0, p, t);
      for (let i = 1; i <= 250; i++) {
        path.sample(step * i, pos, tangent);
        assert.ok(Math.abs(pos.distanceTo(p) / step - 1) < .035);
        assert.ok(tangent.angleTo(t) < .25);
        p.copy(pos);
        t.copy(tangent);
      }
    }

    for (const fps of [30, 60, 120]) {
      const traffic = new Traffic(level);
      const initial = structuredClone(traffic.cars);
      const original = traffic.loop[0].distance;
      const spacing = traffic.loop[1].distance - original;
      assert.ok(spacing > CONTACT);
      advance(traffic, 1, fps);
      assert.ok(Math.abs(traffic.loop[0].travelled - traffic.speed) < 1e-10);
      assert.ok(Math.abs(wrap(traffic.loop[1].distance - traffic.loop[0].distance, loop.length) - spacing) < 1e-10);
      traffic.reset();
      assert.deepEqual(traffic.cars, initial);

      for (let i = 0; i < fps * 75 && traffic.state === 'playing'; i++) {
        if (traffic.canMerge()) traffic.request();
        traffic.update(1 / fps);
      }
      assert.equal(traffic.state, 'complete', `level ${level.id} at ${fps} FPS`);
      assert.equal(traffic.entering, null);
      assert.ok(traffic.cars.every(car => car.role === 'normal' || car.phase === 'removed'));
    }
  });
}

test('an ordinary unsafe tap launches immediately and collides at the merge', () => {
  const traffic = new Traffic();
  traffic.request();
  advance(traffic, .6);
  assert.ok(traffic.ready);
  traffic.loop[0].distance = traffic.level.course.loop.length - traffic.level.course.run;
  assert.equal(traffic.canMerge(), false);
  traffic.request();
  assert.ok(traffic.entering);
  advance(traffic, .6);
  assert.equal(traffic.state, 'failed');
  const pair = traffic.crash;
  const snapshot = structuredClone(traffic.cars);
  advance(traffic, 1);
  assert.equal(traffic.crash, pair);
  assert.deepEqual(traffic.cars, snapshot);
});

test('the first tap waits at most 150 ms and then attempts even an occupied merge', () => {
  const traffic = new Traffic();
  traffic.loop[0].distance = traffic.level.course.loop.length - traffic.level.course.run;
  traffic.request();
  assert.equal(traffic.entering, null);
  advance(traffic, .125);
  assert.equal(traffic.entering, null);
  advance(traffic, .025);
  assert.ok(traffic.entering);
  advance(traffic, .6);
  assert.equal(traffic.state, 'failed');
});

test('buffer is capped and its first launch fires in about 0.42 seconds at standard speed', () => {
  const traffic = new Traffic(levels[4]);
  traffic.request();
  for (let i = 0; i < 20; i++) traffic.request();
  assert.equal(traffic.buffered, BUFFER_LIMIT);
  let elapsed = 0;
  while (traffic.buffered === BUFFER_LIMIT && elapsed < 1) {
    traffic.update(dt);
    elapsed += dt;
  }
  assert.ok(elapsed >= .41 && elapsed <= .43);
  assert.equal(traffic.queue.length, traffic.level.queue.length - 2);
});

test('the two branches of each bridge cross horizontally with vertical clearance', () => {
  for (const level of [levels[8], levels[10]]) {
    const { loop } = level.course;
    const heights = [];
    const crossings: number[] = [];
    for (let i = 0; i < 4096; i++) {
      loop.sample(loop.length * i / 4096, pos, tangent);
      if (Math.hypot(pos.x, pos.z) < .025) {
        heights.push(pos.y);
        crossings.push(i / 4096);
      }
    }
    assert.ok(Math.max(...heights) - Math.min(...heights) >= 1.9);
    const traffic = new Traffic({ ...level, initial: [
      crossings[heights.indexOf(Math.min(...heights))],
      crossings[heights.indexOf(Math.max(...heights))],
    ] });
    advance(traffic, .25);
    assert.equal(traffic.state, 'playing');
    assert.equal(traffic.crash, null);
  }
});

test('queued green exits only after its full lap and completion waits for the exit road', () => {
  const level: Level = { ...levels[5], queue: [levels[5].queue[0]] };
  const traffic = new Traffic(level);
  const car = traffic.queue[0];
  assert.ok(traffic.canMerge());
  traffic.request();
  while (car.phase === 'entry') traffic.update(dt);
  while (car.travelled < level.course.run + level.course.loop.length) traffic.update(dt);
  assert.equal(car.phase, 'loop');
  while (car.phase === 'loop') traffic.update(dt);
  assert.equal(car.phase, 'exit');
  assert.equal(traffic.state, 'playing');
  assert.ok(!traffic.loop.includes(car));
  while (car.phase === 'exit') traffic.update(dt);
  assert.equal(traffic.state, 'complete');
});

test('police converts the nearest eligible car ahead once and can exit alone', () => {
  const chapter = levels[9];
  for (const initial of [[.13, .28, .8], [.8]]) {
    const level: Level = { ...chapter, initial, queue: [chapter.queue[0]] };
    const traffic = new Traffic(level);
    traffic.request();
    advance(traffic, .5);
    const converted = traffic.cars.filter(car => car.role === 'exit');
    assert.deepEqual(converted.map(car => car.id), initial.length > 1 ? [0] : []);
    if (converted.length) {
      const target = converted[0];
      assert.ok(Math.abs(target.distance - (level.initial[0] * level.course.loop.length + .5 * traffic.speed)) < 1e-8);
    }
    advance(traffic, 35);
    assert.equal(traffic.state, 'complete');
    assert.equal(traffic.loop.length, initial.length - converted.length);
    traffic.reset();
    assert.ok(traffic.cars.every(car => car.convertedAt === null && car.exitAfter === null));
  }
});

test('progress unlocks in order, survives a round trip and rejects corrupt saves', () => {
  const progress = readProgress('broken');
  assert.equal(highestUnlocked(progress), 1);
  markComplete(progress, 2);
  assert.deepEqual(progress.completed, []);
  markComplete(progress, 1);
  assert.equal(highestUnlocked(progress), 2);
  markComplete(progress, 1);
  progress.selected = 2;
  assert.deepEqual(readProgress(JSON.stringify(progress)), progress);
  for (let i = 2; i <= 12; i++) markComplete(progress, i);
  assert.equal(highestUnlocked(progress), 12);
  assert.equal(progress.completed.length, 12);
});
