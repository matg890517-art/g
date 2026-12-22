// Ads (1.1.0): when an offer stands, the diamond ad's limits, and the three requests. No DOM here, so the
// tests run it. DareHop plays the ad over the game, paces break ads, and pauses and mutes the game
// meanwhile. (Not called ads.js: ad blockers stop a file with that name.)

// Every reward ad (the continue and the diamond ad) waits 2 minutes after the last one watched to the end
// (status "viewed"). A closed-early ad or no ad starts no wait. The diamond ad keeps its own 10 minutes too.
export const REWARD_AD_WAIT_MS = 120_000;
export const rewardAdWait = (s, now) => Math.min(REWARD_AD_WAIT_MS, Math.max(0, ((s && s.rewardAdAt) || 0) + REWARD_AD_WAIT_MS - now.getTime()));

// One continue for a watched ad per attempt at a level. While it is offered, the Out of time / Out of moves
// window has no diamond price beside it (an ad reward is given only by ad); after it, the 75-diamond price is back.
export const AD_CONTINUES = 1;
export const canWatchContinue = (session, adsEnabled) => !!adsEnabled && !!session && !session.ended && session.adContinues < AD_CONTINUES;

// A break ad may follow a level (won or lost) only after this many seconds of play: a third of the shortest
// timer, so never after the tutorial level or a level lost at once.
export const BREAK_AD_MIN_S = 20;
export const breakAdFits = session => !!session && session.ended && session.played >= BREAK_AD_MIN_S;

// ---- the diamond ad in the Diamond Shop
export const COIN_AD_COINS = 25;                 // 5 wins, or half a booster
export const COIN_AD_PER_DAY = 5;                // per local day
export const COIN_AD_WAIT_MS = 10 * 60_000;      // between two of them

// Local calendar day number (days since 1970-01-01 in the player's time zone).
export const dayNumber = d => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);

// Older or broken saves: the three fields become valid numbers.
export function fixCoinAds(s) {
  if (!Number.isFinite(s.coinAdAt)) s.coinAdAt = 0;             // when the last one paid (ms, 0 = never)
  if (!Number.isFinite(s.coinAdDay)) s.coinAdDay = -1;          // its local day number
  if (!Number.isFinite(s.coinAdCount)) s.coinAdCount = 0;       // how many paid that day
  if (!Number.isFinite(s.rewardAdAt)) s.rewardAdAt = 0;         // the last reward ad watched to the end (1.4.0)
  return s;
}

// ready: an ad may be watched now; left: ads left today; waitMs: until the next one (0 when ready or used up)
export function coinAdState(s, now) {
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > s.coinAdDay ? COIN_AD_PER_DAY : Math.max(0, COIN_AD_PER_DAY - s.coinAdCount);
  const waitMs = left > 0 ? Math.max(Math.min(COIN_AD_WAIT_MS, Math.max(0, s.coinAdAt + COIN_AD_WAIT_MS - now.getTime())), rewardAdWait(s, now)) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

// After an ad watched to the end: records it in the save. Returns the diamonds to add (0 when the limit is reached).
export function claimCoinAd(s, now) {
  if (!coinAdState(s, now).ready) return 0;
  const today = dayNumber(now);
  s.coinAdCount = today > s.coinAdDay ? 1 : s.coinAdCount + 1;
  s.coinAdDay = Math.max(today, s.coinAdDay);
  s.coinAdAt = s.rewardAdAt = now.getTime();
  return COIN_AD_COINS;
}

// Two tabs or devices: `into` takes the stricter limit of both.
export function mergeCoinAds(into, from) {
  fixCoinAds(into);
  const o = fixCoinAds({ coinAdAt: from.coinAdAt, coinAdDay: from.coinAdDay, coinAdCount: from.coinAdCount, rewardAdAt: from.rewardAdAt });
  const day = Math.max(into.coinAdDay, o.coinAdDay);
  into.coinAdCount = Math.max(into.coinAdDay === day ? into.coinAdCount : 0, o.coinAdDay === day ? o.coinAdCount : 0);
  into.coinAdDay = day;
  into.coinAdAt = Math.max(into.coinAdAt, o.coinAdAt);
  into.rewardAdAt = Math.max(into.rewardAdAt, o.rewardAdAt);
  return into;
}

// A wait as m:ss, rounded up so it never shows 0:00 while the button still waits.
export const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---- the requests. One at a time; lock(true / false) turns the game's buttons off and on around it.
// Answers for the player are translation keys (src/i18n.js).
// getSave: the progress save, where the shared 2-minute wait is kept (rewardAdAt).
export function createOffers(platform, lock = () => {}, getSave = () => null) {
  const api = { busy: false };
  const ask = async request => {
    api.busy = true; lock(true);
    try { return await request(); } finally { api.busy = false; lock(false); }
  };
  const why = r => (r.shown ? 'adEarly' : 'adNone');

  // From the Win or Failed popup to the next level: a break ad may play first. go() always follows
  // (unless an ad is already running), whatever the answer.
  api.nextLevel = async (session, go) => {
    if (api.busy) return;
    if (platform.adsEnabled && breakAdFits(session)) {
      const r = await ask(() => platform.adBreak('level_end'));
      if (r.shown) platform.event('ad_break', { placement: 'level_end', level: session.levelNo, status: r.status });
    }
    go();
  };

  // "Watch ad" in Out of time / Out of moves. waiting(): the same popup is still open. Resolves to null when
  // it continued (or nothing is left to do), else to the line to show.
  api.continueLevel = async (session, add, waiting) => {
    if (api.busy || !canWatchContinue(session, platform.adsEnabled) || rewardAdWait(getSave(), new Date())) return null;
    const r = await ask(() => platform.adRewarded('continue'));
    platform.event('ad_reward', { placement: 'continue', level: session.levelNo, status: r.status });
    if (r.rewarded && getSave()) getSave().rewardAdAt = Date.now();   // watched to the end: the wait starts
    if (session.ended || !waiting()) return null;
    if (!r.rewarded) return why(r);
    session.adContinues++;
    add();
    return null;
  };

  // The diamond ad. Resolves to { coins } or { line }, or null when it is not possible now. getSave: the
  // save object can be another one after the wait.
  api.diamonds = async getSave => {
    if (api.busy || !platform.adsEnabled || !coinAdState(getSave(), new Date()).ready) return null;
    const r = await ask(() => platform.adRewarded('coins'));
    platform.event('ad_reward', { placement: 'coins', status: r.status });
    if (!r.rewarded) return { coins: 0, line: why(r) };
    return { coins: claimCoinAd(getSave(), new Date()), line: null };
  };

  // "Log in" in the Diamond Shop. After a login the buttons stay off: DareHop starts the game again.
  api.login = async () => {
    if (api.busy) return '';
    api.busy = true; lock(true);
    const msg = await platform.login();
    if (msg !== null) { api.busy = false; lock(false); }
    platform.event('login', { from: 'shop', status: msg === null ? 'done' : msg ? 'error' : 'cancelled' });
    return msg;
  };
  return api;
}
