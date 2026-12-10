// HTML for screens and popups. Text is English only in v1.0. Buttons carry data-a (action) and data-v (value).
import {
  AwardDef, AWARDS, BATS, BatDef, CAREER_ROUNDS, careerWinCoins, COINS, LEVEL_COUNT, LEVELS_PER_WORLD, Opponent, rankGain, rankLoss,
  SENSITIVITY_NAMES, THEME_IDS, WORLDS, worldOf,
} from '../core/content';
import { awardStat, type SaveData } from '../core/save';
import type { Difficulty } from '../core/cpu';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const fmt = (n: number) => n.toLocaleString('en-US');

const ART = './art/';
const img = (path: string, cls = '', alt = '') => `<img class="${cls}" src="${ART}${path}" alt="${alt}" draggable="false">`;

/** Small flat icons drawn inline (no file to load). */
const BUG_SVG = `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M10 9 6 5M22 9l4-4M8 16H3M24 16h5M9 22l-4 4M23 22l4 4" stroke="#1d2140" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="16" cy="18" rx="8.5" ry="9.5" fill="#e03131" stroke="#1d2140" stroke-width="2"/><path d="M16 9v18" stroke="#1d2140" stroke-width="2"/><circle cx="16" cy="9.5" r="4.6" fill="#1d2140"/><circle cx="12" cy="17" r="1.8" fill="#1d2140"/><circle cx="20" cy="21" r="1.8" fill="#1d2140"/><circle cx="12.5" cy="23" r="1.4" fill="#1d2140"/></svg>`;
const TARGET_SVG = `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="#fff" stroke="#1d2140" stroke-width="2"/><circle cx="16" cy="16" r="9.5" fill="#ff8a1f"/><circle cx="16" cy="16" r="6" fill="#fff"/><circle cx="16" cy="16" r="3" fill="#ff8a1f"/></svg>`;
const TROPHY_SVG = `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M9 6h14v6a7 7 0 0 1-14 0z" fill="#ffc531" stroke="#1d2140" stroke-width="2" stroke-linejoin="round"/><path d="M9 8H5a4 4 0 0 0 4 6M23 8h4a4 4 0 0 1-4 6" fill="none" stroke="#1d2140" stroke-width="2"/><path d="M16 19v5M11 27h10" stroke="#1d2140" stroke-width="2.4" stroke-linecap="round"/><path d="M12 24h8v3h-8z" fill="#ffc531" stroke="#1d2140" stroke-width="2" stroke-linejoin="round"/></svg>`;
const MEDAL_SVG = `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M10 3h5l2 9h-5zM22 3h-5l-2 9h5z" fill="#4c7ce0" stroke="#1d2140" stroke-width="1.6" stroke-linejoin="round"/><circle cx="16" cy="20" r="8.5" fill="#ffc531" stroke="#1d2140" stroke-width="2"/><path d="m16 15 1.6 3.2 3.4.5-2.5 2.4.6 3.4-3.1-1.6-3.1 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="#fff4c2"/></svg>`;

/** Round buttons: the PNGs carry their own white disc and shadow. Muted adds a slash over the speaker. */
export const ICONS = {
  pause: img('ui/pause.png'),
  matchLogo: img('ui/match-logo.webp'),
  soundOn: img('ui/sound.png'),
  soundOff: `${img('ui/sound.png')}<i class="slash"></i>`,
  back: img('ui/back.png'),
  bug: BUG_SVG,
  target: TARGET_SVG,
  trophy: TROPHY_SVG,
  medal: MEDAL_SVG,
};

export function starSvg(on: boolean, cls = '') {
  return img(on ? 'ui/star-on.png' : 'ui/star-off.png', `star ${on ? 'on' : ''} ${cls}`);
}

export function batSvg(b: BatDef) {
  return img(`bats/${b.id}.png`, 'bat-img', b.name);
}

/** World badge files: the first three keep the names from the design package. */
const WORLD_ICON: Record<string, string> = Object.fromEntries(THEME_IDS.map((t) => [t, `world-${t}`]));
WORLD_ICON.pier = 'world-harbour-pier';
WORLD_ICON.rooftop = 'world-night-rooftop';
export const worldBadge = (theme: string, cls = 'wbadge') => img(`icons/${WORLD_ICON[theme]}.png`, cls);

