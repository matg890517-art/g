// HTML for screens and popups. Text is English only in v1.0. Buttons carry data-a (action) and data-v (value).
import { BATS, BatDef, LEVEL_COUNT, LEVELS_PER_WORLD, WORLDS, worldOf } from '../core/content';
import type { SaveData } from '../core/save';
import type { Difficulty } from '../core/cpu';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const fmt = (n: number) => n.toLocaleString('en-US');

const ART = './art/';
const img = (path: string, cls = '', alt = '') => `<img class="${cls}" src="${ART}${path}" alt="${alt}" draggable="false">`;

/** Round buttons: the PNGs carry their own white disc and shadow. Muted adds a slash over the speaker. */
export const ICONS = {
  pause: img('ui/pause.png'),
  soundOn: img('ui/sound.png'),
  soundOff: `${img('ui/sound.png')}<i class="slash"></i>`,
  back: img('ui/back.png'),
};

export function starSvg(on: boolean, cls = '') {
  return img(on ? 'ui/star-on.png' : 'ui/star-off.png', `star ${on ? 'on' : ''} ${cls}`);
}

export function batSvg(b: BatDef) {
  return img(`bats/${b.id}.png`, 'bat-img', b.name);
}

const WORLD_ICON: Record<string, string> = { garden: 'world-garden', pier: 'world-harbour-pier', rooftop: 'world-night-rooftop' };
export const worldBadge = (theme: string, cls = 'wbadge') => img(`icons/${WORLD_ICON[theme]}.png`, cls);

/** Every art file, for preloading at boot. */
export const ART_FILES = [
  ...BATS.map((b) => `bats/${b.id}.png`),
  ...Object.values(WORLD_ICON).map((w) => `icons/${w}.png`),
  'icons/coin.png', 'icons/rally-button.png',
  'ui/pause.png', 'ui/sound.png', 'ui/back.png', 'ui/star-on.png', 'ui/star-off.png',
].map((p) => ART + p);

export const coinChip = (n: number, plus = '') => `<span class="coins">${img('icons/coin.png', 'coin-i')}${plus}${fmt(n)}</span>`;

