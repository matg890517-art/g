import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseMidi } from '../src/music/midi';
import { family } from '../src/music/synth';

const load = (f: string) => { const b = readFileSync(`src/assets/music/${f}`); return parseMidi(new Uint8Array(b).buffer as ArrayBuffer); };

// claude/stretchbug-music-brief.md: tempo, length in bars, range A1..C7, ≤12 notes at once, loop ends on the bar line
describe.each([
  ['bgm_menu.mid', 96, 32, [108, 24, 32, 73]],
  ['bgm_play.mid', 76, 40, [89, 12, 32, 8]],
] as const)('%s', (file, bpm, bars, progs) => {
  const s = load(file);
  it('tempo and loop length', () => {
    expect(Math.round(s.bpm)).toBe(bpm);
    expect(s.length).toBeCloseTo((bars * 4 * 60) / bpm, 3);
  });
  it('programs at the start, each with a real instrument family', () => {
    expect(Object.values(s.programs).sort()).toEqual([...progs].sort());
    for (const p of progs) expect(['bell', 'mallet', 'pluck', 'bass', 'pad', 'flute']).toContain(family(p));
  });
  it('notes stay in range and end inside the loop', () => {
    for (const n of s.notes) {
      expect(n.key).toBeGreaterThanOrEqual(33);
      expect(n.key).toBeLessThanOrEqual(96);
      expect(n.t + n.dur).toBeLessThanOrEqual(s.length + 1e-6);
    }
  });
  it('never more than 12 notes at once', () => {
    let worst = 0;
    for (const n of s.notes) worst = Math.max(worst, s.notes.filter((m) => m.ch !== 9 && m.t <= n.t + 1e-6 && m.t + m.dur > n.t + 1e-6).length);
    expect(worst).toBeLessThanOrEqual(12);
  });
});