/** Every art file, for preloading at boot. */
export const ART_FILES = [
  ...BATS.map((b) => `bats/${b.id}.png`),
  ...Object.values(WORLD_ICON).map((w) => `icons/${w}.png`),
  'icons/coin.png', 'icons/rally-button.png',
  'ui/pause.png', 'ui/sound.png', 'ui/back.png', 'ui/star-on.png', 'ui/star-off.png',
  'ui/start-art.webp', 'ui/match-logo.webp',
  'ui/result-star-on.webp', 'ui/result-star-off.webp', 'ui/result-laurel.webp',
  'ui/result-home.png', 'ui/result-replay.png', 'ui/reward-clover.webp',
  ...['play', 'levels', 'modes', 'bats', 'awards', 'settings'].map((icon) => `ui/start-${icon}.png`),
].map((p) => ART + p);

export const coinChip = (n: number, plus = '') => `<span class="coins">${img('icons/coin.png', 'coin-i')}${plus}${fmt(n)}</span>`;

const backBtn = (action: string) => `<button class="round-btn" data-a="${action}" aria-label="Back">${ICONS.back}</button>`;
const topbar = (back: string, title: string, right = '<span style="width:50px"></span>') =>
  `<div class="topbar">${backBtn(back)}<h2 style="margin:0">${title}</h2>${right}</div>`;

/** "New award!" lines for result popups (each award pays its Coins at once). */
export function awardsBanner(awards: AwardDef[] = []) {
  if (!awards.length) return '';
  return `<div class="award-got">${awards.map((a) => `<div>${ICONS.medal}<b>Award: ${esc(a.name)}</b>${coinChip(COINS.award, '+')}</div>`).join('')}</div>`;
}

export function homeView(save: SaveData, coins: number) {
  const next = Math.min(save.unlocked, LEVEL_COUNT);
  const allDone = save.cleared.length >= LEVEL_COUNT;
  return `<div class="screen start-screen">
  <main class="start-layout" aria-label="Spin Rally">
    <div class="start-art">${img('ui/start-art.webp', '', 'Spin Rally · One-finger table tennis')}</div>
    <div class="start-controls">
      <button class="coins coins-btn start-coins" data-a="coins-popup" aria-label="Coin shop · ${fmt(coins)} Coins">${img('icons/coin.png', 'coin-i')}${fmt(coins)}</button>
      <button class="start-button start-primary" data-a="arcade" data-v="${next}">
        <span>${img('ui/start-play.png')} ${allDone ? 'Play again' : save.cleared.length ? 'Continue' : 'Play'}</span>
        <small>Arcade · Level ${next}</small>
      </button>
      <button class="start-button start-wide" data-a="levels">${img('ui/start-levels.png')} Levels</button>
      <button class="start-button start-wide" data-a="modes">${img('ui/start-modes.png')} Game modes</button>
      <div class="start-shortcuts">
        <button class="start-button" data-a="bats">${img('ui/start-bats.png')} Bats</button>
        <button class="start-button" data-a="awards">${img('ui/start-awards.png')} Awards</button>
        <button class="start-button" data-a="settings">${img('ui/start-settings.png')} Settings</button>
      </div>
    </div>
  </main>
</div>`;
}

export function modesView(save: SaveData, coins: number) {
  const c = save.career;
  const card = (action: string, cls: string, icon: string, title: string, text: string, sub: string) =>
    `<button class="mode-card ${cls}" data-a="${action}"><span class="mi">${icon}</span><span class="mt"><b>${title}</b><span>${text}</span><small>${sub}</small></span></button>`;
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('home', 'Game modes', coinChip(coins))}
  <div class="modes">
    ${card('career', 'c-career', ICONS.trophy, 'Career', 'Climb the world ranking, one country at a time.', `Rank #${c.rank} · season ${c.season + 1} · round ${c.round}/${CAREER_ROUNDS}`)}
    ${card('classic-setup', 'c-quick', ICONS.medal, 'Quick match', 'One match against the CPU. Pick the level, points and games.', `Record ${save.classic.wins} won · ${save.classic.losses} lost`)}
    ${card('target-start', 'c-target', ICONS.target, 'Target challenge', 'Land every ball inside the moving ring. One miss ends the run.', `Best ${save.best.target}`)}
    ${card('bugs-start', 'c-bugs', ICONS.bug, 'Bug Squash', 'Squash the bugs on the far side before the clock runs out.', `Best ${save.best.bugs}`)}
  </div>
