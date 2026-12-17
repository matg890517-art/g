/**
 * DareHop SDK 1.3 hookup (ads and login included) with a local fallback (the game runs without DareHop, saves in the browser).
 * Coins: guests keep Coins in the save; signed-in players with the economy grant use DareHop Coins
 * (balance from economy.getCoins, changes sent as coinsDelta with every save, never twice). After a login DareHop moves
 * the guest save to the account and starts the game again; its Coins then go to the DareHop balance once (takeSavedCoins).
 */
import type { DareHopAdStatus, DareHopSDK, DareHopCoinPackage } from "./darehop-sdk";
import { mergeCoinAds, type CoinAdSave } from "../core/coinAd";
import { TALENTS, talentCost, talentMax, type TalentDef, type TalentLevels } from "../core/data";
import { addGear, freshGear, gearDef, mergeGear, sanitizeGear, scrapValue, upgradeCost, type GearItem, type GearSave } from "../core/gear";

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

export interface SaveData extends CoinAdSave {
  v: 3;
  coins: number; // Coins kept in the save (guests and games without the economy grant)
  best: number; // highest stage number cleared (0 = none)
  cleared: number[];
  skipped: number[];
  fails: Record<string, number>;
  talents: TalentLevels; // Dojo levels bought with Coins
  gear: GearSave; // pieces found by clearing stages, which are worn, their levels (from 1.4)
  muted: boolean;
  saveId: string;
}

/** How long a login waits for the last save. */
const LOGIN_SAVE_MS = 3000;

export const SAVE_KEY = "progress";
const LOCAL_KEY = "inkfist:save";

/** 0.x saves (v1) had 4 stages; 1.0 has 7. Old stage numbers move to their new place. */
const V1_STAGE = [0, 1, 2, 4, 7];
const fromV1 = (n: number) => V1_STAGE[n] ?? n;

export function freshSave(): SaveData {
  return { v: 3, coins: 0, best: 0, cleared: [], skipped: [], fails: {}, talents: {}, gear: freshGear(), muted: false, coinAdAt: 0, coinAdDay: -1, coinAdCount: 0, saveId: "" };
}

export function sanitize(v: any): SaveData {
  const s = freshSave();
  if (!v || typeof v !== "object") return s;
  // v1 (0.x, 4 stages) numbers its stages differently; v2 (1.0–1.3) only lacks gear
  const old = v.v !== 2 && v.v !== 3;
  const num = (n: number) => (old ? fromV1(n) : n);
  s.coins = Math.max(0, Math.floor(Number(v.coins) || 0));
  s.best = num(Math.max(0, Math.floor(Number(v.best) || 0)));
  s.cleared = Array.isArray(v.cleared) ? v.cleared.filter((n: any) => Number.isInteger(n)).map(num) : [];
  s.skipped = Array.isArray(v.skipped) ? v.skipped.filter((n: any) => Number.isInteger(n)).map(num) : [];
  s.fails = {};
  if (v.fails && typeof v.fails === "object") for (const [k, n] of Object.entries(v.fails)) s.fails[String(num(Number(k)))] = Math.max(0, Math.floor(Number(n) || 0));
  for (const t of TALENTS) {
    const n = Math.max(0, Math.min(talentMax(t.id), Math.floor(Number(v.talents?.[t.id]) || 0)));
    if (n > 0) s.talents[t.id] = n;
  }
  s.gear = sanitizeGear(v.gear);
  s.muted = !!v.muted;
  const whole = (x: unknown, def: number) => (typeof x === "number" && Number.isFinite(x) ? Math.max(def, Math.floor(x)) : def);
  s.coinAdAt = whole(v.coinAdAt, 0);
  s.coinAdDay = whole(v.coinAdDay, -1);
  s.coinAdCount = whole(v.coinAdCount, 0);
  s.saveId = typeof v.saveId === "string" ? v.saveId : "";
  return s;
}

type Handler = () => void;

class Platform {
  sdk: DareHopSDK | null = null;
  env: "portal" | "preview" | "test" | "local" = "local";
  caps = new Set<string>();
  signedIn = false;
  hostMuted = false;
  /** DareHop has paused the game (a dialog, an ad, the tab hidden). */
  paused = false;
  private playing = false;
  private rev = 0;
  private pendingDelta = 0; // Coins earned − spent not yet sent (economy mode)
  private serverCoins = 0;
  private sessionId: string | null = null;
  private saving: Promise<void> = Promise.resolve();
  private queued = 0; // saves waiting or on their way
  private unsaved = false; // the last save failed, or waits for the end of a login
  private unsure: { id: string; sent: number }[] = []; // writes without an answer: they may have arrived
  private guestCoins = 0; // Coins from the save (earned as a guest) inside pendingDelta
  private guestCoinsOpen = true; // until it is known that the stored save holds no guest Coins any more
  private loggingIn = false;
  private locked = false; // saves wait: after a login this page must not write the guest save again
  save: SaveData = freshSave();
  onPause: Handler[] = [];
  onResume: Handler[] = [];
  onMute: ((m: boolean) => void)[] = [];
  onPlayer: ((reload: boolean) => void)[] = [];

