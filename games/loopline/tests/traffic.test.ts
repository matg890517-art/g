import { EXIT_SIGN_RADIUS, findExitSignPosition } from '../src/exit-sign.ts';
import { exitColor } from '../src/exit-colors.ts';
import { bounce, stepWreck, type Wreck } from '../src/wreck.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { angleDelta, circle, makeCourse, LOOP_LENGTH, QUEUE_SPACING, RADIUS, ROAD_WIDTH, widenCourse, wrap } from '../src/paths.ts';
import { levels, requiredHeadway, type Role, type Level } from '../src/levels.ts';
import { Traffic } from '../src/traffic.ts';
import { highestUnlocked, markComplete, readProgress } from '../src/progress.ts';

const pos = new Vector3();
const tangent = new Vector3();
const dt = 1 / 120;
const parkedCar = { model: 'sedan' } as const;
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

test('the entry and exit tips each extend six units without moving the merge', () => {
  const base = makeCourse(circle, 8, 2.5, LOOP_LENGTH / 2);
  const course = widenCourse(base);
  const original = new Vector3();
  const wider = new Vector3();
  base.entry.sample(0, original, tangent);
  original.x *= 1.14;
  course.entry.sample(0, wider, tangent);
  assert.ok(Math.abs(original.distanceTo(wider) - 6) < 1e-8);
  base.exit!.path.sample(base.exit!.path.length, original, tangent);
  original.x *= 1.14;
  course.exit!.path.sample(course.exit!.path.length, wider, tangent);
  assert.ok(Math.abs(original.distanceTo(wider) - 6) < 1e-8);
  course.entry.sample(course.entry.length, wider, tangent);
  course.loop.sample(0, original, tangent);
  assert.ok(wider.distanceTo(original) < 1e-8);
});

test('every exit sign clears the paved roads and shoulders', () => {
  for (const { id, course: { loop, entry, exit } } of levels) {
    if (!exit) continue;
    const paths = [loop, entry, exit.path];
    const samples = paths.flatMap(path => Array.from({ length: 121 }, (_, index) => {
      path.sample(path.length * index / 120, pos, tangent);
      return pos.clone();
    }));
    const sign = findExitSignPosition(exit.path, samples, new Box3().setFromPoints(samples));
    assert.ok(sign, `Level ${id} needs an exit sign`);
    for (const path of paths) {
      for (let index = 0; index <= 1000; index++) {
        path.sample(path.length * index / 1000, pos, tangent);
        const distance = Math.hypot(sign.x - pos.x, sign.z - pos.z);
        assert.ok(distance > (ROAD_WIDTH + .3) / 2 + EXIT_SIGN_RADIUS, `Level ${id} sign overlaps a shoulder`);
      }
    }
  }
});

for (const level of levels) {
  test(`Level ${level.id} fits the queue, has tangent joins and remains beatable at 30, 60 and 120 FPS`, () => {
    const { loop, entry, stop, exit } = level.course;
    assert.ok(stop >= 5 * QUEUE_SPACING);
    const p = new Vector3();
    const t = new Vector3();
    loop.sample(0, pos, tangent);
    entry.sample(entry.length, p, t);
    assert.ok(pos.distanceTo(p) < .001 && tangent.angleTo(t) < .02);
    if (exit) {
      loop.sample(exit.at, pos, tangent);
      exit.path.sample(0, p, t);
      assert.ok(pos.distanceTo(p) < .001 && tangent.angleTo(t) < .02);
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
      assert.ok(spacing > 1.14);
      advance(traffic, 1, fps);
      assert.ok(Math.abs(traffic.loop[0].travelled - traffic.speed) < 1e-10);
      assert.ok(Math.abs(wrap(traffic.loop[1].distance - traffic.loop[0].distance, loop.length) - spacing) < 1e-10);
      traffic.reset();
      assert.deepEqual(traffic.cars, initial);

      for (let i = 0; i < fps * 480 && traffic.state === 'playing'; i++) {
        if (traffic.canMerge()) traffic.request();
        traffic.update(1 / fps);
      }
      assert.equal(traffic.state, 'complete', `level ${level.id} at ${fps} FPS`);
      assert.equal(traffic.entering.length, 0);
      assert.ok(traffic.cars.every(car => car.phase === 'loop' || car.phase === 'exit' || car.phase === 'removed'));
    }
  });
}

