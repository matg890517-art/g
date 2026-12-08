// pnpm test:scripts — which games the Tests workflow runs for a change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedPaths, gamesFromPaths } from './changed-games.mjs';

const GAMES = ['2048', 'ludo', 'stretchbug'];

test('a change inside a game folder tests that game only', () => {
  assert.deepEqual(gamesFromPaths(['games/ludo/src/main.ts', 'games/ludo/README.md'], GAMES), ['ludo']);
  assert.deepEqual(gamesFromPaths(['games/stretchbug/a.ts', 'games/2048/b.ts'], GAMES), ['2048', 'stretchbug']);
});

test('a root package or lockfile change tests every game', () => {
  for (const file of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml']) {
    assert.deepEqual(gamesFromPaths([file, 'docs/RULES.md'], GAMES), GAMES, file);
  }
});

test('portal, docs, scripts and workflows test no game', () => {
  assert.deepEqual(gamesFromPaths(['portal/play.html', 'docs/RULES.md', 'scripts/release.mjs', '.github/workflows/test.yml', 'README.md'], GAMES), []);
});

test('a game package.json is not the root package.json', () => {
  assert.deepEqual(gamesFromPaths(['games/ludo/package.json'], GAMES), ['ludo']);
});

test('a removed game folder is skipped', () => {
  assert.deepEqual(gamesFromPaths(['games/gone/src/main.ts'], GAMES), []);
});

test('no usable base commit means "test every game"', () => {
  assert.equal(changedPaths(''), null);
  assert.equal(changedPaths('0000000000000000000000000000000000000000'), null);
  assert.equal(changedPaths('not-a-commit'), null);
});

test('a real base commit gives the changed files', () => {
  assert.deepEqual(changedPaths('HEAD'), []);
});