</div></div>`;
}

export function levelsView(save: SaveData, coins: number, unlockAll: boolean) {
  const rows = WORLDS.map((w) => {
    const reward = BATS.find((b) => b.unlock.kind === 'world' && b.unlock.world === w.id);
    let cells = '';
    for (let i = 1; i <= LEVELS_PER_WORLD; i++) {
      const lv = (w.id - 1) * LEVELS_PER_WORLD + i;
      const open = unlockAll || lv <= save.unlocked;
      const done = save.cleared.includes(lv);
      const current = lv === save.unlocked && !done;
      cells += `<button class="lv ${done ? 'done' : ''} ${open ? '' : 'locked'} ${current ? 'current' : ''}" ${current ? 'aria-current="step"' : ''} ${open ? `data-a="arcade" data-v="${lv}"` : 'disabled'}>${lv}${save.perfect.includes(lv) ? '<span class="badge">★</span>' : ''}</button>`;
    }
    return `<section class="world world-${w.theme}">
      <div class="world-banner">${worldBadge(w.theme)}<div><small>World ${w.id}</small><strong>${esc(w.name)}</strong></div></div>
      <div class="world-progress">
        <div class="world-name"><span>${w.stars} ★ to win</span>${reward ? `<span class="world-prize">${batSvg(reward)} ${esc(reward.name)}</span>` : ''}</div>
        <div class="levels">${cells}</div>
      </div>
    </section>`;
  }).join('');
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('home', 'Arcade', coinChip(coins))}
  ${rows}
  <p class="note">Win a point: +1 star. Lose a point: −1 star. Reach the target to clear the level.</p>
</div></div>`;
}

const seg = (name: string, opts: [string, string][], cur: string) =>
  `<div class="seg">${opts.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}" data-a="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;

export function classicView(save: SaveData) {
  const c = save.classic;
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('modes', 'Quick match')}
  <div class="match-layout">
    <div class="match-art" aria-hidden="true">${img('bats/starter.png', 'match-red')}${img('bats/tide.png', 'match-blue')}<strong>VS</strong></div>
    <div class="match-options">
      <div class="label">Computer player</div>
      ${seg('diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], c.difficulty)}
      <div class="label">Points per game</div>
      ${seg('points', [['7', '7'], ['11', '11']], String(c.points))}
      <div class="label">Games</div>
      ${seg('bestof', [['1', 'One game'], ['3', 'Best of 3']], String(c.bestOf))}
      <button class="btn" data-a="classic-start">Start match</button>
      <p class="note">Win by 2. Serve changes every 2 points, every point from deuce. Record: ${c.wins} won · ${c.losses} lost</p>
    </div>
  </div>
</div></div>`;
}

const flag = (o: Opponent, cls = '') => `<span class="flag ${cls}" style="background:${o.color}">${esc(o.code)}</span>`;

/** The six stops of a career season: done ones show W or L, the current one glows. */
function careerPath(results: ('W' | 'L')[], current: number | null) {
  let html = '';
  for (let i = 1; i <= CAREER_ROUNDS; i++) {
    const r = results[i - 1];
    const cls = r === 'W' ? 'win' : r === 'L' ? 'loss' : i === current ? 'now' : '';
    html += `${i > 1 ? '<i class="road"></i>' : ''}<span class="stop ${cls}">${r ?? i}</span>`;
  }
  return `<div class="career-path">${html}</div>`;
}

