import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('the static game references bundled assets', () => {
  for (const file of ['index.html', 'style.css', 'game.js']) {
    const content = readFileSync(new URL(file, import.meta.url), 'utf8');
    for (const [path] of content.matchAll(/assets\/[\w.-]+\.(?:webp|woff2)/g)) {
      assert.ok(existsSync(new URL(path, import.meta.url)), `${file}: missing ${path}`);
    }
  }
  for (let digit = 1; digit <= 9; digit++) {
    assert.ok(existsSync(new URL(`assets/${digit}.webp`, import.meta.url)));
  }
});
