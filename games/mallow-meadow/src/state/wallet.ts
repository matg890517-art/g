/**
 * Coins: DareHop Coins when the platform allows it, otherwise coins kept in the save.
 *
 * DareHop's rules (docs/sdk.md "Coins", docs/ECONOMY.md §9 in the DareHop repo):
 *  - Coins are one balance per player per game, held by DareHop. Players get them by playing (the
 *    game reports them) or by buying a Coin package with DareHop Credits in DareHop's own dialog.
 *  - The game sends how the balance changed since its last save with that save:
 *    storage.set(key, value, { expectedRevision, coinsDelta }). Plus for coins earned, minus for coins
 *    spent. DareHop adds it, never goes below 0, and answers with the balance it holds.
 *  - It needs the ops grant economy.balance.read (and economy.exchange to sell packages), and a
 *    signed-in player. Guests have no DareHop Coins.
 *
 * So the game keeps working exactly as before on `store.p.coins` (the number the player sees). When
 * coins live on DareHop, `base` is the balance DareHop is known to hold, and each save sends
 * `store.p.coins - base` as coinsDelta (see Platform.write).
 */
import type { DareHopCoinPackage, DareHopInit, DareHopSDK } from "../platform/sdk-types";
import type { Progress } from "./progress";

export type CoinSource = "darehop" | "browser";
/** Why coins are where they are (shown in the Coins window). */
export type CoinReason = "darehop" | "no_portal" | "guest" | "no_grant" | "load_failed" | "denied";

class Wallet {
  source: CoinSource = "browser";
  reason: CoinReason = "no_portal";
  /** The balance DareHop holds, as of the last answer from DareHop. */
  base = 0;
  /** True when this game may sell Coin packages (economy.exchange). */
  canBuy = false;
  packages: DareHopCoinPackage[] = [];
  private sdk: DareHopSDK | null = null;
  /** Saves that got no answer: did one arrive? Settled on the next save conflict. */
  unanswered: { sid: string; sentCoins: number }[] = [];
  /** Coins from the save (a guest's, or the starting coins) that are on their way to DareHop's balance; 0 once saved. */
  moving = 0;

  /**
   * Decides where coins live, after the save is loaded. With DareHop Coins, the coins in an older save
   * (or the starting coins of a new player) are moved into DareHop once, with the next save.
   */
  async init(sdk: DareHopSDK | null, info: DareHopInit | null, p: Progress): Promise<void> {
    this.sdk = sdk;
    this.moving = 0;
    if (!sdk || !info) { this.set("browser", "no_portal"); return; }
    if (info.player.status !== "signed_in") { this.set("browser", "guest"); return; }
    if (!info.capabilities.includes("economy.balance.read")) {
      this.set("browser", "no_grant");
      console.warn("Mallow Meadow: DareHop has not granted economy.balance.read, so coins stay in the save.");
      return;
    }
    try {
      this.base = (await sdk.economy.getCoins()).coins;
    } catch {
      this.set("browser", "load_failed");
      return;
    }
    this.set("darehop", "darehop");
    this.canBuy = info.capabilities.includes("economy.exchange");
    if (!p.dhCoins) { this.moving = p.coins; p.coins = this.base + p.coins; p.dhCoins = true; } // sent as +coins with the next save
    else p.coins = this.base;
    if (this.canBuy) await this.loadPackages();
  }

  private set(source: CoinSource, reason: CoinReason) { this.source = source; this.reason = reason; }

  async loadPackages() {
    if (!this.sdk || !this.canBuy) return;
    try { this.packages = (await this.sdk.economy.getPackages()).packages; } catch { this.packages = []; }
  }

  /** The coin change to send with a save of `coins` (0 when coins stay in the save). */
  deltaFor(coins: number): number { return this.source === "darehop" ? Math.round(coins - this.base) : 0; }

  /**
   * DareHop answered a save that sent `sentCoins` with its balance `held`. Returns what the player now
   * has: DareHop's balance plus anything earned or spent while the save was on its way.
   */
  settle(held: number, sentCoins: number, liveCoins: number): number {
    this.base = held;
    return held + (liveCoins - sentCoins);
  }

  /**
   * Another tab or device saved first while this one was moving the save's coins. When it moved them already, they are
   * in DareHop's balance and must not be added again. Otherwise the coins in its save are the ones to move. Returns
   * what the player has now.
   */
  async otherSaved(stored: Progress, live: number): Promise<number> {
    const own = live - this.base - this.moving; // earned or spent in this tab
    this.moving = stored.dhCoins ? 0 : stored.coins;
    if (stored.dhCoins) await this.refresh();
    return this.base + this.moving + own;
  }

  /** DareHop refused coin changes for this game (no grant after all): keep coins in the save from now on. */
  denied(p: Progress) {
    if (this.moving) { p.coins = Math.max(0, p.coins - this.base); p.dhCoins = false; this.moving = 0; } // nothing was moved
    this.set("browser", "denied"); this.canBuy = false; this.packages = [];
  }

  /** Re-reads the balance from DareHop (after a save that may or may not have arrived). */
  async refresh(): Promise<number | null> {
    if (!this.sdk || this.source !== "darehop") return null;
    try { this.base = (await this.sdk.economy.getCoins()).coins; return this.base; } catch { return null; }
  }

  /**
   * Asks DareHop to sell one Coin package (DareHop shows its own dialog and waits for the player).
   * `live` is the balance the player sees now; changes not yet saved are kept on top of DareHop's answer.
   */
  async buy(packageId: string, live: number): Promise<{ result: "ok" | "cancelled" | "no_credits" | "locked" | "gone" | "error"; added?: number; coins?: number }> {
    if (!this.sdk || !this.canBuy) return { result: "error" };
    try {
      const r = await this.sdk.economy.buyPackage(packageId);
      const unsent = live - this.base;
      this.base = r.coinsTotal;
      return { result: "ok", added: r.coins, coins: r.coinsTotal + unsent };
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "cancelled") return { result: "cancelled" };
      if (code === "insufficient_credits") return { result: "no_credits" };
      if (code === "wallet_locked") return { result: "locked" };
      if (code === "package_not_found") { void this.loadPackages(); return { result: "gone" }; }
      return { result: "error" };
    }
  }

  /** One line for the Coins window: where the coins are kept. `login`: the window has a Log in button. */
  note(login = false): string {
    switch (this.reason) {
      case "darehop": return "Your coins are saved to your DareHop account.";
      case "guest": return login
        ? "Guest: coins are saved in this browser. Log in to keep them in your DareHop account."
        : "Guest: coins are saved in this browser. Sign in to DareHop to keep them in your account.";
      case "no_grant": case "denied": return "Coins are saved with your game progress.";
      case "load_failed": return "DareHop coins could not be loaded, so coins are saved with your game progress for now.";
      default: return "Coins are saved in this browser.";
    }
  }
}

export const wallet = new Wallet();