test('an ordinary unsafe tap launches immediately and hits before the merge', () => {
  const traffic = new Traffic();
  traffic.request();
  while (traffic.entering.length && traffic.state === 'playing') traffic.update(dt);
  assert.ok(traffic.ready);
  traffic.loop[0].distance = traffic.level.course.loop.length - traffic.level.course.run;
  assert.equal(traffic.canMerge(), false);
  traffic.request();
  assert.ok(traffic.entering.length);
  advance(traffic, .6);
  assert.equal(traffic.state, 'failed');
  assert.ok(traffic.entering[0] && traffic.entering[0].distance < -.5);
  const pair = traffic.crash;
  const positions = pair!.map(car => car.wreck!.position.clone());
  advance(traffic, 1);
  assert.equal(traffic.crash, pair);
  assert.ok(pair!.every((car, index) => car.wreck!.position.distanceTo(positions[index]) > .05));
});

test('an unsafe first tap starts immediately', () => {
  const traffic = new Traffic();
  traffic.loop[0].distance = traffic.level.course.loop.length - traffic.level.course.run;
  assert.equal(traffic.canMerge(), false);
  traffic.request();
  assert.ok(traffic.entering.length);
  assert.equal(traffic.time, 0);
  advance(traffic, .6);
  assert.equal(traffic.state, 'failed');
});

test('ten fast taps with five cars ready launch exactly five, with no deferred releases', () => {
  const base = levels[0];
  const traffic = new Traffic({
    ...base, initial: [], course: { ...base.course, stop: 4 * QUEUE_SPACING + .05 },
    queue: Array(12).fill(parkedCar),
  });
  const accepted = traffic.queue.slice(0, 5);
  const waiting = traffic.queue.slice(5);
  assert.equal(traffic.queue.filter(car => car.distance >= 0).length, 5);

  for (let tap = 0; tap < 10; tap++) traffic.request();
  assert.deepEqual(traffic.entering, accepted, 'fast eligible taps launch together, without waiting for a merge');
  assert.deepEqual(traffic.queue, waiting);

  advance(traffic, 10);
  assert.equal(traffic.state, 'playing');
  assert.equal(traffic.ready, true);
  assert.equal(traffic.entering.length, 0);
  assert.deepEqual(traffic.loop, accepted);
  assert.deepEqual(traffic.queue, waiting, 'missed taps do not launch cars that become ready later');

  traffic.request();
  assert.deepEqual(traffic.entering, waiting.slice(0, 1), 'a fresh tap immediately releases exactly one car');
});