export function careerView(save: SaveData, opp: Opponent) {
  const c = save.career;
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('modes', 'Career', `<span class="rank-chip">#${c.rank}</span>`)}
  <div class="career-layout">
    <section class="career-season">
      ${ICONS.trophy.replace('class="ico"', 'class="ico big"')}
      <div class="label">Season ${c.season + 1} · round ${c.round} of ${CAREER_ROUNDS}</div>
      ${careerPath(c.results, c.round)}
      <p class="note">${c.wins} won · ${c.losses} lost</p>
    </section>
    <div>
      <div class="opp">${flag(opp, 'big')}<div><b>${esc(opp.name)}</b><span>World rank #${opp.rank}</span></div></div>
      <div class="label">Points per game</div>
      ${seg('career-points', [['7', '7'], ['11', '11']], String(c.points))}
      <div class="label">Games</div>
      ${seg('career-bestof', [['1', 'One game'], ['3', 'Best of 3']], String(c.bestOf))}
      <button class="btn" data-a="career-start">Play round ${c.round}<small>Win: +${careerWinCoins(c.season, c.round)} Coins, up ${rankGain(c.round)} places · Lose: down ${rankLoss(c.round)}</small></button>
    </div>
  </div>
</div></div>`;
}

const rankMove = (before: number, after: number) =>
  `<div class="rank-move">Rank <b>#${before}</b> → <b class="${after < before ? 'up' : after > before ? 'down' : ''}">#${after}</b></div>`;

export function careerDoneView(o: {
  won: boolean; you: number; cpu: number; gamesYou: number; gamesCpu: number; bestOf: number; chancePrice: number | null; canAfford: boolean;
  opp: Opponent; coins: number; rankBefore: number; rankAfter: number; round: number; seasonDone: boolean; results: ('W' | 'L')[]; awards: AwardDef[];
}) {
  const score = o.bestOf > 1 ? `${o.gamesYou} – ${o.gamesCpu} in games` : `${o.you} – ${o.cpu}`;
  const chance = o.chancePrice === null ? '' : chanceBtn(o.chancePrice, o.canAfford);
  return `<div class="screen dim"><div class="panel">
  <h1>${o.won ? 'You win!' : `${esc(o.opp.name)} wins`}</h1>
  <p class="opp-line">${flag(o.opp)} vs ${esc(o.opp.name)} #${o.opp.rank} · <b>${score}</b></p>
  ${careerPath(o.results, null)}
  ${rankMove(o.rankBefore, o.rankAfter)}
  <div class="reward">${coinChip(o.coins, '+')}</div>
  ${awardsBanner(o.awards)}
  ${chance}
  <div class="row"><button class="btn${o.won ? '' : ' blue'}" data-a="career-next">${o.seasonDone ? 'Season results' : 'Next round'}</button><button class="btn plain" data-a="home">Home</button></div>
</div></div>`;
}

export function seasonDoneView(s: { season: number; results: ('W' | 'L')[] }, rank: number) {
  const wins = s.results.filter((r) => r === 'W').length;
  const title = wins === CAREER_ROUNDS ? 'Perfect season!' : wins >= CAREER_ROUNDS / 2 ? 'Great season!' : 'Season over';
  return `<div class="screen dim"><div class="panel">
  ${ICONS.trophy.replace('class="ico"', 'class="ico big"')}
  <h1>${title}</h1>
  <p>Season ${s.season + 1}: ${wins} won · ${CAREER_ROUNDS - wins} lost</p>
  ${careerPath(s.results, null)}
  <div class="rank-move">World rank now <b>#${rank}</b></div>
  <button class="btn" data-a="career-map">Next season</button>
  <button class="btn plain" data-a="home">Home</button>
</div></div>`;
}

