// What the game offers for an ad, and the limits. No DOM, so the tests can run it.

// Coins per Coin ad: the same as one solved puzzle.
export const coinAdCoins = 50;
export const coinAdsPerDay = 5;
export const coinAdWaitMs = 10 * 60_000;
// Every reward ad (the hint and the Coin ad): at least 2 minutes after the last one watched to the end. A closed-early
// ad or no ad does not start it. The Coin ad keeps its own 10 minutes as well.
export const rewardAdWaitMs = 120_000;
// One ad hint per puzzle.
export const adHintsPerPuzzle = 1;
// No break ad after less than a minute on the puzzle (for example a saved board that missed only a few numbers).
export const breakAdMinSeconds = 60;

export const breakAfter = secondsPlayed => secondsPlayed >= breakAdMinSeconds;

// The ad hint comes only after the free hints and the reserve hints, and is counted apart from both.
// waitMs: until the shared reward-ad wait is over (0: the ad may play now).
export function hintOffer(puzzle, shop, adsEnabled, now = new Date()) {
  return {
    watch: adsEnabled && !puzzle.hints && !shop.reserveHints && (puzzle.adHints ?? 0) < adHintsPerPuzzle,
    waitMs: rewardAdWait(shop, now)
  };
}

// Milliseconds left of the shared wait (saved in the shop as rewardAdAt). A clock set back never makes it longer.
export function rewardAdWait(shop, now) {
  return Math.min(rewardAdWaitMs, Math.max(0, (shop.rewardAdAt ?? 0) + rewardAdWaitMs - now.getTime()));
}

// After a reward ad watched to the end (status "viewed"): the shared wait starts.
export function rewardAdWatched(shop, now) {
  shop.rewardAdAt = now.getTime();
}

// A local calendar day as a number that grows by 1 a day.
const dayNumber = date => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);

// The limit lives in the save's shop: coinAdAt (time of the last one), coinAdDay, coinAdCount. Old saves have none.
export function coinAdState(shop, now) {
  const {coinAdAt = 0, coinAdDay = -1, coinAdCount = 0} = shop;
  // A clock set back gives nothing: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > coinAdDay ? coinAdsPerDay : Math.max(0, coinAdsPerDay - coinAdCount);
  const waitMs = left ? Math.max(Math.min(coinAdWaitMs, Math.max(0, coinAdAt + coinAdWaitMs - now.getTime())), rewardAdWait(shop, now)) : 0;
  return {ready: left > 0 && waitMs === 0, left, waitMs};
}

// Records one watched ad and returns the Coins to add (0 when the limit is reached).
export function claimCoinAd(shop, now) {
  if (!coinAdState(shop, now).ready) return 0;
  const today = dayNumber(now);
  const {coinAdDay = -1, coinAdCount = 0} = shop;
  shop.coinAdCount = today > coinAdDay ? 1 : coinAdCount + 1;
  shop.coinAdDay = Math.max(today, coinAdDay);
  shop.coinAdAt = now.getTime();
  rewardAdWatched(shop, now);
  return coinAdCoins;
}

// The cloud save replaces the browser's save; the stricter Coin ad limit and reward-ad wait of the two stay.
export function keepStricterLimit(shop, other) {
  const day = Math.max(shop.coinAdDay ?? -1, other.coinAdDay ?? -1);
  const count = one => (one.coinAdDay ?? -1) === day ? one.coinAdCount ?? 0 : 0;
  shop.coinAdCount = Math.max(count(shop), count(other));
  shop.coinAdDay = day;
  shop.coinAdAt = Math.max(shop.coinAdAt ?? 0, other.coinAdAt ?? 0);
  shop.rewardAdAt = Math.max(shop.rewardAdAt ?? 0, other.rewardAdAt ?? 0);
}

// m:ss, rounded up so it never shows 0:00 while the button still waits.
export function countdown(ms) {
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
