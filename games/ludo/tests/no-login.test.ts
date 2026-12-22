// The owner's rule of 2026-12-19: a game without DareHop Coins has no Log in, no login call and no text about logging in
// or about Coins anywhere, and no reward ads (so no ad wait is needed).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every source file the game ships, except the SDK's own type file. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|js|html|css)$/.test(f) && !f.endsWith('darehop-sdk.d.ts') ? [p] : [];
  });
}

describe('no login and no Coins', () => {
  const files = [...sources('src'), 'index.html'];
  it('no login call, no Log in button or text, no Coins, no reward ad', () => {
    for (const f of files) {
      // code comments may say why there is none; only code and player text count
      const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      expect(s, f).not.toMatch(/player\s*\.\s*login|\.login\(/);
      expect(s, f).not.toMatch(/log ?in|sign ?in/i);
      expect(s, f).not.toMatch(/\beconomy\b|DareHop Coins|\bcoins?\b/i);
      expect(s, f).not.toMatch(/ads\s*\.\s*rewarded|ads!?\.rewarded/);
    }
  });
});
