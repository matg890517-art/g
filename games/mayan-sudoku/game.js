import {breakAfter, claimCoinAd, coinAdCoins, coinAdState, countdown, hintOffer, keepStricterLimit, rewardAdWatched} from './offers.js';

const $ = id => document.getElementById(id);
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const levels = {Easy: 42, Medium: 35, Hard: 29, Expert: 25};
const difficultyText = ['For beginners', 'A balanced challenge', 'For skilled players', 'A true temple trial'];
const difficultyIcons = ['easy', 'sun', 'temple', 'expert'];
const saves = 'mayan-sudoku-v1';
const row = i => Math.floor(i / 9);
const column = i => i % 9;
const box = i => Math.floor(row(i) / 3) * 3 + Math.floor(column(i) / 3);
const peers = Array.from({length: 81}, (_, i) =>
  Array.from({length: 81}, (_, j) => j).filter(j =>
    i !== j && (row(i) === row(j) || column(i) === column(j) || box(i) === box(j))
  )
);
const startingCoins = 2450;
const coinsPerSolve = 50;
const dailyCoins = 100;
const hintOffers = {single: {quantity: 1, cost: 100}, pack: {quantity: 5, cost: 400}};
const coinFormat = new Intl.NumberFormat('en-US');
const intro = 'Select a square, then choose a number.';
const defaultPuzzle = '530078010670195040098300060850060003420803001710020806060030280000419005305080079';
const defaultSolution = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

function shuffle(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function solutionCount(values, limit = 2) {
  let index = -1;
  let options;
  for (let i = 0; i < 81; i++) {
    if (values[i]) continue;
    const candidates = digits.filter(n => peers[i].every(j => values[j] !== n));
    if (!candidates.length) return 0;
    if (!options || candidates.length < options.length) {
      index = i;
      options = candidates;
      if (options.length === 1) break;
    }
  }
  if (index < 0) return 1;
  let count = 0;
  for (const n of options) {
    values[index] = n;
    count += solutionCount(values, limit - count);
    if (count >= limit) break;
  }
  values[index] = 0;
  return count;
}

function makePuzzle(level, random) {
  const ordered = () => shuffle([0, 1, 2], random).flatMap(group =>
    shuffle([0, 1, 2], random).map(i => group * 3 + i));
  const symbols = shuffle(digits, random);
  const columns = ordered();
  const solution = ordered().flatMap(r =>
    columns.map(c => symbols[(r * 3 + Math.floor(r / 3) + c) % 9]));
  const given = [...solution];
  let count = 81;
  for (const i of shuffle(given.keys(), random)) {
    given[i] = 0;
    if (solutionCount(given) === 1) count--;
    else given[i] = solution[i];
    if (count === levels[level]) break;
  }
  return {given, solution};
}

function createState(level, date, first = false) {
  let seed = date ? Number(date.replaceAll('-', '')) : 0;
  const random = date ? () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  } : Math.random;
  const puzzle = first
    ? {given: [...defaultPuzzle].map(Number), solution: [...defaultSolution].map(Number)}
    : makePuzzle(level, random);
  return {
    ...puzzle, level, date, values: [...puzzle.given], notes: Array(81).fill(0),
    history: [], hints: 3, seconds: 0, complete: false, started: false
  };
}

