// HTML for screens and popups. Text is English only in v1.0. Buttons carry data-a (action) and data-v (value).
import {
  AwardDef, AWARDS, BATS, BatDef, CAREER_ROUNDS, careerWinCoins, COINS, LEVEL_COUNT, LEVELS_PER_WORLD, Opponent, rankGain, rankLoss,
  SENSITIVITY_NAMES, WORLDS, worldOf,
} from '../core/content';
import { awardStat, type SaveData } from '../core/save';
import type { MatchStats } from '../core/match';
import { V2_BATS } from '../render/design-art';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const fmt = (n: number) => n.toLocaleString('en-US');

const ART = './art/';
const img = (path: string, cls = '', alt = '') => `<img class="${cls}" src="${ART}${path}" alt="${alt}" draggable="false">`;

/** Small flat icons drawn inline (no file to load). */
const BUG_SVG = `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M10 9 6 5M22 9l4-4M8 16H3M24 16h5M9 22l-4 4M23 22l4 4" stroke="#1d2140" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="16" cy="18" rx="8.5" ry="9.5" fill="#e03131" stroke="#1d2140" stroke-width="2"/><path d="M16 9v18" stroke="#1d2140" stroke-width="2"/><circle cx="16" cy="9.5" r="4.6" fill="#1d2140"/><circle cx="12" cy="17" r="1.8" fill="#1d2140"/><circle cx="20" cy="21" r="1.8" fill="#1d2140"/><circle cx="12.5" cy="23" r="1.4" fill="#1d2140"/></svg>`;
const TARGET_SVG = `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="#fff" stroke="#1d2140" stroke-width="2"/><circle cx="16" cy="16" r="9.5" fill="#ff8a1f"/><circle cx="16" cy="16" r="6" fill="#fff"/><circle cx="16" cy="16" r="3" fill="#ff8a1f"/></svg>`;
const v2Art = (name: string, cls = '', alt = '') => img(`v2/${name}.webp`, cls, alt);
const v2Icon = (name: string, cls = 'ico') => v2Art(`icon-${name}`, cls);
const coinArt = (cls = '') => v2Art('coin', cls);

export const ICONS = {
  pause: v2Icon('pause'),
  matchLogo: v2Art('logo'),
  soundOn: v2Icon('sound'),
  soundOff: v2Icon('muted'),
  back: v2Icon('back'),
  bug: BUG_SVG,
  target: TARGET_SVG,
  trophy: v2Art('trophy-gold', 'ico'),
  medal: v2Art('medal', 'ico'),
};

export function starSvg(on: boolean, cls = '') {
  return v2Art(on ? 'star-on' : 'star-off', `star ${on ? 'on' : ''} ${cls}`);
}

export function batSvg(b: BatDef) {
  return V2_BATS.has(b.id) ? v2Art(`bat-${b.id}`, 'bat-img', b.name) : img(`bats/${b.id}.png`, 'bat-img', b.name);
}

const WORLD_ART = { garden: 'garden', pier: 'beach', rooftop: 'neon', snow: 'snow', desert: 'desert',
  beach: 'beach', autumn: 'autumn', neon: 'neon', moon: 'moon', stadium: 'stadium' } as const;
function worldPicture(theme: keyof typeof WORLD_ART) {
  const art = `v2/world-${WORLD_ART[theme]}`;
  return `<picture><source media="(max-width: 560px)" srcset="${ART}${art}-badge.webp">
    <source media="(orientation: portrait)" srcset="${ART}${art}-portrait.webp">
    ${img(`${art}-banner.webp`)}</picture>`;
}

export const ART_FILES = [
  ...BATS.map((b) => V2_BATS.has(b.id) ? `v2/bat-${b.id}.webp` : `bats/${b.id}.png`),
  ...['logo', 'coin', 'star-on', 'star-off', 'icon-pause', 'icon-back', 'icon-sound', 'icon-muted'].map((name) => `v2/${name}.webp`),
  'ui/start-art.webp',
].map((p) => ART + p);

export const coinChip = (n: number, plus = '') => `<span class="coins">${coinArt('coin-i')}${plus}${fmt(n)}</span>`;