export function drillDoneView(o: { kind: 'target' | 'bugs'; score: number; best: number; newBest: boolean; coins: number; awards: AwardDef[] }) {
  const target = o.kind === 'target';
  return `<div class="screen dim"><div class="panel">
  ${(target ? ICONS.target : ICONS.bug).replace('class="ico"', 'class="ico big"')}
  <h1>${target ? 'Target challenge' : 'Bug Squash'}</h1>
  <div class="big-score">${o.score}<small>${target ? (o.score === 1 ? 'target' : 'targets') : o.score === 1 ? 'bug squashed' : 'bugs squashed'}</small></div>
  <p class="best-line">${o.newBest && o.score > 0 ? '<b class="new-best">New best!</b>' : `Best: ${o.best}`}</p>
  ${o.coins > 0 ? `<div class="reward">${coinChip(o.coins, '+')}</div>` : ''}
  ${awardsBanner(o.awards)}
  <div class="row"><button class="btn" data-a="${target ? 'target-start' : 'bugs-start'}">Play again</button></div>
  <div class="row"><button class="btn plain" data-a="modes">Game modes</button><button class="btn plain" data-a="home">Home</button></div>
</div></div>`;
}

export function awardsView(save: SaveData) {
  const cards = AWARDS.map((a) => {
    const done = save.awards.includes(a.id);
    const have = Math.min(a.goal, awardStat(save, a.stat));
    return `<div class="award ${done ? 'done' : ''}">${done ? ICONS.medal : '<span class="ico locked"></span>'}<div><b>${esc(a.name)}</b><span>${esc(a.text)}</span>${done ? '<small>Done</small>' : `<i class="bar"><i style="width:${Math.round((100 * have) / a.goal)}%"></i></i><small>${fmt(have)} / ${fmt(a.goal)}</small>`}</div></div>`;
  }).join('');
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('home', 'Awards', `<span class="rank-chip">${save.awards.length}/${AWARDS.length}</span>`)}
  <div class="awards">${cards}</div>
  <p class="note">Each award pays ${COINS.award} Coins.</p>
</div></div>`;
}

export function settingsView(save: SaveData) {
  return `<div class="screen menu"><div class="panel">
  ${topbar('home', 'Settings')}
  <div class="label">Sound</div>
  ${seg('sound', [['on', 'On'], ['off', 'Off']], save.muted ? 'off' : 'on')}
  <div class="label">Swing sensitivity</div>
  ${seg('sens', SENSITIVITY_NAMES.map((n, i) => [String(i), n.replace('Very ', 'V. ')] as [string, string]), String(save.sensitivity))}
  <p class="note" style="margin-top:-4px">Higher: a short, slow swipe already hits hard. Lower: you need a longer, faster swipe.</p>
  <button class="btn blue" data-a="help">How to play</button>
  <button class="btn plain" data-a="reset-ask">Reset game data</button>
</div></div>`;
}

export function batsView(save: SaveData, coins: number, awards: AwardDef[] = []) {
  const cards = BATS.map((b) => {
    const owned = save.bats.includes(b.id);
    let foot = '';
    if (owned) foot = save.bat === b.id ? '<span class="lock">In use</span>' : '<span class="lock">Owned</span>';
    else if (b.unlock.kind === 'world') foot = `<span class="lock">Clear world ${b.unlock.world}</span>`;
    else if (b.unlock.kind === 'coins') foot = `<span class="price">${img('icons/coin.png', 'coin-s')}${fmt(b.unlock.price)}</span>`;
    return `<button class="bat-card ${save.bat === b.id ? 'on' : ''}" data-a="bat" data-v="${b.id}" aria-pressed="${save.bat === b.id}">${batSvg(b)}<span>${esc(b.name)}</span>${foot}</button>`;
  }).join('');
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('home', `Bats <span class="tag">${save.bats.length}/${BATS.length}</span>`, `<button class="coins coins-btn" data-a="coins-popup">${img('icons/coin.png', 'coin-i')}${fmt(coins)}<b class="plus">+</b></button>`)}
  ${awardsBanner(awards)}
  <div class="collection">
    <div class="equipped">${batSvg(BATS.find((bat) => bat.id === save.bat) ?? BATS[0])}<span>In use</span></div>
    <div class="bats">${cards}</div>
  </div>
  <p class="note">Bats change the look only — every bat plays the same.</p>
</div></div>`;
}

