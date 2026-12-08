// pnpm test:scripts — the source zip, on a small throwaway git repo with two games.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { sourceZip } from './source-zip.mjs';

function makeRepo(t) {
  const root = mkdtempSync(join(tmpdir(), 'g-source-zip-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  // A throwaway test repo: its own identity, no signing and no line-ending changes from this machine's git config.
  const git = (...args) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: root, stdio: 'pipe' });
  put('.gitignore', 'node_modules/\ndist/\nrelease/\n');
  put('games/demo/package.json', JSON.stringify({ name: 'demo', version: '1.2.3' }));
  put('games/demo/src/main.ts', 'export const v = 1;\n');
  put('games/demo/node_modules/dep/index.js', 'ignored\n');
  put('games/demo/dist/index.html', 'ignored\n');
  put('games/old/package.json', JSON.stringify({ name: 'old', version: '1.0.0', darehop: { prebuilt: true } }));
  put('games/old/build/index.html', '<!doctype html>\n');
  put('portal/index.html', 'not a game\n');
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return { root, put };
}

const filesIn = (zipFile) => {
  const entries = unzipSync(new Uint8Array(readFileSync(zipFile)));
  return Object.fromEntries(Object.entries(entries).filter(([name]) => !name.endsWith('/')).map(([name, bytes]) => [name, strFromU8(bytes)]));
};

test('zips the committed game folder inside a <game>/ folder, without ignored folders', (t) => {
  const { root } = makeRepo(t);
  const { file, bytes, uncommitted } = sourceZip('demo', { root });
  assert.equal(file, join(root, 'games/demo/release/demo-1.2.3-source.zip'));
  assert.ok(existsSync(file) && bytes > 0);
  assert.deepEqual(Object.keys(filesIn(file)).sort(), ['demo/package.json', 'demo/src/main.ts']);
  assert.deepEqual(uncommitted, []);
});

test('keeps uncommitted changes out of the zip and names them', (t) => {
  const { root, put } = makeRepo(t);
  put('games/demo/src/main.ts', 'export const v = 2;\n');
  put('games/demo/src/extra.ts', 'export {};\n');
  const { file, uncommitted } = sourceZip('demo', { root });
  const files = filesIn(file);
  assert.equal(files['demo/src/main.ts'], 'export const v = 1;\n');
  assert.equal(files['demo/src/extra.ts'], undefined);
  assert.deepEqual(uncommitted.sort(), ['games/demo/src/extra.ts', 'games/demo/src/main.ts']);
});

test('writes to another folder when asked', (t) => {
  const { root } = makeRepo(t);
  const outDir = join(root, 'elsewhere');
  const { file } = sourceZip('demo', { root, outDir });
  assert.equal(file, join(outDir, 'demo-1.2.3-source.zip'));
  assert.ok(!existsSync(join(root, 'games/demo/release')));
});

test('refuses a prebuilt game: it has no source', (t) => {
  const { root } = makeRepo(t);
  assert.throws(() => sourceZip('old', { root }), /prebuilt/);
});

test('says so when the game folder is not committed yet', (t) => {
  const { root, put } = makeRepo(t);
  put('games/fresh/package.json', JSON.stringify({ name: 'fresh', version: '0.1.0' }));
  assert.throws(() => sourceZip('fresh', { root }), /not committed yet/);
});

test('says so when the game does not exist', (t) => {
  const { root } = makeRepo(t);
  assert.throws(() => sourceZip('nope', { root }), /No games\/nope\/package\.json/);
});
