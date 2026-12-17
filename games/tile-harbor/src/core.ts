/*
 * File: games/tile-harbor/src/core.ts (DareHop first-party game "Tile Harbor").
 *
 * Shared helpers loaded first: the TH namespace, seeded random numbers, the DareHop SDK
 * wrapper (every call degrades to a no-op when the game runs outside the portal), the saved
 * profile (DareHop storage, localStorage outside DareHop), login, pausing, sound
 * effects and the background music, all made with Web Audio so the game ships no audio files.
 */
import { TH } from "./state.ts";
import { stricterLimit } from "./offers.ts";

// ---------- Small helpers ----------
TH.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
TH.fmt = function (n) { return Math.floor(n).toLocaleString("en-US"); };
TH.todayKey = function (d) {
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
TH.dayDiff = function (a, b) {
  // Whole days between two YYYY-MM-DD keys (b - a), in local time.
  var pa = a.split("-"), pb = b.split("-");
  var da = new Date(+pa[0], +pa[1] - 1, +pa[2]), db = new Date(+pb[0], +pb[1] - 1, +pb[2]);
  return Math.round((db.getTime() - da.getTime()) / 86400000);
};
export function hash(str: string) {
  var h = 2166136261;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
/** Seeded random generator (mulberry32): returns a function giving floats in [0, 1). */
export function rng(seed: number) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- DareHop SDK wrapper ----------
let roundId: string | undefined;
let roundQueue = Promise.resolve();
let gameplayActive = false;
let muteKnown = false;
function queueRound(action: () => Promise<void>) {
  roundQueue = roundQueue.then(action).catch((error: { code?: string }) => {
    console.warn("Tile Harbor: DareHop round unavailable", error?.code);
  });
  return roundQueue;
}

const sdk = TH.sdk = {
  ready: false,
  /** The player this page started with. */
  signedIn: false,
  playerChanged: false,
  capabilities: [] as string[],
  reportLoading(progress: number) {
    window.DareHop?.game?.loading(progress);
  },
  async init() {
    if (!window.DareHop) return;
    sdk.reportLoading(0.5);
    try {
      const info = await DareHop.init();
      sdk.ready = true;
      sdk.signedIn = info.player?.status === "signed_in";
      sdk.capabilities = info.capabilities ?? [];
      if (!muteKnown) TH.setPortalMute(Boolean(info.settings?.muted));
      sdk.reportLoading(1);
    } catch (error) {
      console.warn("Tile Harbor: DareHop SDK initialization failed", (error as { code?: string })?.code);
    }
  },
  start() {
    if (!sdk.ready || !DareHop.game) return;
    return queueRound(async () => {
      try {
        roundId = (await DareHop.game.start()).sessionId;
      } catch (error) {
        const details = error as { code?: string; details?: { sessionId?: string } };
        if (details.code !== "session_already_open" || !details.details?.sessionId) throw error;
        await DareHop.game.end(details.details.sessionId);
        roundId = (await DareHop.game.start()).sessionId;
      }
    });
  },
  end(score: number) {
    if (!sdk.ready || !DareHop.game) return;
    return queueRound(async () => {
      if (!roundId) return;
      const id = roundId;
      roundId = undefined;
      await DareHop.game.end(id, { score: Math.floor(score) });
    });
  },
  gameplay(active: boolean) {
    if (!sdk.ready || !DareHop.game || gameplayActive === active) return;
    gameplayActive = active;
    if (active) DareHop.game.gameplayStart();
    else DareHop.game.gameplayStop();
  },
  /** A guest on a DareHop that can log players in from the game (SDK 1.3). */
  get canLogin(): boolean {
    return sdk.ready && !sdk.signedIn && !sdk.playerChanged && typeof DareHop.player?.login === "function";
  },
  /** DareHop shows ads here. False on older hosts and without the SDK: "Watch ad" buttons stay hidden. */
  get adsEnabled(): boolean {
    const ads = sdk.ready ? DareHop.ads : undefined;
    return ads?.enabled === true && typeof ads.rewarded === "function";
  },
  /** DareHop plays and paces the ad and pauses and mutes the game meanwhile. Never throws. */
  async ad(kind: "break" | "rewarded", placement: string): Promise<{ rewarded: boolean; shown: boolean; status: string }> {
    if (!sdk.adsEnabled) return { rewarded: false, shown: false, status: "disabled" };
    try {
      const result: { rewarded?: boolean; shown: boolean; status: string } = await DareHop.ads[kind](placement);
      return { rewarded: result?.rewarded === true, shown: result?.shown === true, status: result?.status ?? "error" };
    } catch {
      return { rewarded: false, shown: false, status: "error" };
    }
  },
  event(name: string, data: object) {
    if (sdk.ready) void DareHop.analytics?.event(name, data).catch(() => {});
  },
  on(name: string, callback: (data?: any) => void) {
    window.DareHop?.on(name, callback);
  },
};

// ---------- Profile (everything the game remembers) ----------
var KEY = "tile-harbor.profile.v1";
function fresh() {
  return {
    t: 0,
    coins: 0,
    from: undefined as number | undefined, // `t` of the old browser copy this save started from
    settings: { music: true, sound: true, vibration: true },
    best: { classic: 0, adventure: 0, rush: 0, daily: 0, mini: 0, zen: 0 },
    ranking: { classic: [], adventure: [], rush: [], daily: [], mini: [], zen: [] },
    stats: { games: 0, lines: 0, pieces: 0, bestCombo: 0, clears: 0, seconds: 0 },
    adventure: { stars: {}, bonusReplace: 0 },
    daily: { lastDone: "", streak: 0, bestStreak: 0, day: "", dayBest: 0 },
    rewards: { lastClaim: "", day: 0 },
    coinAd: { at: 0, day: -1, count: 0 },
    themes: { owned: ["sunny"], current: "sunny" },
    tutorial: false,
  };
}
function merge(base, over) {
  if (!over || typeof over !== "object") return base;
  Object.keys(over).forEach(function (k) {
    if (base[k] && typeof base[k] === "object" && !Array.isArray(base[k]) && over[k] && typeof over[k] === "object" && !Array.isArray(over[k])) merge(base[k], over[k]);
    else if (over[k] !== undefined) base[k] = over[k];
  });
  return base;
}
/** The copy in this browser: the save outside DareHop, and every guest's game before 1.3. */
function readLocal() {
  try { return merge(fresh(), JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return fresh(); }
}
function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch {}
}
/**
 * Coins: `profile.coins` are Coins the game keeps itself (guests, outside DareHop, no Coins grant), never a copy of the
 * DareHop balance. With a DareHop balance they move there once, in the save that sets them to 0.
 */
var profile = readLocal();
TH.profile = profile;

const PROFILE_SLOT = "profile";
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
let saveTimer: ReturnType<typeof setTimeout>;
/** Undefined until the DareHop save was read: then nothing is saved there, only in this browser. */
let revision: number | undefined;
let walletBalance: number | undefined;
let pendingCoins = 0;
let needsSave = false;
let saving: Promise<boolean> | undefined;
let refreshingCoins = false;
/** `profile.coins` in the DareHop save this page read or wrote last. */
let storedCoins = 0;
/** Coins of the old browser copy this page took over, until a save has them. */
let oldCoins = 0;
/** Saves without an answer. They may have arrived, so each save carries an id. */
let unanswered: { sid: string; delta: number; coins: number }[] = [];
/** No more saves: the login window is open, or this page's account is gone. */
let locked = false;
let loginOpen = false;

function coinBalance() {
  return walletBalance === undefined ? profile.coins : Math.max(0, walletBalance + pendingCoins);
}
TH.coinBalance = coinBalance;

TH.changeCoins = function (delta: number) {
  if (walletBalance === undefined) profile.coins += delta;
  else pendingCoins += delta;
  TH.refreshCoinDisplays?.();
};

async function readWallet() {
  if (!sdk.signedIn || !DareHop.economy || revision === undefined || locked || refreshingCoins || saving || pendingCoins) return;
  refreshingCoins = true;
  const readRevision = revision;
  try {
    const { coins } = await DareHop.economy.getCoins();
    if (revision === readRevision && !saving && !pendingCoins) {
      walletBalance = coins;
      pendingCoins = profile.coins;
      profile.coins = 0;
      TH.refreshCoinDisplays?.();
    }
  } catch (error) {
    if (walletBalance === undefined) console.warn("Tile Harbor: DareHop Coins unavailable", (error as { code?: string })?.code);
  } finally {
    refreshingCoins = false;
  }
}
TH.refreshWallet = async function () {
  await readWallet();
  if (pendingCoins && !saving) TH.save();
};

TH.coinPackages = async function () {
  if (!sdk.ready) return { message: "Open Tile Harbor on DareHop to buy Coins." };
  if (!sdk.signedIn) return { message: sdk.canLogin ? "Log in to DareHop to buy Coins." : "Sign in on DareHop to buy Coins." };
  if (!DareHop.economy || !sdk.capabilities.includes("economy.exchange")) {
    return { message: "Coin purchases are unavailable for this game." };
  }
  try {
    return await DareHop.economy.getPackages();
  } catch {
    return { message: "DareHop could not load the Coin packages." };
  }
};

TH.buyCoinPackage = async function (id: string) {
  if (!sdk.ready || !sdk.signedIn || !sdk.capabilities.includes("economy.exchange")) return;
  const result = await DareHop.economy.buyPackage(id);
  if (typeof result.coinsTotal === "number" && !saving && walletBalance !== undefined) {
    walletBalance = result.coinsTotal;
    TH.refreshCoinDisplays?.();
  }
  // Re-read after the purchase so the final balance also includes any overlapping save.
  await TH.refreshWallet();
};

/** A save is stored on DareHop: what it carried is settled. */
function settle(save: { delta: number; coins: number }) {
  unanswered = [];
  pendingCoins -= save.delta;
  storedCoins = save.coins;
  oldCoins = 0;
  dropLocal(profile);
}
/** Removes the old browser copy once it is in a DareHop save. */
function dropLocal(stored: { t: number; from?: number }) {
  const { t } = readLocal();
  if (!t || (t !== stored.from && t !== stored.t)) return;
  try { localStorage.removeItem(KEY); } catch {}
}

/** Another tab or device saved first: this page's game goes on, without losing what the other one reached. */
function mergeOther(value: object) {
  const other = merge(fresh(), value);
  for (const mode of Object.keys(other.best)) profile.best[mode] = Math.max(profile.best[mode] || 0, other.best[mode] || 0);
  for (const id of Object.keys(other.adventure.stars)) {
    profile.adventure.stars[id] = Math.max(profile.adventure.stars[id] || 0, other.adventure.stars[id] || 0);
  }
  profile.themes.owned = [...new Set([...profile.themes.owned, ...other.themes.owned])];
  profile.coinAd = stricterLimit(profile.coinAd, other.coinAd);
  if (other.rewards.lastClaim > profile.rewards.lastClaim) profile.rewards = other.rewards;
  if (other.daily.lastDone > profile.daily.lastDone) profile.daily = other.daily;
}

/** After a conflict: was it an own save whose answer got lost, or did another tab or device save? False: not known yet. */
async function readStored() {
  let stored: { value: any; revision: number };
  try { stored = await DareHop.storage.get(PROFILE_SLOT); } catch { return false; }
  revision = stored.revision;
  const own = unanswered.find(save => save.sid === stored.value?.sid);
  if (own) {
    settle(own);
    await balanceAfterConflict(own.delta);
    return true;
  }
  unanswered = [];
  if (!stored.value) return true;
  // Coins the other one already moved or spent are not added again; Coins it put in its save are kept.
  const coins = Number(stored.value.coins) || 0;
  let change = coins - storedCoins;
  if (oldCoins && stored.value.from === profile.from) { change -= oldCoins; oldCoins = 0; }
  storedCoins = coins;
  if (walletBalance === undefined) profile.coins = Math.max(0, profile.coins + change);
  else pendingCoins += change;
  mergeOther(stored.value);
  await balanceAfterConflict(0);
  return true;
}
async function balanceAfterConflict(ownChange: number) {
  if (walletBalance === undefined) return;
  try { walletBalance = (await DareHop.economy.getCoins()).coins; } catch { walletBalance += ownChange; }
}

async function writeProfile() {
  let conflicts = 0;
  while (needsSave) {
    needsSave = false;
    const save = { sid: Math.random().toString(36).slice(2), delta: pendingCoins, coins: profile.coins };
    const value = { ...structuredClone(profile), sid: save.sid };
    try {
      const result = await DareHop.storage.set(PROFILE_SLOT, value, { expectedRevision: revision, ...(save.delta ? { coinsDelta: save.delta } : {}) });
      revision = result.revision;
      settle(save);
      if (result.coins !== undefined && walletBalance !== undefined) walletBalance = result.coins;
      TH.refreshCoinDisplays?.();
    } catch (error) {
      needsSave = true;
      if ((error as { code?: string })?.code !== "save_conflict") unanswered.push(save);
      else if (conflicts++ < 4 && await readStored()) continue;
      // The revision stays, so the next try cannot add a Coin change that did arrive a second time.
      TH.toast("DareHop save could not sync", 1800);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flushProfile, 5000);
      return false;
    }
  }
  return true;
}
/** Writes what waits. True when everything is stored on DareHop. */
function flushProfile(): Promise<boolean> {
  if (saving) return saving;
  if (revision === undefined || locked) return Promise.resolve(false);
  clearTimeout(saveTimer);
  return saving = writeProfile().finally(() => { saving = undefined; });
}

TH.save = function () {
  profile.t = Date.now();
  if (revision === undefined) { saveLocal(); return; }
  needsSave = true;
  if (locked) return;
  clearTimeout(saveTimer);
  if (pendingCoins) void flushProfile();
  else saveTimer = setTimeout(flushProfile, 200);
};
/** The page is closing or hidden: what waits goes out now. Nothing waits for a player who did not play. */
TH.saveNow = function () { if (needsSave) void flushProfile(); };

/**
 * Reads the save from DareHop: the account's for signed-in players, for guests one that DareHop keeps in this browser
 * and moves to the account at a login. An existing save is used as it is. Without one, the old browser copy is taken over.
 */
TH.syncProfile = async function () {
  if (!sdk.ready || !DareHop.storage) return;
  let saved: { value: any; revision: number } | undefined;
  for (let tries = 1; !saved; tries++) {
    try {
      saved = await DareHop.storage.get(PROFILE_SLOT);
    } catch (error) {
      console.warn("Tile Harbor: DareHop save unavailable", (error as { code?: string })?.code);
      if (tries === 3) { TH.toast("Your DareHop save could not be loaded<small>Reload the game to try again</small>", 4000); return; }
      await wait(tries * 400);
    }
  }
  const old = { ...profile };
  let takenOver = false;
  revision = saved.revision;
  storedCoins = Number(saved.value?.coins) || 0;
  oldCoins = 0;
  if (saved.value) {
    for (const key of Object.keys(profile)) delete profile[key];
    Object.assign(profile, merge(fresh(), saved.value));
    profile.coinAd = stricterLimit(profile.coinAd, old.coinAd);
    dropLocal(profile);
  } else if (old.t) {
    takenOver = true;
    profile.from = old.t;
    oldCoins = profile.coins;
  }
  await readWallet();
  if (takenOver || pendingCoins) TH.save();
};

export type LoginResult = "done" | "cancelled" | "not_saved" | "error";
/**
 * Saves first, then opens DareHop's login window. From then on this page saves nothing: after a login DareHop moves
 * the guest save to the account (when that has none) and starts the game again. Closed or failed: the game goes on.
 */
TH.login = async function (): Promise<LoginResult> {
  if (!sdk.canLogin || loginOpen) return "cancelled";
  loginOpen = true;
  TH.hold("login", true);
  let result: LoginResult = "not_saved";
  if (await Promise.race([flushProfile(), wait(3000).then(() => false)])) {
    locked = true;
    try {
      await DareHop.player.login();
      return "done";
    } catch (error) {
      result = (error as { code?: string })?.code === "cancelled" ? "cancelled" : "error";
    }
    locked = false;
    TH.saveNow();
  }
  loginOpen = false;
  TH.hold("login", false);
  return result;
};

/** Signed in or out elsewhere on DareHop. Until the game is reloaded, saves belong to the player it started with. */
TH.onPlayerChange = function (player: { status: string; reloadRecommended?: boolean }) {
  if (loginOpen) return;
  if ((player.status === "signed_in") === sdk.signedIn && !player.reloadRecommended) return;
  sdk.playerChanged = true;
  if (sdk.signedIn) locked = true; // a guest's save is still there
  TH.toast("Your DareHop login changed<small>Reload the game to go on with it</small>", 4000);
};

// ---------- Pausing ----------
/** While anything holds the stage, no button, key or drag on it does anything. */
const holds = new Set<string>();
TH.hold = function (why: string, on: boolean) {
  if (on) holds.add(why); else holds.delete(why);
  document.getElementById("stage")!.inert = holds.size > 0;
};

// The game's clock stands still while DareHop pauses the game, so nothing jumps afterwards.
let stoppedAt: number | undefined, stoppedFor = 0;
TH.clock = function (): number { return (stoppedAt ?? performance.now()) - stoppedFor; };
/** setTimeout on the game's clock. */
TH.later = function (fn: () => void, ms: number) {
  const end = TH.clock() + ms;
  const check = () => {
    const left = end - TH.clock();
    if (left <= 0 && !TH.paused) fn(); else setTimeout(check, Math.max(20, left));
  };
  setTimeout(check, ms);
};

TH.paused = false;
TH.setPaused = function (on: boolean) {
  if (TH.paused === on) return;
  TH.paused = on;
  if (on) stoppedAt = performance.now();
  else { stoppedFor += performance.now() - stoppedAt!; stoppedAt = undefined; }
  document.getElementById("veil")!.classList.toggle("on", on);
  TH.hold("pause", on);
  TH.updateAudio();
  if (on) {
    if (TH.game?.drag) TH.game.drag = null; // the finger may be lifted outside the game
    sdk.gameplay(false);
  } else void TH.refreshWallet();
};
/** Listens to DareHop. Before init(), so nothing that comes while the game loads is missed. */
TH.listen = function () {
  sdk.on("player", TH.onPlayerChange);
  sdk.on("pause", () => TH.setPaused(true));
  sdk.on("resume", () => TH.setPaused(false));
  sdk.on("settings", (settings: { muted: boolean }) => { muteKnown = true; TH.setPortalMute(settings.muted); });
};

// ---------- Audio ----------
var actx = null, master = null, sfxBus = null, musicBus = null, portalMuted = false, silent = false;
TH.audioUnlock = function () {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; return; }
    master = actx.createGain(); master.connect(actx.destination);
    sfxBus = actx.createGain(); sfxBus.gain.value = profile.settings.sound ? 0.9 : 0; sfxBus.connect(master);
    musicBus = actx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    TH.applyAudio();
  }
  TH.updateAudio();
};
TH.applyAudio = function () {
  if (!actx) return;
  var t = actx.currentTime;
  master.gain.value = portalMuted ? 0 : 1; // at once
  sfxBus.gain.setTargetAtTime(profile.settings.sound ? 0.9 : 0, t, 0.02);
  musicBus.gain.setTargetAtTime(profile.settings.music ? 0.32 : 0, t, 0.3);
  if (profile.settings.music) music.start(); else music.stop();
};
TH.setPortalMute = function (m) { portalMuted = !!m; TH.applyAudio(); };
/**
 * Sound runs unless DareHop pauses the game or the tab is hidden. Always suspend() or resume() without a look at
 * actx.state: it lags behind, and the browser runs the calls in order, so the last one wins.
 */
