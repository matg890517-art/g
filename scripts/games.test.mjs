// pnpm test:scripts — what the release and test scripts expect from every game folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listGames } from './changed-games.mjs';

for (const slug of listGames()) {
  test(`games/${slug}: package.json fits pnpm release and the workflows`, () => {
    const pkg = JSON.parse(readFileSync(new URL(`../games/${slug}/package.json`, import.meta.url), 'utf8'));
    // The zips are named <folder>-<version>-darehop.zip / -source.zip, and the release tag is <folder>@<version>.
    assert.equal(pkg.name, slug, 'package.json "name" must be the folder name');
    assert.match(pkg.version ?? '', /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/, 'version must be semver x.y.z');
    assert.ok(pkg.scripts?.release, 'needs a "release" script (pnpm release runs it)');
    assert.ok(pkg.scripts?.test, 'needs a "test" script (the Tests workflow runs it)');
  });
}
