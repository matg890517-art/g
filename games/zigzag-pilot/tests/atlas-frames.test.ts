/**
 * 1.0.1 (art v2): every atlas frame the code refers to exists in public/assets/atlas.json,
 * and the separately loaded files (logo, boot pieces, backgrounds) exist.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dynamicFrames } from '../src/render/frames';

const atlas = JSON.parse(readFileSync('public/assets/atlas.json', 'utf8')) as { textures: { frames: { filename: string }[] }[] };
const inAtlas = new Set(atlas.textures.flatMap((t) => t.frames.map((f) => f.filename)));
const manifest = readFileSync('art/manifest.md', 'utf8');
const packNames = new Set([...manifest.matchAll(/^\| \d+ \| \d+ \| ([a-z0-9_A-Z]+) \|/gm)].map((m) => m[1]));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const sources = walk('src').filter((f) => f.endsWith('.ts')).map((f) => readFileSync(f, 'utf8')).join('\n');

describe('art v2 atlas', () => {
  it('every pack frame name written in src/ is in atlas.json', () => {
    const used = [...sources.matchAll(/['"`]([a-z][a-z0-9_]*[a-zA-Z0-9])['"`]/g)].map((m) => m[1]).filter((n) => packNames.has(n));
    const separate = new Set(['logo', 'loading_bar_track', 'loading_bar_fill', 'ui_line_cyan', 'ui_line_magenta']);
    const missing = [...new Set(used)].filter((n) => !inAtlas.has(n) && !separate.has(n));
    expect(used.length).toBeGreaterThan(40);
    expect(missing).toEqual([]);
  });

  it('every frame built from parts (ship poses, button states, strips, how-to) is in atlas.json', () => {
    expect(dynamicFrames().filter((n) => !inAtlas.has(n))).toEqual([]);
  });

  it('1.0.3: every own-art frame written in src/ is in atlas.json, and the old gate is gone', () => {
    const own = new Set(readdirSync('art/own').filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)));
    const used = [...sources.matchAll(/['"`]([a-z][a-z0-9_]*[a-zA-Z0-9])['"`]/g)].map((m) => m[1]).filter((n) => own.has(n));
    expect(new Set(used).size).toBeGreaterThan(15);
    expect([...new Set(used)].filter((n) => !inAtlas.has(n))).toEqual([]);
    expect(inAtlas.has('finish_gate')).toBe(false);
    expect(sources).not.toMatch(/['"`]finish_gate/);
  });

  it('no 1.0.0 code-drawn texture keys are left', () => {
    expect(sources).not.toMatch(/['"`]t_(block|ramp\w+|spike|edge\w*|stars|dot|bit)['"`]/);
    expect(sources).not.toMatch(/makeTextures|generateTexture|createCanvas/);
  });

  it('the files loaded outside the atlas exist', () => {
    for (const f of ['logo.png', 'bg-landscape.jpg', 'bg-portrait.jpg', 'boot/loading_bar_track.png', 'boot/loading_bar_fill.png', 'boot/ui_line_cyan.png', 'boot/ui_line_magenta.png',
      // 1.0.5: own playfield background.
      'bg/space_far_L.jpg', 'bg/space_far_P.jpg', 'bg/space_stars.png', 'bg/space_nebula.png', 'bg/space_dust.png']) {
      expect(existsSync(join('public/assets', f)), f).toBe(true);
    }
  });
});