  get economy(): boolean {
    return !!this.sdk && this.signedIn && this.caps.has("economy.balance.read");
  }
  get canBuy(): boolean {
    return this.economy && this.caps.has("economy.exchange");
  }
  /** True for real players on DareHop: test switches are switched off. */
  get live(): boolean {
    return this.env === "portal";
  }

  loading(p: number) {
    try { (window as any).DareHop?.game?.loading(p); } catch { /* ignore */ }
  }

  async init(): Promise<void> {
    const sdk = (window as any).DareHop as DareHopSDK | undefined;
    if (sdk && sdk.mode !== "none") {
      try {
        // before init, so a pause during the start is not missed
        sdk.on("pause", () => { this.paused = true; this.onPause.forEach((f) => f()); });
        sdk.on("resume", () => { this.paused = false; this.onResume.forEach((f) => f()); });
        const info = await sdk.init();
        this.sdk = sdk;
        this.env = info.environment;
        this.caps = new Set(info.capabilities);
        this.signedIn = info.player.status === "signed_in";
        this.hostMuted = !!info.settings?.muted;
        sdk.on("settings", (s) => { this.hostMuted = !!s.muted; this.onMute.forEach((f) => f(this.hostMuted)); });
        sdk.on("player", (p) => { if (!this.loggingIn) this.onPlayer.forEach((f) => f(!!p.reloadRecommended)); }); // after the game's own login DareHop starts it again
      } catch (e) {
        console.warn("DareHop init failed, running locally", e);
        this.sdk = null;
        this.env = "local";
        this.paused = false;
      }
    }
    await this.load();
  }

  private async load() {
    if (this.sdk) {
      try {
        const r = await this.sdk.storage.get<SaveData>(SAVE_KEY);
        this.rev = r.revision;
        this.save = sanitize(r.value);
        this.guestCoinsOpen = this.save.coins > 0;
      } catch (e) {
        console.warn("load failed", e);
      }
      if (this.economy) {
        try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { /* keep 0 */ }
        if (this.save.coins > 0) {
          this.takeSavedCoins(this.save.coins);
          void this.persist();
        }
      }
    } else {
      try { this.save = sanitize(JSON.parse(localStorage.getItem(LOCAL_KEY) || "null")); } catch { this.save = freshSave(); }
    }
  }

  /** Coins the player holds right now. */
  coins(): number {
    return this.economy ? Math.max(0, this.serverCoins + this.pendingDelta) : this.save.coins;
  }

  /** Earn (+) or spend (−) Coins. Saved with the next persist(). */
  addCoins(n: number) {
    if (this.economy) this.pendingDelta += n;
    else this.save.coins = Math.max(0, this.save.coins + n);
  }

  /** Writes the save. Economy mode sends the Coin change once, guarded by expectedRevision. */
  persist(): Promise<void> {
    if (this.locked) { this.unsaved = true; return Promise.resolve(); }
    this.queued++;
    this.saving = this.saving.then(() => this.persistNow())
      .then(() => { this.unsaved = false; }, (e) => { this.unsaved = true; console.warn("save failed", e); })
      .then(() => { this.queued--; });
    return this.saving;
  }

  /**
   * The save's own Coins are always Coins earned as a guest (the DareHop balance is never copied into it). They move to
   * the DareHop balance with the write that empties them. `stored` = the Coins in the save that write replaces.
   */
  private takeSavedCoins(stored: number) {
    this.pendingDelta += stored - this.guestCoins;
    this.guestCoins = stored;
    this.save.coins = 0;
  }

  // ---- login (SDK 1.3)
  /** A guest on a DareHop that can log players in from the game. */
  get canLogin(): boolean { return !!this.sdk && !this.signedIn && typeof this.sdk.player?.login === "function"; }
  /** From the tap on Log in until it was cancelled or failed; stays true after a login (DareHop starts the game again). */
  get loginOpen(): boolean { return this.loggingIn; }

