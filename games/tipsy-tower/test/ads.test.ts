/*
 * ads.test.ts — DareHop ads (SDK 1.2) through the shell: the game asks, DareHop plays the ad and pauses the game.
 * The calls must never throw, and must answer "no ad" on older SDK files and in the local fallback.
 */
import { describe, expect, it } from "vitest";
// @ts-ignore no Node types in this game (without this line tsc, and so the release build, fails)
import { readFileSync } from "node:fs";
import { LocalSdk, memoryStore } from "../src/darehop/local-sdk";
import { Platform } from "../src/darehop/platform";
import type { DareHopAdStatus } from "../src/darehop/sdk-types";

/** A DareHop host with ads: records each request and answers with the given outcome. */
class AdHost extends LocalSdk {
  requests: string[] = [];
  constructor(public enabled: boolean, public outcome: DareHopAdStatus | "throw" = "viewed") { super("t", memoryStore()); }
  ads = {
    enabled: this.enabled,
    break: async (placement?: string) => this.answer("break", placement),
    rewarded: async (placement?: string) => { const r = await this.answer("rewarded", placement); return { ...r, rewarded: r.status === "viewed" && r.shown }; },
  };
  private async answer(kind: string, placement?: string) {
    this.requests.push(`${kind}:${placement}`);
    if (this.outcome === "throw") throw new Error("host broke");
    // Like DareHop: an ad that covers the game pauses it first and resumes it before answering.
    const shown = this.outcome === "viewed" || this.outcome === "dismissed";
    if (shown) { this.emit("pause", { reason: "ad" }); this.emit("resume", {}); }
    return { shown, status: this.outcome as DareHopAdStatus };
  }
}

const platform = (sdk: LocalSdk) => Platform.create({ gameId: "t", sdk, watchVisibility: false });

describe("ads", () => {
  it("the local fallback and older SDK files have no ads: nothing to offer, every request answers disabled", async () => {
    const p = await platform(new LocalSdk("t", memoryStore()));
    expect(p.adsEnabled).toBe(false);
    expect(await p.adBreak("level_end")).toEqual({ shown: false, status: "disabled" });
    expect(await p.adRewarded("hint")).toEqual({ rewarded: false, shown: false, status: "disabled" });
  });

  it("follows DareHop's enabled flag and sends the placement", async () => {
    const off = new AdHost(false);
    expect((await platform(off)).adsEnabled).toBe(false);
    const sdk = new AdHost(true);
    const p = await platform(sdk);
    expect(p.adsEnabled).toBe(true);
    expect(await p.adBreak("level_end")).toEqual({ shown: true, status: "viewed" });
    expect(await p.adRewarded("hint")).toEqual({ rewarded: true, shown: true, status: "viewed" });
    expect(sdk.requests).toEqual(["break:level_end", "rewarded:hint"]);
  });

  it("a rewarded ad closed early gives no reward; a skipped one did not cover the game", async () => {
    expect(await (await platform(new AdHost(true, "dismissed"))).adRewarded("hint")).toEqual({ rewarded: false, shown: true, status: "dismissed" });
    expect(await (await platform(new AdHost(true, "too_soon"))).adBreak("level_end")).toEqual({ shown: false, status: "too_soon" });
  });

  it("a host that throws answers error instead of breaking the game", async () => {
    const p = await platform(new AdHost(true, "throw"));
    expect(await p.adBreak("level_end")).toEqual({ shown: false, status: "error" });
    expect(await p.adRewarded("hint")).toEqual({ rewarded: false, shown: false, status: "error" });
  });

  it("while an ad plays the game is paused and silent (DareHop's pause with reason ad), then runs again", async () => {
    const sdk = new AdHost(true);
    const p = await platform(sdk);
    const seen: boolean[] = [];
    p.onState((s) => seen.push(s.paused && s.silent));
    await p.adBreak("level_end");
    expect(seen).toEqual([false, true, false]);
    expect(p.state.paused).toBe(false);
  });

  it("no class or id starting with ad-: ad blockers hide those, and with them the Watch an ad button (1.2.1)", () => {
    for (const f of ["src/ui/ui.ts", "src/ui/style.css", "index.html"]) {
      const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
      expect(src.match(/(?:class|id)="[^"]*\bad[-_][^"]*"|[.#]ad[-_][\w-]+\s*[{,:]|data-a="ad[-_]/g), f).toBeNull();
    }
  });
});
