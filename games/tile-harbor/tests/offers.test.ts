// Ads: the limits, the SDK wrapper and cloud save (core.ts), and the real game and result cards (game.ts, screens.ts)
// with Phaser, the sprite sheets and the page replaced by small stand-ins.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const standIn = (code: string) => ({ url: "data:text/javascript," + encodeURIComponent(code), shortCircuit: true });
registerHooks({
  resolve(name, context, next) {
    if (name === "phaser") return standIn("export default { Scene: class {} };");
    if (name.endsWith("?url")) return standIn("export default '';");
    if (name === "./ui") return standIn("export const sheetUrls = {}; export function setSheetImage() {}");
    return next(/^\.\/\w+$/.test(name) ? name + ".ts" : name, context);
  },
});

function node(extra: object = {}): any {
  const self: any = {
    children: [], dataset: {}, textContent: "", innerHTML: "", hidden: false, disabled: false, inert: false, offsetWidth: 0,
    style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute(name: string, value: string) { if (name === "aria-label") self.label = value; },
    append(...items: any[]) { self.children.push(...items); },
    appendChild(item: any) { self.children.push(item); return item; },
    addEventListener() {}, querySelector: () => node(),
    get firstChild() { return node(); }, get firstElementChild() { return node(); }, get parentElement() { return node(); },
    ...extra,
  };
  return self;
}
const elements: Record<string, any> = {};
const store: Record<string, string> = {};
Object.assign(globalThis, {
  window: { addEventListener() {} },
  localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
  document: {
    getElementById: (id: string) => elements[id] ??= node(), createElement: () => node(), createTextNode: (text: string) => node({ textContent: text }),
    querySelector: () => node(), querySelectorAll: () => [],
  },
});

const { TH } = await import("../src/state.ts");
await import("../src/core.ts");
await import("../src/engine.ts");
await import("../src/game.ts");
await import("../src/screens.ts");
const { adBusy, canWatchForReplace, claimCoinAd, coinAdLabel, coinAdNow, coinAdState, rewardAds, rewardWaitMs, stricterLimit, BREAK_MIN_SECONDS, COIN_AD_WAIT_MS, REWARD_AD_WAIT_MS } = await import("../src/offers.ts");

TH.screens.buildLevels = () => {}; // the Adventure map draws on a real page only

let popups: any[] = [];
const toasts: string[] = [];
Object.assign(TH, {
  el: (_tag: string, _class: string, html = "") => node({ innerHTML: html }), spr: () => node(), icon: () => "<svg>", setDigits() {}, fit() {}, float() {},
  toast: (text: string) => toasts.push(text), popupOpen: () => popups.length > 0,
  rb: (_icon: string, click: () => void, label: string) => node({ click, label }),
  gb: (html: string, click: () => void) => node({ click, innerHTML: html, label: html.replace(/<[^>]*>/, "") }),
  openPopup(opts: object) {
    const popup: any = { opts, inner: node(), el: node(), w: 1, h: 1, isOpen: () => popups.includes(popup), close() { popups = popups.filter(p => p !== popup); } };
    popups.push(popup);
    return popup;
  },
  closeAllPopups() { popups = []; },
});
function find(label: string | RegExp, from = popups.at(-1)?.inner): any {
  for (const item of from?.children ?? []) {
    if (item.click && (typeof label === "string" ? item.label === label : label.test(item.label))) return item;
    const inside = find(label, item);
    if (inside) return inside;
  }
}

const viewed = { rewarded: true, shown: true, status: "viewed" };
/** Connects the game to a fake DareHop. */
async function connect(ads: unknown, more: object = {}) {
  const sdk = {
    init: async () => ({ player: { status: "guest" } }), ads,
    game: { loading() {}, gameplayStart() {}, gameplayStop() {} },
    analytics: { event: async () => {} }, ...more,
  };
  Object.assign(globalThis, { DareHop: sdk });
  (globalThis as any).window.DareHop = sdk;
  await TH.sdk.init();
}
const settle = () => new Promise(resolve => setTimeout(resolve, 5));

beforeEach(() => {
  popups = [];
  toasts.length = 0;
  TH.profile.tutorial = true;
  TH.profile.coins = 0;
  TH.profile.adventure = { stars: {}, bonusReplace: 0 };
  TH.profile.coinAd = { at: 0, day: -1, count: 0 };
  rewardAds.lastAt = -Infinity;
  rewardAds.now = () => Date.now();
});

const noon = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(noon.getTime() + ms);
const blank = () => ({ at: 0, day: -1, count: 0 });

