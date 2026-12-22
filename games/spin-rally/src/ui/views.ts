// HTML for screens and popups. Text is English only in v1.0. Buttons carry data-a (action) and data-v (value).
import {
  AwardDef, AWARDS, BATS, BatDef, CAREER_ROUNDS, careerWinCoins, COINS, LEVEL_COUNT, LEVELS_PER_WORLD, Opponent, rankGain, rankLoss,
  SENSITIVITY_NAMES, WORLDS, worldOf,
} from '../core/content';
import { COIN_AD_COINS, CoinAdState, waitText } from '../core/coin-ad';
import { awardStat, type SaveData } from '../core/save';
import type { MatchStats } from '../core/match';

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
  return img(`bat-pack/previews/${b.id}.webp`, 'bat-img', b.name);
}

const WORLD_ART = { garden: 'garden', pier: 'beach', rooftop: 'neon', snow: 'snow', desert: 'desert',
  beach: 'beach', autumn: 'autumn', neon: 'neon', moon: 'moon', stadium: 'stadium' } as const;
function worldPicture(theme: keyof typeof WORLD_ART) {
  if (theme === 'garden' || theme === 'pier' || theme === 'rooftop') return `<picture>${v2Art(`arcade-${theme}`)}</picture>`;
  const art = `v2/world-${WORLD_ART[theme]}`;
  return `<picture><source media="(max-width: 560px)" srcset="${ART}${art}-badge.webp">
    <source media="(orientation: portrait)" srcset="${ART}${art}-portrait.webp">
    ${img(`${art}-banner.webp`)}</picture>`;
}

export const ART_FILES = [
  ...BATS.map((b) => `bat-pack/previews/${b.id}.webp`),
  ...['logo', 'coin', 'star-on', 'star-off', 'icon-pause', 'icon-back', 'icon-sound', 'icon-muted'].map((name) => `v2/${name}.webp`),
].map((p) => ART + p);

export const coinChip = (n: number, plus = '') => `<span class="coins">${coinArt('coin-i')}${plus}${fmt(n)}</span>`;

const backBtn = (action: string) => `<button class="round-btn" data-a="${action}" aria-label="Back"><span aria-hidden="true">←</span></button>`;
const wallet = (coins: number) => `<button class="coins coins-btn wallet" data-a="coins-popup" aria-label="Coin shop · ${fmt(coins)} Coins">${coinArt('coin-i')}<span>${fmt(coins)}</span><b aria-hidden="true">+</b></button>`;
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
  return `<div class="screen start-screen home-screen">
  <main class="start-layout" aria-label="Spin Rally">
    <div class="start-art">
      ${v2Art('logo', 'home-logo', 'Spin Rally')}
      ${img('bat-pack/previews/starter.webp', 'home-bat')}
      <span class="home-ball" aria-hidden="true"></span>
    </div>
    <div class="start-controls">
      <button class="coins coins-btn start-coins" data-a="coins-popup" aria-label="Coin shop · ${fmt(coins)} Coins">${coinArt('coin-i')}${fmt(coins)}</button>
      <button class="start-button start-primary" data-a="arcade" data-v="${next}">
        <span>${img('ui/start-play.png', 'ico')} ${allDone ? 'Play again' : save.cleared.length ? 'Continue' : 'Play'}</span>
        <small>Arcade · Level ${next}</small>
      </button>
      <button class="start-button start-wide" data-a="levels">${img('ui/start-levels.png', 'ico')} Levels</button>
      <button class="start-button start-wide" data-a="modes">${img('ui/start-modes.png', 'ico')} Game modes</button>
      <div class="start-shortcuts">
        <button class="start-button" data-a="bats">${img('ui/start-bats.png', 'ico')} Bats</button>
        <button class="start-button" data-a="awards">${img('ui/start-awards.png', 'ico')} Awards</button>
        <button class="start-button" data-a="settings">${img('ui/start-settings.png', 'ico')} Settings</button>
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
        <div class="world-name"><span class="world-target" aria-label="${w.stars} stars to win">${Array.from({ length: w.stars }, () => img('ui/result-star-on.webp')).join('')} to win</span>${reward ? `<span class="world-prize">Prize: ${batSvg(reward)} ${esc(reward.name)}</span>` : ''}</div>
        <div class="levels">${cells}</div>
      </div>
    </section>`;
  }).join('');
  return `<div class="screen start-screen quick-screen"><section class="quick-layout design-library">
    ${topbar('home', 'Arcade', coinChip(coins))}
    <div class="library-grid arcade-library" tabindex="0" aria-label="Arcade worlds">${rows}</div>
    <p class="design-note">★ Win a point: +1 star. <span>★ Lose a point: −1 star.</span> Reach the target to clear the level.</p>
  </section></div>`;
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

