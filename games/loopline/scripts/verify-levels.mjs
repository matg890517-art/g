import { readFileSync, writeFileSync } from 'node:fs';
import { levels } from '../src/levels.ts';
import { Traffic } from '../src/traffic.ts';

const url = new URL('../tests/winning-inputs.json', import.meta.url);
const generate = process.argv.includes('--write');
const fps = 60;
const data = generate ? { fps, levels: {} } : JSON.parse(readFileSync(url, 'utf8'));
let failed = false;
for (const level of levels) {
  const traffic = new Traffic(level);
  const ticks = generate ? [] : [...data.levels[level.id]];
  let input = 0;
  for (let frame = 0; frame < fps * 480 && traffic.state === 'playing'; frame++) {
    if (generate ? traffic.canMerge() : ticks[input] === frame) {
      if (generate) ticks.push(frame);
      traffic.request();
      input++;
    }
    traffic.update(1 / fps);
  }
  if (traffic.state !== 'complete' || input !== level.queue.length) {
    console.error(`Level ${level.id}: ${traffic.state}, ${traffic.queue.length} queued at ${traffic.time.toFixed(1)} s`);
    failed = true;
  } else if (generate) {
    data.levels[level.id] = ticks;
  }
}
if (failed) process.exitCode = 1;
else {
  if (generate) writeFileSync(url, JSON.stringify(data) + '\n');
  console.log(`${levels.length} winning input replays verified at ${fps} FPS`);
}