export function helpView(first: boolean) {
  const steps = [
    ['move', 'Swipe to move bat', 'Move with your finger or mouse. Let the ball bounce once on your side before returning it.'],
    ['timing', 'Time your swing', 'Swipe up as the ball arrives to hit deeper. Swipe sideways to aim and add spin.'],
    ['score', 'Reach the target', 'In Arcade, win a point to gain a star. Lose a point and you lose a star.'],
  ];
  return `<div class="screen start-screen">
  <section class="onboarding" aria-labelledby="help-title">
    <header>${first ? '' : backBtn('settings')}<h1 id="help-title">How to play</h1></header>
    <ol class="onboarding-steps">
      ${steps.map(([art, title, description], i) => `<li>
        <h2><span>${i + 1}</span> ${title}</h2>
        <p>${description}</p>
        ${img(`ui/help-${art}.webp`)}
      </li>`).join('')}
    </ol>
    <footer>
      <p>In Quick Match and Career, serve changes every two points until deuce. Win by two.</p>
      <button class="start-button start-primary" data-a="${first ? 'help-ok' : 'settings'}"><span>${img('ui/start-play.png')} Got it</span></button>
    </footer>
  </section>
</div>`;
}

export function confirmResetView() {
  return `<div class="screen dim"><div class="panel">
  <h2>Reset game data?</h2>
  <p>Levels, career, bats, awards and settings go back to the start. Coins stay with your DareHop account if you are signed in.</p>
  <div class="row"><button class="btn plain" data-a="settings">Cancel</button><button class="btn" data-a="reset-do">Reset</button></div>
</div></div>`;
}

type PlayKind = 'arcade' | 'classic' | 'career' | 'target' | 'bugs';
const PAUSE_BACK: Record<PlayKind, [string, string]> = {
  arcade: ['levels', 'Levels'],
  classic: ['classic-setup', 'New match'],
  career: ['career', 'Career'],
  target: ['modes', 'Game modes'],
  bugs: ['modes', 'Game modes'],
};

export function pauseView(muted: boolean, mode: PlayKind) {
  const [a, label] = PAUSE_BACK[mode];
  return `<div class="screen dim"><div class="panel">
  <div class="pause-layout">
    <div class="pause-art" aria-hidden="true">${img('bats/starter.png', 'pause-bat')}</div>
    <div>
      <h1>Paused</h1>
      <button class="btn" data-a="resume">Resume</button>
      <div class="row"><button class="btn blue" data-a="restart">Restart</button><button class="btn blue" data-a="${a}">${label}</button></div>
      <div class="row"><button class="btn plain" data-a="mute">${muted ? 'Sound: off' : 'Sound: on'}</button><button class="btn plain" data-a="home">Home</button></div>
    </div>
  </div>
</div></div>`;
}

function arcadeResultScreen(title: string, body: string, cls = '') {
  return `<div class="screen start-screen result-screen" style="--result-laurel: url(./art/ui/result-laurel.webp)">
    <section class="arcade-result ${cls}" aria-labelledby="arcade-result-title">
      <header>
        ${img('ui/match-logo.webp', 'result-logo')}
        <h1 id="arcade-result-title" tabindex="-1"><span>${title}</span></h1>
      </header>
      ${body}
    </section>
  </div>`;
}

export function levelDoneView(o: { level: number; stars: number; coins: number; baseCoins: number; perfect: boolean; firstClear: boolean; next: number | null; awards: AwardDef[] }) {
  const world = worldOf(o.level);
  const stars = Array.from({ length: Math.max(3, o.stars) }, (_, i) => img(`ui/result-star-${i < o.stars ? 'on' : 'off'}.webp`)).join('');
  const bonus = o.coins - o.baseCoins;
  const row = (label: string, coins: number, cls = '') =>
    `<div class="result-coins ${cls}">${img('icons/coin.png')}<dt>${label}</dt><dd>+${fmt(coins)}</dd></div>`;
  return arcadeResultScreen('Level complete!', `
    <p class="result-subtitle">World ${world.id} · Level ${o.level}</p>
    <div class="result-center">
      <div class="result-stars" role="img" aria-label="${o.stars} stars earned">${stars}</div>
      <dl class="result-breakdown">
        ${row(o.firstClear ? 'Score reward' : 'Replay reward', o.baseCoins)}
        ${bonus > 0 ? row('Perfect rally bonus', bonus) : ''}
        ${row('Total coins', o.coins, 'result-total')}
      </dl>
    </div>
    ${o.perfect && bonus === 0 ? '<p class="result-note">Perfect rally!</p>' : ''}
    ${awardsBanner(o.awards)}
    ${o.next === null ? '<p class="result-note">All Arcade levels cleared!</p>' : ''}
    <footer class="result-actions">
      <button class="start-button" data-a="home"><span>${img('ui/result-home.png')} Home</span></button>
      <button class="start-button" data-a="arcade" data-v="${o.level}"><span>${img('ui/result-replay.png')} Replay</span></button>
      ${o.next === null ? '' : `<button class="start-button start-primary" data-a="arcade" data-v="${o.next}"><span>${img('ui/start-play.png')} Next level</span></button>`}
    </footer>`);
}