test("Coin ads: 10 minutes apart, 5 a local day, again the next day", () => {
  const record = blank();
  assert.equal(claimCoinAd(record, noon), 50);
  assert.equal(claimCoinAd(record, after(COIN_AD_WAIT_MS - 1)), 0);
  for (let i = 1; i < 9; i++) claimCoinAd(record, after(i * COIN_AD_WAIT_MS));
  assert.deepEqual(coinAdState(record, after(6 * 3600_000)), { ready: false, left: 0, waitMs: 0 });
  assert.deepEqual(coinAdState(record, new Date(2026, 11, 16, 0, 1)), { ready: true, left: 5, waitMs: 0 });
});

test("Coin ads: a clock set back gives nothing, and the stricter limit of two saves stays", () => {
  const today = blank(), old = blank();
  claimCoinAd(today, noon);
  claimCoinAd(old, after(-86_400_000));
  assert.equal(claimCoinAd({ ...today }, after(-3600_000)), 0);
  for (const merged of [stricterLimit(today, old), stricterLimit(old, today)]) {
    assert.deepEqual(coinAdState(merged, after(1000)), { ready: false, left: 4, waitMs: COIN_AD_WAIT_MS - 1000 });
    assert.equal(coinAdLabel(coinAdState(merged, after(1000))), "Next ad in 9:59");
  }
  assert.equal(coinAdLabel({ ready: true, left: 5, waitMs: 0 }), "Watch ad · +50 Coins");
  assert.equal(coinAdLabel({ ready: false, left: 0, waitMs: 0 }), "Come back tomorrow");
});

function adventureWithoutReplaces() {
  TH.startGame("adventure", { level: 12 });
  TH.game.replaces = 0;
  return TH.game;
}

test("Replace ad: Adventure only, after its own Replaces, only where ads are on", async () => {
  await connect({ enabled: true, rewarded: async () => viewed });
  for (const mode of ["classic", "rush", "daily", "mini", "zen", "adventure"]) {
    TH.startGame(mode, { level: 12 });
    assert.equal(canWatchForReplace(TH.game), false, mode + " with Replaces");
    TH.game.replaces = 0;
    assert.equal(canWatchForReplace(TH.game), mode === "adventure", mode);
  }
  for (const ads of [undefined, { enabled: false }]) {
    await connect(ads);
    assert.equal(canWatchForReplace(TH.game), false);
    TH.replacePieces();
    assert.equal(popups.length, 0);
    assert.equal(toasts.at(-1), "No Replaces left");
  }
});

test("Replace ad: new pieces once per try, and the saved bonus Replaces are not touched", async () => {
  const asked: string[] = [];
  await connect({ enabled: true, rewarded: async (place: string) => { asked.push(place); return viewed; } });
  const run = adventureWithoutReplaces();
  TH.profile.adventure.bonusReplace = 2;
  const before = [...run.tray];
  TH.replacePieces();
  await find(/Watch ad/).click();
  assert.deepEqual(asked, ["replace"]);
  assert.ok(run.tray.every((piece: object, i: number) => piece !== before[i]));
  assert.deepEqual([run.replaces, run.adReplaces, popups.length, TH.profile.adventure.bonusReplace], [0, 1, 0, 2]);
  TH.replacePieces();
  assert.equal(popups.length, 0);
  assert.equal(asked.length, 1);
});

test("Replace ad: closed early or no ad gives nothing and stays on offer", async () => {
  for (const [shown, words] of [[true, /closed early/], [false, /No ad right now/]] as const) {
    await connect({ enabled: true, rewarded: async () => ({ rewarded: false, shown, status: shown ? "dismissed" : "no_fill" }) });
    const run = adventureWithoutReplaces();
    const before = [...run.tray];
    TH.replacePieces();
    await find(/Watch ad/).click();
    assert.ok(popups[0].inner.children.some((item: any) => words.test(item.textContent)));
    assert.deepEqual(run.tray, before);
    assert.equal(canWatchForReplace(run), true);
    popups = [];
  }
});

test("a double tap asks once, the stage is off meanwhile, and a reward never reaches another run", async () => {
  let answer!: (result: object) => void, asked = 0;
  await connect({ enabled: true, rewarded: () => { asked++; return new Promise(done => { answer = done; }); } });
  const run = adventureWithoutReplaces();
  TH.replacePieces();
  const button = find(/Watch ad/);
  const first = button.click();
  await button.click();
  assert.equal(asked, 1);
  assert.deepEqual([adBusy(), elements.stage.inert], [true, true]);
  const other = adventureWithoutReplaces();
  answer(viewed);
  await first;
  assert.deepEqual([adBusy(), elements.stage.inert], [false, false]);
  assert.deepEqual([run.adReplaces, other.adReplaces], [0, 0]);
});