const COUNTRY_CODES: Record<string, string> = {
  Brazil: 'BR', Japan: 'JP', Kenya: 'KE', Canada: 'CA', Norway: 'NO', Mexico: 'MX', India: 'IN', Egypt: 'EG',
  Chile: 'CL', Korea: 'KR', Spain: 'ES', Ghana: 'GH', Peru: 'PE', France: 'FR', Vietnam: 'VN', Poland: 'PL',
  Morocco: 'MA', Sweden: 'SE', Nigeria: 'NG', Ireland: 'IE', Greece: 'GR', Turkey: 'TR', Portugal: 'PT', Iceland: 'IS',
  Jamaica: 'JM', Austria: 'AT', Finland: 'FI', Colombia: 'CO', Denmark: 'DK', Tunisia: 'TN', Croatia: 'HR',
  Uruguay: 'UY', Thailand: 'TH', Hungary: 'HU', Senegal: 'SN', Nepal: 'NP',
};
const flag = (o: Opponent, cls = '') => {
  const code = COUNTRY_CODES[o.name];
  const emblem = code ? [...code].map((c) => String.fromCodePoint(c.charCodeAt(0) + 127397)).join('') : esc(o.code);
  return `<span class="flag ${cls}" data-country="${code ?? ''}" aria-hidden="true" style="background-color:${o.color}">${emblem}</span>`;
};

/** The six stops of a career season: done ones show W or L, the current one glows. */
function careerPath(results: ('W' | 'L')[], current: number | null) {
  let html = '';
  for (let i = 1; i <= CAREER_ROUNDS; i++) {
    const r = results[i - 1];
    const cls = r === 'W' ? 'win' : r === 'L' ? 'loss' : i === current ? 'now' : '';
    html += `${i > 1 ? '<i class="road"></i>' : ''}<span class="stop ${cls}">${r === 'W' ? '✓' : r === 'L' ? '×' : i}</span>`;
  }
  return `<div class="career-path">${html}</div>`;
}

