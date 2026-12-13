import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { levels } from '../src/levels.ts';
import { ROAD_WIDTH, ROAD_Y, type TrackPath } from '../src/paths.ts';
import { roadEdgeSpans } from '../src/road-edges.ts';

const sampleRoute = (route: TrackPath, count: number) => Array.from({ length: count + 1 }, (_, i) => {
  const point = new Vector3();
  route.sample(route.length * i / count, point, new Vector3());
  return point;
});
const covers = (spans: {start: number; end: number}[], at: number) =>
  spans.some(({ start, end }) => at >= start && at <= end);

test('shoulders and rails leave the junction mouth open but stay across a real overpass', () => {
  const loop: TrackPath = { length: 12, sample: (d, pos, tangent) => {
    pos.set(d, ROAD_Y + .25, 0);
    tangent.set(1, 0, 0);
  }};
  const crossing = (y: number) =>
    Array.from({ length: 51 }, (_, i) => new Vector3(6, y, (i - 25) / 5));
  for (const offset of [ROAD_WIDTH / 2 + .105, -.97]) {
    const options = { offset, padding: .45, clearance: .88 };
    const atGrade = roadEdgeSpans(loop, crossing(ROAD_Y), options);
    assert.equal(atGrade.length, 2);
    assert.ok(covers(atGrade, 3) && covers(atGrade, 9));
    assert.ok(!covers(atGrade, 6));
    assert.deepEqual(roadEdgeSpans(loop, crossing(ROAD_Y + 1.95), options), [{ start: 0, end: 12 }]);
  }
});

test('Level 32 clips the raised rail where it crosses the entry, not over the central flyover', () => {
  const { loop, entry } = levels[31].course;
  const others = sampleRoute(entry, 160);
  const pos = new Vector3(), tangent = new Vector3();
  let clipped = 0, highRail = 0;
  for (const offset of [-.97, .97]) {
    const spans = roadEdgeSpans(loop, others, { offset, padding: .50, clearance: .88,
      omit: (_at, height) => height <= ROAD_Y + .16 });
    for (let i = 0; i < 700; i++) {
      const at = loop.length * i / 700;
      loop.sample(at, pos, tangent);
      if (pos.y > ROAD_Y + 1.65 && covers(spans, at)) highRail++;
      const mul = offset / Math.hypot(tangent.x, tangent.z);
      const x = pos.x - tangent.z * mul, z = pos.z + tangent.x * mul;
      const acrossEntry = pos.y > ROAD_Y + .17 && others.some(p => Math.abs(p.y - pos.y) < .77
        && Math.hypot(p.x - x, p.z - z) < ROAD_WIDTH / 2 + .38);
      if (acrossEntry) { assert.ok(!covers(spans, at)); clipped++; }
    }
  }
  assert.ok(clipped > 10, 'exercise the actual rail that previously crossed the entry');
  assert.ok(highRail > 10, 'retain the guardrail at the real flyover');
});

test('Figure Eight enters a flat stretch away from the flyover and keeps its old exit', () => {
  const { loop, entry, exit } = levels[8].course;
  const start = new Vector3(), end = new Vector3(), tangent = new Vector3(), approach = new Vector3();
  loop.sample(0, start, tangent);
  entry.sample(entry.length, end, approach);
  assert.ok(end.distanceTo(start) < .01);
  assert.ok(tangent.dot(approach) > .997, 'smooth tangent into the loop');
  assert.ok(start.x > 7 && Math.abs(start.y - ROAD_Y) < .01, 'merge on the flat right bank');
  const raised = sampleRoute(loop, 400).filter(p => p.y > ROAD_Y + .36);
  for (const point of sampleRoute(entry, 160)) {
    assert.ok(raised.every(p => Math.hypot(point.x - p.x, point.z - p.z) > 5.5));
  }
  exit!.path.sample(0, end, approach);
  assert.ok(end.distanceTo(new Vector3(-8.55, ROAD_Y, .01)) < .08);
});