  /** Saves, then opens DareHop's login window. Null = logged in, "" = the player closed it, else a message. Never throws. */
  async login(): Promise<string | null> {
    if (!this.canLogin || this.loggingIn) return "";
    this.loggingIn = true;
    if (this.unsaved) void this.persist();
    const until = Date.now() + LOGIN_SAVE_MS;
    while (this.queued > 0 && Date.now() < until) await Promise.race([this.saving, new Promise((r) => setTimeout(r, 50))]);
    if (this.queued > 0 || this.unsaved) {
      this.loggingIn = false;
      return "Your game couldn't be saved, so you weren't logged in. Please try again.";
    }
    this.locked = true;
    try {
      await this.sdk!.player.login();
      return null;
    } catch (e: any) {
      this.locked = this.loggingIn = false;
      if (this.unsaved) void this.persist();
      return e?.code === "cancelled" ? "" : "Login didn't work. Please try again.";
    }
  }

  private async persistNow() {
    if (!this.sdk) {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(this.save)); } catch { /* storage full or blocked */ }
      return;
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const sent = this.economy ? this.pendingDelta : 0;
      const id = Math.random().toString(36).slice(2, 10);
      this.save.saveId = id;
      try {
        const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision: this.rev };
        if (this.economy && sent !== 0) opts.coinsDelta = sent;
        this.unsure.push({ id, sent });
        const r = await this.sdk.storage.set(SAVE_KEY, this.save, opts);
        this.rev = r.revision;
        this.unsure = [];
        if (this.economy) {
          this.pendingDelta -= sent;
          this.guestCoins = 0;
          this.guestCoinsOpen = false;
          if (typeof r.coins === "number") this.serverCoins = r.coins;
        }
        return;
      } catch (e: any) {
        if (e?.code !== "save_conflict") throw e;
        // someone else wrote (another tab), or an earlier write arrived without an answer: read, check our ids, merge, retry
        const cur = await this.sdk.storage.get<SaveData>(SAVE_KEY);
        this.rev = cur.revision;
        const other = sanitize(cur.value);
        const arrived = this.unsure.find((u) => u.id === other.saveId);
        this.unsure = [];
        if (arrived) {
          // our write arrived; its Coin change is already counted
          if (this.economy) {
            this.pendingDelta -= arrived.sent;
            this.guestCoins = 0;
            this.guestCoinsOpen = false;
            try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { this.serverCoins = Math.max(0, this.serverCoins + arrived.sent); }
          }
          if (arrived.id === id) return;
          continue; // the newer state still has to go out
        }
        this.save = mergeSaves(this.save, other);
        if (this.economy) {
          // guest Coins move only while the stored save still holds them: another tab may have moved them first
          if (this.guestCoinsOpen) this.takeSavedCoins(other.coins);
          this.guestCoinsOpen = this.guestCoins > 0;
          this.save.coins = 0;
          try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { /* keep */ }
        }
      }
    }
  }

  /** Buys the next level of a Dojo talent with Coins (sent as a negative coinsDelta with the save). False when maxed or short. */
  buyTalent(id: TalentDef["id"]): boolean {
    const lv = this.save.talents[id] ?? 0;
    const cost = talentCost(id, lv);
    if (cost === null || this.coins() < cost) return false;
    this.addCoins(-cost);
    this.save.talents[id] = lv + 1;
    this.persist();
    this.event("talent_buy", { talent: id, level: lv + 1, cost });
    return true;
  }

  /** Puts a piece found in a stage in the bag (a full bag turns it into Coins). Saved with the stage's result. */
  findGear(found: Omit<GearItem, "u">): { item: GearItem | null; scrap: number } {
    const r = addGear(this.save.gear, found);
    if (r.scrap > 0) this.addCoins(r.scrap);
    this.event("gear_find", { item: found.id, rarity: found.r, kept: !!r.item });
    return r;
  }

  /** Wears a piece in its slot. */
  equipGear(u: number): boolean {
    const it = this.save.gear.items.find((x) => x.u === u);
    const slot = it && gearDef(it.id)?.slot;
    if (!it || !slot) return false;
    this.save.gear[slot] = u;
    this.persist();
    return true;
  }

  /** Raises a piece one level for Coins (sent as a negative coinsDelta with the save). False when maxed or short. */
  upgradeGear(u: number): boolean {
    const it = this.save.gear.items.find((x) => x.u === u);
    const cost = it ? upgradeCost(it) : null;
    if (!it || cost === null || this.coins() < cost) return false;
    this.addCoins(-cost);
    it.lv++;
    this.persist();
    this.event("gear_upgrade", { item: it.id, rarity: it.r, level: it.lv, cost });
    return true;
  }

  /** Breaks a piece down for Coins. A worn piece is taken off first. */
  scrapGear(u: number): number {
    const g = this.save.gear;
    const it = g.items.find((x) => x.u === u);
    if (!it) return 0;
    const value = scrapValue(it);
    g.items = g.items.filter((x) => x.u !== u);
    if (g.head === u) g.head = 0;
    if (g.hands === u) g.hands = 0;
    this.addCoins(value);
    this.persist();
    this.event("gear_scrap", { item: it.id, rarity: it.r, level: it.lv, value });
    return value;
  }

  async resetSave() {
    const muted = this.save.muted;
    this.save = freshSave();
    this.save.muted = muted;
    await this.persist();
  }

  // ---- rounds
  async roundStart() {
    if (!this.sdk) return;
    try {
      const r = await this.sdk.game.start();
      this.sessionId = r.sessionId;
    } catch (e: any) {
      if (e?.code === "session_already_open" && e.details?.sessionId) {
        try { await this.sdk.game.end(String(e.details.sessionId)); } catch { /* ignore */ }
        try { this.sessionId = (await this.sdk.game.start()).sessionId; } catch { /* ignore */ }
      }
    }
  }
  async roundEnd(score: number): Promise<string | null> {
    if (!this.sdk || !this.sessionId) return null;
    const id = this.sessionId;
    this.sessionId = null;
    try { return (await this.sdk.game.end(id, { score: Math.max(0, Math.floor(score)) })).note; } catch { return null; }
  }
  /** Sent once per change, so the game can call them freely. No start while DareHop has paused the game. */
  gameplayStart() { if (this.playing || this.paused) return; this.playing = true; try { this.sdk?.game.gameplayStart(); } catch { /* ignore */ } }
  gameplayStop() { if (!this.playing) return; this.playing = false; try { this.sdk?.game.gameplayStop(); } catch { /* ignore */ } }
  event(name: string, data?: Record<string, unknown>) { try { this.sdk?.analytics.event(name, data); } catch { /* ignore */ } }

  // ---- ads (SDK 1.2)
  /** DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = this.sdk?.ads;
    return !!a && typeof a.rewarded === "function" && a.enabled === true;
  }
  /** A break ad at a natural pause. DareHop decides whether one plays and pauses the game meanwhile. Never throws. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { shown: false, status: "disabled" };
    try {
      const r = await this.sdk!.ads!.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? "error" };
    } catch { return { shown: false, status: "error" }; }
  }
  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: "disabled" };
    try {
      const r = await this.sdk!.ads!.rewarded(placement);
      return { rewarded: r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? "error" };
    } catch { return { rewarded: false, shown: false, status: "error" }; }
  }

  // ---- coin packages (prices come from DareHop, never from the game)
  async packages(): Promise<DareHopCoinPackage[]> {
    if (!this.economy || !this.sdk) return [];
    try { return (await this.sdk.economy.getPackages()).packages; } catch { return []; }
  }
  async buy(id: string): Promise<boolean> {
    if (!this.canBuy || !this.sdk) return false;
    try {
      await this.persist();
      const r = await this.sdk.economy.buyPackage(id);
      this.serverCoins = r.coinsTotal; // the new DareHop balance; our unsent change stays in pendingDelta
      return true;
    } catch (e: any) {
      if (e?.code !== "cancelled") console.warn("purchase failed", e);
      return false;
    }
  }
}

export function mergeSaves(a: SaveData, b: SaveData): SaveData {
  const fails: Record<string, number> = { ...b.fails };
  for (const [k, v] of Object.entries(a.fails)) fails[k] = Math.max(v, fails[k] ?? 0);
  const talents: TalentLevels = {};
  for (const t of TALENTS) {
    const n = Math.max(a.talents[t.id] ?? 0, b.talents[t.id] ?? 0);
    if (n > 0) talents[t.id] = n;
  }
  return {
    v: 3,
    coins: Math.max(a.coins, b.coins),
    best: Math.max(a.best, b.best),
    cleared: [...new Set([...a.cleared, ...b.cleared])].sort((x, y) => x - y),
    skipped: [...new Set([...a.skipped, ...b.skipped])].sort((x, y) => x - y),
    fails,
    talents,
    gear: mergeGear(a.gear, b.gear),
    muted: a.muted,
    ...mergeCoinAds(a, b),
    saveId: a.saveId,
  };
}

export const platform = new Platform();
