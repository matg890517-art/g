// The owner's rule of 2026-12-19: a game without DareHop Coins has no Log in, no login call and no text about logging in
// or about Coins anywhere, and no reward ads (so no ad wait is needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Every source file the game ships. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|js|html|css)$/.test(f) ? [p] : [];
  });
}

test('no login call, no Log in button or text, no Coins, no reward ad', () => {
  for (const f of [...sources('src'), 'index.html']) {
    // code comments may say why there is none; only code and player text count
    const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    assert.doesNotMatch(s, /player\s*\.\s*login|\.login\(/, f);
    assert.doesNotMatch(s, /log ?in|sign ?in/i, f);
    assert.doesNotMatch(s, /\beconomy\b|DareHop Coins|\bcoins?\b/i, f);
    assert.doesNotMatch(s, /ads\s*\.\s*rewarded/, f);
  }
});
