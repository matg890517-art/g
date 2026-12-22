// The progress save: its fields and defaults, and the browser copy used when the game runs without
// DareHop (page opened on its own, not on localhost). On DareHop, src/platform.js keeps the save.
import { fixCoinAds } from './offers.js';

export const SAVE_KEY = 'nuts-bolts:progress'; // DareHop storage key (slug prefix: the test site shares one origin)
const LOCAL_KEY = 'nuts-bolts:save';           // localStorage key when there is no DareHop

export const DEFAULTS = {
  level: 1,          // level to play next (REQ-PROG: boots into maxLevel)
  maxLevel: 1,       // furthest unlocked level
  coins: 50,         // the game's own diamonds: used only when the player has no DareHop Coins
  welcomed: false,   // the 50-diamond welcome gift was given (DareHop Coins players get it once)
  // ownCoins: true    set by src/platform.js (1.2.0): every coin in `coins` is the player's own, none is in the DareHop balance
  stars: {},         // level -> best stars (1-3)
  boosters: { undo: 3, unscrew: 3, hammer: 3, hole: 3 },   // free booster counters, used before diamonds
  sound: true,
  music: true,
  tutorialSeen: false,
  coinAdAt: 0, coinAdDay: -1, coinAdCount: 0,   // the diamond ad's limit (src/offers.js)
  rewardAdAt: 0,     // the last reward ad watched to the end: 2 minutes before the next one (src/offers.js)
};

export function defaults() { return structuredClone(DEFAULTS); }

export function loadLocal(storage) {
  const base = defaults();
  try {
    const raw = storage && storage.getItem(LOCAL_KEY);
    if (raw) { const v = JSON.parse(raw); return fixCoinAds({ ...base, ...v, boosters: { ...base.boosters, ...(v.boosters || {}) } }); }
  } catch (_) { /* storage blocked: play without saving */ }
  return base;
}

export function writeLocal(storage, s) {
  try { if (storage) storage.setItem(LOCAL_KEY, JSON.stringify(s)); } catch (_) { /* ignore */ }
}
