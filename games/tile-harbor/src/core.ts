/*
 * File: games/tile-harbor/src/core.ts (DareHop first-party game "Tile Harbor").
 *
 * Shared helpers loaded first: the TH namespace, seeded random numbers, the DareHop SDK
 * wrapper (every call degrades to a no-op when the game runs outside the portal), the saved
 * profile (localStorage, mirrored to the DareHop cloud save for signed-in players), sound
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
function queueRound(action: () => Promise<void>) {
  roundQueue = roundQueue.then(action).catch((error: { code?: string }) => {
    console.warn("Tile Harbor: DareHop round unavailable", error?.code);
  });
  return roundQueue;
}

const sdk = TH.sdk = {
  ready: false,
  signedIn: false,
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
      TH.setPortalMute(Boolean(info.settings?.muted));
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
var profile = fresh();
try { profile = merge(fresh(), JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) {}
TH.profile = profile;

const PROFILE_SLOT = "profile";
let saveTimer: ReturnType<typeof setTimeout>;
let revision: number | undefined;
let walletBalance: number | undefined;
let pendingCoins = 0;
let needsSave = false;
let saving = false;
let refreshingCoins = false;

function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch {}
}

function coinBalance() {
  return walletBalance === undefined ? profile.coins : Math.max(0, walletBalance + pendingCoins);
}
TH.coinBalance = coinBalance;

TH.changeCoins = function (delta: number) {
  if (walletBalance === undefined) profile.coins += delta;
  else pendingCoins += delta;
  TH.refreshCoinDisplays?.();
};

TH.refreshWallet = async function () {
  if (!sdk.signedIn || !DareHop.economy || refreshingCoins || saving || pendingCoins) return;
  refreshingCoins = true;
  const readRevision = revision;
  try {
    const { coins } = await DareHop.economy.getCoins();
    if (sdk.signedIn && revision === readRevision && !saving && !pendingCoins) {
      walletBalance = coins;
      TH.refreshCoinDisplays?.();
    }
  } catch (error) {
    if (walletBalance === undefined) console.warn("Tile Harbor: DareHop Coins unavailable", (error as { code?: string })?.code);
  } finally {
    refreshingCoins = false;
  }
};

TH.coinPackages = async function () {
  if (!sdk.ready) return { message: "Open Tile Harbor on DareHop to buy Coins." };
  if (!sdk.signedIn) return { message: "Sign in on DareHop to buy Coins." };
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
  if (typeof result.coinsTotal === "number" && !saving) {
    walletBalance = result.coinsTotal;
    TH.refreshCoinDisplays?.();
  }
  // Re-read after the purchase so the final balance also includes any overlapping save.
  await TH.refreshWallet();
};

async function flushProfile() {
  if (saving || !sdk.signedIn || revision === undefined || !needsSave) return;
  saving = true;
  try {
    while (needsSave && sdk.signedIn) {
      needsSave = false;
      const delta = pendingCoins;
      const options = { expectedRevision: revision, ...(delta ? { coinsDelta: delta } : {}) };
      const result = await DareHop.storage.set(PROFILE_SLOT, structuredClone(profile), options);
      revision = result.revision;
      pendingCoins -= delta;
      if (result.coins !== undefined) walletBalance = result.coins;
      TH.refreshCoinDisplays?.();
    }
  } catch {
    needsSave = true;
    // Keep the revision on a failed response so a retry cannot replay a committed coin delta.
    TH.toast("DareHop save could not sync", 1800);
  } finally {
    saving = false;
  }
}

TH.save = function () {
  profile.t = Date.now();
  saveLocal();
  needsSave = true;
  clearTimeout(saveTimer);
  if (pendingCoins) void flushProfile();
  else saveTimer = setTimeout(flushProfile, 800);
};

TH.syncProfile = async function () {
  if (!sdk.signedIn) return;
  await TH.refreshWallet();
  if (!DareHop.storage) return;
  try {
    const saved = await DareHop.storage.get(PROFILE_SLOT);
    revision = saved.revision;
    const cloud = merge(fresh(), saved.value);
    const local = profile;
    const newest = cloud.t > local.t ? cloud : local;
    const best = { ...newest.best };
    for (const mode of Object.keys(fresh().best)) {
      best[mode] = Math.max(local.best[mode] || 0, cloud.best[mode] || 0);
    }
    const changed = Object.keys(best).some(mode => best[mode] !== cloud.best[mode]);
    const pushLocal = local.t > cloud.t;
    const coinAd = stricterLimit(local.coinAd, cloud.coinAd);
    Object.assign(profile, newest, { best, coinAd, coins: walletBalance === undefined ? newest.coins : local.coins });
    saveLocal();
    if (changed || pushLocal) TH.save();
  } catch {
    // A missing or unavailable cloud save leaves the browser copy usable.
  }
};

TH.onPlayerChange = function (player: { status: string; reloadRecommended?: boolean }) {
  sdk.signedIn = player.status === "signed_in";
  if (!sdk.signedIn || player.reloadRecommended) {
    sdk.signedIn = false;
    walletBalance = undefined;
    TH.refreshCoinDisplays?.();
  } else {
    void TH.syncProfile().then(() => TH.screens.refreshMenu());
  }
};

// ---------- Audio ----------
var actx = null, master = null, sfxBus = null, musicBus = null, portalMuted = false;
TH.audioUnlock = function () {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; return; }
    master = actx.createGain(); master.connect(actx.destination);
    sfxBus = actx.createGain(); sfxBus.connect(master);
    musicBus = actx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    TH.applyAudio();
  }
  if (actx.state === "suspended") actx.resume();
};
TH.applyAudio = function () {
  if (!actx) return;
  var t = actx.currentTime;
  master.gain.setTargetAtTime(portalMuted ? 0 : 1, t, 0.05);
  sfxBus.gain.setTargetAtTime(profile.settings.sound ? 0.9 : 0, t, 0.02);
  musicBus.gain.setTargetAtTime(profile.settings.music ? 0.32 : 0, t, 0.3);
  if (profile.settings.music) music.start(); else music.stop();
};
TH.setPortalMute = function (m) { portalMuted = !!m; TH.applyAudio(); };
TH.suspendAudio = function (on) { if (actx) { if (on) actx.suspend(); else actx.resume(); } };

function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, bus?: GainNode, to?: number) {
  if (!actx) return;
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
  if (!actx) return;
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
