/**
 * Player progress and the economy rules that change it. Pure functions, no I/O: the platform layer
 * (src/platform/darehop.ts) loads and saves this object with DareHop storage.
 *
 * Save schema v1 (the doc leaves the schema TBD; this one is the build's choice, see README):
 * one DareHop storage key "progress" holding the object below as JSON (well under the 64 KB limit).
 */
import { BOOSTERS, COIN_RULES, ECONOMY, STARTER_BOOSTERS } from "../config/rules";
import { LEVEL_COUNT } from "../engine/levels";

export interface Progress {
  v: 1;
  /** Highest level the player may play (1-based). */
  unlocked: number;
  /** Best stars per level id (0 = not completed). */
  stars: Record<string, number>;
  coins: number;
  /** Boosters owned, by slot: "in1".."in4", "pre1".."pre3". */
  boosters: Record<string, number>;
  music: boolean;
  sound: boolean;
  tutorialSeen: boolean;
  /** Day (YYYY-MM-DD, local time) the free daily second chance was last used. */
  freeChanceDay: string | null;
  /** Whether the one-time starter boosters were given. */
  gift: boolean;
  /** True once this save's coins were moved into the player's DareHop Coin balance (see src/state/wallet.ts). */
  dhCoins: boolean;
  /** Coin ads: when the last one paid (ms, 0 = never), its local day (YYYY-MM-DD, "" = never), and how many paid that day. */
  coinAdAt: number;
  coinAdDay: string;
  coinAdCount: number;
  /** The last reward ad watched to the end (ms, 0 = never): the next one waits AD_RULES.rewardWaitMs (src/state/ads.ts). */
  rewardAdAt: number;
  /** Random id of the last write, so a lost answer can be told apart from a conflict (SDK guide §4). */
  sid: string;
}

export function newProgress(): Progress {
  return { v: 1, unlocked: 1, stars: {}, coins: COIN_RULES.startingCoins, boosters: {}, music: true, sound: true, tutorialSeen: false, freeChanceDay: null, gift: false, dhCoins: false, coinAdAt: 0, coinAdDay: "", coinAdCount: 0, rewardAdAt: 0, sid: "" };
}

/** Accepts anything read from storage and returns a valid Progress (unknown or broken data starts fresh). */
export function normalize(raw: unknown): Progress {
  const base = newProgress();
  if (!raw || typeof raw !== "object" || (raw as { v?: unknown }).v !== 1) return base;
  const r = raw as Partial<Progress>;
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
  return {
    v: 1,
    unlocked: Math.min(LEVEL_COUNT, Math.max(1, Math.floor(num(r.unlocked, 1)))),
    stars: typeof r.stars === "object" && r.stars ? Object.fromEntries(Object.entries(r.stars).filter(([, s]) => typeof s === "number").map(([k, s]) => [k, Math.max(0, Math.min(3, s as number))])) : {},
    coins: Math.max(0, Math.floor(num(r.coins, base.coins))),
    boosters: typeof r.boosters === "object" && r.boosters ? Object.fromEntries(Object.entries(r.boosters).filter(([, n]) => typeof n === "number" && n > 0)) as Record<string, number> : {},
    music: r.music !== false,
    sound: r.sound !== false,
    tutorialSeen: r.tutorialSeen === true,
    freeChanceDay: typeof r.freeChanceDay === "string" ? r.freeChanceDay : null,
    gift: r.gift === true,
    dhCoins: r.dhCoins === true,
    coinAdAt: Math.max(0, num(r.coinAdAt, 0)),
    coinAdDay: typeof r.coinAdDay === "string" ? r.coinAdDay : "",
    coinAdCount: Math.max(0, Math.floor(num(r.coinAdCount, 0))),
    rewardAdAt: Math.max(0, num(r.rewardAdAt, 0)),
    sid: typeof r.sid === "string" ? r.sid : "",
  };
}

/**
 * Merges two saves after a save conflict (another tab or device wrote first): best stars, highest
 * unlock, settings from the local copy. Coins follow the local copy because the game is the only
 * writer of its own coins. Coin ads keep the stricter limit, so another tab or device never gives extra ones.
 */