const backBtn = (action: string) => `<button class="round-btn" data-a="${action}" aria-label="Back">${ICONS.back}</button>`;
const topbar = (back: string, title: string, right = '<span style="width:50px"></span>') =>
  `<div class="topbar">${backBtn(back)}<div class="branded-heading">${v2Art('logo')}<h2>${title}</h2></div>${right}</div>`;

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
    <div class="start-art">${img('ui/start-art.webp', 'start-court')}${v2Art('logo', 'start-logo', 'Spin Rally')}</div>
    <div class="start-controls">
      <button class="coins coins-btn start-coins" data-a="coins-popup" aria-label="Coin shop · ${fmt(coins)} Coins">${coinArt('coin-i')}${fmt(coins)}</button>
      <button class="start-button start-primary" data-a="arcade" data-v="${next}">
        <span>${v2Icon('play')} ${allDone ? 'Play again' : save.cleared.length ? 'Continue' : 'Play'}</span>
        <small>Arcade · Level ${next}</small>
      </button>
      <button class="start-button start-wide" data-a="levels">${v2Icon('levels')} Levels</button>
      <button class="start-button start-wide" data-a="modes">${v2Icon('modes')} Game modes</button>
      <div class="start-shortcuts">
        <button class="start-button" data-a="bats">${v2Icon('profile')} Bats</button>
        <button class="start-button" data-a="awards">${v2Icon('trophy')} Awards</button>
        <button class="start-button" data-a="settings">${v2Icon('settings')} Settings</button>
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
      cells += `<button class="lv ${done ? 'done' : ''} ${open ? '' : 'locked'} ${current ? 'current' : ''}" ${current ? 'aria-current="step"' : ''} ${open ? `data-a="arcade" data-v="${lv}"` : 'disabled'}>${lv}${!open ? v2Icon('lock', 'level-mark') : save.perfect.includes(lv) ? v2Art('star-on', 'level-mark') : ''}</button>`;
    }
    return `<section class="world world-${w.theme}">
      <div class="world-banner">${worldPicture(w.theme)}<div><small>World ${w.id}</small><strong>${esc(w.name)}</strong></div></div>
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
  const option = (label: string, controls: string) => `<fieldset class="quick-option"><legend>${label}</legend>${controls}</fieldset>`;
  return `<div class="screen start-screen quick-screen"><section class="quick-layout">
    ${topbar('modes', 'Quick Match')}
    <div class="quick-grid">
      <div class="quick-showcase">
        ${v2Art('quick-versus', 'quick-versus')}
        <p class="quick-record">${v2Art('trophy-gold')}<span>Record <strong>${fmt(c.wins)} won · ${fmt(c.losses)} lost</strong></span></p>
      </div>
      <div class="quick-controls">
        ${option('Computer player', seg('diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], c.difficulty))}
        ${option('Points per game', seg('points', [['7', '7'], ['11', '11']], String(c.points)))}
        ${option('Games', seg('bestof', [['1', 'One game'], ['3', 'Best of 3']], String(c.bestOf)))}
        <p class="quick-rules">${v2Icon('info')}<span>Win by 2. Serve changes every 2 points, then every point from deuce.</span></p>
        <button class="start-button start-primary" data-a="classic-start"><span>${v2Icon('play')} Start match</span></button>
      </div>
    </div>
  </section></div>`;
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
    return `<div class="award ${done ? 'done' : ''}">${done ? ICONS.medal : v2Art('lock', 'ico')}<div><b>${esc(a.name)}</b><span>${esc(a.text)}</span>${done ? '<small>Done</small>' : `<i class="bar"><i style="width:${Math.round((100 * have) / a.goal)}%"></i></i><small>${fmt(have)} / ${fmt(a.goal)}</small>`}</div></div>`;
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
    else if (b.unlock.kind === 'coins') foot = `<span class="price">${coinArt('coin-s')}${fmt(b.unlock.price)}</span>`;
    return `<button class="bat-card ${save.bat === b.id ? 'on' : ''}" data-a="bat" data-v="${b.id}" aria-pressed="${save.bat === b.id}">${batSvg(b)}<span>${esc(b.name)}</span>${foot}</button>`;
  }).join('');
  return `<div class="screen menu"><div class="panel wide">
  ${topbar('home', `Bats <span class="tag">${save.bats.length}/${BATS.length}</span>`, `<button class="coins coins-btn" data-a="coins-popup">${coinArt('coin-i')}${fmt(coins)}<b class="plus">+</b></button>`)}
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
      <button class="start-button start-primary" data-a="${first ? 'help-ok' : 'settings'}"><span>${v2Icon('play')} Got it</span></button>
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
    <div class="pause-art" aria-hidden="true">${v2Art('bat-starter', 'pause-bat')}</div>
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
  return `<div class="screen start-screen result-screen">
    <section class="arcade-result ${cls}" aria-labelledby="arcade-result-title">
      <header>
        ${v2Art('logo', 'result-logo')}
        <h1 id="arcade-result-title" tabindex="-1"><span>${title}</span></h1>
      </header>
      ${body}
    </section>
  </div>`;
}

export function levelDoneView(o: { level: number; stars: number; coins: number; baseCoins: number; perfect: boolean; firstClear: boolean; next: number | null; awards: AwardDef[] }) {
  const world = worldOf(o.level);
  const stars = Array.from({ length: Math.max(3, o.stars) }, (_, i) => v2Art(i < o.stars ? 'star-on' : 'star-off')).join('');
  const bonus = o.coins - o.baseCoins;
  const row = (label: string, coins: number, cls = '') =>
    `<div class="result-coins ${cls}">${coinArt()}<dt>${label}</dt><dd>+${fmt(coins)}</dd></div>`;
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
      <button class="start-button" data-a="home"><span>${v2Icon('home')} Home</span></button>
      <button class="start-button" data-a="arcade" data-v="${o.level}"><span>${v2Icon('replay')} Replay</span></button>
      ${o.next === null ? '' : `<button class="start-button start-primary" data-a="arcade" data-v="${o.next}"><span>${v2Icon('play')} Next level</span></button>`}
    </footer>`);
}

export function worldRewardView(level: number, bat: BatDef) {
  const art = V2_BATS.has(bat.id) ? v2Art(`bat-${bat.id}`, 'reward-bat') : img(`bats/${bat.id}.png`, 'reward-bat');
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

export function classicDoneView(o: { won: boolean; you: number; cpu: number; gamesYou: number; gamesCpu: number; bestOf: number; coins: number; balance: number; chancePrice: number | null; canAfford: boolean; stats: MatchStats }) {
  const score = o.bestOf > 1 ? `${o.gamesYou} – ${o.gamesCpu}` : `${o.you} – ${o.cpu}`;
  const stat = (label: string, count: number) => `<div><dt>${label}</dt><dd>${fmt(count)}</dd></div>`;
  return `<div class="screen start-screen quick-screen"><section class="quick-layout">
    <header class="topbar quick-header"><div class="branded-heading">${v2Art('logo')}<h2>Quick Match</h2></div>${coinChip(o.balance)}</header>
    <div class="quick-grid quick-result">
      <div class="quick-showcase quick-trophy">
        ${v2Art(o.won ? 'trophy-gold' : 'trophy-silver')}
      </div>
      <div class="quick-summary">
        <h1>${o.won ? 'Victory!' : 'CPU wins'}</h1>
        <div class="quick-score"><span>You</span><strong>${score}<small>${o.bestOf > 1 ? 'Games' : 'Points'}</small></strong><span>CPU</span></div>
        <dl class="quick-stats">${stat('Longest rally', o.stats.longestRally)}${stat('Aces', o.stats.aces)}${stat('Mistakes', o.stats.mistakes)}</dl>
        ${o.won ? `<p class="quick-coins">${coinChip(o.coins, '+')} Coins</p>` : o.chancePrice === null ? '' : chanceBtn(o.chancePrice, o.canAfford)}
      </div>
    </div>
    <footer class="result-actions">
      <button class="start-button start-primary" data-a="classic-start"><span>${v2Icon('play')} Play again</span></button>
      <button class="start-button" data-a="classic-setup"><span>${v2Icon('settings')} Change settings</span></button>
      <button class="start-button" data-a="home"><span>${v2Icon('home')} Home</span></button>
    </footer>
  </section></div>`;
}

export function coinsView(coins: number, packs: { id: string; title: string; credits: number; coins: number }[] | null, canBuy: boolean) {
  let body: string;
  if (!canBuy) body = `<p>Coin packs are sold through your DareHop account. Sign in on DareHop to buy them.</p><p>You also earn Coins by playing: arcade levels, career and quick matches, the two challenges, and awards.</p>`;
  else if (!packs) body = '<p>Loading…</p>';
  else if (!packs.length) body = '<p>No Coin packs are on sale right now.</p>';
  else body = `<div class="packs">${packs.map((p, i) => `<button class="btn blue" data-a="buy" data-v="${esc(p.id)}">${v2Art(['coins-small', 'coins-stack', 'coins-bag', 'coins-chest'][Math.min(i, 3)], 'pack-coin')}${esc(p.title)}<small>${fmt(p.coins)} Coins · ${fmt(p.credits)} Credits</small></button>`).join('')}</div>`;
  return `<div class="screen dim"><div class="panel">
  ${topbar('coins-close', 'Coin shop', coinChip(coins))}
  ${body}
</div></div>`;
}

export function messageView(title: string, text: string, action = 'coins-close', label = 'OK') {
  return `<div class="screen dim"><div class="panel"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn" data-a="${action}">${esc(label)}</button></div></div>`;
}