test("play time: starts on the first move, stops at popups, a pause and game over; never rounds or scores", async () => {
  const sent: string[] = [];
  const removed = () => sent.push("removed"); // game.start, game.end, sessionStart, sessionEnd: kept in sdk.js only as stubs
  await connect(undefined, {
    game: { loading() {}, gameplayStart: () => sent.push("start"), gameplayStop: () => sent.push("stop"), start: removed, end: removed },
    sessionStart: removed, sessionEnd: removed,
  });
  TH.startGame("classic");
  TH.syncPlayTime();
  assert.deepEqual(sent, []); // the run is open, nobody has moved yet
  TH.replacePieces(); // the first move
  TH.syncPlayTime(); TH.syncPlayTime();
  assert.deepEqual(sent, ["start"]);
  popups.push({}); TH.syncPlayTime(); // a popup or menu
  popups = []; TH.syncPlayTime();
  TH.paused = true; TH.syncPlayTime(); // DareHop's pause
  TH.paused = false; TH.syncPlayTime();
  assert.deepEqual(sent, ["start", "stop", "start", "stop", "start"]);
  TH.game.over = true; TH.syncPlayTime(); // game over
  TH.endRun();
  assert.deepEqual(sent, ["start", "stop", "start", "stop", "start", "stop"]);
  TH.startGame("classic"); TH.syncPlayTime(); // a new run waits for its first move again
  assert.equal(sent.length, 6);
});

/** Ends an Adventure try and opens its result card. */
function resultCard(seconds: number, won: boolean) {
  TH.screens.play("adventure", { level: 12 });
  Object.assign(TH.game, { seconds, over: true, revived: true, won });
  if (won) TH.screens.levelComplete();
  else TH.screens.gameOver("No more room!");
  return TH.game;
}

test("break ad: between runs, after the result is settled, and the next run always starts", async () => {
  for (const status of ["viewed", "too_soon", "no_fill", "throws"]) {
    for (const [won, label] of [[true, "Retry"], [true, ""], [false, "Restart"], [false, ""]] as const) {
      const asked: unknown[] = [];
      let old: any;
      await connect({ enabled: true, rewarded() {}, break: async (place: string) => {
        asked.push([place, old.ended]);
        if (status === "throws") throw new Error("x");
        return { shown: status === "viewed", status };
      } });
      old = resultCard(BREAK_MIN_SECONDS, won);
      const button = find(label);
      button.click();
      button.click();
      await settle();
      assert.deepEqual(asked, [["run_end", true]]);
      assert.notEqual(TH.game, old);
      assert.deepEqual([TH.game.on, TH.game.level.id, popups.length], [true, won && !label ? 13 : 12, 0]);
    }
  }
});

test("no break ad after a short run, on Restart from Pause, or on the way to the map", async () => {
  let asked = 0;
  await connect({ enabled: true, rewarded() {}, break: async () => { asked++; return { shown: true, status: "viewed" }; } });
  const short = resultCard(BREAK_MIN_SECONDS - 1, true);
  find("Retry").click();
  assert.notEqual(TH.game, short);
  TH.game.seconds = 60;
  TH.screens.pause();
  find("Restart").click();
  resultCard(60, true);
  find("Map").click();
  await settle();
  assert.equal(asked, 0);
});

test("Coin ad in the Coins popup: 50 Coins, saved, then a wait; closed early uses nothing up", async () => {
  let result = { rewarded: false, shown: true, status: "dismissed" }, asked = 0;
  await connect({ enabled: true, rewarded: async () => { asked++; return result; } });
  await TH.screens.coins();
  const row = popups[0].inner.children[1];
  const [button, note] = row.children;
  assert.equal(button.textContent, "Watch ad · +50 Coins");
  await button.click();
  assert.match(note.textContent, /closed early/);
  assert.deepEqual([TH.profile.coins, TH.profile.coinAd.count], [0, 0]);
  result = viewed;
  await button.click();
  await button.click();
  assert.deepEqual([asked, TH.profile.coins, button.disabled, note.textContent], [2, 50, true, "4 left today"]);
  assert.match(button.textContent, /^Next ad in (10:00|9:59)$/);
  assert.equal(JSON.parse(store["tile-harbor.profile.v1"]).coinAd.count, 1);
  popups = [];
  await connect(undefined);
  await TH.screens.coins();
  assert.equal(find(/./), undefined);
});