test('taps while the next car is off the board are discarded', () => {
  const traffic = new Traffic({ ...levels[0], initial: [] });
  const next = traffic.queue[0];
  next.distance = -0.001;
  for (let tap = 0; tap < 5; tap++) traffic.request();
  assert.deepEqual(traffic.entering, []);
  traffic.update(dt);
  assert.equal(traffic.ready, true);
  assert.equal(next.phase, 'queue');

  traffic.request();
  assert.deepEqual(traffic.entering, [next]);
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

test('the last successful merge completes the round with a special exit still pending', () => {
  const level = levels[14];
  const traffic = new Traffic({ ...level, initial: [], queue: [level.queue[0]] });
  const ambulance = traffic.queue[0];
  traffic.request();
  traffic.update(.01);
  assert.equal(traffic.state, 'playing');
  while (traffic.entering.length && traffic.state === 'playing') traffic.update(.05);
  assert.equal(traffic.state, 'complete');
  assert.equal(ambulance.phase, 'loop');
  assert.ok(ambulance.exitAfter! > ambulance.travelled);
  assert.ok(Math.abs(ambulance.distance) < 1e-8);
});

test('ambulance keeps its livery and takes the first exit while a car is queued', () => {
  const level: Level = { ...levels[14], queue: [levels[14].queue[0], parkedCar] };
  const traffic = new Traffic(level);
  const car = traffic.queue[0];
  assert.equal(car.exitColor, null);
  assert.ok(traffic.canMerge());
  traffic.request();
  while (car.phase === 'entry') traffic.update(dt);
  assert.ok(Math.abs(car.exitAfter! - level.course.run - level.course.exit!.at) < 1e-10);
  while (car.phase === 'loop') traffic.update(dt);
  assert.equal(car.phase, 'exit');
  assert.ok(car.travelled < level.course.run + level.course.loop.length);
  assert.equal(traffic.state, 'playing');
  assert.ok(!traffic.loop.includes(car));
  while (car.phase === 'exit') traffic.update(dt);
  assert.equal(traffic.state, 'playing');
});

test('an exit-sign car needs the matching pass color', () => {
  const course = levels[20];
  for (const matches of [true, false]) {
    const traffic = new Traffic({ ...course, initial: [], queue: [{ model: 'sedan', role: 'exit' }, parkedCar] });
    const car = traffic.queue[0];
    assert.equal(car.exitColor, exitColor(course.id).hex);
    if (!matches) car.exitColor = exitColor(course.id + 1).hex;
    traffic.request();
    advance(traffic, 25);
    assert.equal(car.phase, matches ? 'removed' : 'loop');
    assert.equal(traffic.state, 'playing');
  }
});

test('police converts the nearest eligible car ahead once and can exit alone', () => {
  const chapter = levels[9];
  for (const initial of [[.13, .28, .8], []]) {
    const level: Level = { ...chapter, initial, queue: [chapter.queue[0], parkedCar] };
    const traffic = new Traffic(level);
    traffic.request();
    advance(traffic, .85);
    const converted = traffic.cars.filter(car => car.convertedAt !== null);
    assert.deepEqual(converted.map(car => car.id), initial.length > 1 ? [0] : []);
    if (converted.length) {
      const target = converted[0];
      assert.ok(Math.abs(target.distance - (level.initial[0] * level.course.loop.length + .85 * traffic.speed)) < 1e-8);
    }
    advance(traffic, 35);
    assert.equal(traffic.state, 'playing');
    assert.equal(traffic.loop.length, initial.length - converted.length);
    traffic.reset();
    assert.ok(traffic.cars.every(car => car.convertedAt === null && car.exitAfter === null));
  }
});

test('a parked queue has clearance for a full lap on every course', () => {
  for (const level of levels) {
    const traffic = new Traffic(level);
    advance(traffic, Math.ceil(level.course.loop.length / traffic.speed) + 1, 30);
    assert.equal(traffic.state, 'playing', level.title);
    assert.equal(traffic.queue.length, level.queue.length);
  }
});

test('contact elsewhere on the loop, in the queue, and on the exit ramp ends the round', () => {
  for (const phase of ['loop', 'queue', 'exit'] as const) {
    const traffic = new Traffic(levels[9]);
    const [a, b] = phase === 'queue' ? traffic.queue : traffic.loop;
    if (phase === 'exit') {
      a.phase = b.phase = 'exit';
      a.distance = 2;
      traffic.loop.splice(0, 2);
    }
    b.distance = a.distance + .9;
    traffic.update(dt);
    assert.equal(traffic.state, 'failed', phase);
    assert.deepEqual(traffic.crash, [a, b]);
    assert.equal(traffic.impacts[0].time, 0);
  }
});

test('contact is detected at the same position across frame rates', () => {
  const positions = [30, 60, 120].map(fps => {
    const traffic = new Traffic();
    traffic.request();
    assert.ok(traffic.entering.length);
    traffic.loop[0].distance = traffic.level.course.loop.length - traffic.level.course.run;
    advance(traffic, .8, fps);
    assert.equal(traffic.state, 'failed');
    assert.ok(traffic.entering[0] && traffic.entering[0].distance < -.5);
    return traffic.impacts[0].point.clone();
  });
  assert.ok(positions.every(position => position.distanceTo(positions[0]) < .001));
});

test('uninvolved traffic continues into successive wrecks while Retry restores the round', () => {
  const level = { ...levels[0], initial: [.30, .32, .19, .09] };
  const traffic = new Traffic(level);
  const initial = structuredClone(traffic.cars);
  const [first, second, follower, last] = traffic.loop;
  traffic.update(dt);
  assert.equal(traffic.state, 'failed');
  assert.deepEqual(traffic.crash, [first, second]);
  assert.equal(traffic.impacts.length, 1);
  const wreck = [first.distance, second.distance];
  const followerStart = follower.distance;
  const lastStart = last.distance;

  advance(traffic, .3);
  assert.ok(follower.distance > followerStart && follower.wreckedAt === null);
  assert.ok(last.distance > lastStart);
  assert.deepEqual([first.distance, second.distance], wreck);
  const waiting = traffic.queue.length;
  traffic.request();
  assert.equal(traffic.queue.length, waiting);

  advance(traffic, 3);
  assert.ok(traffic.impacts.length >= 3);
  assert.ok(follower.wreckedAt !== null && last.wreckedAt !== null);
  assert.ok(follower.wreckedAt < last.wreckedAt);
  assert.equal(traffic.moving, false);
  const stopped = traffic.loop.map(car => car.wreck!.position.clone());
  const impacts = traffic.impacts.length;
  advance(traffic, 1);
  assert.deepEqual(traffic.loop.map(car => car.wreck!.position), stopped);
  assert.equal(traffic.impacts.length, impacts);
  traffic.reset();
  assert.deepEqual(traffic.cars, initial);
  assert.deepEqual(traffic.impacts, []);
  assert.equal(traffic.state, 'playing');
});

test('head-on wrecks rebound in opposite directions and a rear impact transfers momentum', () => {
  const make = (x: number, vx: number): Wreck => ({
    position: new Vector3(x, .19, 0), velocity: new Vector3(vx, 0, 0), yaw: 0, pitch: 0, spin: 0,
  });
  const axis = new Vector3(1, 0, 0);
  const [a, b] = [make(-.55, 4), make(.55, -4)];
  bounce(a, b, axis, new Vector3(0, .19, .2), 0);
  assert.ok(a.velocity.x < 0 && b.velocity.x > 0);
  assert.ok(Math.abs(a.velocity.x + b.velocity.x) < 1e-10);
  assert.ok(Math.abs(a.velocity.x + 2.72) < 1e-10);
  assert.ok(a.spin * b.spin < 0);

  const [c, d] = [make(-.55, 4), make(.55, 0)];
  bounce(c, d, axis, new Vector3(0, .19, 0), 0);
  assert.ok(d.velocity.x > c.velocity.x && c.velocity.x > 0);
  assert.ok(Math.abs(c.velocity.x + d.velocity.x - 4) < 1e-10);
  stepWreck(d, .2);
  assert.ok(d.position.x > .8);
  stepWreck(d, 2);
  assert.equal(d.velocity.lengthSq(), 0);
});

test('clearance skips specials and marked cars, including backward across the seam', () => {
  for (const level of [levels[119], levels[118]]) {
    for (const [role, model, expected] of [
      ['police', 'police', [4]], ['fire', 'firetruck', [4, 5]], ['garbage', 'garbage-truck', [7]],
    ] as const) {
      const { loop, run } = level.course;
      const initial = [.07, .14, .21, .28, .35, .42, .51, .64, .72, .79, .86, .93]
        .map(at => wrap(at - run / loop.length, 1));
      const traffic = new Traffic({ ...level, initial, queue: [{ role, model }, parkedCar] });
      traffic.reset(traffic.level, { normal: 'kart-oobi' });
      const cars = traffic.loop;
      const roles: Role[] = ['taxi', 'ambulance', 'normal', 'heavy', 'normal', 'normal',
        'exit', 'normal', 'fire', 'normal', 'taxi', 'delivery'];
      cars.forEach((car, index) => { car.role = roles[index]; });
      cars[2].exitColor = exitColor(level.id).hex;
      cars[9].exitAfter = 1000;
      const scheduled = traffic.cars.slice(0, 12).map(car => car.exitAfter);
      traffic.request();
      assert.ok(cars.every(car => car.convertedAt === null), 'ability waits for the merge');
      while (traffic.entering.length && traffic.state === 'playing') traffic.update(dt);
      assert.equal(traffic.state, 'playing', role);
      const selected = traffic.cars.filter(car => car.convertedAt !== null);
      assert.deepEqual(selected.map(car => car.id), expected);
      for (const car of selected) {
        assert.equal(car.model, 'kart-oobi');
        assert.equal(car.role, 'normal');
        assert.equal(car.exitColor, exitColor(level.id).hex);
        assert.ok(car.exitAfter !== null);
      }
      for (const car of cars.slice(0, 12).filter(car => car.convertedAt === null)) {
        assert.equal(car.exitAfter, scheduled[car.id]);
      }
      advance(traffic, .5);
      assert.deepEqual(traffic.cars.filter(car => car.convertedAt !== null), selected);
    }
  }
});

test('fire can select a single eligible car when its second target is unavailable', () => {
  const level = levels[19];
  const { loop, run } = level.course;
  const initial = [.18, .83].map(at => wrap(at - run / loop.length, 1));
  const traffic = new Traffic({ ...level, initial, queue: [{ model: 'firetruck', role: 'fire' }, parkedCar] });
  const [ineligible, target] = traffic.loop;
  ineligible.role = 'delivery';
  const fire = traffic.queue[0];
  traffic.request();
  while (traffic.entering.length && traffic.state === 'playing') traffic.update(dt);
  assert.deepEqual(traffic.cars.filter(car => car.convertedAt !== null), [target]);
  assert.ok(Math.abs(fire.exitAfter! - run - level.course.exit!.at) < 1e-8);
  while (fire.phase === 'loop' && traffic.state === 'playing') traffic.update(dt);
  assert.equal(fire.phase, 'exit');
  assert.ok(fire.travelled < run + loop.length);
  advance(traffic, 35);
  assert.equal(traffic.state, 'playing');
  assert.equal(fire.phase, 'removed');
});

test('the garbage truck marks a car behind and takes its first open exit', () => {
  const level = levels[29];
  const { loop, run, exit } = level.course;
  const initial = [.82, .91].map(at => wrap(at - run / loop.length, 1));
  const traffic = new Traffic({ ...level, initial, queue: [{ model: 'garbage-truck', role: 'garbage' }, parkedCar] });
  const [target, taxi] = traffic.loop;
  taxi.role = 'taxi';
  const garbage = traffic.queue[0];
  traffic.request();
  while (garbage.phase === 'entry' && traffic.state === 'playing') traffic.update(dt);
  assert.deepEqual(traffic.cars.filter(car => car.convertedAt !== null), [target]);
  assert.ok(Math.abs(garbage.exitAfter! - run - exit!.at) < 1e-8);
  while (garbage.phase === 'loop' && traffic.state === 'playing') traffic.update(dt);
  assert.equal(garbage.phase, 'exit');
  assert.ok(garbage.travelled < run + loop.length);
});

test('the same gap passes normal cars and collides with a heavy truck', () => {
  const chapter = levels[4];
  for (const expected of ['playing','failed'] as const) {
    const traffic = new Traffic({...chapter,initial:[.37,.53]});
    const [a,b] = traffic.loop;
    b.distance = a.distance + 1.28;
    if (expected === 'failed') a.role = 'heavy';
    traffic.update(dt);
    assert.equal(traffic.state,expected);
  }
});

test('v3 completion IDs survive migration and earned skins stay role-specific', () => {
  const completed = Array.from({length:12},(_,i)=>i+1);
  const save = readProgress(JSON.stringify({completed,selected:12,skins:{normal:'suv-luxury',heavy:'truck-flat'}}));
  assert.deepEqual(save.completed,completed);
  assert.equal(highestUnlocked(save),13);
  assert.deepEqual(save.skins,{normal:'suv-luxury'});
  const traffic = new Traffic(levels[9]);
  traffic.reset(levels[9],save.skins);
  assert.equal(traffic.loop[0].model,'suv-luxury');
  assert.equal(traffic.queue[0].model,'police');
});

test('the in-game skin picker changes only normal vehicle models', () => {
  const traffic = new Traffic(levels[14]);
  advance(traffic, .25);
  const before = structuredClone(traffic.cars);
  const time = traffic.time;
  traffic.applyNormalSkin('sedan-sports');
  assert.deepEqual(traffic.cars, before.map(car => car.role === 'normal'
    ? { ...car, model: 'sedan-sports' } : car));
  assert.equal(traffic.time, time);
  traffic.applyNormalSkin();
  assert.deepEqual(traffic.cars, before);
});

test('taxi and delivery take their own exits after one and two full laps', () => {
  for (const [id, role, laps, model] of [[6, 'taxi', 1, 'taxi'], [25, 'delivery', 2, 'delivery-flat']] as const) {
    const level = levels[id - 1];
    const spec = level.queue.find(car => car.role === role)!;
    const { run, loop, exit } = level.course;
    assert.ok(exit);
    assert.equal(requiredHeadway(2, [spec, spec, { model: 'sedan', role: 'exit' }, spec]), 3);
    const traffic = new Traffic({ ...level, initial: [], queue: [spec, parkedCar] });
    traffic.reset(traffic.level, { normal: 'suv-luxury', delivery: 'delivery-flat' });
    const car = traffic.queue[0];
    assert.equal(car.model, model);
    assert.equal(car.exitColor, null);
    traffic.request();
    assert.equal(car.exitAfter, null);
    while (traffic.entering.length && traffic.state === 'playing') traffic.update(dt);
    const departure = run + laps * loop.length + exit.at;
    assert.ok(Math.abs(car.exitAfter! - departure) < 1e-8);
    while (car.phase === 'loop' && traffic.state === 'playing') traffic.update(dt);
    assert.equal(car.phase, 'exit');
    assert.ok(car.travelled >= departure);
    advance(traffic, 12);
    assert.equal(traffic.state, 'playing');
    assert.equal(car.phase, 'removed');
    assert.equal(car.exitColor, null);
  }
});

test('a busy exit defers an eligible vehicle by one lap', () => {
  const chapter = levels[9];
  const traffic = new Traffic({ ...chapter, initial:[.1,.4] });
  const [car, blocker] = traffic.loop;
  const { loop, exit } = chapter.course;
  car.distance = exit!.at - .02;
  car.exitAfter = .02;
  blocker.phase = 'exit';
  blocker.distance = 1.15;
  traffic.loop.pop();
  traffic.update(dt);
  assert.equal(car.phase,'loop');
  assert.equal(car.exitAfter,.02+loop.length);
});

test('police keeps its livery and both police and clearance targets take the first available exit', () => {
  const chapter = levels[9];
  const traffic = new Traffic({ ...chapter, initial:[.16,.45],queue:[chapter.queue[0], parkedCar] });
  const police = traffic.queue[0];
  const color = exitColor(chapter.id).hex;
  assert.equal(police.exitColor,null);
  assert.equal(traffic.loop[0].exitColor,null);
  traffic.request();
  while (traffic.entering.length && traffic.state === 'playing') traffic.update(dt);
  assert.equal(traffic.state,'playing');
  assert.ok(Math.abs(police.exitAfter! - chapter.course.run - chapter.course.exit!.at)<1e-8);
  const converted = traffic.cars.find(car=>car.convertedAt!==null);
  assert.equal(converted?.exitColor,color);
  while (police.phase === 'loop' && traffic.state === 'playing') traffic.update(dt);
  assert.equal(police.phase,'exit');
  assert.ok(police.travelled < chapter.course.run + chapter.course.loop.length);
});

test('a tap on an off-board queued car never becomes a delayed launch', () => {
  const traffic = new Traffic();
  const car = traffic.queue[0];
  car.distance = -.1;
  traffic.request();
  advance(traffic, .2);
  assert.ok(traffic.ready);
  assert.equal(traffic.entering.length,0);
  traffic.request();
  assert.deepEqual(traffic.entering,[car]);
});

test('bridge approach begins at road height in both travel directions', () => {
  for (const level of [levels[8], levels[10]]) {
    const { entry } = level.course;
    entry.sample(0,pos,tangent);
    assert.ok(Math.abs(pos.y - .19) < .002);
    assert.ok(Math.abs(tangent.y) < .002);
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
  assert.equal(highestUnlocked(progress), 13);
  assert.equal(progress.completed.length, 12);
});