export function homeView(save: SaveData, coins: number) {
  const next = Math.min(save.unlocked, LEVEL_COUNT);
  const allDone = save.cleared.length >= LEVEL_COUNT;
  return `<div class="screen"><div class="corner-coins">${coinChip(coins)}</div><div class="panel">
  <div class="title-logo">Spin Rally</div>
  <p class="subtitle">One-finger table tennis</p>
  <button class="btn" data-a="arcade" data-v="${next}">${allDone ? 'Play again' : save.cleared.length ? 'Continue' : 'Play'}<small>Arcade · level ${next} · ${worldOf(next).name}</small></button>
  <div class="row">
    <button class="btn blue" data-a="levels">Levels</button>
    <button class="btn blue" data-a="classic-setup">Classic</button>
  </div>
  <div class="row">
    <button class="btn plain" data-a="bats">Bats</button>
    <button class="btn plain" data-a="help">How to play</button>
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
      cells += `<button class="lv ${done ? 'done' : ''} ${open ? '' : 'locked'}" ${open ? `data-a="arcade" data-v="${lv}"` : 'disabled'}>${lv}${save.perfect.includes(lv) ? '<span class="badge">★</span>' : ''}</button>`;
    }
    return `<div class="world-name"><span class="wn">${worldBadge(w.theme)}World ${w.id} · ${esc(w.name)}</span><span>${w.stars}★ to win${reward ? ` · prize: ${esc(reward.name)}` : ''}</span></div><div class="levels">${cells}</div>`;
  }).join('');
  return `<div class="screen dim"><div class="panel wide">
  <div class="topbar"><button class="round-btn" data-a="home" aria-label="Back">${ICONS.back}</button><h2 style="margin:0">Arcade</h2>${coinChip(coins)}</div>
  ${rows}
  <p class="note">Win a point: +1 star. Lose a point: −1 star. Reach the target to clear the level.</p>
</div></div>`;
}

const seg = (name: string, opts: [string, string][], cur: string) =>
  `<div class="seg">${opts.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" data-a="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;

export function classicView(save: SaveData) {
  const c = save.classic;
  return `<div class="screen dim"><div class="panel">
  <div class="topbar"><button class="round-btn" data-a="home" aria-label="Back">${ICONS.back}</button><h2 style="margin:0">Classic match</h2><span style="width:46px"></span></div>
  <div class="label">Computer player</div>
  ${seg('diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], c.difficulty)}
  <div class="label">Points per game</div>
  ${seg('points', [['7', '7'], ['11', '11']], String(c.points))}
  <div class="label">Games</div>
  ${seg('bestof', [['1', 'One game'], ['3', 'Best of 3']], String(c.bestOf))}
  <button class="btn" data-a="classic-start">Start match</button>
  <p class="note">Win by 2. Serve changes every 2 points, every point from deuce. Record: ${c.wins} won · ${c.losses} lost</p>
</div></div>`;
}

export function batsView(save: SaveData, coins: number) {
  const cards = BATS.map((b) => {
    const owned = save.bats.includes(b.id);
    let foot = '';
    if (owned) foot = save.bat === b.id ? '<span class="lock">In use</span>' : '<span class="lock">Owned</span>';
    else if (b.unlock.kind === 'world') foot = `<span class="lock">Clear world ${b.unlock.world}</span>`;
    else if (b.unlock.kind === 'coins') foot = `<span class="price">${img('icons/coin.png', 'coin-s')}${fmt(b.unlock.price)}</span>`;
    return `<button class="bat-card ${save.bat === b.id ? 'on' : ''}" data-a="bat" data-v="${b.id}" ${!owned && b.unlock.kind === 'world' ? 'style="opacity:.6"' : ''}>${batSvg(b)}<span>${esc(b.name)}</span>${foot}</button>`;
  }).join('');
  return `<div class="screen dim"><div class="panel wide">
  <div class="topbar"><button class="round-btn" data-a="home" aria-label="Back">${ICONS.back}</button><h2 style="margin:0">Bats</h2><button class="coins coins-btn" data-a="coins-popup">${img('icons/coin.png', 'coin-i')}${fmt(coins)}<b class="plus">+</b></button></div>
  <div class="bats">${cards}</div>
  <p class="note">Bats change the look only — every bat plays the same.</p>
</div></div>`;
}

export function helpView(first: boolean) {
  return `<div class="screen dim"><div class="panel">
  <h2>How to play</h2>
  <ul class="help-steps">
    <li><b>☝</b>Move your bat with your finger or the mouse.</li>
    <li><b>⇡</b>The bat hits by itself when the ball is close. Swipe up as it arrives: a faster swipe sends it deeper.</li>
    <li><b>⇆</b>Swipe sideways while you hit to aim left or right — too far and it goes out.</li>
    <li><b>●</b>Let the ball bounce once on your side, then hit it.</li>
    <li><b>★</b>Arcade: win a point +1 star, lose one −1 star. Reach the target to win.</li>
  </ul>
  <button class="btn" data-a="${first ? 'help-ok' : 'home'}">${first ? 'Let’s play' : 'Got it'}</button>
  ${first ? '' : '<button class="btn plain" data-a="reset-ask">Reset game data</button>'}
</div></div>`;
}

export function confirmResetView() {
  return `<div class="screen dim"><div class="panel">
  <h2>Reset game data?</h2>
  <p>Levels, bats and settings go back to the start. Coins stay with your DareHop account if you are signed in.</p>
  <div class="row"><button class="btn plain" data-a="help">Cancel</button><button class="btn" data-a="reset-do">Reset</button></div>
</div></div>`;
}

export function pauseView(muted: boolean, mode: 'arcade' | 'classic') {
  return `<div class="screen dim"><div class="panel">
  <h1>Paused</h1>
  <button class="btn" data-a="resume">Resume</button>
  <div class="row"><button class="btn blue" data-a="restart">Restart</button><button class="btn blue" data-a="${mode === 'arcade' ? 'levels' : 'classic-setup'}">${mode === 'arcade' ? 'Levels' : 'New match'}</button></div>
  <div class="row"><button class="btn plain" data-a="mute">${muted ? 'Sound: off' : 'Sound: on'}</button><button class="btn plain" data-a="home">Home</button></div>
</div></div>`;
}

export function levelDoneView(o: { level: number; target: number; coins: number; perfect: boolean; firstClear: boolean; worldCleared: number[]; newBat: BatDef | null; next: number | null }) {
  const w = worldOf(o.level);
  const trophies = Array.from({ length: LEVELS_PER_WORLD }, (_, i) => `<span class="${o.worldCleared.includes((w.id - 1) * LEVELS_PER_WORLD + i + 1) ? 'on' : ''}"></span>`).join('');
  const stars = Array.from({ length: o.target }, () => starSvg(true)).join('');
  const nextBtn = o.next
    ? `<button class="btn" data-a="arcade" data-v="${o.next}">Next level<small>Level ${o.next} · ${worldOf(o.next).name}</small></button>`
    : `<p><b>All ${LEVEL_COUNT} levels cleared!</b> More worlds are on the way.</p>`;
  return `<div class="screen dim"><div class="panel">
  ${worldBadge(w.theme, 'wbadge big')}
  <h1>Level ${o.level} complete!</h1>
  <div class="big-stars">${stars}</div>
  <div class="trophies">${trophies}</div>
  <div class="reward">${coinChip(o.coins, '+')}${o.perfect ? '<span style="font-size:16px;color:#e06a00">Perfect!</span>' : ''}${!o.firstClear ? '<span style="font-size:14px;color:#7b809c">replay</span>' : ''}</div>
  ${o.newBat ? `<div class="new-bat">${batSvg(o.newBat)}<div><b>New bat: ${esc(o.newBat.name)}!</b></div></div>` : ''}
  ${nextBtn}
  <div class="row">${o.newBat ? '<button class="btn plain" data-a="equip-new" data-v="' + o.newBat.id + '">Use it</button>' : ''}<button class="btn plain" data-a="levels">Levels</button><button class="btn plain" data-a="home">Home</button></div>
</div></div>`;
}

export function classicDoneView(o: { won: boolean; you: number; cpu: number; gamesYou: number; gamesCpu: number; bestOf: number; coins: number; chancePrice: number | null; canAfford: boolean; diff: Difficulty }) {
  const score = o.bestOf > 1 ? `${o.gamesYou} – ${o.gamesCpu} in games` : `${o.you} – ${o.cpu}`;
  const chance = o.chancePrice === null ? '' : `<button class="btn green" data-a="second-chance" ${o.canAfford || o.chancePrice === 0 ? '' : 'data-need="1"'}>Second chance<small>${o.chancePrice === 0 ? 'Free this match — take back the last point' : `${fmt(o.chancePrice)} Coins — take back the last point`}</small></button>`;
  return `<div class="screen dim"><div class="panel">
  <h1>${o.won ? 'You win!' : 'CPU wins'}</h1>
  <p style="font-size:22px;font-weight:700;color:#1d2140">${score}</p>
  ${o.won ? `<div class="reward">${coinChip(o.coins, '+')}</div>` : ''}
  ${chance}
  <div class="row"><button class="btn${o.won ? '' : ' blue'}" data-a="classic-start">Rematch</button><button class="btn plain" data-a="home">Home</button></div>
</div></div>`;
}

export function coinsView(coins: number, packs: { id: string; title: string; credits: number; coins: number }[] | null, canBuy: boolean) {
  let body: string;
  if (!canBuy) body = `<p>Coin packs are sold through your DareHop account. Sign in on DareHop to buy them.</p><p>You also earn Coins by playing: 20 per arcade level, 50 for a world's last level, and more for a Perfect.</p>`;
  else if (!packs) body = '<p>Loading…</p>';
  else if (!packs.length) body = '<p>No Coin packs are on sale right now.</p>';
  else body = `<div class="packs">${packs.map((p) => `<button class="btn blue" data-a="buy" data-v="${esc(p.id)}">${esc(p.title)}<small>${fmt(p.coins)} Coins · ${fmt(p.credits)} Credits</small></button>`).join('')}</div>`;
  return `<div class="screen dim"><div class="panel">
  <div class="topbar"><button class="round-btn" data-a="coins-close" aria-label="Back">${ICONS.back}</button><h2 style="margin:0">Coins</h2>${coinChip(coins)}</div>
  ${body}
</div></div>`;
}

export function messageView(title: string, text: string, action = 'coins-close', label = 'OK') {
  return `<div class="screen dim"><div class="panel"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn" data-a="${action}">${esc(label)}</button></div></div>`;
}