let appReady = false;
let hostPaused = false;
let adBusy = false;
let sittingStart = 0;
let justSolved = null;
let hostNotice = '';
function platformNotice(message) {
  hostNotice = message;
  $('platform-message').textContent = message;
  $('platform-message').hidden = !message;
  if (!$('game-screen').hidden) say(message);
}
const remoteRecords = await mayanPlatform.init({
  pause() {
    hostPaused = true;
    syncInert();
    syncGameplay();
  },
  resume() {
    hostPaused = false;
    syncInert();
    syncGameplay();
  },
  player: () => platformNotice('Reload to switch to the current DareHop account.'),
  saveError: platformNotice
});
const localSaveKey = mayanPlatform.playerId ? saves + ':' + mayanPlatform.playerId : saves;
let records = {};
try { records = JSON.parse(localStorage.getItem(localSaveKey)) || {}; } catch {}
if (remoteRecords) {
  if (remoteRecords.shop && records.shop) keepStricterLimit(remoteRecords.shop, records.shop);
  records = remoteRecords;
}
const stats = records.stats ?? {solved: 0, daily: 0, expert: 0, best: null};
const settings = records.settings ??= {peers: true, conflicts: true};
const shop = records.shop ??= {coinAdjustment: 0, reserveHints: 0, lastClaim: null};
if (!records.stats) {
  for (const puzzle of [records.classic, records.daily]) {
    if (puzzle?.complete) recordCompletion(puzzle);
  }
  records.stats = stats;
}
const todayKey = () => new Date().toISOString().slice(0, 10);
if (!records.games) {
  records.games = [records.classic, records.daily].filter(Boolean);
  const preferred = records.activeDate === todayKey() ? records.daily : records.classic;
  records.activeGame = records.games.indexOf(preferred);
  delete records.classic;
  delete records.daily;
  delete records.activeDate;
}
const games = records.games;
if (!records.nextGameNumber) {
  games.forEach((puzzle, index) => { puzzle.number = index + 1; });
  records.nextGameNumber = games.length + 1;
}
let state = games[records.activeGame] || createState('Easy', null, true);
let selected = state.selected ?? -1;
let noteMode = state.noteMode ?? false;
let paused = false;
let modalType = '';
let tick = performance.now();
function save() {
  state.selected = selected;
  state.noteMode = noteMode;
  persist();
}
function persist() {
  try {
    const snapshot = JSON.stringify(records);
    localStorage.setItem(localSaveKey, snapshot);
    mayanPlatform.save(JSON.parse(snapshot));
    return true;
  } catch {
    return false;
  }
}
function recordCompletion(puzzle) {
  stats.solved++;
  if (puzzle.date) stats.daily++;
  if (puzzle.level === 'Expert') stats.expert++;
  stats.best = stats.best === null ? puzzle.seconds : Math.min(stats.best, puzzle.seconds);
}
const cells = state.values.map((_, i) => {
  const cell = document.createElement('button');
  cell.className = 'cell';
  cell.addEventListener('click', () => select(i));
  $('board').append(cell);
  return cell;
});
const keys = digits.map(n => {
  const key = document.createElement('button');
  key.setAttribute('aria-label', String(n));
  key.innerHTML = '<img src="assets/' + n + '.webp" alt="">';
  key.addEventListener('click', () => enter(n));
  $('keypad').append(key);
  return key;
});
function say(message) { $('message').textContent = message; }
function formatTime(duration) {
  const seconds = Math.floor(duration);
  return [Math.floor(seconds / 60), seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}
function clock() { $('timer').textContent = formatTime(state.seconds); }
function render() {
  const value = state.values[selected];
  cells.forEach((cell, i) => {
    const n = state.values[i];
    const conflict = settings.conflicts && n && peers[i].some(j => state.values[j] === n);
    cell.classList.toggle('peer', settings.peers && selected >= 0 && peers[selected].includes(i));
    cell.classList.toggle('same', Boolean(settings.peers && value && n === value));
    cell.classList.toggle('selected', i === selected);
    cell.classList.toggle('entered', Boolean(n && !state.given[i]));
    cell.classList.toggle('conflict', Boolean(conflict && !state.given[i]));
    cell.tabIndex = i === (selected < 0 ? 0 : selected) ? 0 : -1;
    cell.textContent = n || '';
    const marks = digits.filter(d => state.notes[i] & (1 << d));
    if (!n && marks.length) {
      const candidates = document.createElement('span');
      candidates.className = 'candidates';
      candidates.setAttribute('aria-hidden', 'true');
      for (const d of digits) {
        const mark = document.createElement('span');
        mark.textContent = marks.includes(d) ? d : '';
        candidates.append(mark);
      }
      cell.append(candidates);
    }
    const description = n ? n + (state.given[i] ? ' given' : conflict ? ' conflicting' : '') :
      marks.length ? 'notes ' + marks.join(', ') : 'empty';
    cell.setAttribute('aria-label', 'Row ' + (row(i) + 1) + ', column ' + (column(i) + 1) + ', ' + description);
    cell.setAttribute('aria-pressed', String(i === selected));
  });
  $('difficulty').textContent = state.level;
  $('mode').hidden = !state.date;
  $('mode').textContent = state.date ? state.date + ' · UTC' : '';
  $('puzzle-title').hidden = !state.date;
  $('filled').textContent = state.values.filter(Boolean).length + ' / 81';
  const availableHints = state.hints + shop.reserveHints;
  $('hint-count').textContent = availableHints;
  $('hint').setAttribute('aria-label', 'Hint, ' + availableHints + ' remaining');
  $('notes').setAttribute('aria-pressed', String(noteMode));
  $('undo').disabled = state.complete || !state.history.length;
  $('erase').disabled = state.complete || selected < 0 || Boolean(state.given[selected]) ||
    !(state.values[selected] || state.notes[selected]);
  $('hint').disabled = state.complete || !(availableHints || mayanPlatform.adsEnabled);
  $('notes').disabled = state.complete;
  $('pause').disabled = state.complete;
  keys.forEach((key, i) => { key.disabled = state.complete || blockedNumber(digits[i]); });
  $('notes-status').textContent = noteMode && !state.complete ? 'Notes On' : '';
  clock();
}
function select(i, focus = false) {
  selected = i;
  if (focus) cells[i].focus();
  if (!state.complete) {
    state.started = true;
    say(state.given[i] ? 'This number is a clue.' : noteMode ? 'Notes are on.' : 'Choose a number.');
  }
  render();
  save();
  syncGameplay();
}
function edit(change, hint = false) {
  state.started = true;
  state.history.push({values: [...state.values], notes: [...state.notes], selected});
  change();
  if (hint) {
    if (state.hints) state.hints--;
    else shop.reserveHints--;
  }
  state.complete = state.values.every((n, i) => n === state.solution[i]);
  if (state.complete) {
    state.history = [];
    recordCompletion(state);
    justSolved = state;
  }
  save();
  render();
  syncGameplay();
  if (state.complete) {
    say('Puzzle complete!');
    openModal('win', 'Puzzle complete!', '<p>You solved the ' + state.level.toLowerCase() +
      ' puzzle in <strong>' + $('timer').textContent + '</strong>.</p>' +
      '<button class="primary" data-command="new">Play another puzzle</button>');
  }
}
function blockedNumber(n) {
  return selected >= 0 && peers[selected].some(i => state.values[i] === n);
}
function enter(n) {
  if (state.complete || paused || $('modal').open) return;
  if (selected < 0) return say(intro);
  if (state.given[selected]) return say('Choose an editable square.');
  if (blockedNumber(n)) return say('That number is already in this row, column, or box.');
  if (noteMode) {
    if (state.values[selected]) return say('Erase the entry before adding notes.');
    say('Notes are on.');
    edit(() => { state.notes[selected] ^= 1 << n; });
    return;
  }
  if (state.values[selected] === n) return;
  say('Number entered.');
  edit(() => place(n));
}
function place(n) {
  state.values[selected] = n;
  state.notes[selected] = 0;
  for (const i of peers[selected]) state.notes[i] &= ~(1 << n);
}
function erase() {
  if ($('erase').disabled) return;
  say('Square cleared.');
  edit(() => {
    state.values[selected] = 0;
    state.notes[selected] = 0;
  });
}
function undo() {
  if ($('undo').disabled) return;
  const previous = state.history.pop();
  state.values = previous.values;
  state.notes = previous.notes;
  selected = previous.selected;
  say('Move undone.');
  save();
  render();
}
function hint() {
  if ($('hint').disabled) return;
  if (state.hints || shop.reserveHints) reveal(true);
  else openHintOffer();
}
function reveal(useHint) {
  if (selected < 0 || state.values[selected] === state.solution[selected]) {
    selected = state.values.findIndex((n, i) => n !== state.solution[i]);
  }
  say('A correct number was revealed.');
  edit(() => place(state.solution[selected]), useHint);
}
function openHintOffer() {
  updateTime();
  const puzzle = state;
  const {cost} = hintOffers.single;
  const offer = hintOffer(puzzle, shop, mayanPlatform.adsEnabled);
  // The ad hint is given only by ad: while it is offered, this window has no coin price for the same hint.
  // After this puzzle's ad hint (or where DareHop shows no ads) the coin price comes back.
  openModal('hint', 'Out of Hints', '<div class="shop-summary"><img src="assets/coin.webp" alt="">' +
    '<div><strong>' + coinFormat.format(coinBalance()) + ' coins</strong><small>This puzzle’s free hints are used</small></div></div>' +
    '<div class="hint-offers">' + (offer.watch
      ? '<button class="primary" id="hint-watch"></button>'
      : '<button class="primary" id="hint-buy">Reveal a number · ' + cost + ' coins</button>') +
    '</div><p class="shop-feedback" id="hint-feedback" role="status"></p>');
  if (offer.watch) {
    const watch = $('hint-watch');
    watch.onclick = () => watchForHint(puzzle);
    refreshHintAd(puzzle);
    // The countdown ends with the popup.
    const timer = setInterval(() => {
      if (!$('modal').open || $('hint-watch') !== watch) clearInterval(timer);
      else if (watch.disabled) refreshHintAd(puzzle);
    }, 500);
    return;
  }
  $('hint-buy').disabled = coinBalance() < cost;
  $('hint-buy').onclick = () => {
    if (adBusy || coinBalance() < cost) return;
    shop.coinAdjustment -= cost;
    shop.reserveHints++;
    $('modal').close();
    reveal(true);
  };
}
// "Watch ad · reveal a number", or greyed with "Next ad in m:ss" during the 2-minute wait after a watched ad.
function refreshHintAd(puzzle) {
  const {waitMs} = hintOffer(puzzle, shop, mayanPlatform.adsEnabled);
  $('hint-watch').disabled = waitMs > 0;
  $('hint-watch').textContent = waitMs ? 'Next ad in ' + countdown(waitMs) : 'Watch ad · reveal a number';
}
async function watchForHint(puzzle) {
  const offer = hintOffer(puzzle, shop, mayanPlatform.adsEnabled);
  if (adBusy || !offer.watch || offer.waitMs) return;
  const result = await duringAd(mayanPlatform.adRewarded('hint'));
  if (state !== puzzle || puzzle.complete || $('game-screen').hidden) return;
  if (!result.rewarded) {
    $('hint-feedback').textContent = result.shown ? 'The ad was closed early, so no hint.' : 'No ad right now. Try again in a moment.';
    return;
  }
  puzzle.adHints = (puzzle.adHints ?? 0) + 1;
  rewardAdWatched(shop, new Date());
  $('modal').close();
  reveal(false);
}
// One ad request at a time. Until it is answered, no button or key can change anything.
async function duringAd(request) {
  adBusy = true;
  syncInert();
  syncGameplay();
  const result = await request;
  adBusy = false;
  syncInert();
  syncGameplay();
  return result;
}
function syncInert() {
  for (const id of ['landing', 'game-screen', 'modal']) $(id).inert = hostPaused || adBusy;
}
function toggleNotes() {
  if (state.complete) return;
  noteMode = !noteMode;
  say(noteMode ? 'Choose a candidate number.' : 'Notes are off.');
  save();
  render();
}
function openModal(type, title, content) {
  modalType = type;
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = content;
  if (!$('modal').open) $('modal').showModal();
  syncGameplay();
  $('modal').scrollTop = 0;
}
function newMenu() {
  updateTime();
  const buttons = Object.keys(levels).map((level, i) => {
    const rating = Array.from({length: 4}, (_, step) =>
      '<img src="assets/difficulty-' + (step <= i ? 'filled' : 'empty') + '.webp" alt="">').join('');
    return '<button class="stone" data-level="' + level + '">' +
      '<span class="difficulty-icon"><img src="assets/' + difficultyIcons[i] + '.webp" alt=""></span>' +
      '<span class="difficulty-copy">' + level + '<small>' + difficultyText[i] + '</small></span>' +
      '<span class="difficulty-rating" aria-hidden="true">' + rating + '</span></button>';
  }).join('');
  openModal('difficulty', 'Select Difficulty', '<div class="puzzle-choices">' + buttons + '</div>');
}

function savedGameName(puzzle) {
  return puzzle.date ? 'Daily Challenge · ' + puzzle.date : puzzle.level + ' · Puzzle ' + puzzle.number;
}

function showSavedGames() {
  const entries = games.map((puzzle, index) => ({puzzle, index})).sort((a, b) =>
    Number(a.puzzle.complete) - Number(b.puzzle.complete) ||
    (b.puzzle.lastOpened ?? 0) - (a.puzzle.lastOpened ?? 0) || b.index - a.index);
  const sections = [
    ['In Progress', entries.filter(({puzzle}) => !puzzle.complete)],
    ['Completed', entries.filter(({puzzle}) => puzzle.complete)]
  ];
  const groups = sections.filter(([, items]) => items.length).map(([heading, items]) => {
    const rows = items.map(({puzzle, index}) => {
      const progress = puzzle.complete ? 'Completed' : puzzle.values.filter(Boolean).length + ' / 81 filled';
      const name = savedGameName(puzzle);
      return '<li><button class="stone save-open" data-game="' + index + '">' +
        '<img src="assets/' + (puzzle.date ? 'calendar' : puzzle.complete ? 'trophy' : 'temple') + '.webp" alt="">' +
        '<span>' + name + '<small>' + progress + ' · ' + formatTime(puzzle.seconds) + '</small></span></button>' +
        '<button class="save-delete" data-delete-game="' + index + '" aria-label="Delete ' + name + '">' +
        'Delete</button></li>';
    }).join('');
    return '<section><h3>' + heading + '</h3><ul>' + rows + '</ul></section>';
  }).join('');
  openModal('saved', 'Saved Games', '<div class="saved-library">' +
    (groups || '<p>No saved games yet.</p>') + '</div>');
}

function confirmDelete(index) {
  openModal('delete-save', 'Delete Saved Game?', '<p><strong id="delete-puzzle-name"></strong></p>' +
    '<p>This removes the saved board and its progress from this browser.</p>' +
    '<div class="delete-actions"><button class="primary" data-command="cancel-delete">Keep Save</button>' +
    '<button class="quiet save-delete" data-confirm-delete="' + index + '">Delete Save</button></div>' +
    '<p id="delete-error" role="alert"></p>');
  $('delete-puzzle-name').textContent = savedGameName(games[index]);
  $('modal-body').querySelector('[data-command="cancel-delete"]').focus();
}

function deleteSave(index) {
  const previousActive = records.activeGame;
  const active = games[previousActive];
  const [removed] = games.splice(index, 1);
  records.activeGame = games.indexOf(active);
  if (!persist()) {
    games.splice(index, 0, removed);
    records.activeGame = previousActive;
    $('delete-error').textContent = 'The save could not be removed. Try again.';
    return;
  }
  showLanding(false);
  showSavedGames();
  ($('modal-body').querySelector('.save-open') || $('modal').querySelector('.close')).focus();
}

function showLanding(moveFocus = true) {
  const unfinished = games.filter(puzzle => !puzzle.complete).length;
  $('continue').disabled = !games.length;
  $('continue-detail').textContent = unfinished
    ? unfinished + (unfinished === 1 ? ' game in progress' : ' games in progress')
    : games.length ? 'View completed puzzles' : 'No saved puzzle yet';
  justSolved = null;
  $('landing').hidden = false;
  $('game-screen').hidden = true;
  syncGameplay();
  if (hostNotice) platformNotice(hostNotice);
  renderMenuHeader();
  document.body.classList.add('in-menu');
  window.scrollTo(0, 0);
  if (moveFocus) $('play').focus({preventScroll: true});
}

function coinBalance() {
  return startingCoins + stats.solved * coinsPerSolve + shop.coinAdjustment;
}
function renderMenuHeader() {
  const name = records.playerName || 'Player';
  $('player-name').textContent = name;
  $('player-profile').setAttribute('aria-label', 'Player profile: ' + name);
  const balance = coinFormat.format(coinBalance());
  $('coin-total').textContent = balance;
  $('coin-counter').setAttribute('aria-label', 'Open Coin Shop, ' + balance + ' coins');
}
$('player-profile').onclick = () => {
  openModal('profile', 'Player Profile', '<form id="profile-form" class="profile-form">' +
    '<label for="profile-name">Display name</label>' +
    '<input id="profile-name" name="display-name" maxlength="18" placeholder="Player">' +
    '<button class="primary" type="submit">Save Name</button></form>');
  const input = $('profile-name');
  input.value = records.playerName || 'Player';
  input.focus();
  input.select();
  $('profile-form').onsubmit = event => {
    event.preventDefault();
    records.playerName = input.value.trim() || 'Player';
    persist();
    renderMenuHeader();
    $('modal').close();
  };
};
function refreshShop() {
  const balance = coinBalance();
  const claimed = shop.lastClaim >= todayKey();
  $('shop-balance').textContent = coinFormat.format(balance) + ' coins';
  $('shop-reserve').textContent = shop.reserveHints + (shop.reserveHints === 1 ? ' reserve hint' : ' reserve hints');
  $('shop-claim').disabled = claimed;
  $('shop-claim').textContent = claimed ? 'Claimed today' : 'Claim ' + dailyCoins + ' coins';
  for (const [key, offer] of Object.entries(hintOffers)) {
    $('shop-' + key).disabled = balance < offer.cost;
  }
  refreshCoinAd();
}
function refreshCoinAd() {
  if (!mayanPlatform.adsEnabled) return;
  const {ready, left, waitMs} = coinAdState(shop, new Date());
  $('shop-watch').disabled = !ready;
  $('shop-watch').textContent = ready ? 'Watch ad · +' + coinAdCoins + ' coins'
    : left ? 'Next ad in ' + countdown(waitMs) : 'Come back tomorrow';
  $('shop-watch-left').textContent = left ? left + ' left today' : 'No more coin ads today';
}

$('coin-counter').onclick = () => {
  const offers = Object.entries(hintOffers).map(([key, {quantity, cost}]) => {
    const label = quantity === 1 ? '1 reserve hint' : quantity + ' reserve hints';
    return '<li><img src="assets/hint.webp" alt=""><strong>' + label + '</strong>' +
      '<button class="primary" id="shop-' + key + '" aria-label="Buy ' + label + ' for ' + cost +
      ' coins">' + cost + ' coins</button></li>';
  }).join('');
  openModal('shop', 'Coin Shop', '<div class="shop-summary"><img src="assets/coin.webp" alt="">' +
    '<div><strong id="shop-balance"></strong><small id="shop-reserve"></small></div></div>' +
    '<h3>Daily Coins</h3><button class="primary" id="shop-claim"></button>' +
    (mayanPlatform.adsEnabled ? '<button class="primary" id="shop-watch"></button><p id="shop-watch-left"></p>' : '') +
    '<p>Earn ' + coinsPerSolve + ' more coins for each puzzle you solve.</p>' +
    '<h3>Hint Shop</h3><p>Reserve hints are used after a puzzle’s free hints run out.</p>' +
    '<ul class="shop-offers">' + offers + '</ul><p class="shop-feedback" id="shop-feedback" role="status"></p>');

  function finishShopAction(message) {
    persist();
    renderMenuHeader();
    refreshShop();
    $('shop-feedback').textContent = message;
  }
  $('shop-claim').onclick = () => {
    const date = todayKey();
    if (shop.lastClaim >= date) return;
    shop.lastClaim = date;
    shop.coinAdjustment += dailyCoins;
    finishShopAction(dailyCoins + ' coins added.');
  };
  for (const [key, {quantity, cost}] of Object.entries(hintOffers)) {
    $('shop-' + key).onclick = () => {
      if (coinBalance() < cost) return;
      shop.coinAdjustment -= cost;
      shop.reserveHints += quantity;
      finishShopAction(quantity === 1 ? '1 reserve hint added.' : quantity + ' reserve hints added.');
    };
  }
  refreshShop();
  if (!mayanPlatform.adsEnabled) return;
  const watch = $('shop-watch');
  watch.onclick = async () => {
    if (adBusy || !coinAdState(shop, new Date()).ready) return;
    const result = await duringAd(mayanPlatform.adRewarded('coins'));
    if (!result.rewarded) {
      $('shop-feedback').textContent = result.shown ? 'The ad was closed early, so no coins.' : 'No ad right now. Try again in a moment.';
      return;
    }
    const coins = claimCoinAd(shop, new Date());
    shop.coinAdjustment += coins;
    finishShopAction(coins + ' coins added.');
  };
  // The countdown ends with the popup.
  const timer = setInterval(() => {
    if (!$('modal').open || $('shop-watch') !== watch) clearInterval(timer);
    else if (watch.disabled) refreshCoinAd();
  }, 500);
};

$('relics').onclick = () => {
  const relics = [
    ['mask', 'Jade Mask', 'Solve your first puzzle', stats.solved > 0],
    ['sun', 'Sun Medallion', 'Solve a daily challenge', stats.daily > 0],
    ['trophy', 'Temple Trophy', 'Solve an Expert puzzle', stats.expert > 0]
  ];
  const entries = relics.map(([icon, name, goal, unlocked]) =>
    '<li><img src="assets/' + icon + '.webp" alt="">' +
    '<div><strong>' + name + '</strong><small>' + goal + '</small></div>' +
    '<span>' + (unlocked ? 'Unlocked' : 'Locked') + '</span></li>').join('');
  openModal('relics', 'Relics', '<ul class="relic-list">' + entries + '</ul>');
};
$('stats').onclick = () => {
  const best = stats.best === null ? '—' : formatTime(stats.best);
  openModal('stats', 'Stats', '<dl class="stats-list">' +
    '<div><dt>Puzzles solved</dt><dd>' + stats.solved + '</dd></div>' +
    '<div><dt>Daily challenges solved</dt><dd>' + stats.daily + '</dd></div>' +
    '<div><dt>Expert puzzles solved</dt><dd>' + stats.expert + '</dd></div>' +
    '<div><dt>Fastest solve</dt><dd>' + best + '</dd></div></dl>');
};
$('settings').onclick = () => {
  openModal('settings', 'Settings', '<div class="settings-list">' +
    '<label>Highlight related squares and matching numbers<input type="checkbox" id="show-peers"></label>' +
    '<label>Show duplicate-number warnings<input type="checkbox" id="show-conflicts"></label></div>');
  for (const name of ['peers', 'conflicts']) {
    const input = $('show-' + name);
    input.checked = settings[name];
    input.onchange = () => {
      settings[name] = input.checked;
      persist();
      render();
    };
  }
};

$('play').onclick = newMenu;
$('continue').onclick = showSavedGames;
$('main-menu').onclick = () => {
  updateTime();
  save();
  showLanding();
};

function showGame() {
  $('landing').hidden = true;
  $('game-screen').hidden = false;
  document.body.classList.remove('in-menu');
  tick = performance.now();
}
function switchTo(next) {
  const fromMenu = $('game-screen').hidden;
  showGame();
  state = next;
  sittingStart = state.seconds;
  justSolved = null;
  if (!games.includes(state)) {
    state.number = records.nextGameNumber++;
    games.push(state);
  }
  records.activeGame = games.indexOf(state);
  state.lastOpened = Date.now();
  selected = state.selected ?? -1;
  noteMode = state.noteMode ?? false;
  paused = false;
  $('modal').close();
  say(state.complete ? 'Puzzle complete!' : selected >= 0 ? 'Choose a number.' : intro);
  save();
  render();
  syncGameplay();
  if (fromMenu) {
    window.scrollTo(0, 0);
    $('puzzle-controls').focus({preventScroll: true});
  }
}
// From a solved puzzle to the next one: a natural pause, so DareHop may play a break ad. The game always goes on.
async function startPuzzle(level) {
  if (adBusy) return;
  if (justSolved === state && breakAfter(state.seconds - sittingStart)) await duringAd(mayanPlatform.adBreak('puzzle_end'));
  switchTo(createState(level, null, level === 'Easy' && !games.some(puzzle => !puzzle.date)));
}
function openDaily() {
  const date = todayKey();
  if (!$('game-screen').hidden && state.date === date) return say(state.complete ? 'Today’s puzzle is complete!' : 'You’re playing today’s puzzle.');
  switchTo(games.find(puzzle => puzzle.date === date) || createState('Medium', date));
}
$('daily').onclick = openDaily;
$('menu-daily').onclick = openDaily;
$('help').onclick = () => openModal('help', 'How to Play',
  '<p>Fill every row, column, and 3 × 3 box with the numbers 1 through 9. Each number appears once in each.</p>' +
  '<p>Choose a square and tap a number. Turn on <strong>Notes</strong> to jot down candidates. Use <strong>Hint</strong> to reveal a number.</p>' +
  '<p>Use the arrow keys to move, 1–9 to enter a number, N for Notes, Delete to erase, and Ctrl or ⌘ + Z to undo.</p>');
$('new').onclick = newMenu;
$('undo').onclick = undo;
$('erase').onclick = erase;
$('hint').onclick = hint;
$('notes').onclick = toggleNotes;
$('pause').onclick = () => {
  paused = true;
  openModal('pause', 'Game paused', '<p>Take your time. Your progress is saved in this browser.</p>' +
    '<button class="primary" data-command="resume">Resume Game</button>');
};
$('modal').addEventListener('cancel', event => {
  if (adBusy) return event.preventDefault();
  if (modalType !== 'delete-save') return;
  event.preventDefault();
  $('modal-body').querySelector('[data-command="cancel-delete"]').click();
});
$('modal').addEventListener('close', () => {
  if (modalType === 'pause') paused = false;
  syncGameplay();
});
$('modal-body').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.level) startPuzzle(button.dataset.level);
  if (button.dataset.game !== undefined) switchTo(games[Number(button.dataset.game)]);
  if (button.dataset.deleteGame !== undefined) confirmDelete(Number(button.dataset.deleteGame));
  if (button.dataset.confirmDelete !== undefined) deleteSave(Number(button.dataset.confirmDelete));
  if (button.dataset.command === 'cancel-delete') {
    const index = $('modal-body').querySelector('[data-confirm-delete]').dataset.confirmDelete;
    showSavedGames();
    $('modal-body').querySelector('[data-delete-game="' + index + '"]').focus();
  }
  if (button.dataset.command === 'new') newMenu();
  if (button.dataset.command === 'resume') {
    paused = false;
    $('modal').close();
  }
});
document.addEventListener('keydown', event => {
  if (hostPaused || adBusy || $('modal').open || event.altKey) return;
  if ($('game-screen').hidden) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) && key === 'z') {
    event.preventDefault();
    undo();
    return;
  }
  if (event.metaKey || event.ctrlKey) return;
  if (/^[1-9]$/.test(key)) enter(Number(key));
  if (key === 'n') toggleNotes();
  if (key === 'delete' || key === 'backspace') {
    event.preventDefault();
    erase();
  }
  if (key.startsWith('arrow')) {
    event.preventDefault();
    const i = Math.max(selected, 0);
    const next = {
      arrowup: i - (row(i) > 0 ? 9 : 0),
      arrowdown: i + (row(i) < 8 ? 9 : 0),
      arrowleft: i - (column(i) > 0 ? 1 : 0),
      arrowright: i + (column(i) < 8 ? 1 : 0)
    };
    select(selected < 0 ? 0 : next[key], true);
  }
});
// Play time for DareHop: only while a puzzle the player has started is on screen, with no menu, pause, popup or ad.
// A new puzzle starts it on the player's first tap; a saved one they come back to starts it at once.
function syncGameplay() {
  if (!appReady) return;
  mayanPlatform.gameplay(!$('game-screen').hidden && !hostPaused && !adBusy && !paused &&
    !$('modal').open && !document.hidden && state.started && !state.complete);
}
function updateTime() {
  const now = performance.now();
  if (!$('game-screen').hidden && !hostPaused && !adBusy && state.started && !state.complete && !paused && !$('modal').open && !document.hidden) {
    state.seconds += Math.min((now - tick) / 1000, 1);
    clock();
    save();
  }
  tick = now;
}
setInterval(updateTime, 500);
document.addEventListener('visibilitychange', () => {
  tick = performance.now();
  syncGameplay();
});
if (state.complete) say('Puzzle complete!');
appReady = true;
render();
showLanding(false);