export function careerView(save: SaveData, opp: Opponent, coins: number) {
  const c = save.career;
  return `<div class="screen start-screen quick-screen"><section class="quick-layout">
    ${topbar('modes', 'Career', `<div class="design-header-end"><span class="design-stat">${v2Icon('crown')} Rank <strong>#${fmt(c.rank)}</strong></span>${wallet(coins)}</div>`)}
    <div class="career-board">
      <section class="design-card career-overview" aria-label="Season progress">
        <div class="season-title">${v2Art('award-champion')}<div><h3 class="orange-label">Season ${c.season + 1}</h3><p>Round ${c.round} of ${CAREER_ROUNDS}</p></div></div>
        ${careerPath(c.results, c.round)}
        <div class="career-record">${v2Art('award-shield')}<div>World rank<strong>#${fmt(c.rank)}</strong></div><span>${fmt(c.wins)} won<br>${fmt(c.losses)} lost</span></div>
        <p class="design-note">Climb to #1</p>
      </section>
      <section class="design-card career-controls" aria-label="Next round">
        <div class="career-opponent">${flag(opp, 'big')}<div><h3>${esc(opp.name)}</h3><span>World rank <b>#${fmt(opp.rank)}</b></span></div></div>
        <fieldset class="quick-option"><legend>Points per game</legend>${seg('career-points', [['7', '7'], ['11', '11']], String(c.points))}</fieldset>
        <fieldset class="quick-option"><legend>Games</legend>${seg('career-bestof', [['1', 'One game'], ['3', 'Best of 3']], String(c.bestOf))}</fieldset>
        <button class="start-button start-primary" data-a="career-start"><span>${img('ui/start-play.png', 'ico')} Play round ${c.round}</span></button>
        <p class="design-note">${coinArt()} Win: +${fmt(careerWinCoins(c.season, c.round))} Coins, up ${rankGain(c.round)} places · Lose: down ${rankLoss(c.round)}</p>
      </section>
    </div>
  </section></div>`;
}

const rankMove = (before: number, after: number) =>
  `<div class="rank-move">Rank <b>#${before}</b> → <b class="${after < before ? 'up' : after > before ? 'down' : ''}">#${after}</b></div>`;

export function careerDoneView(o: {
  won: boolean; you: number; cpu: number; gamesYou: number; gamesCpu: number; bestOf: number; chancePrice: number | null; canAfford: boolean; adChance: boolean; adWait?: number;
  opp: Opponent; coins: number; rankBefore: number; rankAfter: number; round: number; seasonDone: boolean; results: ('W' | 'L')[]; awards: AwardDef[];
}) {
  const score = o.bestOf > 1 ? `${o.gamesYou} – ${o.gamesCpu} in games` : `${o.you} – ${o.cpu}`;
  const chance = o.chancePrice === null ? '' : chanceBtn(o.chancePrice, o.canAfford, o.adChance, o.adWait);
  return arcadeResultScreen(o.won ? 'Victory!' : `${esc(o.opp.name)} wins`, `
    <p class="result-subtitle">Career · Round ${o.round}</p>
    <div class="career-final">
      ${v2Art(o.won ? 'trophy-gold' : 'trophy-silver', 'career-final-trophy')}
      <div>
        <div class="quick-score"><span>You</span><strong>${score}</strong><span>${esc(o.opp.name)}</span></div>
        ${careerPath(o.results, null)}
        ${rankMove(o.rankBefore, o.rankAfter)}
        <div class="reward">${coinChip(o.coins, '+')}</div>
        ${awardsBanner(o.awards)}
        ${chance}
      </div>
    </div>
    <footer class="result-actions"><button class="start-button" data-a="home">Home</button>
      <button class="start-button start-primary" data-a="career-next">${o.seasonDone ? 'Season results' : 'Next round'}</button></footer>`);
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

const AWARD_ART: Record<string, string> = { 'world-1': 'award-champion', 'world-3': 'award-shield',
  'world-6': 'medal', 'world-10': 'icon-crown', 'career-1': 'trophy-gold', 'career-3': 'trophy-silver',
  'career-6': 'award-star' };

export function awardsView(save: SaveData, coins: number) {
  const cards = AWARDS.map((a) => {
    const done = save.awards.includes(a.id);
    const have = Math.min(a.goal, awardStat(save, a.stat));
    return `<article class="design-card award-tile ${done ? 'done' : ''}">
      ${v2Art(AWARD_ART[a.id] ?? (a.stat === 'bats' ? 'medal' : 'award-star'), 'award-symbol')}
      <h3 class="orange-label">${esc(a.name)}</h3><p>${esc(a.text)}.</p>
      ${done ? '<span class="award-done">✓ Done</span>' : `<div class="award-meter" role="progressbar" aria-label="${esc(a.name)}" aria-valuenow="${have}" aria-valuemax="${a.goal}">
        <i style="width:${100 * have / a.goal}%"></i><span>${fmt(have)}/${fmt(a.goal)}</span></div>`}
    </article>`;
  }).join('');
  return `<div class="screen start-screen quick-screen"><section class="quick-layout design-library">
    ${topbar('home', 'Awards', `<div class="design-header-end"><span class="design-stat">${v2Art('trophy-gold')} Completion: <strong>${save.awards.length}/${AWARDS.length}</strong></span>${wallet(coins)}</div>`)}
    <div class="library-grid awards-library" tabindex="0" aria-label="Awards">${cards}</div>
    <p class="design-note">${coinArt()} Each award pays <strong>${COINS.award}</strong> Coins.</p>
  </section></div>`;
}

export function settingsView(save: SaveData, paused = false) {
  const back = paused ? 'pause' : 'home';
  return `<div class="screen start-screen quick-screen"><section class="quick-layout">
    ${topbar(back, 'Settings')}
    <div class="design-card settings-board">
      <div class="settings-options">
        <div class="settings-option"><strong>${v2Icon('sound')} Sound effects</strong>
          <button class="start-button ${save.muted ? '' : 'toggle-on'}" data-a="sound" data-v="${save.muted ? 'on' : 'off'}" role="switch" aria-label="Sound effects" aria-checked="${!save.muted}">${save.muted ? 'Off' : 'On'}</button>
        </div>
        <fieldset class="quick-option"><legend>Swing sensitivity</legend>
          ${seg('sens', SENSITIVITY_NAMES.map((n, i) => [String(i), n.replace('Very ', 'V. ')] as [string, string]), String(save.sensitivity))}
        </fieldset>
        <button class="start-button" data-a="${paused ? 'pause-help' : 'help'}"><span>${v2Icon('help')} How to play</span></button>
      </div>
      <footer class="result-actions">
        ${paused ? '' : '<button class="start-button danger" data-a="reset-ask">Reset data</button>'}
        <button class="start-button" data-a="${back}">× Close</button>
      </footer>
    </div>
  </section></div>`;
}

export type BatFilter = 'all' | 'coins' | 'world';

export function batsView(save: SaveData, coins: number, awards: AwardDef[] = [], filter: BatFilter = 'all') {
  const equipped = BATS.find((bat) => bat.id === save.bat) ?? BATS[0];
  const visible = BATS.filter((b) => filter === 'all' || b.unlock.kind === filter);
  const cards = visible.map((b) => {
    const owned = save.bats.includes(b.id);
    let foot = '';
    if (owned) foot = `<span class="owned">${v2Icon('check')} ${save.bat === b.id ? 'In use' : 'Owned'}</span>`;
    else if (b.unlock.kind === 'world') foot = `<span class="lock">${v2Icon('lock')} Clear world ${b.unlock.world}</span>`;
    else if (b.unlock.kind === 'coins') foot = `<span class="price ${coins < b.unlock.price ? 'unaffordable' : ''}">${coinArt('coin-s')}${fmt(b.unlock.price)}</span>`;
    return `<button class="bat-card ${save.bat === b.id ? 'on' : ''}" data-a="bat" data-v="${b.id}" aria-pressed="${save.bat === b.id}"><strong>${esc(b.name)}</strong>${batSvg(b)}${foot}</button>`;
  }).join('');
  const tabs = seg('bat-filter', [['all', 'All'], ['coins', 'Coin bats'], ['world', 'World rewards']], filter);
  return `<div class="screen start-screen quick-screen"><section class="quick-layout design-library">
    ${topbar('home', 'Bats', `<div class="design-header-end"><span class="design-stat">Collection: <strong>${save.bats.length}/${BATS.length}</strong></span>${wallet(coins)}</div>`)}
    ${awardsBanner(awards)}
    <div class="bats-board">
      <div class="design-card equipped"><h3 class="orange-label">${esc(equipped.name)}</h3>${batSvg(equipped)}<span class="award-done">✓ In use</span><p>Bats change the look only. Every bat plays the same.</p></div>
      <div>${tabs}<div class="library-grid bats-library" tabindex="0" aria-label="Bat collection">${cards}</div></div>
    </div>
    <p class="design-note">Total bats: ${BATS.length} · Starter: 1 · World rewards: ${BATS.filter(b => b.unlock.kind === 'world').length} · Coin bats: ${BATS.filter(b => b.unlock.kind === 'coins').length}</p>
  </section></div>`;
}

export function helpView(first: boolean, back = 'settings') {
  const steps = [
    ['move', 'Swipe to move bat', 'Move with your finger or mouse. Let the ball bounce once on your side before returning it.'],
    ['timing', 'Time your swing', 'Swipe up as the ball arrives to hit deeper. Swipe sideways to aim and add spin.'],
    ['score', 'Reach the target', 'In Arcade, win a point to gain a star. Lose a point and you lose a star.'],
  ];
  return `<div class="screen start-screen">
  <section class="onboarding" aria-labelledby="help-title">
    <header>${first ? '' : backBtn(back)}<h1 id="help-title">How to play</h1></header>
    <ol class="onboarding-steps">
      ${steps.map(([art, title, description], i) => `<li>
        <h2><span>${i + 1}</span> ${title}</h2>
        <p>${description}</p>
        ${img(`ui/help-${art}.webp`)}
      </li>`).join('')}
    </ol>
    <footer>
      <p>In Quick Match and Career, serve changes every two points until deuce. Win by two.</p>
      <button class="start-button start-primary" data-a="${first ? 'help-ok' : back}"><span>${v2Icon('play')} Got it</span></button>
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

export function pauseView(muted: boolean) {
  return `<div class="screen start-screen quick-screen"><section class="quick-layout pause-board design-card">
    <header class="topbar"><div class="branded-heading">${v2Art('logo')}<h2>Paused</h2></div>
      <button class="round-btn pause-sound" data-a="mute" aria-label="Sound effects" aria-pressed="${!muted}">${muted ? ICONS.soundOff : ICONS.soundOn}</button></header>
    <div class="pause-grid">
      ${img('bat-pack/previews/starter.webp', 'pause-bat')}
      <div class="pause-actions">
        <button class="start-button start-primary" data-a="resume"><span>${img('ui/start-play.png', 'ico')} Resume</span></button>
        <button class="start-button" data-a="restart"><span>${img('ui/result-replay.png', 'ico')} Restart</span></button>
        <button class="start-button" data-a="pause-help"><span>${v2Icon('help')} How to play</span></button>
        <button class="start-button" data-a="pause-settings"><span>${img('ui/start-settings.png', 'ico')} Settings</span></button>
        <button class="start-button danger" data-a="home"><span>${img('ui/result-home.png', 'ico')} Quit match</span></button>
      </div>
    </div>
  </section></div>`;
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
  const stars = Array.from({ length: Math.max(3, o.stars) }, (_, i) => img(`ui/result-star-${i < o.stars ? 'on' : 'off'}.webp`)).join('');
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
      <button class="start-button" data-a="home"><span>${img('ui/result-home.png', 'ico')} Home</span></button>
      <button class="start-button" data-a="arcade" data-v="${o.level}"><span>${v2Icon('replay')} Replay</span></button>
      ${o.next === null ? '' : `<button class="start-button start-primary" data-a="arcade" data-v="${o.next}"><span>${v2Icon('play')} Next level</span></button>`}
    </footer>`);
}

export function worldRewardView(level: number, bat: BatDef) {
  const art = img(`bat-pack/previews/${bat.id}.webp`, 'reward-bat');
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

/** The ad second chance: ready, or greyed with "Next ad in m:ss" while the wait between reward ads runs. */
export const adChanceLabel = (waitMs: number) =>
  waitMs > 0 ? `Second chance<small>Next ad in ${waitText(waitMs)}</small>` : 'Second chance<small>Watch an ad — take back the last point</small>';

/** The second chance; with `ad`, the watched-ad one stands in place of the Coin one (never both for the same reward). */
export function chanceBtn(price: number, canAfford: boolean, ad: boolean, adWaitMs = 0) {
  if (ad) return `<button class="btn" data-a="watch-chance" ${adWaitMs > 0 ? 'disabled' : ''}>${adChanceLabel(adWaitMs)}</button>`;
  const pay = `<button class="btn green" data-a="second-chance" ${canAfford || price === 0 ? '' : 'data-need="1"'}>Second chance<small>${price === 0 ? 'Free this match — take back the last point' : `${fmt(price)} Coins — take back the last point`}</small></button>`;
  return pay;
}

export function classicDoneView(o: { won: boolean; you: number; cpu: number; gamesYou: number; gamesCpu: number; bestOf: number; coins: number; balance: number; chancePrice: number | null; canAfford: boolean; adChance: boolean; adWait?: number; stats: MatchStats }) {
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
        ${o.won ? `<p class="quick-coins">${coinChip(o.coins, '+')} Coins</p>` : o.chancePrice === null ? '' : chanceBtn(o.chancePrice, o.canAfford, o.adChance, o.adWait)}
      </div>
    </div>
    <footer class="result-actions">
      <button class="start-button start-primary" data-a="classic-start"><span>${v2Icon('play')} Play again</span></button>
      <button class="start-button" data-a="classic-setup"><span>${img('ui/start-settings.png', 'ico')} Change settings</span></button>
      <button class="start-button" data-a="home"><span>${img('ui/result-home.png', 'ico')} Home</span></button>
    </footer>
  </section></div>`;
}

/** The Coin ad button's label and the line next to it: ready, counting down, or used up for today. */
export const coinAdLabel = (st: CoinAdState) =>
  st.ready ? `${v2Icon('play')} Watch ad · ${coinArt('ico')}+${COIN_AD_COINS}` : st.left ? `Next ad in ${waitText(st.waitMs)}` : 'Come back tomorrow';
export const coinAdNote = (st: CoinAdState) => (st.left ? `${st.left} left today` : 'No more Coin ads today');

/** What a guest sees in the Coin shop in place of the packs (the only place the game asks for a login). */
export const GUEST_COINS_LINE = 'Log in to use Coins.';
export const LOGIN_NOTE = 'Your progress and coins go with you. If your account already has a Spin Rally save, that one is used.';

/** `watch`: the Coin ad's state, or null where no ads are shown. `login`: a guest who can log in from here. */
export function coinsView(coins: number, packs: { id: string; title: string; credits: number; coins: number }[] | null, canBuy: boolean, watch: CoinAdState | null, login = false) {
  let body: string;
  if (!canBuy) body = `<p>${login ? GUEST_COINS_LINE : 'Coin packs are sold through your DareHop account. Sign in on DareHop to buy them.'}</p>${login ? `<div class="login-row"><button class="start-button" data-a="login"><span>Log in</span></button><small role="status">${LOGIN_NOTE}</small></div>` : ''}<p>You also earn Coins by playing: arcade levels, career and quick matches, the two challenges, and awards.</p>`;
  else if (!packs) body = '<p>Loading…</p>';
  else if (!packs.length) body = '<p>No Coin packs are on sale right now.</p>';
  else body = `<div class="packs">${packs.map((p, i) => `<article class="design-card coin-pack">
    <h3 class="orange-label">${fmt(p.coins)} Coins</h3>
    ${v2Art(['coins-small', 'coins-stack', 'coins-bag', 'coins-chest'][Math.min(i, 3)], 'pack-coin')}
    <button class="start-button start-primary" data-a="buy" data-v="${esc(p.id)}" aria-label="${esc(p.title)} · ${fmt(p.credits)} Credits">${fmt(p.credits)} Credits</button>
  </article>`).join('')}</div>`;
  return `<div class="screen start-screen quick-screen"><section class="quick-layout coin-shop">
    ${topbar('coins-close', 'Coin shop', coinChip(coins))}
    ${watch ? `<div class="watch-coins"><button class="start-button start-primary" data-a="watch-coins" ${watch.ready ? '' : 'disabled'}><span>${coinAdLabel(watch)}</span></button><small role="status">${coinAdNote(watch)}</small></div>` : ''}
    ${body}
    <p class="design-note">Use Coins for cosmetic bats and match second chances.</p>
  </section></div>`;
}

export function messageView(title: string, text: string, action = 'coins-close', label = 'OK') {
  return `<div class="screen dim"><div class="panel"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn" data-a="${action}">${esc(label)}</button></div></div>`;
}