export function merge(local: Progress, remote: Progress): Progress {
  const stars: Record<string, number> = { ...remote.stars };
  for (const [k, s] of Object.entries(local.stars)) stars[k] = Math.max(stars[k] ?? 0, s);
  const coinAdDay = local.coinAdDay > remote.coinAdDay ? local.coinAdDay : remote.coinAdDay;
  const adsOn = (p: Progress) => (p.coinAdDay === coinAdDay ? p.coinAdCount : 0);
  return {
    ...local, stars, unlocked: Math.max(local.unlocked, remote.unlocked), dhCoins: local.dhCoins || remote.dhCoins,
    coinAdAt: Math.max(local.coinAdAt, remote.coinAdAt), coinAdDay, coinAdCount: Math.max(adsOn(local), adsOn(remote)),
    rewardAdAt: Math.max(local.rewardAdAt, remote.rewardAdAt),
  };
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Price of the next second chance: 0 when the first daily chance is still free, else 300 coins. */
export function secondChancePrice(p: Progress, day = today()): number {
  return ECONOMY.firstDailySecondChanceFree && p.freeChanceDay !== day ? 0 : ECONOMY.extraMoves.priceCoins;
}

/** Buys +5 moves. Returns the number of moves to add, or 0 when the player cannot afford it. */
export function buySecondChance(p: Progress, day = today()): number {
  const price = secondChancePrice(p, day);
  if (price === 0) { p.freeChanceDay = day; return ECONOMY.extraMoves.moves; }
  if (p.coins < price) return 0;
  p.coins -= price;
  return ECONOMY.extraMoves.moves;
}

/** Records a completed level and pays coins. Returns the coins earned. */
export function completeLevel(p: Progress, levelId: number, stars: number): number {
  const prev = p.stars[levelId] ?? 0;
  const s = Math.max(1, Math.min(3, stars));
  const earned = COIN_RULES.perStar * s + (prev === 0 ? COIN_RULES.firstClearBonus : 0);
  p.stars[levelId] = Math.max(prev, s);
  p.coins += earned;
  if (levelId >= p.unlocked) p.unlocked = Math.min(LEVEL_COUNT, levelId + 1);
  return earned;
}

export type BoosterSlot = "in1" | "in2" | "in3" | "in4" | "pre1" | "pre2" | "pre3";
export const IN_LEVEL_SLOTS: BoosterSlot[] = ["in1", "in2", "in3", "in4"];
export const PRE_GAME_SLOTS: BoosterSlot[] = ["pre1", "pre2", "pre3"];

export function boosterDef(slot: BoosterSlot) {
  const n = Number(slot.slice(-1));
  return slot.startsWith("in") ? BOOSTERS.inLevel[n - 1] : BOOSTERS.preGame[n - 1];
}

export function boosterPrice(slot: BoosterSlot): number { return boosterDef(slot).price; }

/** Pre-game slot unlock (provisional): slot 1 is shown locked in design 04 at level 1. */
export function preGameUnlocked(slot: BoosterSlot, levelId: number): boolean {
  const d = boosterDef(slot) as { unlockLevel?: number };
  return levelId >= (d.unlockLevel ?? 1);
}

export function buyBooster(p: Progress, slot: BoosterSlot): boolean {
  const price = boosterPrice(slot);
  if (p.coins < price) return false;
  p.coins -= price;
  p.boosters[slot] = (p.boosters[slot] ?? 0) + 1;
  return true;
}

export function useBoosterItem(p: Progress, slot: BoosterSlot): boolean {
  if ((p.boosters[slot] ?? 0) <= 0) return false;
  p.boosters[slot]--;
  if (p.boosters[slot] === 0) delete p.boosters[slot];
  return true;
}

/** Gives one of each booster once (new players, and saves from before boosters had names). */
export function grantStarterBoosters(p: Progress): boolean {
  if (p.gift) return false;
  for (const slot of [...IN_LEVEL_SLOTS, ...PRE_GAME_SLOTS]) p.boosters[slot] = (p.boosters[slot] ?? 0) + STARTER_BOOSTERS;
  p.gift = true;
  return true;
}