test("signed in: the Coins go to DareHop as coinsDelta, and a newer cloud save does not lift the limit", async () => {
  const saves: any[] = [];
  let revision = 3;
  claimCoinAd(TH.profile.coinAd, new Date());
  const limit = { ...TH.profile.coinAd };
  await connect({ enabled: true, rewarded: async () => viewed }, {
    init: async () => ({ player: { status: "signed_in" } }),
    economy: { getCoins: async () => ({ coins: 200 }) },
    storage: {
      get: async () => ({ value: { t: Date.now() + 60_000 }, revision }),
      set: async (_key: string, value: object, options: object) => { saves.push({ value, ...options }); return { revision: ++revision, coins: 250 }; },
    },
  });
  await TH.syncProfile();
  assert.deepEqual(TH.profile.coinAd, limit);
  TH.profile.coinAd = blank();
  await TH.screens.coins();
  await popups[0].inner.children[1].children[0].click();
  await settle();
  assert.deepEqual([saves.length, saves[0].coinsDelta, saves[0].expectedRevision, saves[0].value.coinAd.count], [1, 50, 3, 1]);
  assert.equal(TH.coinBalance(), 250);
});

test("no class, id or file name that ad blockers hide", () => {
  for (const file of ["src/screens.ts", "src/game.ts", "src/style.css", "index.html"]) {
    assert.doesNotMatch(readFileSync(new URL("../" + file, import.meta.url), "utf8"), /["'\s.#/]ads?-[a-z]/);
  }
});

test("2-minute wait between reward ads: only after an ad watched to the end, shared by Replace and Coin ads", async () => {
  let t = Date.now(), result: object = viewed, asked = 0;
  rewardAds.now = () => t;
  assert.ok(REWARD_AD_WAIT_MS >= 120_000);
  await connect({ enabled: true, rewarded: async () => { asked++; return result; } });
  adventureWithoutReplaces();
  TH.replacePieces();
  await find(/Watch ad/).click();
  assert.equal(rewardWaitMs(), REWARD_AD_WAIT_MS);
  // the next try: the Replace ad waits and says so
  const run = adventureWithoutReplaces();
  TH.replacePieces();
  const button = find(/Watch ad/);
  assert.deepEqual([button.innerHTML, button.disabled], ["Next ad in 2:00", true]);
  await button.click();
  assert.deepEqual([asked, run.adReplaces], [1, 0]);
  assert.deepEqual(coinAdNow(TH.profile.coinAd), { ready: false, left: 5, waitMs: REWARD_AD_WAIT_MS });
  assert.equal(coinAdLabel(coinAdNow(TH.profile.coinAd)), "Next ad in 2:00");
  t += REWARD_AD_WAIT_MS;
  assert.equal(rewardWaitMs(), 0);
  await button.click();
  assert.deepEqual([asked, run.adReplaces], [2, 1]);
  popups = [];
  // closed early or no ad: no reward and no wait
  t += REWARD_AD_WAIT_MS;
  for (const r of [{ rewarded: false, shown: true, status: "dismissed" }, { rewarded: false, shown: false, status: "no_fill" }]) {
    result = r;
    const again = adventureWithoutReplaces();
    TH.replacePieces();
    await find(/Watch ad/).click();
    assert.deepEqual([again.adReplaces, rewardWaitMs()], [0, 0]);
    popups = [];
  }
});

test("Coins popup: a guest sees 'Log in to use Coins' and Log in in place of the packs; signed in sees the packs", async () => {
  await connect({ enabled: false }, { player: { login: async () => ({}) } });
  await TH.screens.coins();
  const texts = (from: any): string[] => (from?.children ?? []).flatMap((c: any) => [c.textContent, c.innerHTML, ...texts(c)]);
  assert.ok(texts(popups[0].inner).includes("Log in to use Coins."));
  assert.ok(find("Log in"));
  popups = [];
  await connect({ enabled: false }, {
    init: async () => ({ player: { status: "signed_in" } }), player: { login: async () => ({}) },
    economy: { getCoins: async () => ({ coins: 10 }), getPackages: async () => ({ packages: [{ id: "p1", title: "Small", coins: 100, credits: 10 }] }) },
  });
  (TH.sdk as any).capabilities = ["economy.exchange", "economy.balance.read"];
  await TH.screens.coins();
  assert.equal(find("Log in"), undefined);
  assert.ok(texts(popups[0].inner).includes("100 Coins · 10 Credits"));
  assert.ok(!texts(popups[0].inner).includes("Log in to use Coins."));
});

test("no other Log in: DareHop's login is opened only from the Coins popup", () => {
  const read = (f: string) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const files = ["src/core.ts", "src/game.ts", "src/screens.ts", "src/main.ts", "src/ui.ts", "src/offers.ts", "src/engine.ts", "src/state.ts"];
  assert.deepEqual(files.filter(f => /TH\.login\(/.test(read(f))), ["src/screens.ts"]);
  assert.equal(files.flatMap(f => read(f).match(/TH\.gb\("Log in"/g) ?? []).length, 1);
  assert.doesNotMatch(read("index.html"), /log ?in/i);
});
