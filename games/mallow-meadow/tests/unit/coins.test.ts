import { beforeEach, describe, expect, it } from "vitest";
import { platform } from "../../src/platform/darehop";
import { newProgress, type Progress } from "../../src/state/progress";
import { wallet } from "../../src/state/wallet";

/** A small stand-in for DareHop's storage and Coins, following docs/sdk.md. */
function fakeDareHop(opts: { coins?: number; caps?: string[]; status?: "signed_in" | "guest" } = {}) {
  const caps = opts.caps ?? ["economy.balance.read", "economy.exchange"];
  const st = { coins: opts.coins ?? 0, revision: 0, value: null as unknown, dropNextAnswer: false, sets: 0 };
  const err = (code: string) => Object.assign(new Error(code), { code });
  const sdk = {
    storage: {
      async get() { return { key: "progress", value: st.value, revision: st.revision }; },
      async set(_k: string, value: unknown, o: { expectedRevision?: number; coinsDelta?: number } = {}) {
        st.sets++;
        if (o.expectedRevision !== undefined && o.expectedRevision !== st.revision) throw err("save_conflict");
        if (o.coinsDelta !== undefined && !caps.includes("economy.balance.read")) throw err("capability_denied");
        st.value = JSON.parse(JSON.stringify(value)); st.revision++;
        if (o.coinsDelta !== undefined) st.coins = Math.max(0, st.coins + o.coinsDelta);
        if (st.dropNextAnswer) { st.dropNextAnswer = false; throw err("timeout"); } // arrived, but no answer
        return { key: "progress", revision: st.revision, ...(o.coinsDelta !== undefined ? { coins: st.coins } : {}) };
      },
    },
    economy: {
      async getCoins() { return { coins: st.coins }; },
      async getPackages() { return { packages: [{ id: "small", title: "Small pack", credits: 10, coins: 1000 }] }; },
      async buyPackage(id: string) { if (id !== "small") throw err("package_not_found"); st.coins += 1000; return { packageId: id, coins: 1000, coinsTotal: st.coins, creditsSpent: 10 }; },
    },
  };
  const info = { capabilities: caps, player: { status: opts.status ?? "signed_in" } };
  return { st, sdk: sdk as any, info: info as any };
}

async function connect(f: ReturnType<typeof fakeDareHop>, p: Progress) {
  (platform as any).sdk = f.sdk; (platform as any).revision = f.st.revision; wallet.unanswered = null;
  await wallet.init(f.sdk, f.info, p);
}
const write = (p: Progress) => (platform as any).write(p) as Promise<void>;

describe("coins on DareHop (coinsDelta with the save)", () => {
  let p: Progress;
  beforeEach(() => { p = newProgress(); wallet.packages = []; });

  it("R-K1 where coins live: guest, no grant, failed load stay in the save; signed in with the grant uses DareHop", async () => {
    await wallet.init(null, null, p); expect([wallet.source, wallet.reason]).toEqual(["browser", "no_portal"]);
    let f = fakeDareHop({ status: "guest" }); await connect(f, p); expect([wallet.source, wallet.reason]).toEqual(["browser", "guest"]);
    f = fakeDareHop({ caps: [] }); await connect(f, p); expect([wallet.source, wallet.reason]).toEqual(["browser", "no_grant"]);
    f = fakeDareHop(); f.sdk.economy.getCoins = async () => { throw new Error("x"); }; await connect(f, p); expect(wallet.reason).toBe("load_failed");
    f = fakeDareHop({ status: "guest" }); await connect(f, p); expect(wallet.deltaFor(p.coins + 50)).toBe(0); // coins in the save never send a change
    f = fakeDareHop(); await connect(f, p); expect([wallet.source, wallet.canBuy, wallet.packages.length]).toEqual(["darehop", true, 1]);
  });

  it("R-K2 the save's coins move into DareHop once (a new player's 600), and never again", async () => {
    const f = fakeDareHop({ coins: 40 });
    await connect(f, p);
    expect(p.coins).toBe(640);
    await write(p);
    expect(f.st.coins).toBe(640);
    expect(p.dhCoins).toBe(true);
    const again = JSON.parse(JSON.stringify(f.st.value)) as Progress;
    await connect(f, again);
    expect(again.coins).toBe(640);
    expect(wallet.deltaFor(again.coins)).toBe(0);
  });

  it("R-K3 earned and spent coins go with the save as one change; DareHop's answer is the balance shown", async () => {
    const f = fakeDareHop({ coins: 0 });
    await connect(f, p); await write(p);
    p.coins += 50; p.coins -= 200; // won a level, bought a Trowel
    await write(p);
    expect(f.st.coins).toBe(450);
    expect(p.coins).toBe(450);
    p.coins -= 999; // DareHop never goes below 0
    await write(p);
    expect([f.st.coins, p.coins]).toEqual([0, 0]);
  });

  it("R-K4 a save that arrived without an answer is not counted twice", async () => {
    const f = fakeDareHop({ coins: 0 });
    await connect(f, p); await write(p);
    p.coins += 30;
    f.st.dropNextAnswer = true;
    await expect(write(p)).rejects.toThrow();
    expect(f.st.coins).toBe(630); // it did arrive
    p.coins += 20;                 // the player keeps playing
    await write(p);                // conflicts, finds its own save id, re-reads the balance
    expect(f.st.coins).toBe(650);
    expect(p.coins).toBe(650);
  });

  it("R-K5 a save that never arrived is sent again with the next one", async () => {
    const f = fakeDareHop({ coins: 0 });
    await connect(f, p); await write(p);
    const real = f.sdk.storage.set;
    f.sdk.storage.set = async () => { throw Object.assign(new Error("offline"), { code: "timeout" }); };
    p.coins += 30;
    await expect(write(p)).rejects.toThrow();
    f.sdk.storage.set = real;
    await write(p);
    expect([f.st.coins, p.coins]).toEqual([630, 630]);
  });

  it("R-K6 DareHop refusing coin changes keeps coins in the save and still saves", async () => {
    const f = fakeDareHop({ coins: 0 });
    await connect(f, p);
    (f.info.capabilities as string[]).length = 0; // grant taken away while playing
    await write(p);
    expect(wallet.source).toBe("browser");
    expect(f.st.revision).toBe(1);
  });

  it("R-K7 a Coin package adds DareHop's coins and keeps unsaved changes", async () => {
    const f = fakeDareHop({ coins: 0 });
    await connect(f, p); await write(p);
    p.coins += 10; // not saved yet
    const r = await wallet.buy("small", p.coins);
    expect(r).toEqual({ result: "ok", added: 1000, coins: 1610 });
    p.coins = r.coins!;
    await write(p);
    expect(f.st.coins).toBe(1610);
    expect((await wallet.buy("gone", p.coins)).result).toBe("gone");
  });
});
