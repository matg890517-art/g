// Builds the test site: every game's Pages build (no DareHop SDK) + the portal, into site/.
//   node scripts/build-site.mjs              build all games (unchanged games come from .site-cache/)
//   node scripts/build-site.mjs stretchbug   rebuild only these games, reuse the cache for the rest
// Writes site/games.json (title, version, sizes …) that the portal reads.
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = process.cwd();
const SITE = join(ROOT, 'site');
const CACHE = join(ROOT, '.site-cache');
const SKIP = new Set(['node_modules', 'dist', 'dist-pages', 'release', '.turbo']);
const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.xml', '.mid']);
const SITE_LIMIT = 800 * 1024 * 1024; // GitHub Pages allows 1 GB; stop well before it
const only = new Set(process.argv.slice(2));

function walk(dir, out = [], skip = SKIP) {
  for (const name of readdirSync(dir).sort()) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out, skip); else out.push(p);
  }
  return out;
}

function hashGame(dir) {
  const h = createHash('sha1');
  for (const f of walk(dir)) { h.update(relative(dir, f)); h.update(readFileSync(f)); }
  return h.digest('hex').slice(0, 12);
}

function measure(dir) {
  let bytes = 0, transfer = 0, files = 0;
  for (const f of walk(dir, [], new Set())) {
    const b = readFileSync(f);
    files++; bytes += b.length;
    transfer += TEXT.has(extname(f).toLowerCase()) ? gzipSync(b).length : b.length;
  }
  return { bytes, transfer, files };
}

const mb = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';

rmSync(SITE, { recursive: true, force: true });
mkdirSync(join(SITE, 'games'), { recursive: true });
mkdirSync(join(SITE, 'covers'), { recursive: true });
mkdirSync(CACHE, { recursive: true });

const games = [];
for (const slug of readdirSync(join(ROOT, 'games')).sort()) {
  const dir = join(ROOT, 'games', slug);
  const pkgPath = join(dir, 'package.json');
  if (!existsSync(pkgPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  if (!pkg.scripts?.['build:pages']) { console.log(`skip ${slug}: no build:pages script`); continue; }

  const hash = hashGame(dir);
  const cached = join(CACHE, slug, hash);
  if (only.size ? only.has(slug) || !existsSync(cached) : !existsSync(cached)) {
    console.log(`build ${slug} ${pkg.version} (${hash})`);
    execSync('pnpm run build:pages', { cwd: dir, stdio: 'inherit' });
    rmSync(join(CACHE, slug), { recursive: true, force: true }); // keep only the newest build per game
    cpSync(join(dir, 'dist-pages'), cached, { recursive: true });
  } else {
    console.log(`cache ${slug} ${pkg.version} (${hash})`);
  }
  cpSync(cached, join(SITE, 'games', slug), { recursive: true });

  const meta = pkg.darehop ?? {};
  let cover = null;
  if (meta.cover && existsSync(join(dir, meta.cover))) {
    cover = `covers/${slug}${extname(meta.cover)}`;
    cpSync(join(dir, meta.cover), join(SITE, cover));
  }
  // Coin packs: the JSON block {"packages":[…]} in the game's COIN_PACKS.md (the portal's fake Coins tab starts from it).
  let coinPacks = [];
  const packsMd = join(dir, 'COIN_PACKS.md');
  if (existsSync(packsMd)) {
    for (const m of readFileSync(packsMd, 'utf8').matchAll(/```json\s*([\s\S]*?)```/g)) {
      try { const j = JSON.parse(m[1]); if (Array.isArray(j.packages)) { coinPacks = j.packages; break; } } catch { /* not the packs block */ }
    }
  }
  const size = measure(join(SITE, 'games', slug));
  games.push({
    slug,
    title: meta.title ?? slug,
    short: meta.short ?? '',
    category: meta.category ?? '',
    orientation: meta.orientation ?? 'both',
    switches: meta.switches ?? [],
    version: pkg.version,
    cover,
    bytes: size.bytes,
    transferBytes: size.transfer,
    files: size.files,
    coinPacks,
  });
}

cpSync(join(ROOT, 'portal'), SITE, { recursive: true });
// Compatibility for old direct/shared play links; this is a redirect, not a second game.
if (games.some(g => g.slug === 'milo-and-toto')) {
  const oldMilo = join(SITE, 'games', 'pip-and-rumble');
  mkdirSync(oldMilo, { recursive: true });
  writeFileSync(join(oldMilo, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Milo &amp; Toto has moved</title>
<a href="../milo-and-toto/index.html">Play Milo &amp; Toto</a>
<script>
  const target = new URL('../milo-and-toto/index.html', location.href);
  target.search = location.search;
  target.hash = location.hash;
  location.replace(target.href);
</script>`);
}

const total = measure(SITE);
writeFileSync(join(SITE, 'games.json'), JSON.stringify({ builtAt: new Date().toISOString(), siteBytes: total.bytes, games }, null, 2));

const rows = games.map((g) => `| ${g.title} | ${g.version} | ${mb(g.bytes)} | ${mb(g.transferBytes)} | ${g.files} |`);
const table = ['| Game | Version | Size | Per load (gzip) | Files |', '|---|---|---|---|---|', ...rows,
  `| **Site total** | | **${mb(total.bytes)}** | | ${total.files} |`].join('\n');
console.log('\n' + table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Test site\n\n${table}\n`);
if (total.bytes > SITE_LIMIT) {
  console.error(`\nSite is ${mb(total.bytes)}, over the ${mb(SITE_LIMIT)} limit (GitHub Pages max is 1 GB). Shrink art or audio.`);
  process.exit(1);
}