TH.updateAudio = function () {
  silent = TH.paused || Boolean(document.hidden);
  if (!actx) return;
  if (silent) actx.suspend(); else actx.resume();
};
/** For tests and the console. */
TH.audioState = function () { return { context: actx?.state, level: master?.gain.value, muted: portalMuted, silent }; };

function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, bus?: GainNode, to?: number) {
  if (!actx || silent) return; // the audio clock stands still: it would all play at once later
  var o = actx.createOscillator(), g = actx.createGain();
  o.type = type || "sine";
  o.frequency.setValueAtTime(freq, start);
  if (to) o.frequency.exponentialRampToValueAtTime(to, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol || 0.2, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(bus || sfxBus);
  o.start(start); o.stop(start + dur + 0.03);
}
function noise(start, dur, vol, freq) {
  if (!actx || silent) return;
  var len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
  for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  var src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  src.buffer = buf; f.type = "lowpass"; f.frequency.value = freq || 900; g.gain.value = vol || 0.3;
  src.connect(f); f.connect(g); g.connect(sfxBus); src.start(start);
}
var NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
TH.sfx = {
  click: function () { if (actx) tone(900, actx.currentTime, 0.06, "triangle", 0.12); },
  pick: function () { if (actx) tone(520, actx.currentTime, 0.08, "triangle", 0.12, null, 700); },
  place: function () { if (!actx) return; var t = actx.currentTime; noise(t, 0.09, 0.35, 700); tone(150, t, 0.12, "sine", 0.3, null, 90); },
  back: function () { if (actx) tone(400, actx.currentTime, 0.1, "sine", 0.1, null, 260); },
  clear: function (lines, combo) {
    if (!actx) return;
    var t = actx.currentTime, base = Math.min(combo || 0, 4);
    for (var i = 0; i < 2 + Math.min(lines, 4); i++) tone(NOTES[Math.min(i + base, NOTES.length - 1)], t + i * 0.06, 0.22, "triangle", 0.16);
    noise(t, 0.25, 0.12, 3000);
  },
  combo: function (c) { if (!actx) return; var t = actx.currentTime; tone(660 + c * 60, t, 0.14, "square", 0.06); tone(990 + c * 90, t + 0.08, 0.2, "square", 0.06); },
  milestone: function () { if (!actx) return; var t = actx.currentTime; [0, 2, 4, 5].forEach(function (n, i) { tone(NOTES[n], t + i * 0.09, 0.3, "triangle", 0.16); }); },
  coin: function () { if (!actx) return; var t = actx.currentTime; tone(1318, t, 0.08, "square", 0.07); tone(1760, t + 0.07, 0.18, "square", 0.07); },
  tick: function () { if (actx) tone(1400, actx.currentTime, 0.04, "square", 0.05); },
  over: function () { if (!actx) return; var t = actx.currentTime; [4, 3, 1, 0].forEach(function (n, i) { tone(NOTES[n] / 2, t + i * 0.16, 0.35, "triangle", 0.18); }); },
  win: function () { if (!actx) return; var t = actx.currentTime; [0, 2, 4, 7, 5, 7].forEach(function (n, i) { tone(NOTES[n], t + i * 0.1, 0.32, "triangle", 0.17); }); },
  bad: function () { if (actx) tone(180, actx.currentTime, 0.16, "sawtooth", 0.06, null, 120); },
};
TH.vibrate = function (ms) {
  var ua = navigator.userActivation;
  if (ua && !ua.hasBeenActive) return;
  if (profile.settings.vibration && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } };

// A gentle looping island tune: plucked pentatonic melody over a soft bass, scheduled ahead.
var music = (function () {
  var timer = null, step = 0, next = 0, BPM = 96, SPB = 60 / BPM / 2;
  var chords = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]];
  var mel = [0, 2, 4, 2, 5, 4, 2, -1, 4, 5, 7, 5, 4, 2, 0, -1, 2, 4, 5, 4, 2, 0, 2, -1, 4, 2, 0, 2, 1, 0, -1, -1];
  var scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  function sched() {
    if (silent) return;
    while (next < actx.currentTime + 0.25) {
      var bar = Math.floor(step / 8) % 4, ch = chords[bar];
      if (step % 8 === 0) tone(ch[0] / 2, next, SPB * 7, "sine", 0.22, musicBus);
      if (step % 2 === 0) tone(ch[(step / 2) % 3], next, SPB * 1.6, "triangle", 0.07, musicBus);
      var m = mel[step % mel.length];
      if (m >= 0) tone(scale[m], next, SPB * 1.4, "sine", 0.09, musicBus);
      step++; next += SPB;
    }
  }
  return {
    start: function () { if (timer || !actx) return; next = actx.currentTime + 0.1; timer = setInterval(sched, 80); },
    stop: function () { clearInterval(timer); timer = null; },
  };
})();