export function worldRewardView(level: number, bat: BatDef) {
  const art = bat.id === 'clover' ? img('ui/reward-clover.webp', 'reward-bat') : img(`bats/${bat.id}.png`, 'reward-bat');
  return arcadeResultScreen('World reward<br>unlocked!', `
    <p class="result-subtitle">You cleared ${esc(worldOf(level).name)}</p>
    <div class="result-center">
      <div class="reward-card">
        <h2>${esc(bat.name)}</h2>
        ${art}
        <span>New bat</span>
      </div>
    </div>
    <footer class="result-actions">
      <button class="start-button start-primary" data-a="equip-new">Equip now</button>
      <button class="start-button" data-a="reward-later">Later</button>
    </footer>`, 'world-reward');
}

function chanceBtn(price: number, canAfford: boolean) {
  return `<button class="btn green" data-a="second-chance" ${canAfford || price === 0 ? '' : 'data-need="1"'}>Second chance<small>${price === 0 ? 'Free this match — take back the last point' : `${fmt(price)} Coins — take back the last point`}</small></button>`;
}

export function classicDoneView(o: { won: boolean; you: number; cpu: number; gamesYou: number; gamesCpu: number; bestOf: number; coins: number; chancePrice: number | null; canAfford: boolean; diff: Difficulty }) {
  const score = o.bestOf > 1 ? `${o.gamesYou} – ${o.gamesCpu} in games` : `${o.you} – ${o.cpu}`;
  const chance = o.chancePrice === null ? '' : chanceBtn(o.chancePrice, o.canAfford);
  return `<div class="screen dim"><div class="panel">
  ${o.won ? ICONS.trophy.replace('class="ico"', 'class="ico big"') : ''}
  <h1>${o.won ? 'Victory!' : 'CPU wins'}</h1>
  <p class="result-score">${score}</p>
  ${o.won ? `<div class="reward">${coinChip(o.coins, '+')}</div>` : ''}
  ${chance}
  <div class="row"><button class="btn${o.won ? '' : ' blue'}" data-a="classic-start">Rematch</button><button class="btn plain" data-a="modes">Game modes</button></div>
</div></div>`;
}

export function coinsView(coins: number, packs: { id: string; title: string; credits: number; coins: number }[] | null, canBuy: boolean) {
  let body: string;
  if (!canBuy) body = `<p>Coin packs are sold through your DareHop account. Sign in on DareHop to buy them.</p><p>You also earn Coins by playing: arcade levels, career and quick matches, the two challenges, and awards.</p>`;
  else if (!packs) body = '<p>Loading…</p>';
  else if (!packs.length) body = '<p>No Coin packs are on sale right now.</p>';
  else body = `<div class="packs">${packs.map((p) => `<button class="btn blue" data-a="buy" data-v="${esc(p.id)}">${img('icons/coin.png', 'pack-coin')}${esc(p.title)}<small>${fmt(p.coins)} Coins · ${fmt(p.credits)} Credits</small></button>`).join('')}</div>`;
  return `<div class="screen dim"><div class="panel">
  ${topbar('coins-close', 'Coin shop', coinChip(coins))}
  ${body}
</div></div>`;
}

export function messageView(title: string, text: string, action = 'coins-close', label = 'OK') {
  return `<div class="screen dim"><div class="panel"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn" data-a="${action}">${esc(label)}</button></div></div>`;
}
