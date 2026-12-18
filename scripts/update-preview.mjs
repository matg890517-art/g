// Copies the shared build preview of the darehop repo into this one. The play page (portal/play.html) is built on it,
// so it looks and works like the preview in the developer console, with the same SDK inspector.
//   node scripts/update-preview.mjs "<darehop folder>"     (run pnpm install there first)
// Writes portal/preview.js and portal/preview.css (never edit them by hand) and scripts/darehop-sdk.js (the SDK of the test site).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const from = process.argv[2] && resolve(process.argv[2]);
// The Game kit's folder: it has React, the preview and esbuild among its packages (packages/starter before 2026-12-18).
const kit = from && ['game-kit', 'starter'].map((f) => join(from, 'packages', f)).find((f) => existsSync(join(f, 'node_modules', 'esbuild')));
if (!kit) {
  console.error('Usage: node scripts/update-preview.mjs "<darehop folder>"   (run pnpm install in that folder first)');
  process.exit(1);
}
const git = (...args) => execFileSync('git', args, { cwd: from, encoding: 'utf8' }).trim();
const SOURCES = ['packages/ui/src', 'packages/game-sdk', 'packages/contracts/src', 'packages/game-kit/src', 'packages/starter/src'];
const changed = git('status', '--porcelain', '--', ...SOURCES) ? ' with changes that are not committed' : '';
const note = `/* Made by scripts/update-preview.mjs from darehop ${git('rev-parse', '--short', 'HEAD')}${changed}. Do not edit. */`;

const { build } = createRequire(join(kit, 'package.json'))('esbuild');
await build({
  stdin: {
    contents: `
      import { createElement, useEffect, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { BuildPreview } from "@darehop/ui/build-preview";
      import "@darehop/ui/styles.css";
      import "@darehop/ui/console.css";
      window.GamePreview = { createElement, useEffect, useState, createRoot, BuildPreview };`,
    resolveDir: kit, loader: 'js',
  },
  outfile: resolve('portal/preview.js'),
  bundle: true, minify: true, target: 'es2022', charset: 'utf8', jsx: 'automatic', logLevel: 'warning',
  banner: { js: note, css: note },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_BRAND': '"fairplay"', 'process.env': '{}' },
});
copyFileSync(join(from, 'packages/game-sdk/public/sdk.js'), 'scripts/darehop-sdk.js');
const sdk = /\bVERSION = "([\d.]+)"/.exec(readFileSync('scripts/darehop-sdk.js', 'utf8'))?.[1];
const kb = (f) => `${Math.ceil(readFileSync(f).length / 1024)} KB`;
console.log(`${note}\npreview.js ${kb('portal/preview.js')}, preview.css ${kb('portal/preview.css')}, SDK ${sdk}`);
